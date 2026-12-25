import { Ionicons } from '@expo/vector-icons'
import { router } from 'expo-router'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { useFavorite } from '../favorite'
import { distanceText, FACTS, openText, PRICE, scoreText } from '../format'
import { color } from '../theme'
import type { Cafe } from '../types'

export const isTop = (c: Pick<Cafe, 'score' | 'votes'>) => c.score !== null && c.score >= 4.3 && c.votes >= 10

export function ScoreTile({ cafe, size = 54 }: { cafe: Pick<Cafe, 'score' | 'votes'>; size?: number }) {
  const top = isTop(cafe)
  return (
    <View accessible accessibilityLabel={cafe.score === null ? '尚無評分' : `${scoreText(cafe.score)} 分，${cafe.votes} 人評分`}
      style={[s.tile, { width: size, height: size }, top ? s.tileTop : cafe.score === null && s.tileEmpty]}>
      <Text style={[s.score, { fontSize: size * 0.4 }, cafe.score === null && { fontSize: 14, color: color.soft }]}>
        {cafe.score === null ? '待評' : scoreText(cafe.score)}
      </Text>
      {cafe.score !== null && <Text style={s.votes}>{cafe.votes} 票</Text>}
    </View>
  )
}

export function CafeRow({ cafe }: { cafe: Cafe }) {
  const favorite = useFavorite(cafe)
  const facts: string[] = FACTS.filter((f) => cafe[f.key]).map((f) => f.yes)
  if (cafe.priceLevel) facts.unshift(PRICE[cafe.priceLevel])
  const status = cafe.closed ? '已歇業' : openText(cafe)
  const urgent = cafe.closed || (cafe.minutesLeft !== null && cafe.minutesLeft <= 60)
  return (
    <View style={s.row}>
      <Pressable accessibilityRole="link" onPress={() => router.push(`/cafe/${cafe.id}`)} style={({ pressed }) => [s.main, pressed && { opacity: 0.6 }]}>
        <ScoreTile cafe={cafe} />
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={s.name} numberOfLines={1}>{cafe.name}</Text>
          <Text style={s.meta} numberOfLines={1}>
            {(cafe.closed || cafe.openNow !== null) && <Text style={{ color: urgent ? color.red : cafe.openNow ? color.green : color.soft, fontWeight: '600' }}>{status}　</Text>}
            {distanceText(cafe.distance)}
          </Text>
          {(facts.length > 0 || cafe.address) && <Text style={s.meta} numberOfLines={1}>{facts.length ? facts.join('・') : cafe.address}</Text>}
        </View>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={favorite.on ? `取消收藏 ${cafe.name}` : `收藏 ${cafe.name}`} onPress={favorite.toggle} style={s.heart}>
        <Ionicons name={favorite.on ? 'heart' : 'heart-outline'} size={24} color={favorite.on ? '#E5432D' : color.soft} />
      </Pressable>
    </View>
  )
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', backgroundColor: color.white, borderBottomWidth: 1, borderColor: color.line },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, paddingLeft: 16 },
  heart: { width: 56, minHeight: 56, alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: 17, fontWeight: '700', color: color.ink },
  meta: { fontSize: 14, lineHeight: 20, color: color.soft },
  tile: { borderRadius: 14, backgroundColor: color.greenTint, alignItems: 'center', justifyContent: 'center' },
  tileTop: { backgroundColor: color.yellow },
  tileEmpty: { backgroundColor: color.wash },
  score: { fontWeight: '800', color: color.ink, fontVariant: ['tabular-nums'], lineHeight: undefined },
  votes: { fontSize: 11, color: color.ink, marginTop: -2 },
})
