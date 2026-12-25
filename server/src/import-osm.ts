import { pathToFileURL } from 'node:url'
import { CITIES } from './cities.ts'
import { connect, migrate, transaction, type Db } from './db.ts'
import { parseInstagram, parseWebsite, saveHours } from './fields.ts'
import { parseHours } from './hours.ts'

const query = (iso: string) => `[out:json][timeout:120];
area["ISO3166-2"="${iso}"]->.city;
nwr["amenity"="cafe"](area.city);
out center tags;`

export type OsmElement = {
  type: string; id: number; lat?: number; lon?: number
  center?: { lat: number; lon: number }; tags?: Record<string, string>
}

export function toCafe(e: OsmElement) {
  const t = e.tags ?? {}
  const lat = e.lat ?? e.center?.lat
  const lng = e.lon ?? e.center?.lon
  const name = (t['name:zh-Hant'] ?? t['name:zh'] ?? t.name)?.trim()
  if (!name || lat === undefined || lng === undefined) return null
  const parts = ['addr:city', 'addr:district', 'addr:street'].map((k) => t[k] ?? '').join('')
  const number = t['addr:housenumber']
  const lane = [t['addr:lane'] && `${t['addr:lane']}巷`, t['addr:alley'] && `${t['addr:alley']}弄`].filter(Boolean).join('')
  const link = t['contact:instagram'] ?? t.instagram
  const site = t.website ?? t['contact:website']
  const isIg = !!site && /instagram\.com\//i.test(site)
  const wifi = t.internet_access
  return {
    osm_id: `${e.type}/${e.id}`,
    name, lat, lng,
    address: t['addr:full'] ?? (t['addr:street'] ? `${parts}${lane}${number ? number.replace(/號?$/, '號') : ''}` : null),
    website: site && !isIg ? parseWebsite(site) : null,
    instagram: link ? parseInstagram(link) : isIg ? parseInstagram(site) : null,
    hours_text: t.opening_hours ?? null,
    has_wifi: wifi === 'wlan' || wifi === 'yes' ? true : wifi === 'no' ? false : null,
  }
}

export async function importCafes(db: Db, elements: OsmElement[]) {
  const cafes = elements.map(toCafe).filter((c) => c !== null)
  await transaction(db, async (c) => {
    for (const cafe of cafes) {
      const cols = Object.keys(cafe)
      const updates = cols.slice(1).map((k) =>
        `${k} = case when '${k}' = any(cafes.reviewed_fields) then cafes.${k} else excluded.${k} end`)
      const { rows } = await c.query(
        `insert into cafes (${cols}) values (${cols.map((_, i) => `$${i + 1}`)})
         on conflict (osm_id) do update set ${updates} returning id, hours_text`,
        Object.values(cafe),
      )
      await saveHours(c, rows[0].id, rows[0].hours_text && parseHours(rows[0].hours_text))
    }
  })
  return cafes.length
}

async function download(iso: string): Promise<OsmElement[]> {
  const res = await fetch(process.env.OVERPASS_URL ?? 'https://overpass-api.de/api/interpreter', {
    method: 'POST',
    headers: { 'User-Agent': 'cafe-importer/1.0' },
    body: new URLSearchParams({ data: query(iso) }),
  })
  if (!res.ok) throw new Error(`Overpass 回應 ${res.status}`)
  const { elements, remark } = (await res.json()) as { elements: OsmElement[]; remark?: string }
  if (remark) throw new Error(`Overpass 沒有完成查詢：${remark}`)
  return elements
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const db = connect()
  await migrate(db)
  for (const { name, iso } of CITIES) {
    const elements = await download(iso)
    console.log(`${name}：OSM 回傳 ${elements.length} 筆，匯入 ${await importCafes(db, elements)} 家`)
  }
  await db.end()
}
