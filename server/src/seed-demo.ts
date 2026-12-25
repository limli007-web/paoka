/** 開發用假資料：店名都標「示範」，不是真實店家。不要在正式資料庫執行。 */
import { connect, migrate, transaction } from './db.ts'
import { saveHours } from './fields.ts'
import { parseHours } from './hours.ts'

const CENTERS = { 台北: [25.0478, 121.517], 台中: [24.1469, 120.6839] } as const
type Row = [name: string, dLat: number, dLng: number, hours: string | null, price: number | null, quiet: boolean | null, sockets: boolean | null, wifi: boolean | null, noLimit: boolean | null, stars: number[]]
const n = (count: number, stars: number) => Array<number>(count).fill(stars)
const ROWS: Row[] = [
  ['巷口慢慢來', 0.0022, 0.0018, '每天 00:00-24:00', 2, true, true, true, true, [...n(24, 5), ...n(6, 4)]],
  ['光合作用烘豆所', -0.003, 0.0026, '每天 00:00-24:00', 3, true, false, true, false, [...n(15, 5), ...n(9, 4), ...n(3, 3)]],
  ['二樓窗邊', 0.0045, -0.0031, '週一至週五 08:00-18:00；週六、週日 10:00-20:00', 1, false, true, true, true, [...n(4, 4), ...n(3, 3)]],
  ['月台咖啡', -0.0012, -0.0049, '每天 08:00-12:00', 1, null, null, true, null, []],
  ['深夜手沖', 0.0071, 0.0052, '每天 18:00-02:00', 2, true, true, null, true, [5, 5]],
  ['老宅與貓', -0.0068, 0.0009, null, null, null, null, null, null, [4]],
]
const COMMENTS = ['手沖很乾淨，尾韻像柑橘。', '靠窗座位有插座，坐了一下午。', '假日人多，建議平日早上來。', '']

const db = connect()
await migrate(db)
await transaction(db, async (c) => {
  await c.query(`delete from cafes where osm_id like 'demo/%'`)
  await c.query(`delete from users where email like 'demo%@example.invalid'`)
  const voters: number[] = []
  for (let i = 0; i < 30; i++) {
    const { rows } = await c.query(`insert into users (email, display_name, password_hash) values ($1, $2, '!:!') returning id`, [`demo${i}@example.invalid`, `示範用戶${i + 1}`])
    voters.push(rows[0].id)
  }
  for (const [city, [lat, lng]] of Object.entries(CENTERS)) {
    for (const [i, [name, dLat, dLng, hours, price, quiet, sockets, wifi, noLimit, stars]] of ROWS.entries()) {
      const { rows } = await c.query(
        `insert into cafes (osm_id, name, address, lat, lng, hours_text, price_level, quiet, has_sockets, has_wifi, no_time_limit)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning id`,
        [`demo/${city}/${i}`, `示範・${name}`, `${city}市示範路${i + 1}號`, lat + dLat, lng + dLng, hours, price, quiet, sockets, wifi, noLimit])
      await saveHours(c, rows[0].id, hours ? parseHours(hours) : null)
      for (const [v, s] of stars.entries()) await c.query('insert into reviews (cafe_id, user_id, stars, comment) values ($1,$2,$3,$4)', [rows[0].id, voters[v], s, COMMENTS[v] ?? ''])
    }
  }
})
await db.end()
console.log('已建立示範資料')
