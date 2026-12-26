import { Ionicons } from '@expo/vector-icons'
import { Tabs } from 'expo-router/js-tabs'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useWide } from '../../layout'
import { color } from '../../theme'

const TABS = [
  ['index', '探索', 'compass'],
  ['favorites', '收藏', 'heart'],
  ['me', '我的', 'person'],
] as const

export default function TabLayout() {
  const insets = useSafeAreaInsets()
  const wide = useWide()
  return (
    <Tabs screenOptions={{
      headerShown: false, tabBarActiveTintColor: color.green, tabBarInactiveTintColor: color.soft, tabBarActiveBackgroundColor: wide ? color.greenTint : undefined,
      tabBarLabelStyle: { fontSize: 12, lineHeight: 17 }, tabBarPosition: wide ? 'left' : 'bottom', tabBarLabelPosition: wide ? 'beside-icon' : 'below-icon',
      tabBarStyle: wide ? { width: 150, minWidth: 150 } : { height: 58 + insets.bottom }, sceneStyle: { backgroundColor: color.white },
    }}>
      {TABS.map(([name, title, icon]) => (
        <Tabs.Screen key={name} name={name} options={{
          title, tabBarIcon: ({ focused, color: tint }) => <Ionicons name={focused ? icon : `${icon}-outline`} size={24} color={tint as string} />,
        }} />
      ))}
    </Tabs>
  )
}
