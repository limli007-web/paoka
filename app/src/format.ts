import type { Cafe } from './types'

export const PRICE = ['', '$', '$$', '$$$']
export const PRICE_HINT = ['', '150 元以下', '151–300 元', '超過 300 元']
export const FACTS = [
  { key: 'quiet', yes: '安靜', no: '較吵', label: '環境安靜', icon: 'volume-mute-outline' },
  { key: 'hasSockets', yes: '有插座', no: '沒插座', label: '有插座', icon: 'flash-outline' },
  { key: 'hasWifi', yes: '有 Wi-Fi', no: '沒 Wi-Fi', label: '有 Wi-Fi', icon: 'wifi-outline' },
  { key: 'noTimeLimit', yes: '不限時', no: '有限時', label: '不限時', icon: 'hourglass-outline' },
] as const

/** 直線距離約略換算成步行時間（每分鐘 80 公尺，路程以直線 1.3 倍估） */
export function distanceText(m: number | null): string {
  if (m === null) return ''
  if (m <= 2000) return `走路約 ${Math.max(1, Math.round((m * 1.3) / 80))} 分`
  return `${(m / 1000).toFixed(1)} 公里`
}

/** 無條件捨去到小數一位：4.27 顯示 4.2，才不會看起來達到 4.3 的推薦門檻 */
export const scoreText = (score: number) => (Math.floor(score * 10 + 1e-9) / 10).toFixed(1)

export function openText(c: Pick<Cafe, 'openNow' | 'minutesLeft'>): string {
  if (c.openNow === null) return '營業時間未知'
  if (!c.openNow) return '休息中'
  return c.minutesLeft !== null && c.minutesLeft <= 60 ? `再 ${c.minutesLeft} 分鐘打烊` : '營業中'
}
