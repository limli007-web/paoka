export type Point = { lat: number; lng: number }
export type User = { id: number; email: string; displayName: string; isAdmin: boolean }
export type Cafe = Point & {
  id: number
  name: string
  address: string | null
  /** null = 未知 */
  priceLevel: 1 | 2 | 3 | null
  quiet: boolean | null
  hasSockets: boolean | null
  hasWifi: boolean | null
  noTimeLimit: boolean | null
  votes: number
  score: number | null
  distance: number | null
  openNow: boolean | null
  minutesLeft: number | null
  isFavorite: boolean
  closed?: boolean
}
export type CafeDetail = Cafe & {
  website: string | null
  instagram: string | null
  closed: boolean
  hours: { day: string; text: string }[] | null
  hoursText: string | null
  menuPhotos: string[]
  links: string[]
  myReview: { stars: number; comment: string } | null
}
export type Review = { userId: number; author: string; stars: number; comment: string; updatedAt: string }
export type Suggestion = { id: number; field: string; value: string; current: string | null; cafeId: number; cafeName: string; author: string | null }
