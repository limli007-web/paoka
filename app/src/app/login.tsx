import { Image } from 'expo-image'
import { router } from 'expo-router'
import { useState } from 'react'
import { KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, Text } from 'react-native'
import { api, errorText, PRIVACY_URL } from '../api'
import { Button, Field, Message } from '../components/ui'
import { useSession } from '../session'
import { color } from '../theme'
import type { User } from '../types'

type Mode = 'register' | 'login' | 'forgot' | 'reset'
const TEXT: Record<Mode, { title: string; button: string }> = {
  register: { title: '建立跑咖帳號', button: '註冊' },
  login: { title: '歡迎回來', button: '登入' },
  forgot: { title: '重設密碼', button: '寄驗證碼給我' },
  reset: { title: '輸入驗證碼', button: '更新密碼並登入' },
}

export default function Login() {
  const { signIn } = useSession()
  const [mode, setMode] = useState<Mode>('register')
  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const newPassword = mode === 'register' || mode === 'reset'
  const go = (next: Mode) => { setMode(next); setError(null); setPassword('') }

  async function submit() {
    if (mode === 'register' && !displayName.trim()) return setError('請填暱稱')
    if (!/^\s*[^\s@]+@[^\s@]+\.[^\s@]+\s*$/.test(email)) return setError('Email 格式不正確')
    if (mode === 'reset' && !/^\s*\d{8}\s*$/.test(code)) return setError('驗證碼是 8 位數字')
    if (newPassword && password.length < 8) return setError('密碼至少需要 8 個字')
    setBusy(true)
    setError(null)
    try {
      if (mode === 'forgot') {
        await api('POST', '/auth/forgot', { email })
        return go('reset')
      }
      const [path, body] = mode === 'register' ? ['/auth/register', { email, password, displayName }]
        : mode === 'login' ? ['/auth/login', { email, password }]
        : ['/auth/reset', { email, code, password }]
      await signIn(await api<{ token: string; user: User }>('POST', path, body))
      if (router.canGoBack()) router.back()
      else router.replace('/')
    } catch (e) { setError(errorText(e)) } finally { setBusy(false) }
  }

  const link = (title: string, next: Mode) => (
    <Pressable accessibilityRole="button" onPress={() => go(next)} style={{ padding: 10, alignItems: 'center' }}>
      <Text style={{ fontSize: 16, color: color.green, fontWeight: '600' }}>{title}</Text>
    </Pressable>
  )
  const note = { fontSize: 14, lineHeight: 21, color: color.soft }
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 16 }} keyboardShouldPersistTaps="handled">
        <Image source={require('../../assets/icon.png')} style={{ width: 84, height: 84, borderRadius: 20 }} accessibilityLabel="跑咖" />
        <Text accessibilityRole="header" style={{ fontSize: 26, fontWeight: '800', color: color.ink }}>{TEXT[mode].title}</Text>
        {mode === 'reset' && <Text style={note}>如果 {email.trim()} 註冊過，幾分鐘內會收到驗證碼，15 分鐘內有效。沒看到請檢查垃圾郵件。</Text>}
        {mode === 'register' && <Field label="暱稱" hint="會顯示在你的評論旁" value={displayName} onChangeText={setDisplayName} maxLength={30} autoComplete="nickname" />}
        {mode !== 'reset' && <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete="email" />}
        {mode === 'reset' && <Field label="驗證碼" value={code} onChangeText={setCode} keyboardType="number-pad" autoComplete="one-time-code" maxLength={8} />}
        {mode !== 'forgot' && <Field label={mode === 'reset' ? '新密碼' : '密碼'} hint={newPassword ? '至少 8 個字' : undefined} value={password} onChangeText={setPassword} secureTextEntry autoComplete={newPassword ? 'new-password' : 'current-password'} onSubmitEditing={() => void submit()} />}
        <Message text={error} />
        <Button title={TEXT[mode].button} busy={busy} onPress={() => void submit()} />
        {mode === 'register' && (
          <Text style={note}>註冊即表示你同意<Text accessibilityRole="link" style={{ color: color.green, textDecorationLine: 'underline' }} onPress={() => void Linking.openURL(PRIVACY_URL)}>隱私權政策與社群守則</Text>。</Text>
        )}
        {mode === 'register' && link('已經有帳號，直接登入', 'login')}
        {mode === 'login' && link('忘記密碼', 'forgot')}
        {mode === 'login' && link('還沒有帳號，註冊一個', 'register')}
        {mode === 'forgot' && link('想起來了，回到登入', 'login')}
        {mode === 'reset' && link('沒收到，重新寄送', 'forgot')}
      </ScrollView>
    </KeyboardAvoidingView>
  )
}
