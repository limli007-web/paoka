// 瀏覽器沒有背景定位
export const nearbySupported = false
export const isNearbyOn = async () => false
export const startNearby = async (): Promise<string | null> => '請使用手機 app'
export const stopNearby = async () => {}
export const useNearbyTap = () => {}
