import * as SecureStore from 'expo-secure-store'
import { Platform } from 'react-native'

// AFTER_FIRST_UNLOCK：手機鎖定時，背景推薦仍讀得到登入狀態
const options = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK }
const web = Platform.OS === 'web'

export const storage = {
  async get(key: string): Promise<string | null> {
    if (web) return typeof localStorage === 'undefined' ? null : localStorage.getItem(key)
    return SecureStore.getItemAsync(key, options)
  },
  async set(key: string, value: string | null): Promise<void> {
    if (web) return value === null ? localStorage.removeItem(key) : localStorage.setItem(key, value)
    return value === null ? SecureStore.deleteItemAsync(key, options) : SecureStore.setItemAsync(key, value, options)
  },
}
