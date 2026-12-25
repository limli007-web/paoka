import { Ionicons } from '@expo/vector-icons'
import { router } from 'expo-router'
import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { api, errorText } from '../api'
import { useSession } from '../session'
import { color } from '../theme'
import type { Review } from '../types'
import { Button, Chip, Message } from './ui'

// 與 server/src/moderation.ts 的 REASONS 相同
const REASONS = ['騷擾或仇恨', '不實或廣告', '洩漏個資', '其他不當內容']

/** 評論右上角的選單：檢舉或封鎖 */
export function ReviewMenu({ cafeId, review, onHidden }: { cafeId: number; review: Review; onHidden: () => void }) {
  const { user } = useSession()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function run(work: () => Promise<void>) {
    setBusy(true)
    setError(null)
    try { await work(); onHidden() } catch (e) { setError(errorText(e)) } finally { setBusy(false) }
  }
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={`檢舉或封鎖 ${review.author}`} hitSlop={12}
        onPress={() => (user ? setOpen(!open) : router.push('/login'))} style={{ position: 'absolute', right: 0, top: 8, padding: 4, zIndex: 1 }}>
        <Ionicons name={open ? 'close' : 'ellipsis-horizontal'} size={20} color={color.soft} />
      </Pressable>
      {open && (
        <View style={{ gap: 10, padding: 14, marginTop: 6, borderRadius: 16, backgroundColor: color.wash }}>
          <Text style={{ fontSize: 15, fontWeight: '600', color: color.ink }}>檢舉這則評論的原因</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {REASONS.map((reason) => <Chip key={reason} label={reason} on={false} onPress={() => { if (!busy) void run(() => api('POST', `/cafes/${cafeId}/reviews/${review.userId}/report`, { reason })) }} />)}
          </View>
          <Text style={{ fontSize: 14, lineHeight: 21, color: color.soft }}>送出後你就不會再看到這則評論，管理員會進一步處理。</Text>
          <Button kind="danger" title={`封鎖 ${review.author}`} busy={busy} onPress={() => void run(() => api('PUT', `/blocks/${review.userId}`))} />
          <Message text={error} />
        </View>
      )}
    </>
  )
}
