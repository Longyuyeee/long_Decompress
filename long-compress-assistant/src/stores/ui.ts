import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { generateId } from '@/utils'
import { useAppStore } from '@/stores/app'

export interface Notification {
  id: string
  type: 'info' | 'success' | 'warning' | 'error'
  title: string
  message: string
  timestamp: Date
  read: boolean
  duration?: number // 自动消失时间（毫秒），undefined表示不自动消�?
  sessionOnly?: boolean
  action?: EventAction
}

export interface EventAction {
  label: string
  run: () => unknown
}

export interface ModalState {
  id: string
  component: string
  props?: Record<string, any>
  isOpen: boolean
}

export interface Toast {
  id: string
  type: 'info' | 'success' | 'warning' | 'error'
  message: string
  duration: number
}

export const useUIStore = defineStore('ui', () => {
  // 状�?
  const sidebarOpen = ref(true)
  const notifications = ref<Notification[]>([])
  const modals = ref<ModalState[]>([])
  const toasts = ref<Toast[]>([])
  const loading = ref(false)
  const loadingText = ref('')
  const darkMode = ref(false)
  const currentView = ref('home')

  // 计算属�?
  const unreadNotifications = computed(() => {
    return notifications.value.filter(notification => !notification.read).length
  })

  const activeModals = computed(() => {
    return modals.value.filter(modal => modal.isOpen)
  })

  const hasActiveModals = computed(() => {
    return activeModals.value.length > 0
  })

  const isLoading = computed(() => {
    return loading.value
  })

  // 方法 - 侧边�?
  const toggleSidebar = () => {
    sidebarOpen.value = !sidebarOpen.value
    localStorage.setItem('sidebar-open', sidebarOpen.value.toString())
  }

  const openSidebar = () => {
    sidebarOpen.value = true
    localStorage.setItem('sidebar-open', 'true')
  }

  const closeSidebar = () => {
    sidebarOpen.value = false
    localStorage.setItem('sidebar-open', 'false')
  }

  // 方法 - 通知
  const addNotification = (
    type: Notification['type'],
    title: string,
    message: string,
    duration?: number
  ) => {
    const notification: Notification = {
      id: generateId(),
      type,
      title,
      message,
      timestamp: new Date(),
      read: false,
      duration
    }

    notifications.value.unshift(notification)

    // 保持通知不超�?0�?
    if (notifications.value.length > 50) {
      notifications.value = notifications.value.slice(0, 50)
    }

    // 如果设置了持续时间，自动移除
    if (duration) {
      setTimeout(() => {
        removeNotification(notification.id)
      }, duration)
    }

    saveNotificationsToStorage()
  }

  const removeNotification = (id: string) => {
    notifications.value = notifications.value.filter(notification => notification.id !== id)
    saveNotificationsToStorage()
  }

  // Operation feedback stays in memory. It can contain local paths.
  const recordEvent = (type: Notification['type'], title: string, message: string, action?: EventAction) => {
    if (!message) return
    const latest = notifications.value[0]
    if (latest?.sessionOnly && !latest.read && latest.type === type && latest.title === title && latest.message === message && latest.action?.label === action?.label) return
    notifications.value = [{
      id: generateId(), type, title, message, action, timestamp: new Date(), read: false, sessionOnly: true
    }, ...notifications.value].slice(0, 50)
  }

  const markNotificationAsRead = (id: string) => {
    const notification = notifications.value.find(n => n.id === id)
    if (notification) {
      notification.read = true
      if (!notification.sessionOnly) saveNotificationsToStorage()
    }
  }

  const markAllNotificationsAsRead = () => {
    notifications.value.forEach(notification => {
      notification.read = true
    })
    saveNotificationsToStorage()
  }

  const clearNotifications = () => {
    notifications.value = []
    localStorage.removeItem('notifications')
  }

  // 方法 - 模态框
  const openModal = (component: string, props?: Record<string, any>) => {
    const modalId = generateId()
    const modal: ModalState = {
      id: modalId,
      component,
      props,
      isOpen: true
    }

    modals.value.push(modal)
    return modalId
  }

  const closeModal = (id: string) => {
    const modal = modals.value.find(m => m.id === id)
    if (modal) {
      modal.isOpen = false
    }
  }

  const removeModal = (id: string) => {
    modals.value = modals.value.filter(modal => modal.id !== id)
  }

  const closeAllModals = () => {
    modals.value.forEach(modal => {
      modal.isOpen = false
    })
  }

  // 方法 - Toast提示（委托给 appStore 统一消息系统）
  const showToast = (type: Toast['type'], message: string, _duration: number = 3000, record = true) => {
    if (record) recordEvent(type, { info: '提示', success: '操作完成', warning: '提醒', error: '操作未完成' }[type], message)
    const toast: Toast = {
      id: generateId(),
      type,
      message,
      duration: _duration
    }

    toasts.value.push(toast)

    // 自动移除
    setTimeout(() => {
      removeToast(toast.id)
    }, _duration)

    // 保持Toast不超�?�?
    if (toasts.value.length > 5) {
      toasts.value = toasts.value.slice(1)
    }
    return toast.id
  }

  const removeToast = (id: string) => {
    toasts.value = toasts.value.filter(toast => toast.id !== id)
  }

  const clearToasts = () => {
    toasts.value = []
  }

  // 方法 - 加载状�?
  const startLoading = (text: string = '加载�?..') => {
    loading.value = true
    loadingText.value = text
  }

  const stopLoading = () => {
    loading.value = false
    loadingText.value = ''
  }

  // 方法 - 主题（委托给 appStore 作为唯一主题管理源）
  const toggleDarkMode = () => {
    const appStore = useAppStore()
    appStore.theme = appStore.theme === 'dark' ? 'light' : 'dark'
    darkMode.value = !darkMode.value
  }

  const setDarkMode = (enabled: boolean) => {
    const appStore = useAppStore()
    appStore.theme = enabled ? 'dark' : 'light'
    darkMode.value = enabled
  }

  const updateThemeClass = () => {
    // 不再直接操作 DOM — 由 appStore 的 theme watcher 统一管理 CSS class
  }

  // 方法 - 视图管理
  const setCurrentView = (view: string) => {
    currentView.value = view
  }

  // 存储相关方法
  const saveNotificationsToStorage = () => {
    try {
      const notificationsData = notifications.value.filter(notification => !notification.sessionOnly).map(notification => ({
        ...notification,
        timestamp: notification.timestamp.toISOString()
      }))
      localStorage.setItem('notifications', JSON.stringify(notificationsData))
    } catch (err) {
      console.error('Failed to save notifications to storage:', err)
    }
  }

  const loadNotificationsFromStorage = () => {
    try {
      const savedNotifications = localStorage.getItem('notifications')
      if (savedNotifications) {
        const notificationsData = JSON.parse(savedNotifications)
        notifications.value = notificationsData.map((item: any) => ({
          ...item,
          timestamp: new Date(item.timestamp)
        }))
      }
    } catch (err) {
      console.error('Failed to load notifications from storage:', err)
    }
  }

  // 工具方法
  const showSuccess = (message: string, title: string = '成功') => {
    addNotification('success', title, message, 5000)
    showToast('success', message, 3000, false)
  }

  const showError = (message: string, title: string = '错误') => {
    addNotification('error', title, message, 8000)
    showToast('error', message, 3000, false)
  }

  const showWarning = (message: string, title: string = '警告') => {
    addNotification('warning', title, message, 6000)
    showToast('warning', message, 3000, false)
  }

  const showInfo = (message: string, title: string = '提示') => {
    addNotification('info', title, message, 4000)
    showToast('info', message, 3000, false)
  }

  // 初始�?
  const initialize = () => {
    const colorScheme = window.matchMedia?.('(prefers-color-scheme: dark)')
    // 加载通知
    loadNotificationsFromStorage()

    // 加载侧边栏状�?
    const savedSidebarState = localStorage.getItem('sidebar-open')
    if (savedSidebarState !== null) {
      sidebarOpen.value = savedSidebarState === 'true'
    }

    // 加载主题设置
    const savedDarkMode = localStorage.getItem('dark-mode')
    if (savedDarkMode !== null) {
      darkMode.value = savedDarkMode === 'true'
      updateThemeClass()
    } else {
      // 检查系统主题偏�?
      darkMode.value = colorScheme?.matches ?? false
      updateThemeClass()
    }

    // 监听系统主题变化
    colorScheme?.addEventListener?.('change', (e) => {
      const savedTheme = localStorage.getItem('dark-mode')
      if (savedTheme === null) {
        // 如果没有手动设置过主题，跟随系统
        darkMode.value = e.matches
        updateThemeClass()
      }
    })
  }

  // 执行初始�?
  initialize()

  return {
    // 状�?
    sidebarOpen,
    notifications,
    modals,
    toasts,
    loading,
    loadingText,
    darkMode,
    currentView,

    // 计算属�?
    unreadNotifications,
    activeModals,
    hasActiveModals,
    isLoading,

    // 侧边栏方�?
    toggleSidebar,
    openSidebar,
    closeSidebar,

    // 通知方法
    addNotification,
    recordEvent,
    removeNotification,
    markNotificationAsRead,
    markAllNotificationsAsRead,
    clearNotifications,

    // 模态框方法
    openModal,
    closeModal,
    removeModal,
    closeAllModals,

    // Toast方法
    showToast,
    removeToast,
    clearToasts,

    // 加载状态方�?
    startLoading,
    stopLoading,

    // 主题方法
    toggleDarkMode,
    setDarkMode,

    // 视图管理方法
    setCurrentView,

    // 工具方法
    showSuccess,
    showError,
    showWarning,
    showInfo,

    // 存储方法
    saveNotificationsToStorage,
    loadNotificationsFromStorage
  }
})
