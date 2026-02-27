// utils/request.js
// 网络请求封装

const apiConfig = require('../config/api_config.js')

class Request {
  /**
   * GET请求
   */
  get(url, options = {}) {
    return this._request('GET', url, null, options)
  }

  /**
   * POST请求
   */
  post(url, data, options = {}) {
    return this._request('POST', url, data, options)
  }

  /**
   * PUT请求
   */
  put(url, data, options = {}) {
    return this._request('PUT', url, data, options)
  }

  /**
   * DELETE请求
   */
  delete(url, options = {}) {
    return this._request('DELETE', url, null, options)
  }

  /**
   * 上传文件
   */
  upload(url, filePath, options = {}) {
    const fullUrl = `${apiConfig.server.baseURL}${url}`

    console.log(`上传: ${fullUrl}`)

    return new Promise((resolve, reject) => {
      wx.uploadFile({
        url: fullUrl,
        filePath: filePath,
        name: options.name || 'image',
        formData: options.formData,
        header: options.header || {},
        timeout: options.timeout || apiConfig.server.timeout,
        success: (res) => {
          console.log('上传响应:', res)

          if (res.statusCode === 200) {
            try {
              const data = JSON.parse(res.data)
              resolve(data)
            } catch (e) {
              resolve(res.data)
            }
          } else {
            reject({
              message: '上传失败',
              statusCode: res.statusCode,
              response: res.data
            })
          }
        },
        fail: (err) => {
          console.error('上传失败:', err)
          reject({
            message: err.errMsg || '文件上传失败',
            statusCode: err.statusCode || 0
          })
        }
      })
    })
  }

  /**
   * 通用请求方法
   */
  _request(method, url, data, options = {}) {
    const fullUrl = `${apiConfig.server.baseURL}${url}`

    console.log(`请求: ${method} ${fullUrl}`)

    return new Promise((resolve, reject) => {
      wx.request({
        url: fullUrl,
        method: method,
        data: data,
        header: {
          'content-type': 'application/json',
          ...options.header
        },
        timeout: options.timeout || apiConfig.server.timeout,
        success: (res) => {
          console.log('响应:', res)

          if (res.statusCode === 200) {
            resolve(res.data)
          } else {
            reject({
              message: '请求失败',
              statusCode: res.statusCode,
              response: res.data
            })
          }
        },
        fail: (err) => {
          console.error('请求失败:', err)
          reject({
            message: err.errMsg || '网络请求失败',
            statusCode: err.statusCode || 0
          })
        }
      })
    })
  }
}

module.exports = new Request()
