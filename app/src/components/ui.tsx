import { Ionicons } from '@expo/vector-icons'
import type { ComponentProps, ReactNode } from 'react'
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native'
import { color } from '../theme'

export type IconName = ComponentProps<typeof Ionicons>['name']

export function Button({ title, onPress, busy, kind = 'primary', icon }: {
  title: string; onPress: () => void; busy?: boolean; kind?: 'primary' | 'plain' | 'danger'; icon?: IconName
}) {
  const fg = kind === 'primary' ? color.white : kind === 'danger' ? color.red : color.ink
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={title} disabled={busy} onPress={onPress}
      style={({ pressed }) => [s.button, kind === 'primary' ? s.primary : s.plain, (pressed || busy) && s.dim]}>
      {busy ? <ActivityIndicator color={fg} /> : icon && <Ionicons name={icon} size={18} color={fg} />}
      <Text style={[s.buttonText, { color: fg }]}>{title}</Text>
    </Pressable>
  )
}

export function Chip({ label, on, onPress, icon }: { label: string; on: boolean; onPress: () => void; icon?: IconName }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: on }} aria-pressed={on} onPress={onPress} hitSlop={4} style={[s.chip, on && s.chipOn]}>
      {icon && <Ionicons name={icon} size={16} color={on ? color.white : color.ink} />}
      <Text style={[s.chipText, on && { color: color.white }]}>{label}</Text>
    </Pressable>
  )
}

export function Field({ label, hint, ...props }: TextInputProps & { label: string; hint?: string }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={s.label}>{label}</Text>
      <TextInput accessibilityLabel={label} placeholderTextColor="#6E7F77" {...props} style={[s.input, props.multiline && s.multiline]} />
      {hint && <Text style={s.hint}>{hint}</Text>}
    </View>
  )
}

export function Message({ text, tone = 'error' }: { text: string | null; tone?: 'error' | 'ok' }) {
  if (!text) return null
  return <Text accessibilityLiveRegion="polite" style={{ color: tone === 'error' ? color.red : color.green, fontSize: 15, lineHeight: 22 }}>{text}</Text>
}

export function Empty({ icon, title, body, children }: { icon: IconName; title: string; body: string; children?: ReactNode }) {
  return (
    <View style={s.empty}>
      <Ionicons name={icon} size={36} color={color.green} />
      <Text style={s.emptyTitle}>{title}</Text>
      <Text style={s.emptyBody}>{body}</Text>
      {children}
    </View>
  )
}

export function Stars({ value, onChange, size = 16 }: { value: number; onChange?: (n: number) => void; size?: number }) {
  const icon = (n: number) => <Ionicons name={n <= value ? 'star' : 'star-outline'} size={size} color={n <= value ? '#E0A500' : color.soft} />
  if (!onChange) return <View accessible accessibilityLabel={`${value} 顆星`} style={{ flexDirection: 'row' }}>{[1, 2, 3, 4, 5].map((n) => <View key={n}>{icon(n)}</View>)}</View>
  return (
    <View style={{ flexDirection: 'row', gap: 4 }}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Pressable key={n} accessibilityRole="button" accessibilityLabel={`${n} 顆星`} aria-pressed={n === value} onPress={() => onChange(n)} style={{ padding: 6 }}>{icon(n)}</Pressable>
      ))}
    </View>
  )
}

const s = StyleSheet.create({
  button: { minHeight: 48, borderRadius: 14, paddingHorizontal: 18, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
  primary: { backgroundColor: color.green },
  plain: { backgroundColor: color.white, borderWidth: 1, borderColor: color.line },
  dim: { opacity: 0.6 },
  buttonText: { fontSize: 16, fontWeight: '600' },
  chip: { minHeight: 40, paddingHorizontal: 14, borderRadius: 20, borderWidth: 1, borderColor: color.line, backgroundColor: color.white, flexDirection: 'row', gap: 6, alignItems: 'center' },
  chipOn: { backgroundColor: color.green, borderColor: color.green },
  chipText: { fontSize: 15, color: color.ink },
  label: { fontSize: 15, fontWeight: '600', color: color.ink },
  hint: { fontSize: 13, lineHeight: 19, color: color.soft },
  input: { minHeight: 48, borderRadius: 12, borderWidth: 1, borderColor: color.line, backgroundColor: color.white, paddingHorizontal: 14, fontSize: 16, color: color.ink },
  multiline: { minHeight: 110, paddingVertical: 12, textAlignVertical: 'top' },
  empty: { alignItems: 'center', gap: 10, paddingVertical: 40, paddingHorizontal: 24 },
  emptyTitle: { fontSize: 18, fontWeight: '700', color: color.ink },
  emptyBody: { fontSize: 15, lineHeight: 23, color: color.soft, textAlign: 'center' },
})
