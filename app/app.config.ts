import type { ExpoConfig } from 'expo/config'

const always = '開啟「附近高分推薦」後，跑咖會在你移動時查詢 1.5 公里內的高分咖啡廳並通知你。位置不會被儲存。'
const config: ExpoConfig = {
  name: '跑咖',
  slug: 'paoka',
  scheme: 'paoka',
  version: '1.0.0',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'light',
  ios: { bundleIdentifier: 'tw.paoka.app', infoPlist: { ITSAppUsesNonExemptEncryption: false } },
  android: {
    package: 'tw.paoka.app',
    adaptiveIcon: { backgroundColor: '#FFC629', foregroundImage: './assets/icon-foreground.png' },
  },
  web: { favicon: './assets/favicon.png' },
  plugins: [
    'expo-router',
    'expo-secure-store',
    'expo-image',
    ['expo-location', {
      locationWhenInUsePermission: '用來顯示你附近的咖啡廳與距離。',
      locationAlwaysAndWhenInUsePermission: always,
      locationAlwaysPermission: always,
      motionUsagePermission: false,
      isIosBackgroundLocationEnabled: true,
      isAndroidBackgroundLocationEnabled: true,
    }],
    ['expo-image-picker', { photosPermission: '用來上傳菜單照片。', cameraPermission: false, microphonePermission: false }],
    'expo-notifications',
    ['react-native-maps', { androidGoogleMapsApiKey: process.env.GOOGLE_MAPS_ANDROID_KEY }],
  ],
}
export default config
