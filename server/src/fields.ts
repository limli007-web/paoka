import type { PoolClient } from 'pg'
import { parseHours, type Span } from './hours.ts'

const text = (max: number) => (v: string) => (v.trim() && v.trim().length <= max ? v.trim() : null)
const yesNo = (v: string) => (v === 'true' ? true : v === 'false' ? false : null)

export function parseWebsite(v: string): string | null {
  const url = URL.parse(/^[a-z][a-z0-9+.-]*:/i.test(v.trim()) ? v.trim() : `https://${v.trim()}`)
  return url && /^https?:$/.test(url.protocol) && url.hostname.includes('.') && url.href.length <= 500 ? url.href : null
}
export function parseInstagram(v: string): string | null {
  const handle = v.trim().replace(/^(https?:\/\/)?(www\.)?instagram\.com\//i, '').replace(/^@/, '').replace(/[/?#].*$/, '')
  return /^[A-Za-z0-9._]{1,30}$/.test(handle) ? handle : null
}

/** 用戶可回報的欄位：資料庫欄位名、解析（null = 格式不對）、錯誤說明。欄位名只來自這張表，可安全拼進 SQL。 */
export const FIELDS: Record<string, { column: string; parse: (v: string) => string | number | boolean | null; hint: string }> = {
  name: { column: 'name', parse: text(100), hint: '店名需為 1–100 字' },
  address: { column: 'address', parse: text(200), hint: '地址需為 1–200 字' },
  hours: {
    column: 'hours_text',
    parse: (v) => (v.length <= 500 && parseHours(v) ? v.trim() : null),
    hint: '看不懂這個時間，請照範例填寫：週一至週五 08:00-18:00；週六、週日 10:00-20:00',
  },
  website: { column: 'website', parse: parseWebsite, hint: '請填 http 或 https 網址' },
  instagram: { column: 'instagram', parse: parseInstagram, hint: '請填 IG 帳號或個人頁網址' },
  priceLevel: { column: 'price_level', parse: (v) => (/^[123]$/.test(v) ? Number(v) : null), hint: '請選擇價位' },
  quiet: { column: 'quiet', parse: yesNo, hint: '請選擇是或否' },
  hasSockets: { column: 'has_sockets', parse: yesNo, hint: '請選擇是或否' },
  hasWifi: { column: 'has_wifi', parse: yesNo, hint: '請選擇是或否' },
  noTimeLimit: { column: 'no_time_limit', parse: yesNo, hint: '請選擇是或否' },
  closed: { column: 'closed', parse: yesNo, hint: '請選擇是或否' },
}

export async function saveHours(c: PoolClient, cafeId: number, spans: Span[] | null) {
  await c.query('delete from cafe_hours where cafe_id = $1', [cafeId])
  for (const s of spans ?? []) {
    await c.query('insert into cafe_hours values ($1, $2, $3) on conflict do nothing', [cafeId, s.opens, s.closes])
  }
}
