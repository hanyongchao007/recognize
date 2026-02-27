// app.js
App({
  /**
   * 小程序初始化完成时触发，全局只触发一次
   */
  onLaunch(options) {
    console.log('小程序启动', options)
    this.checkVersion()
  },

  /**
   * 小程序启动，或从后台进入前台显示时触发
   */
  onShow(options) {
    console.log('小程序显示', options)
  },

  /**
   * 小程序从前台进入后台时触发
   */
  onHide() {
    console.log('小程序隐藏')
  },

  /**
   * 小程序发生脚本错误或API调用报错时触发
   */
  onError(error) {
    console.error('小程序错误:', error)
  },

  /**
   * 小程序要打开的页面不存在时触发
   */
  onPageNotFound(res) {
    console.error('页面不存在:', res)
    wx.redirectTo({
      url: '/pages/index/index'
    })
  },

  /**
   * 检查小程序版本更新
   */
  checkVersion() {
    if (wx.canIUse('getUpdateManager')) {
      const updateManager = wx.getUpdateManager()

      updateManager.onCheckForUpdate(function(res) {
        console.log('检查更新结果:', res.hasUpdate)
      })

      updateManager.onUpdateReady(function() {
        wx.showModal({
          title: '更新提示',
          content: '新版本已准备好，是否重启应用？',
          success(res) {
            if (res.confirm) {
              updateManager.applyUpdate()
            }
          }
        })
      })

      updateManager.onUpdateFailed(function() {
        console.error('新版本下载失败')
      })
    }
  },

  /**
   * 全局数据
   */
  globalData: {
    userInfo: null,
    location: null
  }
})
