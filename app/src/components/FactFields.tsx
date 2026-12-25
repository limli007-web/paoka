import { Text, View } from 'react-native'
import { FACTS, PRICE, PRICE_HINT } from '../format'
import { color } from '../theme'
import { Chip, Field } from './ui'

export const TEXT_FIELDS = [
  { key: 'name', label: '店名', hint: undefined },
  { key: 'address', label: '地址', hint: undefined },
  { key: 'hours', label: '營業時間', hint: '例：週一至週五 08:00-18:00；週六、週日 10:00-20:00；沒寫到的日子算公休' },
  { key: 'instagram', label: 'Instagram', hint: '帳號或個人頁網址' },
  { key: 'website', label: '網站', hint: undefined },
] as const
export const LABELS: Record<string, string> = {
  ...Object.fromEntries([...TEXT_FIELDS, ...FACTS].map((f) => [f.key, f.label])),
  priceLevel: '每人花費', closed: '已歇業', menuPhoto: '菜單照片',
}
export const showValue = (field: string, v: string | null) =>
  v === null || v === '' ? '未知' : field === 'priceLevel' ? PRICE_HINT[Number(v)] : v === 'true' ? '是' : v === 'false' ? '否' : v

/** 所有店家欄位的表單。值都是字串，空字串 = 未知。 */
export function FactFields({ value, onChange }: { value: Record<string, string>; onChange: (v: Record<string, string>) => void }) {
  const set = (key: string, v: string) => onChange({ ...value, [key]: v })
  const pick = (key: string, options: [string, string][]) => (
    <View key={key} style={{ gap: 8 }}>
      <Text style={{ fontSize: 15, fontWeight: '600', color: color.ink }}>{LABELS[key]}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {options.map(([v, label]) => <Chip key={v} label={label} on={(value[key] ?? '') === v} onPress={() => set(key, v)} />)}
      </View>
    </View>
  )
  return (
    <View style={{ gap: 18 }}>
      {TEXT_FIELDS.map((f) => (
        <Field key={f.key} label={f.label} hint={f.hint} value={value[f.key] ?? ''} onChangeText={(t) => set(f.key, t)}
          autoCapitalize="none" keyboardType={f.key === 'website' ? 'url' : 'default'} />
      ))}
      {pick('priceLevel', [['', '不確定'], ...[1, 2, 3].map((p): [string, string] => [String(p), `${PRICE[p]}　${PRICE_HINT[p]}`])])}
      {FACTS.map((f) => pick(f.key, [['', '不確定'], ['true', f.yes], ['false', f.no]]))}
      {pick('closed', [['false', '還在營業'], ['true', '已歇業']])}
    </View>
  )
}
