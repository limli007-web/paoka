import { Ionicons } from '@expo/vector-icons'
import { Image } from 'expo-image'
import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router'
import { useCallback, useState } from 'react'
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { api, API_URL, errorText, query } from '../../api'
import { ScoreTile } from '../../components/CafeRow'
import { ReviewMenu } from '../../components/ReviewMenu'
import { Button, Empty, Field, Message, Stars, type IconName } from '../../components/ui'
import { useFavorite } from '../../favorite'
import { distanceText, FACTS, openText, PRICE, PRICE_HINT } from '../../format'
import { usePlace } from '../../place'
import { useSession } from '../../session'
import { color } from '../../theme'
import type { CafeDetail, Review } from '../../types'

const open = (url: string) => void Linking.openURL(url).catch(() => {})
const host = (url: string) => url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/.*$/, '')

export default function CafeScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { place } = usePlace()
  const { user } = useSession()
  const [cafe, setCafe] = useState<CafeDetail | null>(null)
  const [reviews, setReviews] = useState<{ reviews: Review[]; hasMore: boolean }>({ reviews: [], hasMore: false })
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      const [c, r] = await Promise.all([
        api<CafeDetail>('GET', `/cafes/${id}?${query(place?.point ?? {})}`),
        api<{ reviews: Review[]; hasMore: boolean }>('GET', `/cafes/${id}/reviews?limit=20`),
      ])
      setCafe(c)
      setReviews(r)
    } catch (e) { setError(errorText(e)) }
  }, [id, place, user])
  useFocusEffect(useCallback(() => { void load() }, [load]))

  async function more() {
    const next = await api<typeof reviews>('GET', `/cafes/${id}/reviews?limit=20&offset=${reviews.reviews.length}`).catch(() => null)
    if (next) setReviews({ reviews: [...reviews.reviews, ...next.reviews], hasMore: next.hasMore })
  }

  if (error && !cafe) return <Empty icon="cloud-offline-outline" title="打不開這家店" body={error}><Button title="再試一次" onPress={() => void load()} /></Empty>
  if (!cafe) return <ActivityIndicator color={color.green} style={{ padding: 40 }} />

  const known = FACTS.filter((f) => cafe[f.key] !== null)
  const name = encodeURIComponent(cafe.name)
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ headerRight: () => <Heart cafe={cafe} /> }} />
      <View style={s.head}>
        <View style={{ flex: 1, gap: 6 }}>
          <Text accessibilityRole="header" style={s.name}>{cafe.name}</Text>
          <Text style={[s.status, { color: cafe.closed || (cafe.minutesLeft ?? 999) <= 60 ? color.red : cafe.openNow ? color.green : color.soft }]}>
            {cafe.closed ? '已歇業' : openText(cafe)}
          </Text>
          {cafe.distance !== null && <Text style={s.soft}>{distanceText(cafe.distance)}</Text>}
        </View>
        <ScoreTile cafe={cafe} size={76} />
      </View>

      <View style={s.actions}>
        <Action icon="navigate" label="帶我去" onPress={() => open(`https://www.google.com/maps/dir/?api=1&destination=${cafe.lat},${cafe.lng}`)} />
        {cafe.instagram && <Action icon="logo-instagram" label="Instagram" onPress={() => open(`https://www.instagram.com/${cafe.instagram}/`)} />}
        {cafe.website && <Action icon={/facebook\.com/.test(cafe.website) ? 'logo-facebook' : 'globe-outline'} label={/facebook\.com/.test(cafe.website) ? 'Facebook' : '網站'} onPress={() => open(cafe.website!)} />}
      </View>

      {(known.length > 0 || cafe.priceLevel) && (
        <Section title="這家店的樣子">
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {cafe.priceLevel && <Text style={s.fact}>{PRICE[cafe.priceLevel]}　每人 {PRICE_HINT[cafe.priceLevel]}</Text>}
            {known.map((f) => <Text key={f.key} style={[s.fact, !cafe[f.key] && s.factNo]}>{cafe[f.key] ? f.yes : f.no}</Text>)}
          </View>
        </Section>
      )}

      <Section title="地址"><Text style={s.body}>{cafe.address ?? '還沒有地址，可以按「帶我去」看地圖位置。'}</Text></Section>

      <Section title="營業時間">
        {cafe.hours ? cafe.hours.map((h) => (
          <View key={h.day} style={{ flexDirection: 'row', gap: 16 }}><Text style={[s.body, { width: 48 }]}>{h.day}</Text><Text style={[s.body, { flex: 1 }]}>{h.text}</Text></View>
        )) : <Text style={s.body}>{cafe.hoursText ?? '還沒有人回報，出發前建議先確認。'}</Text>}
      </Section>

      <Section title="菜單">
        {cafe.menuPhotos.length ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
            {cafe.menuPhotos.map((p) => (
              <Pressable key={p} accessibilityRole="imagebutton" accessibilityLabel="放大菜單照片" onPress={() => open(API_URL + p)}>
                <Image source={API_URL + p} style={{ width: 150, height: 200, borderRadius: 12, backgroundColor: color.wash }} contentFit="cover" />
              </Pressable>
            ))}
          </ScrollView>
        ) : <Text style={s.body}>還沒有菜單照片。</Text>}
        <Button kind="plain" icon="create-outline" title="補充或修正資訊" onPress={() => router.push(user ? `/suggest/${cafe.id}` : '/login')} />
        {user?.isAdmin && <Button kind="plain" icon="construct-outline" title="直接編輯（管理員）" onPress={() => router.push(`/edit?id=${cafe.id}`)} />}
      </Section>

      <Section title="看看別人怎麼拍、怎麼說">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Action small icon="logo-instagram" label="IG 搜尋" onPress={() => open(`https://www.instagram.com/explore/search/keyword/?q=${name}`)} />
          <Action small icon="at" label="Threads 搜尋" onPress={() => open(`https://www.threads.com/search?q=${name}`)} />
          <Action small icon="logo-google" label="Google 地圖" onPress={() => open(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${cafe.name} ${cafe.address ?? ''}`)}`)} />
        </View>
        {cafe.links.map((l) => <Text key={l} accessibilityRole="link" onPress={() => open(l)} style={s.link}>相關貼文：{host(l)}</Text>)}
      </Section>

      <Section title="跑咖評價">
        <MyReview key={`${user?.id}-${cafe.myReview?.stars}`} cafe={cafe} onSaved={() => void load()} />
        {cafe.votes > 0 && cafe.votes < 10 && <Text style={s.soft}>目前只有 {cafe.votes} 票，分數會先靠近全站平均，票數越多越準。</Text>}
        {reviews.reviews.filter((r) => r.userId !== user?.id).map((r) => (
          <View key={r.userId} style={s.review}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={[s.body, { fontWeight: '700' }]}>{r.author}</Text><Stars value={r.stars} />
              <Text style={s.soft}>{new Date(r.updatedAt).toLocaleDateString('zh-TW')}</Text>
            </View>
            {r.comment !== '' && <Text style={s.body}>{r.comment}</Text>}
            <ReviewMenu cafeId={cafe.id} review={r} onHidden={() => void load()} />
          </View>
        ))}
        {reviews.hasMore && <Button kind="plain" title="看更多評價" onPress={() => void more()} />}
      </Section>
    </ScrollView>
  )
}

