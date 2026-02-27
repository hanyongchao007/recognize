// pages/index/index.js
const apiConfig = require('../../config/api_config.js')
const request = require('../../utils/request.js')

Page({
  data: {
    // 相机状态
    cameraPosition: 'back',
    flash: 'off',
    isAlbumMode: false,
    imagePath: '',
    isRippling: false,

    // 识别状态
    isRecognizing: false,
    isOffline: false,

    // 位置信息
    locationText: '定位中...',
    locationAddress: '',  // 详细地址
    locationFull: '定位中...',  // 完整显示文本（用于调试）
    selectedLocation: null  // 用户手动选择的位置
  },

  onLoad() {
    console.log('识别页加载')
    this.getLocation()
    this.checkNetwork()
  },

  onShow() {
    // 每次显示时重置状态
    this.setData({ isAlbumMode: false, imagePath: '' })
  },

  /**
   * 拍照识别
   */
  takePhoto() {
    // 添加波纹动画
    this.setData({ isRippling: true })
    setTimeout(() => this.setData({ isRippling: false }), 800)

    const ctx = wx.createCameraContext()
    ctx.takePhoto({
      quality: 'high',
      success: (res) => {
        console.log('拍照成功:', res)
        this.setData({ imagePath: res.tempImagePath })
        this.recognizeFlower(res.tempImagePath)
      },
      fail: (err) => {
        console.error('拍照失败:', err)
        wx.showToast({
          title: '拍照失败',
          icon: 'none'
        })
      }
    })
  },

  /**
   * 从相册选择
   */
  chooseFromAlbum() {
    this.setData({ isAlbumMode: true })
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['album'],
      sizeType: ['compressed'],
      success: (res) => {
        console.log('图片选择成功:', res)
        const imagePath = res.tempFiles[0].tempFilePath
        this.setData({ imagePath })
        this.recognizeFlower(imagePath)
      },
      fail: (err) => {
        console.error('图片选择失败:', err)
        this.setData({ isAlbumMode: false })
        wx.showToast({
          title: '图片选择失败',
          icon: 'none'
        })
      }
    })
  },

  /**
   * 切换闪光灯
   */
  toggleFlash() {
    const newFlash = this.data.flash === 'off' ? 'on' : 'off'

    console.log('切换闪光灯:', this.data.flash, '->', newFlash)

    this.setData({ flash: newFlash })

    // 提示用户
    wx.showToast({
      title: newFlash === 'on' ? '闪光灯已打开' : '闪光灯已关闭',
      icon: 'none',
      duration: 1000
    })
  },

  /**
   * 花卉识别
   */
  async recognizeFlower(imagePath) {
    console.log('开始识别:', imagePath)

    // 优先使用用户手动选择的位置，否则自动获取
    let location = this.data.selectedLocation
    if (!location) {
      try {
        location = await this.getLocation()
      } catch (err) {
        console.warn('获取位置失败:', err)
      }
    }

    this.setData({ isRecognizing: true })

    try {
      // 使用统一识别接口，默认使用CLIP模型（准确率更高）
      const result = await this.recognizeLocal(imagePath, location, 'clip')

      this.setData({ isRecognizing: false })

      // 传递结果到结果页
      const resultData = encodeURIComponent(JSON.stringify(result))
      wx.navigateTo({
        url: `/pages/result/result?data=${resultData}`
      })

    } catch (err) {
      console.error('识别失败:', err)
      this.setData({ isRecognizing: false })
      wx.showToast({
        title: err.message || '识别失败，请重试',
        icon: 'none',
        duration: 2000
      })
    }
  },

  /**
   * 花卉识别（CLIP ONNX接口）
   */
  async recognizeLocal(imagePath, location, modelType = 'clip') {
    const response = await request.upload(
      apiConfig.recognition.endpoint,
      imagePath,
      {
        name: 'image',  // 接口参数名是 image
        formData: location ? {
          latitude: location.latitude,
          longitude: location.longitude
        } : {}
      }
    )

    return {
      ...response.data,
      method: 'clip_onnx',
      isOffline: false,
      location: location,
      imagePath: imagePath
    }
  },

  /**
   * 获取位置信息
   */
  getLocation() {
    return new Promise((resolve, reject) => {
      console.log('[位置] 开始获取位置...')

      wx.getLocation({
        type: 'gcj02',
        altitude: true,
        success: (res) => {
          console.log('[位置] 定位成功:', res)

          this.setData({
            locationText: '已定位',
            locationFull: `已定位 ${res.latitude.toFixed(4)}, ${res.longitude.toFixed(4)}`
          })

          resolve({
            latitude: res.latitude,
            longitude: res.longitude,
            altitude: res.altitude,
            accuracy: res.accuracy,
            speed: res.speed
          })

          // 进行地址解析
          this.reverseGeocode(res.latitude, res.longitude)
        },
        fail: (err) => {
          console.error('[位置] 定位失败:', err)
          console.error('[位置] 错误码:', err.errMsg)

          this.setData({
            locationText: '未定位',
            locationFull: '定位失败'
          })

          // 尝试再次请求授权
          this.requestLocationPermission(resolve)
        }
      })
    })
  },

  /**
   * 请求定位权限
   */
  requestLocationPermission(resolve) {
    wx.authorize({
      scope: 'scope.userLocation',
      success: () => {
        console.log('[位置] 授权成功，重新定位')
        // 授权成功后重新定位
        wx.getLocation({
          type: 'gcj02',
          altitude: true,
          success: (res) => {
            console.log('[位置] 授权后定位成功:', res)
            this.setData({ locationText: '已定位' })
            resolve({
              latitude: res.latitude,
              longitude: res.longitude,
              altitude: res.altitude,
              accuracy: res.accuracy,
              speed: res.speed
            })
            this.reverseGeocode(res.latitude, res.longitude)
          },
          fail: (err) => {
            console.error('[位置] 授权后定位失败:', err)
            this.setData({ locationText: '定位失败' })
            resolve(null)
          }
        })
      },
      fail: (err) => {
        console.error('[位置] 授权失败:', err)
        wx.showModal({
          title: '提示',
          content: '需要获取您的位置信息来标记花卉识别地点，请在设置中开启定位权限',
          showCancel: false
        })
        this.setData({ locationText: '无权限' })
        resolve(null)
      }
    })
  },

  /**
   * 逆地址解析
   */
  reverseGeocode(latitude, longitude) {
    const self = this

    console.log('[地址解析] 开始解析地址，经纬度:', latitude, longitude)

    // 检查缓存
    const cacheKey = `${latitude.toFixed(6)},${longitude.toFixed(6)}`
    const cachedAddress = wx.getStorageSync('address_cache_' + cacheKey)
    const cachedTime = wx.getStorageSync('address_cache_time_' + cacheKey)

    // 缓存有效期30分钟
    if (cachedAddress && cachedTime && (Date.now() - cachedTime) < 30 * 60 * 1000) {
      console.log('[地址解析] 使用缓存的地址:', cachedAddress)
      this.setData({
        locationAddress: cachedAddress
      }, () => {
        console.log('[地址解析] 缓存地址已设置到UI')
      })
      return
    }

    console.log('[地址解析] 缓存未命中，请求QQ地图API')

    // 加载QQ地图SDK
    const QQMapWX = require('../../libs/qqmap-wx-jssdk.min.js')
    this.qqmapsdk = new QQMapWX({
      key: apiConfig.map.key
    })

    this.qqmapsdk.reverseGeocoder({
      location: {
        latitude: latitude,
        longitude: longitude
      },
      success: function(res) {
        console.log('[地址解析] QQ地图API响应:', res)
        if (res.status === 0 && res.result) {
          const address = res.result.address
          console.log('[地址解析] 解析成功，地址:', address)

          // 缓存地址
          wx.setStorageSync('address_cache_' + cacheKey, address)
          wx.setStorageSync('address_cache_time_' + cacheKey, Date.now())

          self.setData({
            locationAddress: address
          }, () => {
            console.log('[地址解析] 地址已设置到UI，locationAddress =', address)
            console.log('[地址解析] 当前data:', self.data)
          })
        } else {
          console.error('[地址解析] API返回状态异常:', res)
        }
      },
      fail: function(error) {
        console.error('[地址解析] API调用失败:', error)
        // 显示经纬度
        const coordText = `位置: ${latitude.toFixed(4)}, ${longitude.toFixed(4)}`
        self.setData({
          locationAddress: coordText
        }, () => {
          console.log('[地址解析] 经纬度已设置到UI:', coordText)
        })
      }
    })
  },

  /**
   * 检查网络状态
   */
  checkNetwork() {
    wx.getNetworkType({
      success: (res) => {
        this.setData({ isOffline: res.networkType === 'none' })
      }
    })
  },

  /**
   * 相机停止事件
   */
  onCameraStop() {
    console.log('相机停止')
  },

  /**
   * 选择位置
   */
  chooseLocation() {
    const self = this
    console.log('[位置选择] 用户点击选择位置')

    wx.chooseLocation({
      success: (res) => {
        console.log('[位置选择] 位置选择成功:', res)

        const location = {
          latitude: res.latitude,
          longitude: res.longitude,
          altitude: 0,
          accuracy: 0,
          speed: 0,
          name: res.name,
          address: res.address
        }

        // 保存用户选择的位置
        self.setData({
          selectedLocation: location,
          locationText: '已定位',
          locationAddress: res.address || res.name
        })

        wx.showToast({
          title: '位置已更新',
          icon: 'success',
          duration: 1500
        })
      },
      fail: (err) => {
        console.error('[位置选择] 位置选择失败:', err)

        if (err.errMsg.indexOf('auth deny') !== -1) {
          wx.showModal({
            title: '提示',
            content: '需要获取您的位置信息，请在设置中开启位置权限',
            showCancel: false
          })
        }
      }
    })
  }
})
