// API配置
const apiConfig = {
  // 服务器配置
  server: {
    baseURL: 'http://localhost:8000/api/v1',  // 后端API地址
    timeout: 15000,                          // 请求超时（毫秒）
  },

  // 识别配置 - 使用CLIP ONNX模型
  recognition: {
    endpoint: '/clip-onnx/recognize',             // CLIP ONNX识别接口（100种花卉）
    timeout: 15000,                          // 识别超时（毫秒）
  },

  // 历史记录配置
  history: {
    listEndpoint: '/history/list',              // 历史记录列表
    saveEndpoint: '/history/save',             // 保存历史记录
    locationsEndpoint: '/history/locations',     // 获取位置信息
    pageSize: 10,                           // 每页数量
  },

  // 地图配置
  map: {
    endpoint: '/history/locations',
    key: 'IATBZ-U52CL-6DCP2-EZO65-LJUD3-THFAZ',  // 腾讯地图API Key
  }
}

module.exports = apiConfig
