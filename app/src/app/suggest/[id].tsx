import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'
import * as ImagePicker from 'expo-image-picker'
import { useLocalSearchParams } from 'expo-router'
import { useEffect, useState } from 'react'
import { ActivityIndicator, ScrollView, Text } from 'react-native'
import { api, errorText } from '../../api'
import { FactFields, LABELS } from '../../components/FactFields'
import { Button, Message } from '../../components/ui'
import { color } from '../../theme'
import type { CafeDetail } from '../../types'

const KEYS = ['name', 'address', 'instagram', 'website', 'priceLevel', 'quiet', 'hasSockets', 'hasWifi', 'noTimeLimit', 'closed'] as const

export default function Suggest() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const [original, setOriginal] = useState<Record<string, string> | null>(null)
  const [value, setValue] = useState<Record<string, string>>({})
  const [message, setMessage] = useState<{ text: string; tone: 'ok' | 'error' } | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    api<CafeDetail>('GET', `/cafes/${id}`).then((c) => {
      const v = { ...Object.fromEntries(KEYS.map((k) => [k, c[k]?.toString() ?? ''])), hours: c.hoursText ?? '' }
      setOriginal(v)
      setValue(v)
    }, (e) => setMessage({ text: errorText(e), tone: 'error' }))
  }, [id])

  async function run(work: () => Promise<string>) {
    setBusy(true)
    setMessage(null)
    try { setMessage({ text: await work(), tone: 'ok' }) }
    catch (e) { setMessage({ text: errorText(e), tone: 'error' }) }
    finally { setBusy(false) }
  }

  const sendPhoto = () => run(async () => {
    const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: 'images' })
    if (picked.canceled) return ''
    const { uri, width, height } = picked.assets[0]
    // 縮小並重新編碼，同時去除照片內的拍攝位置
    const job = ImageManipulator.manipulate(uri)
    if (Math.max(width, height) > 1600) job.resize(width > height ? { width: 1600 } : { height: 1600 })
    const { base64 } = await (await job.renderAsync()).saveAsync({ format: SaveFormat.JPEG, compress: 0.8, base64: true })
    await api('POST', `/cafes/${id}/menu-photos`, Uint8Array.from(atob(base64!.replace(/^data:[^,]*,/, '')), (c) => c.charCodeAt(0)))
    return '照片已送出，審核後就會出現。'
  })

  const sendFacts = () => run(async () => {
    const changed = Object.entries(value).filter(([k, v]) => v.trim() !== '' && v !== original![k])
    if (!changed.length) return '沒有新的內容可以送出。'
    for (const [field, v] of changed) {
      try { await api('POST', `/cafes/${id}/suggestions`, { field, value: v }) }
      catch (e) {
        setMessage(null)
        throw Object.assign(e as Error, { message: `${LABELS[field]}：${errorText(e)}` })
      }
      setOriginal((o) => ({ ...o, [field]: v })) // 已送出的不重複送
    }
    return `謝謝！${changed.length} 項資訊已送出，審核後更新。`
  })

  if (!original) return message ? <Message text={message.text} /> : <ActivityIndicator color={color.green} style={{ padding: 40 }} />
  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 18, paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
      <Text style={{ fontSize: 15, lineHeight: 23, color: color.soft }}>改你知道的就好，管理員確認後會更新給大家。</Text>
      <Button kind="plain" icon="image-outline" title="上傳菜單照片" busy={busy} onPress={() => void sendPhoto()} />
      <FactFields value={value} onChange={setValue} />
      <Message text={message?.text ?? null} tone={message?.tone} />
      <Button title="送出" busy={busy} onPress={() => void sendFacts()} />
    </ScrollView>
  )
}
