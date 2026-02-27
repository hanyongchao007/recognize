#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
花卉信息API接口 - 使用50种花卉数据库
"""

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from typing import Optional, List
from pathlib import Path

router = APIRouter()

# 加载花卉数据库（50种）
FLOWER_DB_FILE = Path(__file__).parent.parent / "recognition" / "flower_database_50.py"

def load_flower_database():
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

# 全局花卉数据库
flower_db = load_flower_database()


class FlowerResponse(BaseModel):
    """花卉响应"""
    id: int
    class_id: int
    english_name: str
    chinese_name: str
    scientific_name: str
    family: Optional[str] = None
    family_en: Optional[str] = None
    genus: Optional[str] = None
    genus_en: Optional[str] = None
    habits: Optional[str] = None
    description: Optional[str] = None
    characteristics: Optional[str] = None
    flowering_period: Optional[str] = None
    distribution: Optional[str] = None
    care_tips: Optional[str] = None
    image_url: Optional[str] = None
    english_labels: Optional[List[str]] = []


def flower_to_dict(flower_id: str, flower_info: dict) -> dict:
    """将花卉信息转换为字典"""
    return {
        "id": int(flower_id),
        "class_id": flower_info.get('class_id', int(flower_id)),
        "english_name": flower_info.get('english_name', ''),
        "chinese_name": flower_info.get('chinese_name', ''),
        "scientific_name": flower_info.get('scientific_name', ''),
        "family": flower_info.get('family', ''),
        "family_en": flower_info.get('family_en', ''),
        "genus": flower_info.get('genus', ''),
        "genus_en": flower_info.get('genus_en', ''),
        "habits": flower_info.get('habits', ''),
        "description": flower_info.get('description', ''),
        "characteristics": flower_info.get('characteristics', ''),
        "flowering_period": flower_info.get('flowering_period', ''),
        "distribution": flower_info.get('distribution', ''),
        "care_tips": flower_info.get('care_tips', ''),
        "image_url": '',
        "english_labels": flower_info.get('english_labels', [])
    }


@router.get("/flowers/{flower_id}")
async def get_flower_detail(flower_id: int):
    """
    获取花卉详细信息

    Args:
        flower_id: 花卉ID (1-50)

    Returns:
        花卉详细信息
    """
    try:
        # 从字典中查询花卉
        flower_info = flower_db.get(str(flower_id))

        if not flower_info:
            raise HTTPException(
                status_code=404,
                detail=f"花卉 {flower_id} 不存在"
            )

        return {
            "success": True,
            "message": "获取成功",
            "data": flower_to_dict(str(flower_id), flower_info)
        }

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"获取失败: {str(e)}"
        )


@router.get("/flowers")
async def get_flowers_list(
    page: int = 1,
    page_size: int = 21,
    keyword: Optional[str] = None
):
    """
    获取花卉列表

    Args:
        page: 页码
        page_size: 每页数量
        keyword: 搜索关键词（中文或英文名）

    Returns:
        花卉列表
    """
    try:
        # 获取所有花卉
        all_flowers = []
        for flower_id, flower_info in flower_db.items():
            all_flowers.append(flower_to_dict(flower_id, flower_info))

        # 按class_id排序
        all_flowers.sort(key=lambda x: x['class_id'])

        # 添加搜索条件
        if keyword:
            keyword_lower = keyword.lower()
            filtered_flowers = [
                f for f in all_flowers
                if (keyword_lower in f['chinese_name'].lower() or
                    keyword_lower in f['english_name'].lower() or
                    keyword_lower in f['scientific_name'].lower() or
                    any(keyword_lower in label.lower() for label in f.get('english_labels', [])))
            ]
            all_flowers = filtered_flowers

        # 分页
        total = len(all_flowers)
        offset = (page - 1) * page_size
        flowers = all_flowers[offset:offset + page_size]

        return {
            "success": True,
            "message": "获取成功",
            "data": {
                "list": flowers,
                "total": total,
                "page": page,
                "page_size": page_size,
                "total_pages": (total + page_size - 1) // page_size
            }
        }

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"获取失败: {str(e)}"
        )


@router.get("/flowers/search")
async def search_flowers(q: str):
    """
    搜索花卉

    Args:
        q: 搜索关键词

    Returns:
        搜索结果
    """
    try:
        # 搜索所有花卉
        search_results = []
        q_lower = q.lower()

        for flower_id, flower_info in flower_db.items():
            # 检查是否匹配
            if (q_lower in flower_info['chinese_name'].lower() or
                q_lower in flower_info['english_name'].lower() or
                q_lower in flower_info['scientific_name'].lower() or
                any(q_lower in label.lower() for label in flower_info.get('english_labels', []))):
                search_results.append(flower_to_dict(flower_id, flower_info))

        # 限制返回数量
        results = search_results[:10]

        return {
            "success": True,
            "message": "搜索成功",
            "data": {
                "results": results,
                "count": len(results)
            }
        }

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"搜索失败: {str(e)}"
        )


@router.get("/flowers/info")
async def get_flowers_info():
    """
    获取花卉数据库信息
    """
    try:
        # 统计每种花卉的标签数
        flower_stats = []
        for flower_id, flower_info in flower_db.items():
            flower_stats.append({
                "id": int(flower_id),
                "chinese_name": flower_info['chinese_name'],
                "english_labels": flower_info['english_labels'],
                "label_count": len(flower_info['english_labels'])
            })

        return {
            "success": True,
            "message": "获取成功",
            "data": {
                "total_flowers": len(flower_db),
                "total_labels": sum(len(f['english_labels']) for f in flower_db.values()),
                "flowers": flower_stats
            }
        }

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"获取失败: {str(e)}"
        )
