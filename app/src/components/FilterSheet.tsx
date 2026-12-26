import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { FACTS, PRICE, PRICE_HINT } from '../format'
import { color } from '../theme'
import { Button, Chip } from './ui'

export type Filters = {
  radius: number; price: number[]; minScore: number | null; sort: 'distance' | 'score'
  openNow: boolean; quiet: boolean; hasSockets: boolean; hasWifi: boolean; noTimeLimit: boolean
}
export const NO_FILTERS: Filters = {
  radius: 2000, price: [], minScore: null, sort: 'distance',
  openNow: false, quiet: false, hasSockets: false, hasWifi: false, noTimeLimit: false,
}
export const countFilters = (f: Filters) =>
  Number(f.radius !== NO_FILTERS.radius) + Number(f.price.length > 0) + Number(f.minScore !== null) + Number(f.sort !== 'distance')
  + Number(f.openNow) + FACTS.filter((x) => f[x.key]).length

const DISTANCES = [[500, '500 公尺'], [1000, '1 公里'], [2000, '2 公里'], [5000, '5 公里'], [10000, '10 公里']] as const

export function FilterSheet({ open, value, onChange, onClose, resultText }: {
  open: boolean; value: Filters; onChange: (f: Filters) => void; onClose: () => void; resultText: string
}) {
  const insets = useSafeAreaInsets()
  const set = (patch: Partial<Filters>) => onChange({ ...value, ...patch })
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose}>
      <View style={s.shade}>
      <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityLabel="關閉篩選" />
      <View style={[s.sheet, { paddingBottom: insets.bottom + 16 }]}>
        <View style={s.head}>
          <Text accessibilityRole="header" style={s.title}>找一家合適的</Text>
          <Pressable accessibilityRole="button" onPress={() => onChange(NO_FILTERS)} hitSlop={12}><Text style={s.reset}>全部清除</Text></Pressable>
        </View>
        <ScrollView contentContainerStyle={{ gap: 20, paddingBottom: 20 }}>
          <Group title="多遠以內">{DISTANCES.map(([m, label]) => <Chip key={m} label={label} on={value.radius === m} onPress={() => set({ radius: m })} />)}</Group>
          <Group title="每人花費">
            {[1, 2, 3].map((p) => (
              <Chip key={p} label={`${PRICE[p]}　${PRICE_HINT[p]}`} on={value.price.includes(p)}
                onPress={() => set({ price: value.price.includes(p) ? value.price.filter((x) => x !== p) : [...value.price, p] })} />
            ))}
          </Group>
          <Group title="環境" note="還沒有人回報的店不會出現在結果裡。">
            {FACTS.map((f) => <Chip key={f.key} label={f.label} icon={f.icon} on={value[f.key]} onPress={() => set({ [f.key]: !value[f.key] })} />)}
          </Group>
          <Group title="營業狀態"><Chip label="現在有開" on={value.openNow} onPress={() => set({ openNow: !value.openNow })} /></Group>
          <Group title="評分">
            {([[null, '不限'], [3.8, '3.8 以上'], [4, '4.0 以上'], [4.3, '4.3 以上']] as const).map(([v, label]) => (
              <Chip key={label} label={label} on={value.minScore === v} onPress={() => set({ minScore: v })} />
            ))}
          </Group>
          <Group title="排序">
            <Chip label="離我最近" on={value.sort === 'distance'} onPress={() => set({ sort: 'distance' })} />
            <Chip label="評分最高" on={value.sort === 'score'} onPress={() => set({ sort: 'score' })} />
          </Group>
        </ScrollView>
        <Button title={resultText} onPress={onClose} />
      </View>
      </View>
    </Modal>
  )
}

function Group({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 10 }}>
      <Text style={s.group}>{title}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{children}</View>
      {note && <Text style={{ fontSize: 13, color: color.soft }}>{note}</Text>}
    </View>
  )
}

const s = StyleSheet.create({
  shade: { flex: 1, backgroundColor: '#10291F88' },
  sheet: { maxHeight: '85%', width: '100%', maxWidth: 640, alignSelf: 'center', backgroundColor: color.white, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, gap: 16 },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 21, fontWeight: '800', color: color.ink },
  reset: { fontSize: 15, color: color.green, fontWeight: '600' },
  group: { fontSize: 15, fontWeight: '700', color: color.ink },
})
