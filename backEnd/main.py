#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
花卉识别后端服务
统一使用本地大模型识别
"""

import uvicorn
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
import yaml
import json

# 导入配置
from app.core.config import load_config

# 导入路由
from app.api import history, flowers, recognize

# 自定义JSON响应类，确保UTF-8编码
class UTF8JSONResponse(JSONResponse):
    def render(self, content) -> bytes:
        return json.dumps(
            content,
            ensure_ascii=False,  # 关键：不转义非ASCII字符
            indent=None,
            allow_nan=True,
            separators=(",", ":")
        ).encode('utf-8')

# 加载配置
config = load_config()

# 调试：打印配置结构
print(f"📋 配置加载完成")
print(f"   server keys: {list(config['server'].keys())}")

# 创建FastAPI应用
try:
    app = FastAPI(
        title=config['server'].get('api', {}).get('title', 'Flower Recognition API'),
        description=config['server'].get('api', {}).get('description', '花卉识别API'),
        version=config['server'].get('api', {}).get('version', '1.0.0'),
        debug=config['server'].get('debug', True),
        default_response_class=UTF8JSONResponse
    )
    print(f"✅ FastAPI应用创建成功")
except Exception as e:
    print(f"❌ FastAPI应用创建失败: {e}")
    raise

# 配置CORS
cors_config = config['server'].get('cors', {})
if cors_config.get('enabled', True):
    app.add_middleware(
        CORSMiddleware,
        allow_origins=cors_config.get('allow_origins', ["*"]),
        allow_credentials=cors_config.get('allow_credentials', True),
        allow_methods=cors_config.get('allow_methods', ["*"]),
        allow_headers=cors_config.get('allow_headers', ["*"]),
    )

# 注册路由
api_prefix = config['server'].get('api', {}).get('prefix', '/api/v1')

app.include_router(
    recognize.router,
    prefix=api_prefix,
    tags=["CLIP ONNX 识别"]
)

app.include_router(
    history.router,
    prefix=api_prefix,
    tags=["历史记录"]
)

app.include_router(
    flowers.router,
    prefix=api_prefix,
    tags=["花卉信息"]
)


@app.on_event("startup")
async def startup_event():
    """应用启动事件"""
    print("=" * 60)
    print("🌸 花卉识别系统启动中...")
    print("=" * 60)
    print(f"✅ 服务启动成功: http://{config['server'].get('host', '0.0.0.0')}:{config['server'].get('port', 8000)}")
    print("=" * 60)


@app.get("/")
async def root():
    """根路径"""
    return {
        "message": "花卉识别系统API - 本地大模型版本",
        "version": config['server'].get('api', {}).get('version', '1.0.0'),
        "endpoints": {
            "history_save": "/api/v1/history/save",
            "history_list": "/api/v1/history/list",
            "history_locations": "/api/v1/history/locations",
            "flower_detail": "/api/v1/flowers/{id}",
            "health": "/api/v1/health",
            "clip_onnx": "/api/v1/clip-onnx"
        }
    }


@app.get("/api/v1/health")
async def health_check():
    """健康检查"""
    return {
        "status": "healthy",
        "service": "flower-recognition-api",
        "version": config['server'].get('api', {}).get('version', '1.0.0'),
        "model": "ResNet50 Local",
        "database": "connected"
    }


if __name__ == "__main__":
    uvicorn.run(
        "main:app",
        host=config['server'].get('host', '0.0.0.0'),
        port=config['server'].get('port', 8000),
        reload=config['server'].get('debug', True)
    )
