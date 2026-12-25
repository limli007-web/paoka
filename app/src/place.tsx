import * as Location from 'expo-location'
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { CITIES } from './cities'
import type { Point } from './types'

/** 目前以哪裡為中心找店：用戶附近，或某個城市 */
type Place = { point: Point; mode: 'here' | string; label: string; notice: string | null }
type Value = { place: Place | null; useHere: () => Promise<void>; useCity: (name: string) => void }
const Context = createContext<Value | null>(null)
export const usePlace = () => useContext(Context)!

const city = (name: string, notice: string | null = null): Place => {
  const c = CITIES.find((x) => x.name === name)!
  return { point: c.center, mode: name, label: `${c.landmark}附近`, notice }
}
const kmBetween = (a: Point, b: Point) =>
  Math.hypot((a.lat - b.lat) * 111, (a.lng - b.lng) * 111 * Math.cos((a.lat * Math.PI) / 180))

export function PlaceProvider({ children }: { children: ReactNode }) {
  const [place, setPlace] = useState<Place | null>(null)
  const first = CITIES[0].name

  const useHere = useCallback(async () => {
    try {
      const { granted } = await Location.requestForegroundPermissionsAsync()
      if (!granted) return setPlace(city(first, '沒有定位權限，先帶你看台北。開啟定位就能找附近的店。'))
      const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced })
      const point = { lat: coords.latitude, lng: coords.longitude }
      if (CITIES.every((c) => kmBetween(c.center, point) > 40)) return setPlace(city(first, '你所在的城市還沒開放，先逛逛台北或台中。'))
      setPlace({ point, mode: 'here', label: '你附近', notice: null })
    } catch {
      setPlace(city(first, '暫時抓不到你的位置，先帶你看台北。'))
    }
  }, [first])
  useEffect(() => { void useHere() }, [useHere])

  return <Context value={{ place, useHere, useCity: (name) => setPlace(city(name)) }}>{children}</Context>
}
