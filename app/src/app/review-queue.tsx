import { Image } from 'expo-image'
import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, FlatList, Text, View } from 'react-native'
import { api, API_URL, errorText } from '../api'
import { LABELS, showValue } from '../components/FactFields'
import { Button, Empty, Message } from '../components/ui'
import { color } from '../theme'
import type { Suggestion } from '../types'

export default function ReviewQueue() {
  const [items, setItems] = useState<Suggestion[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<number | null>(null)
  const load = useCallback(() => {
    api<{ suggestions: Suggestion[] }>('GET', '/admin/suggestions').then((r) => setItems(r.suggestions), (e) => setError(errorText(e)))
  }, [])
  useEffect(load, [load])

  async function decide(id: number, approve: boolean) {
    setBusy(id)
    setError(null)
    try { await api('POST', `/admin/suggestions/${id}`, { approve }) }
    catch (e) { setError(errorText(e)) }
    setBusy(null)
    load()
  }
  if (!items) return error ? <Empty icon="alert-circle-outline" title="無法載入" body={error} /> : <ActivityIndicator color={color.green} style={{ padding: 40 }} />
  return (
    <FlatList data={items} keyExtractor={(i) => String(i.id)} ListHeaderComponent={<Message text={error} />}
      ListEmptyComponent={<Empty icon="checkmark-circle-outline" title="都處理完了" body="有新回報時會出現在這裡。" />}
      renderItem={({ item }) => (
        <View style={{ padding: 16, gap: 10, borderBottomWidth: 1, borderColor: color.line }}>
          <Text style={{ fontSize: 17, fontWeight: '700', color: color.ink }}>{item.cafeName}</Text>
          {item.field === 'menuPhoto' ? <Image source={API_URL + item.value} style={{ height: 320, borderRadius: 12, backgroundColor: color.wash }} contentFit="contain" /> : (
            <Text style={{ fontSize: 16, lineHeight: 25, color: color.ink }}>
              {LABELS[item.field]}：<Text style={{ color: color.soft }}>{showValue(item.field, item.current)}</Text> → <Text style={{ fontWeight: '700' }}>{showValue(item.field, item.value)}</Text>
            </Text>
          )}
          <Text style={{ fontSize: 14, color: color.soft }}>由 {item.author ?? '已刪除的用戶'} 回報</Text>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}><Button title="採用" busy={busy === item.id} onPress={() => void decide(item.id, true)} /></View>
            <View style={{ flex: 1 }}><Button kind="danger" title="退回" busy={busy === item.id} onPress={() => void decide(item.id, false)} /></View>
          </View>
        </View>
      )} />
  )
}
