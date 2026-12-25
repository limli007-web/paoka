import { Image } from 'expo-image'
import { router } from 'expo-router'
import { useState } from 'react'
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text } from 'react-native'
import { api, errorText } from '../api'
import { Button, Field, Message } from '../components/ui'
import { useSession } from '../session'
import { color } from '../theme'
import type { User } from '../types'

export default function Login() {
  const { signIn } = useSession()
  const [isNew, setIsNew] = useState(true)
  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit() {
    if (isNew && !displayName.trim()) return setError('請填暱稱')
    if (!/^\s*[^\s@]+@[^\s@]+\.[^\s@]+\s*$/.test(email)) return setError('Email 格式不正確')
    if (isNew && password.length < 8) return setError('密碼至少需要 8 個字')
    setBusy(true)
    setError(null)
    try {
      await signIn(await api<{ token: string; user: User }>('POST', isNew ? '/auth/register' : '/auth/login', isNew ? { email, password, displayName } : { email, password }))
      if (router.canGoBack()) router.back()
      else router.replace('/')
    } catch (e) { setError(errorText(e)) } finally { setBusy(false) }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 16 }} keyboardShouldPersistTaps="handled">
        <Image source={require('../../assets/icon.png')} style={{ width: 84, height: 84, borderRadius: 20 }} accessibilityLabel="跑咖" />
        <Text accessibilityRole="header" style={{ fontSize: 26, fontWeight: '800', color: color.ink }}>{isNew ? '建立跑咖帳號' : '歡迎回來'}</Text>
        {isNew && <Field label="暱稱" hint="會顯示在你的評論旁" value={displayName} onChangeText={setDisplayName} maxLength={30} autoComplete="nickname" />}
        <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete="email" />
        <Field label="密碼" hint={isNew ? '至少 8 個字' : undefined} value={password} onChangeText={setPassword} secureTextEntry autoComplete={isNew ? 'new-password' : 'current-password'} onSubmitEditing={() => void submit()} />
        <Message text={error} />
        <Button title={isNew ? '註冊' : '登入'} busy={busy} onPress={() => void submit()} />
        <Pressable accessibilityRole="button" onPress={() => { setIsNew(!isNew); setError(null) }} style={{ padding: 12, alignItems: 'center' }}>
          <Text style={{ fontSize: 16, color: color.green, fontWeight: '600' }}>{isNew ? '已經有帳號，直接登入' : '還沒有帳號，註冊一個'}</Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  )
}
