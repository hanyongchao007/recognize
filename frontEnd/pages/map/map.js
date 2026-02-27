// pages/map/map.js
const apiConfig = require('../../config/api_config.js')
const request = require('../../utils/request.js')
const QQMapWX = require('../../libs/qqmap-wx-jssdk.min.js')

Page({
  data: {
    // 地图标记
    markers: [],
    loading: true,

    // 地图配置
    latitude: 39.9042,
    longitude: 116.4074,
    scale: 13,
    mapKey: apiConfig.map.key,  // 地图API Key

    // 图层切换
    enableSatellite: false,

    // 统计信息
    stats: {
      flowerTypes: 0,
      cities: 0
    },

    // 时间轴数据
    timelineData: [],
    showDrawer: false,

    // 标记详情
    selectedMarker: null,
    showPopup: false,

    // QQ地图SDK实例
    qqmapsdk: null
  },

  onLoad() {
    console.log('地图页加载')

    // 初始化QQ地图SDK
    this.setData({
      qqmapsdk: new QQMapWX({
        key: apiConfig.map.key
      })
    })

    this.loadLocations()
  },

  onShow() {
    // 页面显示时刷新
    this.loadLocations()
  },

  /**
   * 加载位置信息
   */
  async loadLocations() {
    this.setData({ loading: true })

    try {
      const response = await request.get(apiConfig.map.endpoint)
      const locations = response.data.locations || []

      console.log('📍 加载的位置数据:', locations)

      // 对同一位置的记录分组，只保留最新的
      const latestByLocation = this.groupByLatestLocation(locations)

      console.log('📍 按位置去重后:', latestByLocation)

      // 处理标记数据
      const markers = latestByLocation.map((loc, index) => {
        // 检查是否有花卉图片
        const hasImage = loc.image_url && !loc.image_url.includes('placeholder.com')

        // 预先计算置信度百分比（避免在WXML中使用JavaScript方法）
        const confidencePercent = loc.confidence ? Math.round(loc.confidence * 100) : 0

        return {
          id: loc.id,
          latitude: loc.latitude,
          longitude: loc.longitude,
          // 使用透明小图标作为基础标记点（几乎不可见）
          iconPath: hasImage ? loc.image_url : '',
          // 标注点尺寸（设为很小，让自定义 callout 成为主要显示）
          width: hasImage ? 0.1 : 0.01,
          height: hasImage ? 0.1 : 0.01,
          // 标注点锚点（中心点）
          anchorX: 0.5,
          anchorY: 0.5,
          // 自定义 callout 用于圆形标记
          customCallout: {
            anchorX: 0.5,
            anchorY: 1,
            display: 'ALWAYS'
          },
          // 额外信息（用于显示弹窗）
          name: loc.flower_name || loc.name,
          englishName: loc.english_name || '',
          family: loc.family || '',
          genus: loc.genus || '',
          imageUrl: loc.image_url,
          location: loc.location_detail || `${loc.latitude.toFixed(4)},${loc.longitude.toFixed(4)}`,
          time: loc.created_at,
          confidence: loc.confidence,
          confidencePercent: confidencePercent
        }
      })

      // 处理时间轴数据
      const timelineData = this.processTimelineData(locations)

      // 计算统计信息
      const stats = this.calculateStats(locations)

      // 设置地图中心
      let latitude = 39.9042
      let longitude = 116.4074
      if (markers.length > 0) {
        latitude = markers[0].latitude
        longitude = markers[0].longitude
      }

      console.log('📍 处理后的标记数量:', markers.length)

      this.setData({
        markers,
        timelineData,
        stats,
        latitude,
        longitude,
        loading: false
      })

    } catch (err) {
      console.error('加载位置失败:', err)
      this.setData({ loading: false })
      wx.showToast({
        title: '加载失败',
        icon: 'none'
      })
    }
  },

  /**
   * 按位置分组，保留最新的记录
   */
  groupByLatestLocation(locations) {
    const locationMap = new Map()

    locations.forEach(loc => {
      // 对经纬度进行四舍五入到小数点后4位，作为位置键
      const latKey = Math.round(loc.latitude * 10000) / 10000
      const lngKey = Math.round(loc.longitude * 10000) / 10000
      const locationKey = `${latKey},${lngKey}`

      // 如果该位置不存在，或当前记录比已有的更新，则保存
      if (!locationMap.has(locationKey)) {
        locationMap.set(locationKey, loc)
      } else {
        const existing = locationMap.get(locationKey)
        const existingTime = new Date(existing.created_at || 0)
        const newTime = new Date(loc.created_at || 0)
        if (newTime > existingTime) {
          locationMap.set(locationKey, loc)
        }
      }
    })

    return Array.from(locationMap.values())
  },

  /**
   * 处理时间轴数据
   */
  processTimelineData(locations) {
    return locations.slice(0, 20).map(loc => {
      const date = new Date(loc.created_at || Date.now())
      return {
        id: loc.id,
        name: loc.flower_name || loc.name,
        englishName: loc.english_name || '',
        family: loc.family || '',
        genus: loc.genus || '',
        imageUrl: loc.image_url,
        location: loc.location_address || '未知位置',
        time: this.formatTime(date),
        date: this.formatDate(date),
        confidence: loc.confidence,
        confidencePercent: loc.confidence ? Math.round(loc.confidence * 100) : 0  // 预先计算置信度百分比
      }
    })
  },

  /**
   * 计算统计信息
   */
  calculateStats(locations) {
    // 花卉种类数
    const flowerTypes = new Set(locations.map(loc => loc.flower_name)).size

    // 城市数（简化处理，实际应该逆地址解析）
    const cities = new Set(
      locations
        .filter(loc => loc.location_address)
        .map(loc => loc.location_address.split('市')[0] || '未知')
    ).size

    return {
      flowerTypes,
      cities
    }
  },

  /**
   * 格式化时间（完整时间）
   */
  formatTime(date) {
    const year = date.getFullYear()
    const month = (date.getMonth() + 1).toString().padStart(2, '0')
    const day = date.getDate().toString().padStart(2, '0')
    const hours = date.getHours().toString().padStart(2, '0')
    const minutes = date.getMinutes().toString().padStart(2, '0')
    return `${year}-${month}-${day} ${hours}:${minutes}`
  },

  /**
   * 格式化日期
   */
  formatDate(date) {
    const month = (date.getMonth() + 1).toString().padStart(2, '0')
    const day = date.getDate().toString().padStart(2, '0')
    return `${month}-${day}`
  },

  /**
   * 标记点击事件
   */
  onMarkerTap(e) {
    const { markerId } = e.detail
    const marker = this.data.markers.find(m => m.id === markerId)
    console.log('[标记] 点击标记:', marker)

    if (marker) {
      this.setData({
        selectedMarker: marker,
        showPopup: true
      })
    }
  },

  /**
   * 地图区域变化
   */
  onRegionChange(e) {
    console.log('地图区域变化:', e)
  },

  /**
   * 地图居中
   */
  centerMap() {
    if (this.data.markers.length > 0) {
      const { latitude, longitude } = this.data.markers[0]
      this.setData({ latitude, longitude })
    } else {
      wx.showToast({
        title: '暂无标记',
        icon: 'none'
      })
    }
  },

  /**
   * 切换图层
   */
  toggleLayer() {
    const newStatus = !this.data.enableSatellite
    this.setData({
      enableSatellite: newStatus
    })
    wx.showToast({
      title: newStatus ? '已切换至卫星地图' : '已切换至标准地图',
      icon: 'none',
      duration: 1500
    })
  },

  /**
   * 切换抽屉
   */
  toggleDrawer() {
    this.setData({
      showDrawer: !this.data.showDrawer
    })
  },

  /**
   * 时间轴点击
   */
  onTimelineTap(e) {
    const { marker } = e.currentTarget.dataset
    if (marker) {
      this.setData({
        selectedMarker: marker,
        showPopup: true
      })
    }
  },

  /**
   * 关闭弹窗
   */
  closePopup() {
    this.setData({
      selectedMarker: null,
      showPopup: false
    })
  },

  /**
   * 查看详情
   */
  viewDetail() {
    const { selectedMarker } = this.data
    if (selectedMarker) {
      // 跳转到结果页
      const resultData = encodeURIComponent(JSON.stringify({
        flower_info: {
          chinese_name: selectedMarker.name,
          image_url: selectedMarker.imageUrl
        },
        method: 'history',
        isOffline: false
      }))

      wx.navigateTo({
        url: `/pages/result/result?data=${resultData}`
      })
    }
  },

  /**
   * 跳转到识别页
   */
  goToRecognize() {
    wx.switchTab({
      url: '/pages/index/index'
    })
  },

  /**
   * 下拉刷新
   */
  onPullDownRefresh() {
    this.loadLocations().then(() => {
      wx.stopPullDownRefresh()
    })
  },
  
  onCustomMarkerTap(e) {
  // 获取点击的marker ID
  const markerId = e.currentTarget.dataset.markerId
  // 复用原有的标记点击逻辑
  this.onMarkerTap({ detail: { markerId } })
  },

  /**
   * 分享
   */
  onShareAppMessage() {
    const { stats } = this.data
    return {
      title: `我已收集${stats.flowerTypes}种花卉，快来一起探索吧！`,
      path: '/pages/map/map'
    }
  }
})
