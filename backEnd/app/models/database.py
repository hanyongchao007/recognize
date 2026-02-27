# 数据库模型定义
from sqlalchemy import Column, Integer, BigInteger, String, Text, DECIMAL, Boolean, DateTime, Float
from sqlalchemy.ext.declarative import declarative_base
from datetime import datetime

Base = declarative_base()


class Flower(Base):
    """花卉表"""
    __tablename__ = 'flowers'

    id = Column(Integer, primary_key=True, autoincrement=True, comment='花卉ID')
    class_id = Column(Integer, nullable=False, unique=True, comment='模型类别ID')
    english_name = Column(String(100), nullable=False, comment='英文名称')
    chinese_name = Column(String(100), nullable=False, comment='中文名称')
    scientific_name = Column(String(150), nullable=False, comment='学名')
    family = Column(String(50), comment='科名(中文)')
    family_en = Column(String(50), comment='科名(英文)')
    genus = Column(String(50), comment='属名(中文)')
    genus_en = Column(String(50), comment='属名(英文)')
    habits = Column(Text, comment='生长习性')
    description = Column(Text, comment='详细描述')
    characteristics = Column(Text, comment='特征描述')
    flowering_period = Column(String(100), comment='花期')
    distribution = Column(Text, comment='分布地区')
    care_tips = Column(Text, comment='养护建议')
    image_url = Column(String(500), comment='示例图片URL')
    status = Column(Integer, default=1, comment='状态: 0-禁用, 1-启用')
    created_at = Column(DateTime, default=datetime.now, comment='创建时间')
    updated_at = Column(DateTime, default=datetime.now, onupdate=datetime.now, comment='更新时间')

    def to_dict(self):
        return {
            'id': self.id,
            'class_id': self.class_id,
            'english_name': self.english_name,
            'chinese_name': self.chinese_name,
            'scientific_name': self.scientific_name,
            'family': self.family,
            'family_en': self.family_en,
            'genus': self.genus,
            'genus_en': self.genus_en,
            'habits': self.habits,
            'description': self.description,
            'characteristics': self.characteristics,
            'flowering_period': self.flowering_period,
            'distribution': self.distribution,
            'care_tips': self.care_tips,
            'image_url': self.image_url
        }


class RecognitionHistory(Base):
    """识别历史表"""
    __tablename__ = 'recognition_history'

    id = Column(BigInteger, primary_key=True, autoincrement=True, comment='记录ID')
    user_id = Column(BigInteger, nullable=True, comment='用户ID')
    flower_id = Column(Integer, nullable=False, comment='花卉ID')
    class_id = Column(Integer, nullable=False, comment='模型类别ID')
    confidence = Column(DECIMAL(5, 4), nullable=False, comment='置信度(0-1)')
    recognition_method = Column(String(50), nullable=False, comment='识别方法: coze/local')
    is_offline = Column(Boolean, default=False, comment='是否离线识别')
    image_url = Column(String(500), nullable=False, comment='识别图片URL')
    latitude = Column(DECIMAL(10, 7), comment='纬度')
    longitude = Column(DECIMAL(10, 7), comment='经度')
    location_detail = Column(String(200), comment='位置详情')
    model_version = Column(String(50), comment='使用的模型版本')
    top_k_results = Column(Text, comment='Top K预测结果(JSON格式)')
    is_favorite = Column(Boolean, default=False, comment='是否收藏')
    notes = Column(Text, comment='用户备注')
    created_at = Column(DateTime, default=datetime.now, comment='创建时间')
    updated_at = Column(DateTime, default=datetime.now, onupdate=datetime.now, comment='更新时间')

    def to_dict(self):
        return {
            'id': self.id,
            'user_id': self.user_id,
            'flower_id': self.flower_id,
            'class_id': self.class_id,
            'confidence': float(self.confidence) if self.confidence else 0,
            'recognition_method': self.recognition_method,
            'is_offline': self.is_offline,
            'image_url': self.image_url,
            'latitude': float(self.latitude) if self.latitude else None,
            'longitude': float(self.longitude) if self.longitude else None,
            'location_detail': self.location_detail,
            'model_version': self.model_version,
            'is_favorite': self.is_favorite,
            'notes': self.notes,
            'created_at': self.created_at.strftime('%Y-%m-%d %H:%M:%S') if self.created_at else None
        }
