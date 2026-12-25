import * as Location from 'expo-location'
import { router, useLocalSearchParams } from 'expo-router'
import { useEffect, useState } from 'react'
import { Platform, ScrollView, Text, View } from 'react-native'
import { api, errorText } from '../api'
import { FactFields } from '../components/FactFields'
import { Button, Chip, Field, Message } from '../components/ui'
import { color } from '../theme'

type Match = { id: number; name: string; address: string | null }
type Values = Record<string, string>

/** 管理員：貼上貼文自動填欄位，確認後新增或更新店家 */
export default function Edit() {
  const params = useLocalSearchParams<{ id?: string }>()
  const [id, setId] = useState<number | null>(params.id ? Number(params.id) : null)
  const [post, setPost] = useState('')
  const [source, setSource] = useState('')
  const [matches, setMatches] = useState<Match[]>([])
  const [original, setOriginal] = useState<Values>({})
  const [value, setValue] = useState<Values | null>(null)
  const [found, setFound] = useState<Values>({})
  const [position, setPosition] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function run(work: () => Promise<void>) {
    setBusy(true)
    setError(null)
    try { await work() } catch (e) { setError(errorText(e)) } finally { setBusy(false) }
  }
  /** 貼文找到的內容只填進空白欄位，不蓋掉既有資料 */
  async function choose(cafeId: number | null, facts: Values) {
    const current: Values = cafeId ? (await api<{ fields: Values }>('GET', `/admin/cafe?id=${cafeId}`)).fields : { closed: 'false' }
    setId(cafeId)
    setOriginal(cafeId ? current : {})
    setValue({ ...current, ...Object.fromEntries(Object.entries(facts).filter(([k, v]) => v && !current[k])) })
  }
  useEffect(() => { if (id) void run(() => choose(id, {})) }, [])

  const extract = () => run(async () => {
    const r = await api<{ fields: Values; matches: Match[] }>('POST', '/admin/extract', { text: post })
    setFound(r.fields)
    setMatches(r.matches)
    await choose(id ?? r.matches[0]?.id ?? null, r.fields)
  })
  const locate = () => run(async () => {
    const [hit] = await Location.geocodeAsync(value?.address ?? '')
    if (hit) setPosition(`${hit.latitude.toFixed(6)}, ${hit.longitude.toFixed(6)}`)
    else setError('找不到這個地址，請從 Google 地圖複製座標')
  })
  const save = () => run(async () => {
    const [lat, lng] = position.split(/[,，\s]+/).map(Number)
    if (!id && !(Number.isFinite(lat) && Number.isFinite(lng) && position.trim())) return setError('請填座標，例如 24.1469, 120.6839')
    const fields = Object.fromEntries(Object.entries(value!).filter(([k, v]) => v !== (original[k] ?? '')))
    const saved = await api<{ id: number }>('POST', '/admin/cafe', { ...(id ? { id } : { lat, lng }), fields, sourceUrl: source })
    router.replace(`/cafe/${saved.id}`)
  })

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 18, paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
      <Field label="貼上貼文內容" multiline value={post} onChangeText={setPost} placeholder="IG Reels 說明、Threads、論壇食記、Google 商家文字都可以"
        hint="會找出店名、地址、時間、價位、IG 與環境。存檔前請確認一次。" />
      <Field label="原文連結" value={source} onChangeText={setSource} autoCapitalize="none" keyboardType="url" hint="會附在店家頁，註明出處" />
      <Button kind={value ? 'plain' : 'primary'} icon="sparkles-outline" title="自動填欄位" busy={busy} onPress={() => (post.trim() ? void extract() : setError('先貼上一段文字'))} />
      {matches.length > 0 && (
        <View style={{ gap: 8 }}>
          <Text style={{ fontSize: 15, fontWeight: '600', color: color.ink }}>這是哪一家？</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {matches.map((m) => <Chip key={m.id} label={m.address ? `${m.name}（${m.address}）` : m.name} on={id === m.id} onPress={() => void run(() => choose(m.id, found))} />)}
            <Chip label="新的店" on={id === null} onPress={() => void run(() => choose(null, found))} />
          </View>
        </View>
      )}
      {!value ? <Button kind="plain" title="不貼貼文，手動新增" onPress={() => void choose(null, {})} /> : (
        <>
          <FactFields value={value} onChange={setValue} />
          {!id && <Field label="座標" value={position} onChangeText={setPosition} placeholder="24.1469, 120.6839" hint="在 Google 地圖長按店家位置即可複製" />}
          {!id && Platform.OS !== 'web' && <Button kind="plain" icon="location-outline" title="用地址找座標" busy={busy} onPress={() => void locate()} />}
        </>
      )}
      <Message text={error} />
      {value && <Button title={id ? '儲存修改' : '新增店家'} busy={busy} onPress={() => void save()} />}
    </ScrollView>
  )
}
