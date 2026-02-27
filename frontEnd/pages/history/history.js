// pages/history/history.js
const apiConfig = require('../../config/api_config.js')
const request = require('../../utils/request.js')

Page({
  data: {
    // 历史记录列表
    historyList: [],
    groupedHistory: [],  // 按日期分组的数据
    totalCount: 0,
    page: 1,
    pageSize: 10,
    loading: false,
    hasMore: true,

    // 搜索关键词
    keyword: '',

    // 首次加载标记
    isFirstLoad: true,
  },

  onLoad() {
    console.log('历史记录页加载')
    this.loadHistory()
  },

  onShow() {
    // 只有首次加载后才刷新，避免重复加载
    if (!this.data.isFirstLoad) {
      this.loadHistory(true)
    }
    this.setData({ isFirstLoad: false })
  },

  /**
   * 加载历史记录
   */
  async loadHistory(refresh = false) {
    if (this.data.loading) return

    if (refresh) {
      this.setData({
        page: 1,
        historyList: [],
        hasMore: true
      })
    }

    this.setData({ loading: true })
    wx.showNavigationBarLoading()

    try {
      const response = await request.get(apiConfig.history.listEndpoint, {
        page: this.data.page,
        page_size: this.data.pageSize,
        keyword: this.data.keyword || undefined
      })

      wx.hideNavigationBarLoading()

      const newItems = response.data.list || []
      const historyList = refresh ? newItems : [...this.data.historyList, ...newItems]

      // 处理数据，添加时间字段
      const processedList = this.processHistoryData(historyList)

      // 按日期分组
      const groupedHistory = this.groupByDate(processedList)

      this.setData({
        historyList: processedList,
        groupedHistory: groupedHistory,
        totalCount: response.data.total || 0,
        hasMore: historyList.length < response.data.total,
        loading: false
      })

    } catch (err) {
      console.error('加载历史记录失败:', err)
      wx.hideNavigationBarLoading()
      this.setData({ loading: false })

      wx.showToast({
        title: err.message || '加载失败',
        icon: 'none'
      })
    }
  },

  /**
   * 加载更多
   */
  loadMore() {
    if (this.data.loading || !this.data.hasMore) return

    this.setData({
      page: this.data.page + 1
    })

    this.loadHistory()
  },

  /**
   * 下拉刷新
   */
  onPullDownRefresh() {
    this.loadHistory(true).then(() => {
      wx.stopPullDownRefresh()
    })
  },

  /**
   * 触底加载
   */
  onReachBottom() {
    this.loadMore()
  },

  /**
   * 搜索花卉
   */
  handleSearch(e) {
    const keyword = e.detail.value
    this.setData({
      keyword: keyword
    })

    // 防抖处理
    clearTimeout(this.searchTimer)
    this.searchTimer = setTimeout(() => {
      this.loadHistory(true)
    }, 500)
  },

  /**
   * 查看详情
   */
  viewDetail(e) {
    const { item } = e.currentTarget.dataset

    console.log('📋 历史记录跳转数据:', item)

    // 跳转到结果页，确保传递图片信息
    const resultData = encodeURIComponent(JSON.stringify({
      ...item,
      method: item.recognition_method || 'local',
      isOffline: item.is_offline || false,
      alreadySaved: true,  // 标记这是已保存的记录
      // 确保图片信息存在
      imagePath: item.image_url || item.flower_info?.image_url,
      data: {
        ...item,
        flower_info: item.flower_info
      }
    }))

    wx.navigateTo({
      url: `/pages/result/result?data=${resultData}`
    })
  },

  /**
   * 查看地图
   */
  viewMap() {
    wx.switchTab({
      url: '/pages/map/map'
    })
  },

  /**
   * 清空搜索
   */
  clearSearch() {
    this.setData({
      keyword: ''
    })
    this.loadHistory(true)
  },

  /**
   * 清理缓存
   */
  clearCache() {
    wx.showModal({
      title: '清理缓存',
      content: '确定要清理所有缓存吗？这将释放存储空间。',
      confirmText: '清理',
      confirmColor: '#ff4d4f',
      success: (res) => {
        if (res.confirm) {
          wx.showLoading({ title: '清理中...', mask: true })

          try {
            // 获取存储信息
            const storageInfo = wx.getStorageInfoSync()
            console.log('当前存储信息:', storageInfo)

            // 清除所有本地存储
            wx.clearStorageSync()

            // 清除临时文件
            const fs = wx.getFileSystemManager()
            try {
              const tempDir = `${wx.env.USER_DATA_PATH}/tmp`
              const files = fs.readdirSync(tempDir)
              files.forEach(file => {
                try {
                  fs.unlinkSync(`${tempDir}/${file}`)
                } catch (e) {
                  // 忽略删除失败的情况
                }
              })
            } catch (e) {
              console.log('清理临时文件失败:', e)
            }

            wx.hideLoading()
            wx.showToast({
              title: `已清理 ${storageInfo.currentSize}KB`,
              icon: 'success',
              duration: 2000
            })

            // 重新加载历史记录
            setTimeout(() => {
              this.loadHistory(true)
            }, 1000)

          } catch (err) {
            console.error('清理缓存失败:', err)
            wx.hideLoading()
            wx.showToast({
              title: '清理失败',
              icon: 'none'
            })
          }
        }
      }
    })
  },

  /**
   * 处理历史数据，添加时间字段
   */
  processHistoryData(items) {
    return items.map(item => {
      const date = new Date(item.created_at || Date.now())

      // 优先使用本地缓存图片路径
      let displayImageUrl = item.image_url

      // 如果URL是占位符，不使用它
      if (displayImageUrl && displayImageUrl.includes('placeholder.com')) {
        displayImageUrl = ''
      }

      console.log(`📷 处理图片 ${item.id}: ${displayImageUrl || '（无图片）'}`)

      return {
        ...item,
        date: this.formatDate(date),
        time: this.formatTime(date),
        location: item.location_detail || (item.latitude ? `${item.latitude.toFixed(4)},${item.longitude.toFixed(4)}` : '未知位置'),
        // 将花卉信息提取到顶层，方便WXML使用
        name: item.flower_info?.chinese_name || '未知花卉',
        family: item.flower_info?.family || '',
        confidence_percent: Math.round((item.confidence || 0) * 100),
        image_url: displayImageUrl  // 使用处理后的图片URL
      }
    })
  },

  /**
   * 按日期分组
   */
  groupByDate(items) {
    const groups = {}

    items.forEach(item => {
      if (!groups[item.date]) {
        groups[item.date] = {
          date: item.date,
          items: []
        }
      }
      groups[item.date].items.push(item)
    })

    // 转换为数组并按日期降序排序
    return Object.values(groups).sort((a, b) => {
      return new Date(b.date) - new Date(a.date)
    })
  },

  /**
   * 格式化日期
   */
  formatDate(date) {
    const year = date.getFullYear()
    const month = date.getMonth() + 1
    const day = date.getDate()
    const today = new Date()
    const yesterday = new Date(today)
    yesterday.setDate(yesterday.getDate() - 1)

    if (date.toDateString() === today.toDateString()) {
      return '今天'
    } else if (date.toDateString() === yesterday.toDateString()) {
      return '昨天'
    } else {
      return `${year}年${month}月${day}日`
    }
  },

  /**
   * 格式化时间
   */
  formatTime(date) {
    const hours = date.getHours().toString().padStart(2, '0')
    const minutes = date.getMinutes().toString().padStart(2, '0')
    return `${hours}:${minutes}`
  }
})