function Heart({ cafe }: { cafe: CafeDetail }) {
  const favorite = useFavorite(cafe)
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={favorite.on ? '取消收藏' : '收藏'} onPress={favorite.toggle} style={{ padding: 10, marginRight: 6 }}>
      <Ionicons name={favorite.on ? 'heart' : 'heart-outline'} size={26} color={favorite.on ? '#E5432D' : color.ink} />
    </Pressable>
  )
}

function MyReview({ cafe, onSaved }: { cafe: CafeDetail; onSaved: () => void }) {
  const { user } = useSession()
  const [stars, setStars] = useState(cafe.myReview?.stars ?? 0)
  const [comment, setComment] = useState(cafe.myReview?.comment ?? '')
  const [message, setMessage] = useState<{ text: string; tone: 'ok' | 'error' } | null>(null)
  const [busy, setBusy] = useState(false)

  async function send(remove = false) {
    setBusy(true)
    setMessage(null)
    try {
      if (remove) await api('DELETE', `/cafes/${cafe.id}/review`)
      else await api('PUT', `/cafes/${cafe.id}/review`, { stars, comment })
      if (remove) { setStars(0); setComment('') }
      setMessage({ text: remove ? '已刪除你的評價' : '謝謝你的評價！', tone: 'ok' })
      onSaved()
    } catch (e) { setMessage({ text: errorText(e), tone: 'error' }) } finally { setBusy(false) }
  }
  return (
    <View style={s.mine}>
      <Text style={[s.body, { fontWeight: '700' }]}>{cafe.myReview ? '你的評價' : '你去過嗎？點星星評分'}</Text>
      <Stars value={stars} size={32} onChange={(n) => (user ? setStars(n) : router.push('/login'))} />
      {stars > 0 && (
        <>
          <Field label="想說的話（可不填）" multiline maxLength={1000} value={comment} onChangeText={setComment} placeholder="咖啡、座位、氣氛如何？" />
          <Button title={cafe.myReview ? '更新評價' : '送出評價'} busy={busy} onPress={() => void send()} />
          {cafe.myReview && <Button kind="danger" title="刪除評價" busy={busy} onPress={() => void send(true)} />}
        </>
      )}
      <Message text={message?.text ?? null} tone={message?.tone} />
    </View>
  )
}

