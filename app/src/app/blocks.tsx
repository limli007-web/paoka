import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, FlatList, Text, View } from 'react-native'
import { api, errorText } from '../api'
import { Button, Empty, Message } from '../components/ui'
import { color } from '../theme'

type Blocked = { id: number; displayName: string }

export default function Blocks() {
  const [users, setUsers] = useState<Blocked[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const load = useCallback(() => {
    api<{ users: Blocked[] }>('GET', '/blocks').then((r) => setUsers(r.users), (e) => setError(errorText(e)))
  }, [])
  useEffect(load, [load])
  const unblock = (id: number) => api('DELETE', `/blocks/${id}`).then(load, (e) => setError(errorText(e)))

  if (!users) return error ? <Empty icon="alert-circle-outline" title="無法載入" body={error} /> : <ActivityIndicator color={color.green} style={{ padding: 40 }} />
  return (
    <FlatList data={users} keyExtractor={(u) => String(u.id)} ListHeaderComponent={<Message text={error} />}
      ListEmptyComponent={<Empty icon="people-outline" title="沒有封鎖任何人" body="封鎖後，你不會看到對方的評論。" />}
      renderItem={({ item }) => (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderBottomWidth: 1, borderColor: color.line }}>
          <Text style={{ flex: 1, fontSize: 16, color: color.ink }}>{item.displayName}</Text>
          <Button kind="plain" title="解除封鎖" onPress={() => void unblock(item.id)} />
        </View>
      )} />
  )
}
