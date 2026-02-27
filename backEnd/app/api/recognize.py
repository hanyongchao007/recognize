#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
CLIP ONNX 花卉识别接口 - 50种花卉优化版本
使用多标签聚合策略，返回中文花卉信息
"""

import sys
import io
import json
from typing import List, Dict, Optional, Tuple
from pathlib import Path
from PIL import Image

from fastapi import APIRouter, Depends, HTTPException, File, UploadFile, Form
from pydantic import BaseModel
from sqlalchemy.orm import Session
from optimum.onnxruntime import ORTModelForZeroShotImageClassification
from transformers import CLIPProcessor

# 导入数据库
from app.core.database import get_db
from app.models.database import Flower

# 设置标准输出为 UTF-8 编码
if sys.platform == 'win32':
    sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')
    sys.stderr = io.TextIOWrapper(sys.stderr.buffer, encoding='utf-8')


# 加载花卉数据库（50种花卉）
FLOWER_DB_FILE = Path(__file__).parent.parent / "recognition" / "flower_database_50.py"

def load_flower_database() -> dict:
    """加载花卉数据库"""
    try:
        import importlib.util
        spec = importlib.util.spec_from_file_location("flower_database_50", FLOWER_DB_FILE)
        flower_module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(flower_module)
        return flower_module.FLOWER_DATABASE
    except Exception as e:
        print(f"[警告] 加载花卉数据库失败: {e}")
        return {}


class RecognitionResponse(BaseModel):
    """识别响应"""
    success: bool
    message: str
    data: dict


class ClipOnnxPredictor:
    """CLIP ONNX 花卉识别器（50种花卉 + 多标签聚合）"""
    
    def __init__(self, onnx_model_path: str = "./models/clip_onnx"):
        """初始化预测器"""
        print(f"[加载] CLIP ONNX 模型")
        print(f"   路径: {onnx_model_path}")
        
        # 加载 ONNX 模型
        self.model = ORTModelForZeroShotImageClassification.from_pretrained(
            onnx_model_path,
            provider="CPUExecutionProvider"
        )
        
        # 加载处理器
        self.processor = CLIPProcessor.from_pretrained(onnx_model_path)
        
        # 加载花卉数据库
        self.flower_db = load_flower_database()
        print(f"   [加载] 花卉数据库条目数: {len(self.flower_db)}")
        
        # 构建所有标签和映射
        self.all_labels, self.label_to_flower_id = self._build_label_mapping()
        
        print(f"   [OK] 模型加载完成")
        print(f"   [OK] 支持 {len(self.flower_db)} 种花卉")
        print(f"   [OK] 候选标签数: {len(self.all_labels)}")
        
        if self.flower_db:
            print(f"   [示例] 前5种花卉: {list(self.flower_db.values())[:5]}")
        else:
            print(f"   [错误] 未加载到花卉名称！")
    
    def _build_label_mapping(self) -> Tuple[List[str], Dict[str, str]]:
        """构建标签到花卉ID的映射"""
        all_labels = []
        label_to_flower_id = {}
        
        for flower_id, flower_info in self.flower_db.items():
            labels = flower_info['english_labels']
            all_labels.extend(labels)
            for label in labels:
                label_to_flower_id[label] = flower_id
        
        return all_labels, label_to_flower_id
    
    def predict(self, image_data: bytes, top_k: int = 5) -> List[dict]:
        """预测花卉类别（使用多标签聚合策略）"""
        print(f"[预测] CLIP ONNX 零样本分类（多标签聚合）")
        
        if not self.all_labels:
            print(f"   [错误] 标签列表为空，无法进行识别！")
            return []
        
        # 1. 打开图片
        image = Image.open(io.BytesIO(image_data))
        image = image.convert('RGB')
        
        # 2. 准备输入（使用所有英文标签）
        inputs = self.processor(
            images=image,
            text=self.all_labels,
            return_tensors="pt",
            padding=True
        )
        
        # 3. ONNX 推理
        outputs = self.model(**inputs)
        
        # 4. 获取概率
        probs = outputs.logits_per_image.softmax(dim=1).detach().numpy()[0]
        
        print(f"   [调试] 标签数: {len(self.all_labels)}, 概率数组长度: {len(probs)}")
        
        # 5. 聚合到花卉级别（累加同一花卉的所有标签概率）
        flower_scores = {}
        for label_idx, label in enumerate(self.all_labels):
            flower_id = self.label_to_flower_id[label]
            if flower_id not in flower_scores:
                flower_scores[flower_id] = 0.0
            flower_scores[flower_id] += probs[label_idx]
        
        # 6. 排序获取 Top K 花卉
        sorted_flowers = sorted(
            flower_scores.items(),
            key=lambda x: x[1],
            reverse=True
        )[:top_k]
        
        print(f"   [识别结果] Top {top_k} 花卉:")
        for i, (flower_id, confidence) in enumerate(sorted_flowers):
            flower_info = self.flower_db.get(flower_id)
            if flower_info:
                print(f"      {i+1}. {flower_info['chinese_name']:10s} - {confidence*100:6.2f}% | {flower_info['flowering_period']}")
        
        # 7. 构建结果（包含完整中文信息）
        results = []
        for flower_id, confidence in sorted_flowers:
            flower_info = self.flower_db.get(flower_id)
            
            result = {
                'class_id': int(flower_id),
                'chinese_name': flower_info['chinese_name'] if flower_info else f"花卉{flower_id}",
                'confidence': float(confidence),
                'english_labels': flower_info['english_labels'] if flower_info else []
            }
            
            # 添加花卉详细信息
            if flower_info:
                result.update({
                    'english_name': flower_info['english_labels'][0] if flower_info['english_labels'] else '',
                    'scientific_name': flower_info['scientific_name'],
                    'family': flower_info['family'],
                    'family_en': flower_info['family_en'],
                    'genus': flower_info['genus'],
                    'genus_en': flower_info['genus_en'],
                    'habits': flower_info['habits'],
                    'description': flower_info['description'],
                    'characteristics': flower_info['characteristics'],
                    'flowering_period': flower_info['flowering_period'],
                    'distribution': flower_info['distribution'],
                    'care_tips': flower_info['care_tips']
                })
            
            results.append(result)
        
        return results


# 创建全局预测器实例
predictor = None

def get_predictor() -> ClipOnnxPredictor:
    """获取预测器实例（单例模式）"""
    global predictor
    if predictor is None:
        predictor = ClipOnnxPredictor()
    return predictor


router = APIRouter(prefix="/clip-onnx")


@router.post("/recognize")
async def recognize_flower_clip_onnx(
    image: UploadFile = File(...),
    latitude: Optional[float] = Form(None),
    longitude: Optional[float] = Form(None),
    top_k: int = Form(5),
    db: Session = Depends(get_db)
):
    """
    使用 CLIP ONNX 模型识别花卉（50种花卉数据库 + 多标签聚合）

    Args:
        image: 上传的图片文件
        latitude: 纬度（可选）
        longitude: 经度（可选）
        top_k: 返回 Top K 结果
        db: 数据库会话

    Returns:
        识别结果（包含中文花卉信息）
    """
    if not (1 <= top_k <= 10):
        raise HTTPException(
            status_code=400,
            detail="top_k 必须在 1-10 之间"
        )

    # 读取上传的图片
    image_data = await image.read()
    
    # 获取预测器
    pred = get_predictor()
    
    # 预测
    results = pred.predict(image_data, top_k)
    
    # 保存识别记录到数据库（可选）
    try:
        from datetime import datetime

        if results and results[0]['confidence'] > 0.5:
            # 获取或创建花卉记录
            class_id = results[0]['class_id']
            flower = db.query(Flower).filter(Flower.id == class_id).first()

            if not flower:
                # 如果花卉不存在，从数据库创建
                new_flower = Flower(
                    id=class_id,
                    class_id=class_id,
                    english_name=results[0].get('english_name', f"花卉{class_id}"),
                    chinese_name=results[0].get('chinese_name', f"花卉{class_id}"),
                    scientific_name=results[0].get('scientific_name', ''),
                    family=results[0].get('family', ''),
                    family_en=results[0].get('family_en', ''),
                    genus=results[0].get('genus', ''),
                    genus_en=results[0].get('genus_en', ''),
                    habits=results[0].get('habits', ''),
                    description=results[0].get('description', ''),
                    characteristics=results[0].get('characteristics', ''),
                    flowering_period=results[0].get('flowering_period', ''),
                    distribution=results[0].get('distribution', ''),
                    care_tips=results[0].get('care_tips', ''),
                    status=1,
                    image_url='',
                    created_at=datetime.now()
                )
                db.add(new_flower)
                db.commit()
                
                flower = new_flower

            # 可以在这里保存识别历史
            # from app.models.database import RecognitionHistory
            # history = RecognitionHistory(...)
            # db.add(history)
            # db.commit()

    except Exception as e:
        print(f"[警告] 保存花卉记录失败: {e}")

    # 构建返回格式
    if not results:
        return {
            "success": False,
            "message": "识别失败",
            "data": None
        }

    top_result = results[0]
    top_k_list = results[:top_k]

    return {
        "success": True,
        "data": {
            "flower_id": top_result['class_id'],
            "class_id": top_result['class_id'],
            "confidence": float(top_result['confidence']),
            "top_k": top_k_list,
            "flower_info": {
                "id": top_result['class_id'],
                "class_id": top_result['class_id'],
                "english_name": top_result.get('english_name', ''),
                "chinese_name": top_result.get('chinese_name', ''),
                "scientific_name": top_result.get('scientific_name', ''),
                "family": top_result.get('family', ''),
                "family_en": top_result.get('family_en', ''),
                "genus": top_result.get('genus', ''),
                "genus_en": top_result.get('genus_en', ''),
                "habits": top_result.get('habits', ''),
                "description": top_result.get('description', ''),
                "characteristics": top_result.get('characteristics', ''),
                "flowering_period": top_result.get('flowering_period', ''),
                "distribution": top_result.get('distribution', ''),
                "care_tips": top_result.get('care_tips', ''),
                "image_url": ''
            }
        },
        "message": f'识别成功: {top_result.get("chinese_name", "未知")}'
    }


@router.get("/info")
async def get_clip_onnx_info():
    """
    获取 CLIP ONNX 模型信息
    """
    global predictor
    pred = get_predictor()
    
    flower_count = len(pred.flower_db)
    label_count = len(pred.all_labels)
    
    return {
        "success": True,
        "message": "CLIP ONNX 模型信息",
        "data": {
            "model_name": "CLIP ONNX (openai/clip-vit-base-patch32)",
            "model_type": "零样本分类 + 多标签聚合",
            "total_flowers": flower_count,
            "total_labels": label_count,
            "avg_labels_per_flower": round(label_count / flower_count, 1) if flower_count > 0 else 0,
            "flower_sample": [
                {
                    "chinese_name": info['chinese_name'],
                    "english_labels": info['english_labels']
                }
                for info in list(pred.flower_db.values())[:5]
            ],
            "description": "使用英文 CLIP 模型进行零样本识别，支持50种常见花卉，采用多标签聚合策略提升识别准确度"
        }
    }


@router.get("/flowers")
async def get_flowers_list():
    """
    获取所有50种花卉列表
    """
    global predictor
    pred = get_predictor()
    
    flower_list = [
        {
            "id": int(flower_id),
            "class_id": int(flower_info['class_id']),
            "chinese_name": flower_info['chinese_name'],
            "english_labels": flower_info['english_labels'],
            "scientific_name": flower_info['scientific_name'],
            "flowering_period": flower_info['flowering_period'],
            "habits": flower_info['habits'][:50] + '...' if len(flower_info['habits']) > 50 else flower_info['habits']
        }
        for flower_id, flower_info in sorted(pred.flower_db.items(), key=lambda x: int(x[0]))
    ]
    
    return {
        "success": True,
        "message": "获取成功",
        "data": {
            "total": len(flower_list),
            "list": flower_list
        }
    }
