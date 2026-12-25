import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { useNearbyTap } from '../nearby'
import { PlaceProvider } from '../place'
import { SessionProvider } from '../session'
import { color } from '../theme'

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
          }}>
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
