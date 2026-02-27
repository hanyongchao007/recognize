// components/result-popup/result-popup.js
const QQMapWX = require('../../libs/qqmap-wx-jssdk.min.js')
const apiConfig = require('../../config/api_config.js')

Component({
  properties: {
    visible: {
      type: Boolean,
      value: false
    },
    flowerInfo: {
      type: Object,
      value: null
    },
    alreadySaved: {
      type: Boolean,
      value: false
    }
  },

  data: {
    animationData: {},
    showDetails: false,
    saved: false,
    confidencePercent: 0,
    locationText: ''
  },

  observers: {
    'visible': function(visible) {
      if (visible) {
        this.showPopup()
      } else {
        this.hidePopup()
      }
    },
    'flowerInfo, alreadySaved': function(flowerInfo, alreadySaved) {
      if (flowerInfo && flowerInfo.confidence) {
        this.setData({
          confidencePercent: Math.round(flowerInfo.confidence * 100),
          showDetails: false,
          saved: alreadySaved || false  // 如果已标记为已保存，则设置saved状态
        })
        this.getLocationText()
      }
    }
  },

  methods: {
    /**
     * 显示弹窗
     */
    showPopup() {
      const animation = wx.createAnimation({
        duration: 300,
        timingFunction: 'ease-out'
      })
      animation.translateY(0).step()
      this.setData({ animationData: animation.export() })
    },

    /**
     * 隐藏弹窗
     */
    hidePopup() {
      const animation = wx.createAnimation({
        duration: 250,
        timingFunction: 'ease-in'
      })
      animation.translateY('100%').step()
      this.setData({ animationData: animation.export() })

      setTimeout(() => {
        this.triggerEvent('close')
      }, 250)
    },

    /**
     * 关闭弹窗
     */
    handleClose() {
      this.hidePopup()
    },

    /**
     * 保存到历史
     */
    async handleSave() {
      if (this.data.saved) return

      try {
        wx.showLoading({ title: '保存中...', mask: true })

        // 保存到后端
        await this.saveToBackend()

        this.setData({ saved: true })

        wx.hideLoading()
        wx.showToast({
          title: '已收入图鉴',
          icon: 'success',
          duration: 1500
        })

        // 触发保存成功事件
        this.triggerEvent('save', { flowerInfo: this.data.flowerInfo })

        setTimeout(() => {
          this.hidePopup()
        }, 1500)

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
     * 保存到后端
     */
    saveToBackend() {
      return new Promise((resolve, reject) => {
        // 获取花卉信息的image_url，优先使用数据库中的图片URL
        let imageUrl = this.data.flowerInfo.flower_info?.image_url || ''

        // 如果没有有效的URL，使用占位符
        if (!imageUrl || imageUrl.startsWith('wxfile://') || imageUrl.startsWith('http://tmp/')) {
          imageUrl = 'https://via.placeholder.com/400x300?text=Flower+Image'
        }

        const confidence = this.data.confidencePercent / 100
        const saveData = {
          flower_id: this.data.flowerInfo.flower_info.id,
          class_id: this.data.flowerInfo.class_id || this.data.flowerInfo.flower_info.class_id,
          confidence: parseFloat(confidence.toFixed(4)), // 限制精度为4位小数
          recognition_method: this.data.flowerInfo.recognition_method || 'local_model',
          image_url: imageUrl,
          latitude: this.data.flowerInfo.location?.latitude || null,
          longitude: this.data.flowerInfo.location?.longitude || null,
          location_detail: this.data.locationText,  // 保存逆解析后的地址
          model_version: 'v1.0'
        }

        console.log('保存数据:', saveData)

        wx.request({
          url: `${apiConfig.server.baseURL}${apiConfig.history.saveEndpoint}`,
          method: 'POST',
          data: saveData,
          header: {
            'content-type': 'application/json'
          },
          success: (res) => {
            console.log('保存响应:', res)
            if (res.statusCode === 200) {
              resolve(res.data)
            } else {
              reject(new Error('保存失败'))
            }
          },
          fail: (err) => {
            console.error('保存请求失败:', err)
            reject(err)
          }
        })
      })
    },

    /**
     * 切换详情展开/收起
     */
    toggleDetails() {
      this.setData({
        showDetails: !this.data.showDetails
      })
    },

    /**
     * 获取位置文本
     */
    getLocationText() {
      const location = this.data.flowerInfo?.location
      if (!location || !location.latitude) {
        this.setData({ locationText: '未记录位置' })
        return
      }

      // 使用QQ地图SDK逆地址解析
      const qqmapsdk = new QQMapWX({
        key: apiConfig.map.key
      })

      qqmapsdk.reverseGeocoder({
        location: {
          latitude: location.latitude,
          longitude: location.longitude
        },
        success: (res) => {
          const address = res.result.address
          this.setData({ locationText: address })
        },
        fail: (err) => {
          console.error('地址解析失败:', err)
          this.setData({ locationText: `${location.latitude.toFixed(4)}, ${location.longitude.toFixed(4)}` })
        }
      })
    },

    /**
     * 加载更多（预留）
     */
    loadMore() {
      console.log('加载更多')
    },

    /**
     * 阻止冒泡
     */
    stopPropagation() {
      // 空方法，阻止事件冒泡
    }
  }
})
