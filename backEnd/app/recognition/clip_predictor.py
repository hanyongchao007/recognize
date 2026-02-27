#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
CLIP零样本花卉识别（中文版）
使用 transformers 加载中文 CLIP 模型
"""

import sys
import io
from typing import List, Dict, Tuple
import numpy as np
from PIL import Image
import torch
from transformers import CLIPProcessor, CLIPModel
from .flower_database_50 import FLOWER_DATABASE

# 设置标准输出为 UTF-8 编码
if sys.platform == 'win32':
    sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')
    sys.stderr = io.TextIOWrapper(sys.stderr.buffer, encoding='utf-8')


class CLIPFlowerPredictor:
    """CLIP花卉识别器（中文版）"""

    def __init__(self, model_name: str = "openai/clip-vit-base-patch32", device: str = None):
        """
        初始化CLIP预测器（英文CLIP + 中文映射）

        Args:
            model_name: CLIP模型名称，默认使用原版英文CLIP
                - "openai/clip-vit-base-patch32" (默认): 原版CLIP，花卉识别效果好
                - "openai/clip-vit-large-patch14": 精度更高
            device: 设备，"cuda"或"cpu"，自动检测
        """
        print(f"[加载] 英文CLIP模型: {model_name}")

        # 自动检测设备
        if device is None:
            self.device = "cuda" if torch.cuda.is_available() else "cpu"
            print(f"   使用设备: {self.device}")
        else:
            self.device = device

        # 加载CLIP模型（使用 transformers）
        self.model = CLIPModel.from_pretrained(model_name).to(self.device)
        self.processor = CLIPProcessor.from_pretrained(model_name)

        print(f"   [OK] CLIP模型加载完成")

        # 加载花卉数据（英文标签用于识别，映射到花卉ID，完整数据库）
        self.flower_labels_en, self.index_to_flower_id, self.flower_db = self._load_flower_names()
        print(f"   [OK] 加载了 {len(self.flower_db)} 种花卉，共 {len(self.flower_labels_en)} 个文本标签")

    def _load_flower_names(self) -> Tuple[List[str], List[int], Dict[int, Dict]]:
        """
        加载花卉名称列表（英文+中文）和映射关系

        Returns:
            (英文标签列表, 索引到花卉ID的映射, 花卉数据库)
            - 英文标签用于CLIP识别
            - 索引到花卉ID的映射用于将预测结果映射回花卉
            - 花卉数据库包含完整的花卉信息
        """
        # 构建文本标签列表和索引映射
        flower_labels = []
        index_to_flower_id = []

        # 遍历花卉数据库，按class_id排序
        for flower_id in sorted(FLOWER_DATABASE.keys(), key=lambda x: int(x)):
            flower_data = FLOWER_DATABASE[flower_id]

            # 为每个花卉的每个英文标签创建文本提示
            for label in flower_data['english_labels']:
                text_prompt = f"a photo of {label}"
                flower_labels.append(text_prompt)
                index_to_flower_id.append(int(flower_id))

        return flower_labels, index_to_flower_id, FLOWER_DATABASE

    def preprocess_image(self, image_data: bytes):
        """
        预处理图片（使用 processor）

        Args:
            image_data: 图片字节数据

        Returns:
            预处理后的输入
        """
        # 从字节打开图片
        image = Image.open(io.BytesIO(image_data))

        # 转换为RGB
        image = image.convert('RGB')

        # 使用 processor 预处理
        inputs = self.processor(images=image, return_tensors="pt", padding=True)

        return inputs

    def predict(self, image_data: bytes, top_k: int = 5) -> List[Dict]:
        """
        预测花卉类别（使用英文CLIP识别，返回中文花名和详细信息）

        Args:
            image_data: 图片字节数据
            top_k: 返回Top K结果

        Returns:
            预测结果列表（包含中文名、置信度、花卉信息）
        """
        print(f"[预测] 开始CLIP零样本分类（英文输入，中文输出）")

        # 预处理图片
        image_inputs = self.preprocess_image(image_data)
        image_inputs = {k: v.to(self.device) for k, v in image_inputs.items()}

        # 准备文本提示（英文花卉标签）
        text_inputs = self.processor(text=self.flower_labels_en, return_tensors="pt", padding=True)
        text_inputs = {k: v.to(self.device) for k, v in text_inputs.items()}

        # 计算图片和文本的相似度
        with torch.no_grad():
            # 获取图片和文本特征
            image_features = self.model.get_image_features(**image_inputs)
            text_features = self.model.get_text_features(**text_inputs)

            # 归一化特征
            image_features = image_features / image_features.norm(dim=1, keepdim=True)
            text_features = text_features / text_features.norm(dim=1, keepdim=True)

            # 计算余弦相似度（放大100倍并应用softmax）
            logits_per_image = (100.0 * image_features @ text_features.T).softmax(dim=-1)

            # 获取Top K标签索引
            probs, indices = logits_per_image[0].topk(top_k)

        # 构建结果并聚合同一花卉的多个标签
        flower_scores = {}  # 花卉ID -> 得分列表

        for idx, prob in zip(indices.cpu().numpy(), probs.cpu().numpy()):
            # 通过索引映射到花卉ID
            flower_id = self.index_to_flower_id[idx]

            if flower_id not in flower_scores:
                flower_scores[flower_id] = []
            flower_scores[flower_id].append(float(prob))

        # 计算每个花卉的平均得分并排序
        flower_avg_scores = {
            flower_id: sum(scores) / len(scores)
            for flower_id, scores in flower_scores.items()
        }

        # 获取Top K花卉
        top_flowers = sorted(flower_avg_scores.items(), key=lambda x: x[1], reverse=True)[:top_k]

        # 构建结果列表
        results = []
        for rank, (flower_id, avg_score) in enumerate(top_flowers, 1):
            flower_data = self.flower_db[str(flower_id)]

            results.append({
                'class_id': flower_id,
                'class_name': flower_data['chinese_name'],
                'scientific_name': flower_data['scientific_name'],
                'family': flower_data['family'],
                'confidence': avg_score,
                'description': flower_data['description'],
                'flowering_period': flower_data['flowering_period'],
                'habits': flower_data['habits']
            })

        print(f"[预测] Top-{len(results)}结果:")
        for i, result in enumerate(results, 1):
            print(f"   {i}. {result['class_name']} ({result['scientific_name']}): {result['confidence']:.4f}")

        return results



# 测试代码
if __name__ == "__main__":
    # 创建预测器（使用英文CLIP + 中文映射）
    predictor = CLIPFlowerPredictor(model_name="openai/clip-vit-base-patch32")

    # 测试图片路径（玫瑰图片）
    test_image = "test_images/834c6c6084e621c06d9fa72b9013efa4.jpg"

    import os
    if os.path.exists(test_image):
        print(f"\n[测试] 使用测试图片: {test_image}\n")

        # 读取图片
        with open(test_image, 'rb') as f:
            image_data = f.read()

        # 预测
        results = predictor.predict(image_data, top_k=5)

        print(f"\n[完成] 预测完成")
    else:
        print(f"[错误] 测试图片不存在: {test_image}")
        print("请提供测试图片进行测试")
