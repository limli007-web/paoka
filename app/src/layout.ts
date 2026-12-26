import { Platform, useWindowDimensions } from 'react-native'

/** 電腦或橫放平板的瀏覽器：左邊列表、右邊地圖 */
export function useWide(): boolean {
  const { width } = useWindowDimensions()
  return Platform.OS === 'web' && width >= 900
}
