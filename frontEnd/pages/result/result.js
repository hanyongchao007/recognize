// pages/result/result.js
const apiConfig = require('../../config/api_config.js')
const request = require('../../utils/request.js')
const QQMapWX = require('../../libs/qqmap-wx-jssdk.min.js')

Page({
  data: {
    // 识别结果
    flowerInfo: null,
    recognitionMethod: '',
    isOffline: false,
    confidence: 0,
    confidenceFormatted: '0.00%',
    confidencePercent: 0,

    // 位置信息
    locationAddress: '',

    // 状态
    loading: true,
    showDetails: false,
    showPopup: false,  // 显示弹窗
    alreadySaved: false,  // 是否已保存
  },

  onLoad(options) {
    console.log('结果页加载', options)

    // 初始化QQ地图SDK实例
    this.qqmapsdk = new QQMapWX({
      key: apiConfig.map.key
    })

    // 获取传递的数据
    if (options.data) {
      try {
        const resultData = JSON.parse(decodeURIComponent(options.data))
        console.log('识别结果:', resultData)

        const confidenceValue = resultData.data?.confidence || resultData.confidence || 0

        // 解析位置信息
        const location = resultData.location || resultData.data?.location
        if (location && location.latitude && location.longitude) {
          // 使用QQ地图SDK进行逆地址解析
          this.reverseGeocode(location.latitude, location.longitude)
        }

        // 构建flowerInfo，确保包含imagePath
        const flowerInfo = resultData.data || resultData
        if (resultData.imagePath && !flowerInfo.imagePath) {
          flowerInfo.imagePath = resultData.imagePath
        }

        console.log('flowerInfo结构:', flowerInfo)
        console.log('imagePath:', flowerInfo.imagePath)
        console.log('flower_info.image_url:', flowerInfo.flower_info?.image_url)

        this.setData({
          flowerInfo: flowerInfo,
          recognitionMethod: resultData.method || 'unknown',
          isOffline: resultData.isOffline || false,
          alreadySaved: resultData.alreadySaved || false,  // 是否已保存
          showPopup: true,  // 自动显示弹窗
          confidence: confidenceValue,
          confidenceFormatted: (confidenceValue * 100).toFixed(2) + '%',
          confidencePercent: confidenceValue * 100,
          loading: false
        })
      } catch (e) {
        console.error('解析数据失败:', e)
        wx.showToast({
          title: '数据解析失败',
          icon: 'none'
        })
        this.setData({ loading: false })
      }
    } else {
      this.setData({ loading: false })
    }
  },

  /**
   * 清除地址缓存
   */
  clearAddressCache() {
    try {
      const storageInfo = wx.getStorageInfoSync()
      const keys = storageInfo.keys

      // 清除所有地址缓存
      keys.forEach(key => {
        if (key.startsWith('address_cache_')) {
          wx.removeStorageSync(key)
        }
      })

      console.log('地址缓存已清除')
    } catch (err) {
      console.error('清除缓存失败:', err)
    }
  },

  /**
   * 重新定位
   */
  relocate() {
    const self = this

    wx.showModal({
      title: '重新定位',
      content: '重新定位将消耗API调用量，是否继续？',
      confirmText: '继续',
      cancelText: '取消',
      success: (modalRes) => {
        if (modalRes.confirm) {
          wx.showLoading({ title: '重新定位中...' })

          wx.getLocation({
            type: 'gcj02',
            altitude: true,
            success: (res) => {
              console.log('重新定位成功:', res)
              const location = {
                latitude: res.latitude,
                longitude: res.longitude,
                altitude: res.altitude,
                accuracy: res.accuracy,
                speed: res.speed
              }

              // 更新位置信息
              if (this.data.flowerInfo) {
                this.data.flowerInfo.location = location
              }

              // 进行逆地址解析
              this.reverseGeocode(res.latitude, res.longitude)

              wx.hideLoading()
            },
            fail: (err) => {
              console.error('重新定位失败:', err)
              wx.hideLoading()
              wx.showToast({
                title: '定位失败',
                icon: 'none'
              })
            }
          })
        }
      }
    })
  },

  /**
   * 逆地址解析：将经纬度转换为详细地址
   */
  reverseGeocode(latitude, longitude) {
    const self = this

    // 检查缓存，避免重复调用
    const cacheKey = `${latitude.toFixed(6)},${longitude.toFixed(6)}`
    const cachedAddress = wx.getStorageSync('address_cache_' + cacheKey)
    const cachedTime = wx.getStorageSync('address_cache_time_' + cacheKey)

    // 缓存有效期30分钟
    if (cachedAddress && cachedTime && (Date.now() - cachedTime) < 30 * 60 * 1000) {
      console.log('使用缓存的地址:', cachedAddress)
      this.setData({ locationAddress: cachedAddress })
      return
    }

    this.qqmapsdk.reverseGeocoder({
      location: {
        latitude: latitude,
        longitude: longitude
      },
      success: function(res) {
        console.log('逆地址解析成功:', res)
        if (res.status === 0 && res.result) {
          // 获取详细地址信息
          const address = res.result.address
          const addressComponent = res.result.address_component

          // 格式化地址显示（更简洁的方式）
          let locationText = address

          // 缓存地址信息
          wx.setStorageSync('address_cache_' + cacheKey, locationText)
          wx.setStorageSync('address_cache_time_' + cacheKey, Date.now())

          self.setData({
            locationAddress: locationText
          })
        } else {
          console.warn('逆地址解析返回异常:', res)
          // 失败时显示经纬度
          self.setData({
            locationAddress: `位置: ${latitude.toFixed(4)}, ${longitude.toFixed(4)}`
          })
        }
      },
      fail: function(error) {
        console.error('逆地址解析失败:', error)

        // 检查是否是配额限制错误
        if (error.status === 121) {
          // 显示提示信息
          wx.showToast({
            title: '今日调用量已达上限',
            icon: 'none',
            duration: 3000
          })
        }

        // 失败时显示经纬度
        self.setData({
          locationAddress: `位置: ${latitude.toFixed(4)}, ${longitude.toFixed(4)}`
        })
      }
    })
  },

  /**
   * 切换详细信息展开/收起
   */
  toggleDetails() {
    this.setData({
      showDetails: !this.data.showDetails
    })
  },

  /**
   * 保存到历史记录
   */
  async saveToHistory() {
    console.log('保存到历史记录')

    wx.showLoading({
      title: '保存中...',
      mask: true
    })

    try {
      // 使用临时图片路径
      let imageUrl = this.data.flowerInfo.imagePath || ''

      console.log('📸 原始图片路径:', imageUrl)

      // 如果有临时图片路径，保存到本地缓存目录
      if (imageUrl && imageUrl.startsWith('http://tmp/') || imageUrl.startsWith('wxfile://tmp/')) {
        try {
          const fs = wx.getFileSystemManager()

          // 创建缓存目录
          const cacheDir = `${wx.env.USER_DATA_PATH}/flower_images`
          try {
            fs.mkdirSync(cacheDir, true)
          } catch (e) {
            // 目录可能已存在，忽略错误
          }

          // 生成唯一的文件名
          const timestamp = Date.now()
          const random = Math.random().toString(36).substring(2, 8)
          const fileName = `flower_${timestamp}_${random}.jpg`
          const cachedPath = `${cacheDir}/${fileName}`

          // 复制临时图片到缓存目录
          fs.copyFileSync(imageUrl, cachedPath)

          console.log('📁 图片已缓存到:', cachedPath)

          // 使用缓存路径
          imageUrl = cachedPath
        } catch (err) {
          console.error('缓存图片失败:', err)
          // 如果缓存失败，使用临时路径
        }
      }

      console.log('📸 最终保存的图片URL:', imageUrl)

      // 调用后端保存接口
      const saveData = {
        flower_id: this.data.flowerInfo.flower_id || this.data.flowerInfo.flower_info.id,
        class_id: this.data.flowerInfo.class_id || this.data.flowerInfo.flower_info.class_id,
        confidence: parseFloat(this.data.confidence.toFixed(4)), // 限制精度为4位小数
        recognition_method: this.data.recognitionMethod,
        image_url: imageUrl,
        latitude: this.data.flowerInfo.location?.latitude || null,
        longitude: this.data.flowerInfo.location?.longitude || null,
        location_detail: this.data.locationAddress,  // 保存逆解析后的地址
        model_version: 'v1.0'
      }

      console.log('💾 保存数据:', saveData)

      await request.post(apiConfig.history.saveEndpoint, saveData)

      wx.hideLoading()
      wx.showToast({
        title: '保存成功',
        icon: 'success'
      })

      // 延迟后返回识别页面
      setTimeout(() => {
        wx.navigateBack({
          delta: 1
        })
      }, 500)
    } catch (err) {
      console.error('保存失败:', err)
      wx.hideLoading()
      wx.showToast({
        title: '保存失败',
        icon: 'none'
      })
    }
  },

  /**
   * 返回首页
   */
  goBack() {
    wx.navigateBack()
  },

  /**
   * 分享识别结果
   */
  onShareAppMessage() {
    const { flowerInfo, confidence, recognitionMethod, isOffline } = this.data

    return {
      title: flowerInfo.flower_info?.chinese_name || flowerInfo.name || '花卉识别',
      path: '/pages/result/result',
      imageUrl: flowerInfo.flower_info?.image_url || '',
      success: (res) => {
        console.log('分享成功', res)
      }
    }
  },

  /**
   * 弹窗关闭事件
   */
  onPopupClose() {
    this.setData({ showPopup: false })
  },

  /**
   * 弹窗保存事件
   */
  onPopupSave(e) {
    console.log('保存成功:', e.detail)
    // 可以在这里添加保存成功后的逻辑
  },

  /**
   * 图片加载成功
   */
  onImageLoad(e) {
    console.log('图片加载成功:', e.detail)
  },

  /**
   * 图片加载失败
   */
  onImageError(e) {
    console.error('图片加载失败:', e.detail)
    console.error('当前图片路径:', this.data.flowerInfo.imagePath || this.data.flowerInfo?.flower_info?.image_url)
  }
})
