import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { connect, migrate, transaction, type Db } from './db.ts'
import { parseInstagram, parseWebsite } from './fields.ts'

/** data/cafes.json 的一筆，由 scripts/fetch_overture.py 產生 */
export type SourceCafe = {
  id: string; name: string; address: string | null; lat: number; lng: number; instagram: string | null; website: string | null
}

/** 可重複執行：更新既有店家，但不動用戶回報或管理員改過的欄位。 */
export async function importSource(db: Db, cafes: SourceCafe[]) {
  await transaction(db, async (c) => {
    for (const s of cafes) {
      const cafe = {
        source_id: s.id, name: s.name, address: s.address, lat: s.lat, lng: s.lng,
        instagram: s.instagram && parseInstagram(s.instagram), website: s.website && parseWebsite(s.website),
      }
      const cols = Object.keys(cafe)
      const updates = cols.slice(1).map((k) => `${k} = case when '${k}' = any(cafes.reviewed_fields) then cafes.${k} else excluded.${k} end`)
      await c.query(
        `insert into cafes (${cols}) values (${cols.map((_, i) => `$${i + 1}`)}) on conflict (source_id) do update set ${updates}`,
        Object.values(cafe),
      )
    }
  })
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const cafes = JSON.parse(readFileSync(new URL('../data/cafes.json', import.meta.url), 'utf8')) as SourceCafe[]
  const db = connect()
  await migrate(db)
  await importSource(db, cafes)
  await db.end()
  console.log(`已匯入 ${cafes.length} 家咖啡廳`)
}
