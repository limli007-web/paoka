import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, FlatList, Text, View } from 'react-native'
import { api, errorText } from '../api'
import { Button, Empty, Message, Stars } from '../components/ui'
import { color } from '../theme'

type Report = { cafeId: number; userId: number; cafeName: string; author: string; stars: number; comment: string; reports: number; reasons: string[] }

export default function Reports() {
  const [items, setItems] = useState<Report[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const load = useCallback(() => {
    api<{ reports: Report[] }>('GET', '/admin/reports').then((r) => setItems(r.reports), (e) => setError(errorText(e)))
  }, [])
  useEffect(load, [load])

  async function decide(r: Report, remove: boolean) {
    setBusy(true)
    setError(null)
    try { await api('POST', `/admin/reports/${r.cafeId}/${r.userId}`, { remove }) } catch (e) { setError(errorText(e)) }
    setBusy(false)
    load()
  }
  if (!items) return error ? <Empty icon="alert-circle-outline" title="無法載入" body={error} /> : <ActivityIndicator color={color.green} style={{ padding: 40 }} />
  return (
    <FlatList data={items} keyExtractor={(r) => `${r.cafeId}-${r.userId}`} ListHeaderComponent={<Message text={error} />}
      ListEmptyComponent={<Empty icon="checkmark-circle-outline" title="沒有待處理的檢舉" body="有人檢舉評論時會出現在這裡。" />}
      renderItem={({ item }) => (
        <View style={{ padding: 16, gap: 10, borderBottomWidth: 1, borderColor: color.line }}>
          <Text style={{ fontSize: 14, color: color.red, fontWeight: '600' }}>{item.reports} 人檢舉：{item.reasons.join('、')}</Text>
          <Text style={{ fontSize: 17, fontWeight: '700', color: color.ink }}>{item.author} 對 {item.cafeName} 的評論</Text>
          <Stars value={item.stars} />
          <Text style={{ fontSize: 16, lineHeight: 25, color: color.ink }}>{item.comment || '（只有評分，沒有文字）'}</Text>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}><Button kind="danger" title="移除評論" busy={busy} onPress={() => void decide(item, true)} /></View>
            <View style={{ flex: 1 }}><Button kind="plain" title="保留評論" busy={busy} onPress={() => void decide(item, false)} /></View>
          </View>
        </View>
      )} />
  )
}
