import { Ionicons } from '@expo/vector-icons'
import { Tabs } from 'expo-router/js-tabs'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { color } from '../../theme'

const TABS = [
  ['index', '探索', 'compass'],
  ['favorites', '收藏', 'heart'],
  ['me', '我的', 'person'],
] as const

export default function TabLayout() {
  const insets = useSafeAreaInsets()
  return (
    <Tabs screenOptions={{
      headerShown: false, tabBarActiveTintColor: color.green, tabBarInactiveTintColor: color.soft,
      tabBarLabelStyle: { fontSize: 12, lineHeight: 17 }, tabBarStyle: { height: 58 + insets.bottom }, sceneStyle: { backgroundColor: color.white },
    }}>
      {TABS.map(([name, title, icon]) => (
        <Tabs.Screen key={name} name={name} options={{
          title, tabBarIcon: ({ focused, color: tint }) => <Ionicons name={focused ? icon : `${icon}-outline`} size={24} color={tint as string} />,
        }} />
      ))}
    </Tabs>
  )
}
