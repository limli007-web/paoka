import { router } from 'expo-router'
import { useEffect, useRef } from 'react'
import MapView, { Marker } from 'react-native-maps'
import { scoreText } from '../format'
import { color } from '../theme'
import type { Cafe, Point } from '../types'
import { isTop } from './CafeRow'

export function CafeMap({ center, radius, cafes, showUser }: { center: Point; radius: number; cafes: Cafe[]; showUser: boolean }) {
  const map = useRef<MapView>(null)
  const delta = (Math.min(radius, 5000) / 111_000) * 2.2
  const region = { latitude: center.lat, longitude: center.lng, latitudeDelta: delta, longitudeDelta: delta }
  useEffect(() => { map.current?.animateToRegion(region, 300) }, [center.lat, center.lng, delta])
  return (
    <MapView ref={map} style={{ flex: 1 }} initialRegion={region} showsUserLocation={showUser}>
      {cafes.map((c) => (
        <Marker key={c.id} coordinate={{ latitude: c.lat, longitude: c.lng }} title={c.name}
          description={c.score === null ? '尚無評分' : `${scoreText(c.score)} 分・${c.votes} 票`}
          pinColor={isTop(c) ? color.yellow : color.green} onCalloutPress={() => router.push(`/cafe/${c.id}`)} />
      ))}
    </MapView>
  )
}
