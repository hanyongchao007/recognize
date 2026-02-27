#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
历史记录API接口
"""

from fastapi import APIRouter, Depends, Form, HTTPException
from pydantic import BaseModel, ConfigDict
from typing import Optional, List
from datetime import datetime, timedelta

from app.core.config import load_config
from app.core.database import get_db
from app.models.database import RecognitionHistory, Flower
from sqlalchemy.orm import Session

# 加载花卉数据库（50种）
from pathlib import Path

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


def get_flower_info(flower_id: int):
    """从50种花卉数据库获取花卉信息"""
    flower_info = flower_db.get(str(flower_id))
    if not flower_info:
        return None
    
    return {
        "id": int(flower_id),
        "class_id": flower_info.get('class_id', flower_id),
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

router = APIRouter()
config = load_config()


class SaveHistoryRequest(BaseModel):
    """保存历史记录请求"""
    flower_id: int
    class_id: int
    confidence: float
    recognition_method: str
    image_url: str
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    model_version: Optional[str] = "v1.0"
    user_id: Optional[int] = None
    location_detail: Optional[str] = None

    model_config = ConfigDict(protected_namespaces=())


@router.post("/history/save")
async def save_recognition_history(
    request_data: SaveHistoryRequest,
    db: Session = Depends(get_db)
):
    """
    保存识别历史记录（JSON格式）

    Args:
        request_data: JSON格式的请求体
        db: 数据库会话

    Returns:
        保存结果
    """
    print(f"📥 收到保存请求: {request_data}")

    try:
        # 创建历史记录
        history = RecognitionHistory(
            user_id=request_data.user_id,
            flower_id=request_data.flower_id,
            class_id=request_data.class_id,
            confidence=request_data.confidence,
            recognition_method=request_data.recognition_method,
            is_offline=False,  # 本地模型但仍然联网
            image_url=request_data.image_url,
            latitude=request_data.latitude,
            longitude=request_data.longitude,
            location_detail=request_data.location_detail,
            model_version=request_data.model_version
        )

        print(f"💾 准备保存到数据库: {history}")

        # 保存到数据库
        db.add(history)
        db.commit()
        db.refresh(history)

        print(f"✅ 保存成功，ID: {history.id}")

        return {
            "success": True,
            "message": "保存成功",
            "data": {
                "id": history.id,
                "created_at": history.created_at.strftime('%Y-%m-%d %H:%M:%S')
            }
        }

    except Exception as e:
        print(f"❌ 保存失败: {str(e)}")
        import traceback
        traceback.print_exc()
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail=f"保存失败: {str(e)}"
        )


@router.get("/history/list")
async def get_history_list(
    user_id: Optional[int] = None,
    page: int = 1,
    page_size: int = 20,
    flower_id: Optional[int] = None,
    db: Session = Depends(get_db)
):
    """
    获取历史记录列表

    Args:
        user_id: 用户ID（可选，用于筛选）
        page: 页码（从1开始）
        page_size: 每页数量
        flower_id: 花卉ID（可选，用于筛选）
        db: 数据库会话

    Returns:
        历史记录列表
    """
    try:
        # 构建查询
        query = db.query(RecognitionHistory)

        # 添加筛选条件
        if user_id:
            query = query.filter(RecognitionHistory.user_id == user_id)
        if flower_id:
            query = query.filter(RecognitionHistory.flower_id == flower_id)

        # 按创建时间降序排序
        query = query.order_by(RecognitionHistory.created_at.desc())

        # 分页
        total = query.count()
        offset = (page - 1) * page_size
        records = query.offset(offset).limit(page_size).all()

        # 转换为字典列表
        history_list = [record.to_dict() for record in records]

        # 为每条记录添加花卉信息（从50种花卉数据库读取）
        for record in history_list:
            flower_info = get_flower_info(record['flower_id'])
            if flower_info:
                record['flower_info'] = flower_info
            else:
                # 如果数据库中没有，使用SQL数据库的备用方案
                flower = db.query(Flower).filter(Flower.id == record['flower_id']).first()
                if flower:
                    record['flower_info'] = flower.to_dict()

        # 返回结果
        return {
            "success": True,
            "message": "获取成功",
            "data": {
                "list": history_list,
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


@router.get("/history/locations")
async def get_history_locations(
    db: Session = Depends(get_db)
):
    """
    获取识别历史的位置信息（用于地图展示）

    Args:
        db: 数据库会话

    Returns:
        位置信息列表
    """
    try:
        # 查询有位置信息的历史记录
        query = db.query(RecognitionHistory).filter(
            RecognitionHistory.latitude.isnot(None),
            RecognitionHistory.longitude.isnot(None)
        )

        # 按创建时间降序，限制最近100条
        records = query.order_by(RecognitionHistory.created_at.desc()).limit(100).all()

        # 构建位置列表
        locations = []
        for record in records:
            # 从50种花卉数据库获取花卉信息
            flower_info = get_flower_info(record.flower_id)
            if flower_info:
                locations.append({
                    "id": record.id,
                    "flower_id": record.flower_id,
                    "flower_name": flower_info['chinese_name'],
                    "english_name": flower_info['english_name'],
                    "family": flower_info['family'],
                    "genus": flower_info['genus'],
                    "image_url": record.image_url,
                    "latitude": float(record.latitude) if record.latitude else None,
                    "longitude": float(record.longitude) if record.longitude else None,
                    "location_detail": record.location_detail,
                    "confidence": float(record.confidence) if record.confidence else 0,
                    "recognition_method": record.recognition_method,
                    "created_at": record.created_at.strftime('%Y-%m-%d %H:%M:%S')
                })
            else:
                # 备用方案：从SQL数据库查询
                flower = db.query(Flower).filter(Flower.id == record.flower_id).first()
                if flower:
                    locations.append({
                        "id": record.id,
                        "flower_id": record.flower_id,
                        "flower_name": flower.chinese_name,
                        "english_name": flower.english_name,
                        "family": flower.family,
                        "genus": flower.genus,
                        "image_url": record.image_url,
                        "latitude": float(record.latitude) if record.latitude else None,
                        "longitude": float(record.longitude) if record.longitude else None,
                        "location_detail": record.location_detail,
                        "confidence": float(record.confidence) if record.confidence else 0,
                        "recognition_method": record.recognition_method,
                        "created_at": record.created_at.strftime('%Y-%m-%d %H:%M:%S')
                    })

        return {
            "success": True,
            "message": "获取成功",
            "data": {
                "locations": locations,
                "total": len(locations)
            }
        }

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"获取失败: {str(e)}"
        )


@router.delete("/history/{history_id}")
async def delete_history(
    history_id: int,
    db: Session = Depends(get_db)
):
    """
    删除单条历史记录

    Args:
        history_id: 历史记录ID
        db: 数据库会话

    Returns:
        删除结果
    """
    try:
        # 查询记录
        history = db.query(RecognitionHistory).filter(RecognitionHistory.id == history_id).first()

        if not history:
            raise HTTPException(
                status_code=404,
                detail=f"记录 {history_id} 不存在"
            )

        # 删除记录
        db.delete(history)
        db.commit()

        return {
            "success": True,
            "message": "删除成功"
        }

    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail=f"删除失败: {str(e)}"
        )
