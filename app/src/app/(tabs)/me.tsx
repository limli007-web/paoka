import { Ionicons } from '@expo/vector-icons'
import { router } from 'expo-router'
import { useEffect, useState } from 'react'
import { Linking, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { api, errorText, PRIVACY_URL } from '../../api'
import { Button, Empty, Field, Message, type IconName } from '../../components/ui'
import { isNearbyOn, nearbySupported, startNearby, stopNearby } from '../../nearby'
import { useSession } from '../../session'
import { color } from '../../theme'

export default function Me() {
  const insets = useSafeAreaInsets()
  const { user, signOut } = useSession()
  const [nearby, setNearby] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => { void isNearbyOn().then(setNearby) }, [user])

  async function toggleNearby(on: boolean) {
    setNote(null)
    try {
      if (on) setNote(await startNearby())
      else await stopNearby()
    } catch {
      setNote('暫時無法開啟，請稍後再試。')
    }
    setNearby(await isNearbyOn())
  }
  async function deleteAccount() {
    setBusy(true)
    setError(null)
    try {
      await api('POST', '/me/delete', { password })
      setDeleting(false)
      setPassword('')
      await signOut()
    } catch (e) { setError(errorText(e)) } finally { setBusy(false) }
  }

  return (
    <ScrollView contentContainerStyle={{ paddingTop: insets.top, paddingBottom: 40, width: '100%', maxWidth: 720, alignSelf: 'center' }} keyboardShouldPersistTaps="handled">
      {!user ? (
        <Empty icon="person-circle-outline" title="加入跑咖" body="登入後可以評分、收藏，也能幫忙補齊店家資訊。">
          <Button title="登入或註冊" onPress={() => router.push('/login')} />
        </Empty>
      ) : (
        <>
          <View style={{ padding: 16, gap: 2 }}>
            <Text accessibilityRole="header" style={s.title}>{user.displayName}</Text>
            <Text style={s.soft}>{user.email}</Text>
          </View>
          {/* 瀏覽器無法在背景取得位置，網頁版不顯示這個開關 */}
          {Platform.OS !== 'web' && (
            <View style={s.row}>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={s.rowText}>附近高分推薦</Text>
                <Text style={s.soft}>{nearbySupported ? '走到 4.3 分以上的店附近時通知你，一天最多一則。你的位置不會被儲存。' : '目前的測試環境不支援背景定位，正式安裝的手機 app 才能使用。'}</Text>
                <Message text={note} />
              </View>
              <Switch accessibilityLabel="附近高分推薦" value={nearby} disabled={!nearbySupported} onValueChange={(v) => void toggleNearby(v)} trackColor={{ true: color.green }} />
            </View>
          )}
          {user.isAdmin && (
            <>
              <Row icon="checkmark-done-outline" label="審核用戶回報" onPress={() => router.push('/review-queue')} />
              <Row icon="flag-outline" label="處理被檢舉的評論" onPress={() => router.push('/reports')} />
              <Row icon="clipboard-outline" label="貼上貼文，建立店家資料" onPress={() => router.push('/edit')} />
            </>
          )}
          <Row icon="ban-outline" label="封鎖名單" onPress={() => router.push('/blocks')} />
          <Row icon="log-out-outline" label="登出" onPress={() => void signOut()} />
          {!deleting ? <Row icon="trash-outline" label="刪除帳號" danger onPress={() => setDeleting(true)} /> : (
            <View style={{ padding: 16, gap: 12 }}>
              <Text style={s.rowText}>刪除後無法復原，你的評分、評論和收藏會一併移除。</Text>
              <Field label="輸入密碼確認" secureTextEntry value={password} onChangeText={setPassword} />
              <Message text={error} />
              <Button kind="danger" title="永久刪除帳號" busy={busy} onPress={() => void deleteAccount()} />
              <Button kind="plain" title="保留帳號" onPress={() => setDeleting(false)} />
            </View>
          )}
        </>
      )}
      <Row icon="document-text-outline" label="隱私權政策與社群守則" onPress={() => void Linking.openURL(PRIVACY_URL)} />
      <Text style={[s.soft, { padding: 16 }]}>
        評分與評論只在跑咖內使用，不會影響 Google 評論。{'\n'}店家基本資料來自{' '}
        <Text accessibilityRole="link" style={{ textDecorationLine: 'underline' }} onPress={() => void Linking.openURL('https://docs.overturemaps.org/attribution/')}>Overture Maps Foundation（含 Meta、Foursquare、Microsoft、AllThePlaces）</Text>。
      </Text>
    </ScrollView>
  )
}

function Row({ icon, label, onPress, danger }: { icon: IconName; label: string; onPress: () => void; danger?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [s.row, pressed && { backgroundColor: color.wash }]}>
      <Ionicons name={icon} size={22} color={danger ? color.red : color.ink} />
      <Text style={[s.rowText, danger && { color: color.red }]}>{label}</Text>
    </Pressable>
  )
}

const s = StyleSheet.create({
  title: { fontSize: 26, fontWeight: '800', color: color.ink },
  soft: { fontSize: 14, lineHeight: 21, color: color.soft },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: 1, borderColor: color.line },
  rowText: { fontSize: 16, lineHeight: 23, color: color.ink },
})
