import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { View } from 'react-native'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { useNearbyTap } from '../nearby'
import { PlaceProvider } from '../place'
import { SessionProvider } from '../session'
import { color } from '../theme'

/** 從分享連結直接開啟店家頁時，仍能返回首頁 */
export const unstable_settings = { initialRouteName: '(tabs)' }

/** 大螢幕上把單欄頁面限制在好讀的寬度 */
const column = { width: '100%', maxWidth: 720, alignSelf: 'center' } as const

export default function Root() {
  useNearbyTap()
  return (
    <SafeAreaProvider>
      <SessionProvider>
        <PlaceProvider>
          <StatusBar style="dark" />
          <Stack screenOptions={{
            headerTintColor: color.ink, headerShadowVisible: false, headerBackButtonDisplayMode: 'minimal',
            headerStyle: { backgroundColor: color.white }, contentStyle: { backgroundColor: color.white },
          }} screenLayout={({ children, route }) => (route.name === '(tabs)' ? children : <View style={{ flex: 1, ...column }}>{children}</View>)}>
            <Stack.Screen name="(tabs)" options={{ headerShown: false, title: '跑咖' }} />
            <Stack.Screen name="cafe/[id]" options={{ title: '' }} />
            <Stack.Screen name="login" options={{ title: '', presentation: 'modal' }} />
            <Stack.Screen name="suggest/[id]" options={{ title: '補充資訊' }} />
            <Stack.Screen name="review-queue" options={{ title: '待審核回報' }} />
            <Stack.Screen name="reports" options={{ title: '被檢舉的評論' }} />
            <Stack.Screen name="blocks" options={{ title: '封鎖名單' }} />
            <Stack.Screen name="edit" options={{ title: '編輯店家' }} />
          </Stack>
        </PlaceProvider>
      </SessionProvider>
    </SafeAreaProvider>
  )
}
