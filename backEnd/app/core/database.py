#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
数据库连接和会话管理（同步版本）
"""

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, Session
from app.models.database import Base
import yaml
from pathlib import Path
from urllib.parse import quote_plus

# 项目根目录
BASE_DIR = Path(__file__).parent.parent.parent
CONFIG_DIR = BASE_DIR / "config"


def load_yaml_file(filename):
    """加载单个YAML配置文件"""
    config_path = CONFIG_DIR / filename

    if not config_path.exists():
        print(f"⚠️  配置文件不存在: {config_path}")
        return {}

    with open(config_path, 'r', encoding='utf-8') as f:
        return yaml.safe_load(f)


# 加载数据库配置
db_config_loaded = load_yaml_file('database_config.yaml')
if not db_config_loaded or 'database' not in db_config_loaded:
    print("❌ 无法加载数据库配置，请检查配置文件")
    raise ValueError("数据库配置文件加载失败")

# 直接从配置获取数据库信息
db_config = db_config_loaded['database']['mysql']
host = db_config['host']
port = db_config['port']
user = db_config['user']
password = db_config['password']
database = db_config['database']
charset = db_config.get('charset', 'utf8mb4')

# URL编码密码和用户名（处理特殊字符如@）
password_encoded = quote_plus(password)

# 数据库连接URL（同步）
DATABASE_URL = f"mysql+pymysql://{user}:{password_encoded}@{host}:{port}/{database}?charset={charset}"

# 创建引擎
engine = create_engine(
    DATABASE_URL,
    pool_pre_ping=True,
    pool_recycle=3600,
    echo=False
)

# 创建会话工厂
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

# 依赖项
def get_db() -> Session:
    """获取数据库会话"""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db():
    """初始化数据库（创建所有表）"""
    try:
        Base.metadata.create_all(bind=engine)
        print("✅ 数据库表创建成功")
        return True
    except Exception as e:
        print(f"❌ 数据库表创建失败: {e}")
        return False


# 测试连接
def test_connection():
    """测试数据库连接"""
    try:
        conn = engine.connect()
        conn.close()
        print("✅ 数据库连接成功")
        return True
    except Exception as e:
        print(f"❌ 数据库连接失败: {e}")
        return False
