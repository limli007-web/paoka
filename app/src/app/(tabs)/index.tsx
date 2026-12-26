import { Ionicons } from '@expo/vector-icons'
import { router, useFocusEffect } from 'expo-router'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, FlatList, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { api, errorText, query } from '../../api'
import { CITIES } from '../../cities'
import { CafeMap } from '../../components/CafeMap'
import { CafeRow } from '../../components/CafeRow'
import { countFilters, FilterSheet, NO_FILTERS, type Filters } from '../../components/FilterSheet'
import { Button, Chip, Empty } from '../../components/ui'
import { distanceText, FACTS, scoreText } from '../../format'
import { useWide } from '../../layout'
import { usePlace } from '../../place'
import { useSession } from '../../session'
import { color } from '../../theme'
import type { Cafe } from '../../types'

const PAGE = 50

export default function Explore() {
  const insets = useSafeAreaInsets()
  const { user } = useSession()
  const wide = useWide()
  const { place, useHere, useCity } = usePlace()
  const [text, setText] = useState('')
  const [q, setQ] = useState('')
  const [filters, setFilters] = useState<Filters>(NO_FILTERS)
  const [sheet, setSheet] = useState(false)
  const [cafes, setCafes] = useState<Cafe[]>([])
  const [picks, setPicks] = useState<Cafe[]>([])
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const latest = useRef(0) // 只採用最後一次請求的結果

  useEffect(() => {
    const timer = setTimeout(() => setQ(text.trim()), 350)
    return () => clearTimeout(timer)
  }, [text])

  const load = useCallback(async (offset: number) => {
    if (!place) return
    const request = ++latest.current
    setLoading(true)
    setError(null)
    try {
      const f = filters
      const { lat, lng } = place.point
      const on = (v: boolean) => v || undefined
      const result = await api<{ cafes: Cafe[]; hasMore: boolean }>('GET', `/cafes?${query({
        lat, lng, offset, limit: PAGE, q: q || undefined, sort: f.sort,
        radius: q ? 20000 : f.radius, // 搜尋店名時找整個城市
        price: f.price.length ? f.price.join(',') : undefined, minScore: f.minScore ?? undefined,
        openNow: on(f.openNow), quiet: on(f.quiet), sockets: on(f.hasSockets), wifi: on(f.hasWifi), noTimeLimit: on(f.noTimeLimit),
      })}`)
      if (request !== latest.current) return
      setCafes((old) => (offset ? [...old, ...result.cafes.filter((c) => !old.some((o) => o.id === c.id))] : result.cafes))
      setHasMore(result.hasMore)
    } catch (e) {
      if (request === latest.current) setError(errorText(e))
    } finally {
      if (request === latest.current) setLoading(false)
    }
  }, [place, filters, q])

  // 從店家頁返回時重新整理，收藏與評分才會是最新的
  useFocusEffect(useCallback(() => {
    void load(0)
    if (place) api<{ cafes: Cafe[] }>('GET', `/recommendations?${query(place.point)}`).then((r) => setPicks(r.cafes), () => setPicks([]))
  }, [load, place, user]))

  const active = countFilters(filters)
  const toggle = (key: 'openNow' | 'quiet' | 'hasSockets' | 'noTimeLimit') => setFilters((f) => ({ ...f, [key]: !f[key] }))
  const browsing = !q && active === 0

  const map = place && <CafeMap center={place.point} radius={q ? 20000 : filters.radius} cafes={cafes} showUser={place.mode === 'here'} />
  const header = (
    <View>
      {place?.notice && <Text style={s.notice}>{place.notice}</Text>}
      {!wide && map && <View style={s.map}>{map}</View>}
      {browsing && picks.length > 0 && (
        <View style={s.picks}>
          <Text accessibilityRole="header" style={s.heading}>跑咖們最愛，走得到</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingHorizontal: 16 }}>
            {picks.map((c) => (
              <Pressable key={c.id} accessibilityRole="link" onPress={() => router.push(`/cafe/${c.id}`)} style={s.pick}>
                <Text style={s.pickScore}>{scoreText(c.score!)}</Text>
                <Text style={s.pickName} numberOfLines={1}>{c.name}</Text>
                <Text style={s.pickMeta}>{distanceText(c.distance)}・{c.votes} 票</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      )}
      {place && cafes.length > 0 && (
        <Text accessibilityRole="header" style={[s.heading, { paddingTop: 18, paddingBottom: 6 }]}>
          {q ? `「${q}」的結果` : filters.sort === 'score' ? `${place.label}，評分最高` : `${place.label}，由近到遠`}
        </Text>
      )}
    </View>
  )

  const list = (
    <View style={[{ paddingTop: insets.top }, wide ? s.side : { flex: 1 }]}>
      <View style={s.top}>
        <View style={s.places}>
          <Chip label="我附近" icon="navigate" on={place?.mode === 'here'} onPress={() => void useHere()} />
          {CITIES.map((c) => <Chip key={c.name} label={c.name} on={place?.mode === c.name} onPress={() => useCity(c.name)} />)}
        </View>
        <View style={s.search}>
          <Ionicons name="search" size={20} color={color.soft} />
          <TextInput accessibilityLabel="搜尋" placeholder="店名、路名或行政區" placeholderTextColor="#6E7F77" value={text} onChangeText={setText} returnKeyType="search" style={s.searchInput} />
          {text !== '' && <Pressable accessibilityRole="button" accessibilityLabel="清除搜尋" onPress={() => setText('')} hitSlop={12}><Ionicons name="close-circle" size={20} color={color.soft} /></Pressable>}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
          <Chip label={active ? `篩選 ${active}` : '篩選'} icon="options-outline" on={active > 0} onPress={() => setSheet(true)} />
          <Chip label="現在有開" on={filters.openNow} onPress={() => toggle('openNow')} />
          <Chip label="安靜" on={filters.quiet} onPress={() => toggle('quiet')} />
          <Chip label="有插座" on={filters.hasSockets} onPress={() => toggle('hasSockets')} />
          <Chip label="不限時" on={filters.noTimeLimit} onPress={() => toggle('noTimeLimit')} />
        </ScrollView>
      </View>

      <FlatList
        data={error ? [] : cafes}
        keyExtractor={(c) => String(c.id)}
        renderItem={({ item }) => <CafeRow cafe={item} />}
        ListHeaderComponent={header}
        keyboardShouldPersistTaps="handled"
        onEndReached={() => { if (hasMore && !loading) void load(cafes.length) }}
        refreshing={false}
        onRefresh={() => void load(0)}
        ListEmptyComponent={
          loading ? <ActivityIndicator color={color.green} style={{ padding: 40 }} />
          : error ? <Empty icon="cloud-offline-outline" title="載入失敗" body={error}><Button title="再試一次" onPress={() => void load(0)} /></Empty>
          : <Empty icon="cafe-outline" title="這裡沒有符合的店" body={FACTS.some((f) => filters[f.key]) || filters.openNow ? '附近的店可能還沒有人回報這些資訊。去過的話，到店家頁幫大家補一筆吧。' : active ? '放寬一點條件，也許好店就出現了。' : '換個關鍵字，或把範圍拉遠一點。'}>
              {active > 0 && <Button title="清除篩選" onPress={() => setFilters(NO_FILTERS)} />}
              {filters.radius < 10000 && !q && <Button kind="plain" title="擴大到 10 公里" onPress={() => setFilters((f) => ({ ...f, radius: 10000 }))} />}
            </Empty>
        }
        ListFooterComponent={cafes.length > 0 && !error ? (
          <Text accessibilityRole="link" onPress={() => void Linking.openURL('https://docs.overturemaps.org/attribution/')} style={s.credit}>店家基本資料：Overture Maps Foundation</Text>
        ) : undefined}
      />
      <FilterSheet open={sheet} value={filters} onChange={setFilters} onClose={() => setSheet(false)}
        resultText={loading ? '搜尋中…' : cafes.length ? `看 ${cafes.length}${hasMore ? '+' : ''} 家店` : '沒有符合的店'} />
    </View>
  )
  if (!wide) return list
  return <View style={{ flex: 1, flexDirection: 'row' }}>{list}<View style={{ flex: 1 }}>{map}</View></View>
}

const s = StyleSheet.create({
  top: { gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderColor: color.line },
  places: { flexDirection: 'row', gap: 8, paddingHorizontal: 16 },
  search: { marginHorizontal: 16, height: 48, borderRadius: 14, backgroundColor: color.wash, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14 },
  searchInput: { flex: 1, fontSize: 16, color: color.ink, height: 48 },
  notice: { backgroundColor: '#FFF3CF', color: color.ink, fontSize: 14, lineHeight: 21, paddingHorizontal: 16, paddingVertical: 10 },
  map: { height: 240 },
  side: { width: 420, flexShrink: 0, borderRightWidth: 1, borderColor: color.line },
  picks: { paddingTop: 18, gap: 10 },
  heading: { fontSize: 18, fontWeight: '800', color: color.ink, paddingHorizontal: 16 },
  pick: { width: 168, padding: 14, borderRadius: 18, backgroundColor: color.yellow, gap: 2 },
  pickScore: { fontSize: 30, fontWeight: '800', color: color.ink, fontVariant: ['tabular-nums'] },
  pickName: { fontSize: 16, fontWeight: '700', color: color.ink },
  pickMeta: { fontSize: 13, color: color.ink },
  credit: { textAlign: 'center', padding: 20, fontSize: 13, color: color.soft, textDecorationLine: 'underline' },
})
