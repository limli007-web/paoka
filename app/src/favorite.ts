import { router } from 'expo-router'
import { useEffect, useState } from 'react'
import { api } from './api'
import { useSession } from './session'
import type { Cafe } from './types'

/** 先更新畫面再送出，失敗就還原 */
export function useFavorite(cafe: Pick<Cafe, 'id' | 'isFavorite'>) {
  const { user } = useSession()
  const [on, setOn] = useState(cafe.isFavorite)
  const [busy, setBusy] = useState(false)
  useEffect(() => setOn(cafe.isFavorite), [cafe.id, cafe.isFavorite])

  async function toggle() {
    if (!user) return router.push('/login')
    if (busy) return
    setBusy(true)
    setOn(!on)
    await api(on ? 'DELETE' : 'PUT', `/favorites/${cafe.id}`).catch(() => setOn(on))
    setBusy(false)
  }
  return { on, toggle }
}
