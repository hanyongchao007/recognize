// utils/network.js
// 网络检测工具

class Network {
  /**
   * 获取网络状态
   */
  getNetworkStatus() {
    return new Promise((resolve, reject) => {
      wx.getNetworkType({
        success: (res) => {
          console.log('网络类型:', res)

          let status = 'unknown'
          if (res.networkType === 'none' || res.networkType === 'notavailable') {
            status = 'offline'
          } else if (res.networkType === 'wifi' || res.networkType === '2g' ||
                     res.networkType === '3g' || res.networkType === '4g' ||
                     res.networkType === '5g') {
            status = 'online'
          }

          resolve({
            status: status,
            networkType: res.networkType,
            isConnected: status === 'online'
          })
        },
        fail: (err) => {
          console.error('获取网络状态失败:', err)
          resolve({
            status: 'unknown',
            networkType: 'unknown',
            isConnected: false,
            error: err
          })
        }
      })
    })
  }

  /**
   * 检查网络连接
   */
  async checkConnection() {
    const status = await this.getNetworkStatus()
    return status.isConnected
  }

  /**
   * 监听网络状态变化
   */
  onStatusChange(callback) {
    wx.onNetworkStatusChange(callback)
  }

  /**
   * 取消网络状态监听
   */
  offStatusChange(callback) {
    wx.offNetworkStatusChange(callback)
  }

  /**
   * 显示网络状态提示
   */
  showToast(status) {
    const messages = {
      online: '网络已连接',
      offline: '网络已断开',
      unknown: '网络状态未知'
    }

    wx.showToast({
      title: messages[status] || messages.unknown,
      icon: 'none',
      duration: 2000
    })
  }
}

module.exports = new Network()
