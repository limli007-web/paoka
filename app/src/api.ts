import Constants from 'expo-constants'
import { Platform } from 'react-native'
import { storage } from './storage'

/** 開發時沒指定網址，就連到執行 expo start 的那台電腦，手機不必另外設定 IP */
const devHost = __DEV__ ? Constants.expoConfig?.hostUri?.split(':')[0] : undefined
export const API_URL = process.env.EXPO_PUBLIC_API_URL
  ?? (Platform.OS === 'web' && !__DEV__ ? `${window.location.origin}/api` // 正式網頁版與 API 同網址
    : `http://${devHost ?? 'localhost'}:3000`)
export const PRIVACY_URL = `${API_URL}/privacy`
export const TOKEN_KEY = 'paoka.token'

export class ApiError extends Error {
  constructor(readonly status: number, message: string) { super(message) }
}
export const errorText = (e: unknown) => (e instanceof ApiError ? e.message : '發生問題，請再試一次')

let onExpired = () => {}
export const setOnExpired = (fn: () => void) => { onExpired = fn }

type Method = 'GET' | 'POST' | 'PUT' | 'DELETE'
export async function api<T = void>(method: Method, path: string, body?: object | Uint8Array): Promise<T> {
  const token = await storage.get(TOKEN_KEY)
  const binary = body instanceof Uint8Array
  let res: Response
  try {
    res = await fetch(API_URL + path, {
      method,
      headers: {
        ...(token && { Authorization: `Bearer ${token}` }),
        ...(body && { 'Content-Type': binary ? 'image/jpeg' : 'application/json' }),
      },
      body: binary ? (body as unknown as BodyInit) : body && JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
    })
  } catch {
    throw new ApiError(0, '連不上伺服器，請檢查網路後再試')
  }
  if (res.status === 204) return undefined as T
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    if (res.status === 401 && token) onExpired()
    throw new ApiError(res.status, data.message ?? '發生問題，請再試一次')
  }
  return data as T
}

export function query(params: Record<string, string | number | boolean | undefined>): string {
  return new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined).map(([k, v]) => [k, String(v)])).toString()
}
