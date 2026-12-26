import { router, useFocusEffect } from 'expo-router'
import { useCallback, useState } from 'react'
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { api, errorText, query } from '../../api'
import { CafeRow } from '../../components/CafeRow'
import { Button, Empty } from '../../components/ui'
import { usePlace } from '../../place'
import { useSession } from '../../session'
import { color } from '../../theme'
import type { Cafe } from '../../types'

export default function Favorites() {
  const insets = useSafeAreaInsets()
  const { user } = useSession()
  const { place } = usePlace()
  const [cafes, setCafes] = useState<Cafe[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(() => {
    setError(null)
    if (!user) return setCafes(null)
    api<{ cafes: Cafe[] }>('GET', `/favorites?${query(place?.point ?? {})}`).then((r) => setCafes(r.cafes), (e) => setError(errorText(e)))
  }, [user, place])
  useFocusEffect(load)

  return (
    <View style={{ flex: 1, paddingTop: insets.top, width: '100%', maxWidth: 720, alignSelf: 'center' }}>
      <Text accessibilityRole="header" style={s.title}>我的收藏</Text>
      {!user ? <Empty icon="heart-outline" title="把喜歡的店留在這裡" body="登入後，點愛心就能收藏，換手機也不會不見。"><Button title="登入或註冊" onPress={() => router.push('/login')} /></Empty>
        : error ? <Empty icon="cloud-offline-outline" title="載入失敗" body={error}><Button title="再試一次" onPress={load} /></Empty>
        : !cafes ? <ActivityIndicator color={color.green} style={{ padding: 40 }} />
        : <FlatList data={cafes} keyExtractor={(c) => String(c.id)} renderItem={({ item }) => <CafeRow cafe={item} />}
            ListEmptyComponent={<Empty icon="heart-outline" title="還沒有收藏" body="看到想去的店，點一下愛心。"><Button title="去探索" onPress={() => router.navigate('/')} /></Empty>} />}
    </View>
  )
}
const s = StyleSheet.create({ title: { fontSize: 26, fontWeight: '800', color: color.ink, padding: 16 } })
