import { isRunningInExpoGo } from 'expo'
import * as Location from 'expo-location'
import * as Notifications from 'expo-notifications'
import { router } from 'expo-router'
import * as TaskManager from 'expo-task-manager'
import { useEffect } from 'react'
import { api } from './api'
import { distanceText, scoreText } from './format'
import { storage } from './storage'
import type { Cafe } from './types'

const TASK = 'paoka.nearby'
const LAST_DAY = 'paoka.lastRecommendation'
const taipeiDay = () => new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 10)

/** Expo Go 不支援背景定位，要用自行建置的版本 */
export const nearbySupported = !isRunningInExpoGo()

// 必須在模組載入時定義：系統可能在背景直接喚醒 app
TaskManager.defineTask<{ locations?: Location.LocationObject[] }>(TASK, async ({ data, error }) => {
  const at = data?.locations?.at(-1)?.coords
  if (error || !at || (await storage.get(LAST_DAY)) === taipeiDay()) return
  try {
    // 每日一則、分數門檻都由伺服器判斷
    const { cafe } = await api<{ cafe: Cafe | null }>('POST', '/recommendations/claim', { lat: at.latitude, lng: at.longitude })
    if (!cafe) return
    await storage.set(LAST_DAY, taipeiDay())
    await Notifications.scheduleNotificationAsync({
      content: {
        title: `${cafe.name} 就在附近`,
        body: `${scoreText(cafe.score!)} 分・${cafe.votes} 人評分・${distanceText(cafe.distance)}`,
        data: { cafeId: cafe.id },
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 1, channelId: 'nearby' },
    })
  } catch {
    // 沒網路就等下一次移動
  }
})

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
})

export async function isNearbyOn(): Promise<boolean> {
  if (!nearbySupported) return false
  return Location.hasStartedLocationUpdatesAsync(TASK).catch(() => false)
}

/** 回傳 null 代表成功，否則是要給用戶看的說明 */
export async function startNearby(): Promise<string | null> {
  await Notifications.setNotificationChannelAsync('nearby', { name: '附近高分推薦', importance: Notifications.AndroidImportance.DEFAULT })
  if (!(await Notifications.requestPermissionsAsync()).granted) return '需要通知權限，請到系統設定開啟。'
  if (!(await Location.requestForegroundPermissionsAsync()).granted) return '需要定位權限，請到系統設定開啟。'
  if (!(await Location.requestBackgroundPermissionsAsync()).granted) return '請到系統設定，把定位改為「永遠允許」。'
  await Location.startLocationUpdatesAsync(TASK, {
    accuracy: Location.Accuracy.Balanced,
    distanceInterval: 500,
    deferredUpdatesDistance: 500,
    pausesUpdatesAutomatically: true,
  })
  return null
}

export async function stopNearby(): Promise<void> {
  if (await isNearbyOn()) await Location.stopLocationUpdatesAsync(TASK)
}

/** 點通知開啟店家頁 */
export function useNearbyTap() {
  const response = Notifications.useLastNotificationResponse()
  const cafeId = response?.notification.request.content.data?.cafeId
  const key = response?.notification.request.identifier
  useEffect(() => {
    if (typeof cafeId === 'number') router.push(`/cafe/${cafeId}`)
  }, [key, cafeId])
}