function Action({ icon, label, onPress, small }: { icon: IconName; label: string; onPress: () => void; small?: boolean }) {
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [small ? s.small : s.action, pressed && { opacity: 0.6 }]}>
      <Ionicons name={icon} size={small ? 16 : 20} color={color.green} /><Text style={s.actionText}>{label}</Text>
    </Pressable>
  )
}
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return <View style={s.section}><Text accessibilityRole="header" style={s.heading}>{title}</Text>{children}</View>
}

const s = StyleSheet.create({
  head: { flexDirection: 'row', gap: 16, padding: 16, alignItems: 'flex-start' },
  name: { fontSize: 26, lineHeight: 34, fontWeight: '800', color: color.ink },
  status: { fontSize: 16, fontWeight: '700' },
  soft: { fontSize: 14, lineHeight: 21, color: color.soft },
  body: { fontSize: 16, lineHeight: 25, color: color.ink },
  actions: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingBottom: 18 },
  action: { flex: 1, minHeight: 60, borderRadius: 14, backgroundColor: color.greenTint, alignItems: 'center', justifyContent: 'center', gap: 3 },
  small: { minHeight: 44, flexDirection: 'row', gap: 6, alignItems: 'center', paddingHorizontal: 12, borderRadius: 12, backgroundColor: color.greenTint },
  actionText: { fontSize: 14, fontWeight: '600', color: color.ink },
  section: { padding: 16, gap: 12, borderTopWidth: 1, borderColor: color.line },
  heading: { fontSize: 18, fontWeight: '800', color: color.ink },
  fact: { fontSize: 15, color: color.ink, backgroundColor: color.greenTint, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 10, overflow: 'hidden' },
  factNo: { backgroundColor: color.wash, color: color.soft },
  link: { fontSize: 15, lineHeight: 24, color: color.green, textDecorationLine: 'underline' },
  mine: { backgroundColor: color.wash, borderRadius: 16, padding: 14, gap: 10 },
  review: { gap: 4, paddingVertical: 8 },
})
