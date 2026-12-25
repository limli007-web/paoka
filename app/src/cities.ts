import type { Point } from './types'

/** 新增城市：這裡與 server/scripts/fetch_overture.py 各加一行 */
export const CITIES: { name: string; landmark: string; center: Point }[] = [
  { name: '台北', landmark: '台北車站', center: { lat: 25.0478, lng: 121.517 } },
  { name: '台中', landmark: '台中草悟道', center: { lat: 24.1469, lng: 120.6639 } },
]
