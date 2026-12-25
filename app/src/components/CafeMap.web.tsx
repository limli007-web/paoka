import { router } from 'expo-router'
import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { scoreText } from '../format'
import { color } from '../theme'
import type { Cafe, Point } from '../types'
import { isTop } from './CafeRow'

/** 網頁預覽用的方位圖：中心是你，圓圈是距離。手機上使用真正的地圖。 */
export function CafeMap({ center, radius, cafes }: { center: Point; radius: number; cafes: Cafe[]; showUser: boolean }) {
  const [size, setSize] = useState({ width: 0, height: 0 })
  const farthest = Math.max(300, ...cafes.map((c) => c.distance ?? 0))
  const range = Math.min(radius, farthest * 1.1)
  const px = (Math.min(size.width, size.height) / 2 - 14) / range
  const at = (x: number, y: number) => ({ position: 'absolute' as const, left: size.width / 2 + x, top: size.height / 2 + y })
  return (
    <View style={{ flex: 1, backgroundColor: color.greenTint, overflow: 'hidden' }} onLayout={(e) => setSize(e.nativeEvent.layout)}>
      {[1, 0.5].map((f) => {
        const r = range * f * px
        return <View key={f} style={[at(-r, -r), { width: r * 2, height: r * 2, borderRadius: r, borderWidth: 1, borderColor: '#A9CDBF' }]} />
      })}
      <Text style={{ position: 'absolute', right: 12, bottom: 8, fontSize: 12, color: color.soft }}>外圈 {Math.round(range / 10) * 10} 公尺</Text>
      <View style={[at(-7, -7), { width: 14, height: 14, borderRadius: 7, backgroundColor: '#1D6FE0', borderWidth: 2, borderColor: color.white }]} />
      {cafes.map((c) => {
        const x = (c.lng - center.lng) * 111_320 * Math.cos((center.lat * Math.PI) / 180) * px
        const y = -(c.lat - center.lat) * 111_320 * px
        return (
          <Pressable key={c.id} accessibilityRole="link" accessibilityLabel={c.name} onPress={() => router.push(`/cafe/${c.id}`)}
            style={[at(x - 18, y - 14), { width: 36, height: 28, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: isTop(c) ? color.yellow : color.white, borderWidth: 1, borderColor: color.ink }]}>
            <Text style={{ fontWeight: '700', fontSize: 13, color: color.ink }}>{c.score === null ? '–' : scoreText(c.score)}</Text>
          </Pressable>
        )
      })}
    </View>
  )
}
