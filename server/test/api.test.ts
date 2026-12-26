import assert from 'node:assert/strict'
import { mkdtempSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, beforeEach, test } from 'node:test'
import { buildApp } from '../src/app.ts'
import { connect, migrate } from '../src/db.ts'
import { extractFacts } from '../src/extract.ts'
import { importSource } from '../src/import.ts'
import { importCafes, toCafe } from '../src/import-osm.ts'

const db = connect(process.env.TEST_DATABASE_URL ?? 'postgres://paoka:paoka@localhost/paoka_test')
const uploads = mkdtempSync(join(tmpdir(), 'paoka-'))
let clock = new Date('2026-12-28T04:00:00Z') // 週一 12:00 台北
let app: Awaited<ReturnType<typeof buildApp>>
const mails: { to: string; text: string }[] = []
const HERE = { lat: 25.05, lng: 121.52 }

before(async () => {
  await migrate(db)
  app = await buildApp({ db, now: () => clock, uploads, rateLimits: false, sendMail: async (to, _s, text) => { mails.push({ to, text }) } })
})
after(async () => { await app.close(); await db.end() })
beforeEach(async () => {
  clock = new Date('2026-12-28T04:00:00Z')
  await db.query('truncate users, cafes restart identity cascade')
})

async function call(method: 'GET' | 'PUT' | 'POST' | 'DELETE', url: string, token?: string, body?: object | Buffer, type?: string) {
  const res = await app.inject({
    method, url, ...(body && { payload: body }),
    headers: { ...(token && { authorization: `Bearer ${token}` }), ...(type && { 'content-type': type }) },
  })
  return { status: res.statusCode, body: res.body ? res.json() : null }
}
async function signUp(name: string): Promise<string> {
  const r = await call('POST', '/auth/register', undefined, { email: `${name}@example.com`, password: 'password1', displayName: name })
  assert.equal(r.status, 201)
  return r.body.token
}
async function cafe(name: string, extra: Record<string, unknown> = {}): Promise<number> {
  const row = { name, ...HERE, ...extra }
  const cols = Object.keys(row)
  const { rows } = await db.query(`insert into cafes (${cols}) values (${cols.map((_, i) => `$${i + 1}`)}) returning id`, Object.values(row))
  return rows[0].id
}
async function votes(cafeId: number, stars: number[]) {
  for (const s of stars) {
    await db.query(
      `with u as (insert into users (email, display_name, password_hash) values (gen_random_uuid() || '@x.tw', 'v', 'x') returning id)
       insert into reviews (cafe_id, user_id, stars) select $1, id, $2 from u`, [cafeId, s])
  }
}
const list = async (query = '', token?: string) =>
  (await call('GET', `/cafes?lat=${HERE.lat}&lng=${HERE.lng}${query}`, token)).body.cafes as { id: number; name: string; score: number | null; votes: number; distance: number; openNow: boolean | null }[]
const names = async (query = '') => (await list(query)).map((c) => c.name)

test('註冊、登入、登出、刪除帳號', async () => {
  const token = await signUp('amy')
  assert.equal((await call('GET', '/me', token)).body.displayName, 'amy')
  assert.equal((await call('POST', '/auth/register', undefined, { email: 'AMY@example.com', password: 'password1', displayName: 'x' })).status, 409)
  assert.equal((await call('POST', '/auth/login', undefined, { email: 'amy@example.com', password: 'wrong' })).status, 401)
  const second = (await call('POST', '/auth/login', undefined, { email: ' Amy@Example.com', password: 'password1' })).body
  assert.equal(second.user.hash, undefined)
  await call('POST', '/auth/logout', token)
  assert.equal((await call('GET', '/me', token)).status, 401)

  const id = await cafe('A')
  await call('PUT', `/cafes/${id}/review`, second.token, { stars: 5 })
  assert.equal((await call('POST', '/me/delete', second.token, { password: 'nope' })).status, 403)
  assert.equal((await call('POST', '/me/delete', second.token, { password: 'password1' })).status, 204)
  assert.equal((await list())[0]!.votes, 0)
})

test('附近：依距離排序、半徑、已歇業不出現', async () => {
  await cafe('遠', { lat: 25.059 }) // 約 1 km
  await cafe('近', { lat: 25.051 })
  await cafe('半徑外', { lat: 25.08 })
  await cafe('倒了', { closed: true })
  assert.deepEqual(await names(), ['近', '遠'])
  const far = (await list())[1]!
  assert.ok(Math.abs(far.distance - 1001) < 3, String(far.distance))
  assert.equal((await call('GET', '/cafes')).status, 400)
})

test('分數為貝氏平均：50 票 4.6 勝過 2 票 5.0', async () => {
  const few = await cafe('兩票')
  const many = await cafe('五十票')
  await votes(few, [5, 5])
  await votes(many, [...Array(30).fill(5), ...Array(20).fill(4)])
  const ranked = await list('&sort=score')
  assert.deepEqual(ranked.map((c) => c.name), ['五十票', '兩票'])
  assert.deepEqual(ranked.map((c) => c.score!.toFixed(2)), ['4.47', '4.00'])
})

test('篩選：未知不算符合，搜尋把 % _ 當文字', async () => {
  await cafe('安靜平價', { quiet: true, price_level: 1, has_sockets: true, has_wifi: true, no_time_limit: true, address: '大安區' })
  await cafe('吵鬧高價', { quiet: false, price_level: 3 })
  await cafe('未知100%')
  assert.deepEqual(await names('&quiet=true'), ['安靜平價'])
  assert.deepEqual(await names('&sockets=true&wifi=true&noTimeLimit=true'), ['安靜平價'])
  assert.deepEqual(await names('&price=2,3'), ['吵鬧高價'])
  assert.deepEqual(await names('&minScore=1'), [])
  assert.deepEqual(await names('&q=%25'), ['未知100%'])
  assert.deepEqual(await names('&q=_'), [])
  assert.deepEqual(await names(`&q=${encodeURIComponent('大安')}`), ['安靜平價'])
})

test('營業中：週日跨夜到週一、未知為 null', async () => {
  const night = await cafe('深夜')
  await cafe('未知')
  await db.query('insert into cafe_hours values ($1, 9960, 10200)', [night]) // 週日 22:00 – 週一 02:00
  clock = new Date('2026-12-27T17:00:00Z') // 週一 01:00
  assert.deepEqual((await list()).map((c) => c.openNow), [true, null])
  assert.equal((await call('GET', `/cafes/${night}`)).body.minutesLeft, 60)
  assert.deepEqual(await names('&openNow=true'), ['深夜'])
  clock = new Date('2026-12-27T18:00:00Z') // 週一 02:00，剛打烊
  assert.deepEqual(await names('&openNow=true'), [])
})

test('一人一票，可修改與刪除；未登入不可評', async () => {
  const id = await cafe('A')
  const token = await signUp('amy')
  assert.equal((await call('PUT', `/cafes/${id}/review`, undefined, { stars: 5 })).status, 401)
  assert.equal((await call('PUT', `/cafes/${id}/review`, token, { stars: 6 })).status, 400)
  assert.equal((await call('PUT', '/cafes/999/review', token, { stars: 5 })).status, 404)
  await call('PUT', `/cafes/${id}/review`, token, { stars: 5, comment: '好喝' })
  await call('PUT', `/cafes/${id}/review`, token, { stars: 3, comment: '普通' })
  const detail = (await call('GET', `/cafes/${id}`, token)).body
  assert.equal(detail.votes, 1)
  assert.deepEqual(detail.myReview, { stars: 3, comment: '普通' })
  assert.equal((await call('GET', `/cafes/${id}/reviews`)).body.reviews[0].author, 'amy')
  await call('DELETE', `/cafes/${id}/review`, token)
  assert.equal((await call('GET', `/cafes/${id}`)).body.score, null)
})

test('收藏只屬於自己，重複收藏無副作用', async () => {
  const id = await cafe('A')
  const [amy, bob] = [await signUp('amy'), await signUp('bob')]
  await call('PUT', `/favorites/${id}`, amy)
  assert.equal((await call('PUT', `/favorites/${id}`, amy)).status, 204)
  assert.equal((await call('GET', '/favorites', amy)).body.cafes.length, 1)
  assert.equal((await call('GET', '/favorites', bob)).body.cafes.length, 0)
  await call('DELETE', `/favorites/${id}`, amy)
  assert.equal((await call('GET', '/favorites', amy)).body.cafes.length, 0)
})

test('推薦：達標才推、並發只得一則、隔天換下一家', async () => {
  const token = await signUp('amy')
  const claim = async (at: object = HERE) => (await call('POST', '/recommendations/claim', token, at)).body.cafe?.name ?? null
  const good = await cafe('好店')
  const second = await cafe('次好')
  const nine = await cafe('九票')
  const closed = await cafe('今天沒開')
  await votes(good, Array(20).fill(5))
  await votes(second, Array(12).fill(5))
  await votes(nine, Array(9).fill(5))
  await votes(closed, Array(30).fill(5))
  await db.query('insert into cafe_hours values ($1, 2000, 2100)', [closed])

  assert.equal(await claim({ lat: 25.07, lng: 121.52 }), null) // 2.2 km 外
  const got = await Promise.all([claim(), claim(), claim(), claim()])
  assert.deepEqual(got.filter(Boolean), ['好店'])
  clock = new Date('2026-12-28T16:30:00Z') // 台北已是隔天
  assert.equal(await claim(), '次好')
  clock = new Date('2026-12-30T04:00:00Z')
  assert.equal(await claim(), null)

  const strip = async () => (await call('GET', `/recommendations?lat=${HERE.lat}&lng=${HERE.lng}`, token)).body.cafes.map((c: { name: string }) => c.name)
  assert.deepEqual(await strip(), ['好店', '次好'])
  await call('PUT', `/cafes/${good}/review`, token, { stars: 4 })
  assert.deepEqual(await strip(), ['次好'])
})

test('回報：驗證、審核後才生效、只處理一次', async () => {
  const id = await cafe('A')
  const [amy, boss] = [await signUp('amy'), await signUp('boss')]
  await db.query(`update users set is_admin = true where email = 'boss@example.com'`)
  const suggest = async (field: string, value: string) => (await call('POST', `/cafes/${id}/suggestions`, amy, { field, value })).status
  assert.equal(await suggest('website', 'javascript:alert(1)'), 400)
  assert.equal(await suggest('hours', '看心情'), 400)
  assert.equal(await suggest('is_admin', 'true'), 400)
  assert.equal(await suggest('hours', '週一至週五 08:00-18:00'), 201)
  assert.equal(await suggest('instagram', 'https://www.instagram.com/some.cafe/?hl=zh'), 201)
  assert.equal((await call('GET', '/admin/suggestions', amy)).status, 403)
  assert.equal((await call('GET', `/cafes/${id}`)).body.hours, null)

  for (const s of (await call('GET', '/admin/suggestions', boss)).body.suggestions) {
    assert.equal((await call('POST', `/admin/suggestions/${s.id}`, boss, { approve: true })).status, 204)
    assert.equal((await call('POST', `/admin/suggestions/${s.id}`, boss, { approve: true })).status, 409)
  }
  const detail = (await call('GET', `/cafes/${id}`)).body
  assert.equal(detail.instagram, 'some.cafe')
  assert.equal(detail.openNow, true)
  assert.deepEqual(detail.hours[0], { day: '週一', text: '08:00–18:00' })
})

test('菜單照片：擋假圖片，核准後公開，退回即刪檔', async () => {
  const id = await cafe('A')
  const boss = await signUp('boss')
  await db.query('update users set is_admin = true')
  const send = (b: Buffer) => call('POST', `/cafes/${id}/menu-photos`, boss, b, 'image/jpeg')
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3])
  assert.equal((await send(Buffer.from('<script>'))).status, 400)
  assert.equal((await send(Buffer.alloc(6 * 1024 * 1024))).status, 413)
  await send(jpeg)
  await send(jpeg)
  const [a, b] = (await call('GET', '/admin/suggestions', boss)).body.suggestions
  await call('POST', `/admin/suggestions/${a.id}`, boss, { approve: true })
  await call('POST', `/admin/suggestions/${b.id}`, boss, { approve: false })
  const { menuPhotos } = (await call('GET', `/cafes/${id}`)).body
  assert.deepEqual(menuPhotos, [a.value])
  assert.equal((await app.inject(menuPhotos[0])).statusCode, 200)
  assert.equal(readdirSync(uploads).length, 1)
})

test('OSM 匯入：轉換欄位，重跑不覆蓋已審核的修正', async () => {
  const el = {
    type: 'way', id: 7, center: { lat: 25.05, lon: 121.52 },
    tags: { name: '測試咖啡', opening_hours: 'Mo-Su 09:00-18:00', website: 'https://www.instagram.com/test_cafe/', internet_access: 'wlan', 'addr:city': '臺北市', 'addr:street': '某路', 'addr:housenumber': '1' },
  }
  const c = toCafe(el)!
  assert.deepEqual([c.instagram, c.website, c.has_wifi, c.address], ['test_cafe', null, true, '臺北市某路1號'])
  assert.equal(toCafe({ ...el, tags: {} }), null)
  assert.equal(await importCafes(db, [el]), 1)
  await db.query(`update cafes set name = '改過的名字', reviewed_fields = '{name}'`)
  await importCafes(db, [{ ...el, tags: { ...el.tags, opening_hours: 'Mo 10:00-11:00' } }])
  const [row] = await list()
  assert.equal(row!.name, '改過的名字')
  assert.equal(row!.openNow, false)
})

test('貼文拆解：只取明確資訊，否定句不誤判', () => {
  const post = `店名：測試咖啡 西區店
地址：台中市西區測試路9號
營業時間：11:00–18:30、週五-週日09:00–20:00
每人平均價位：$300
官網：https://www.instagram.com/test.cafe__
平日不限時，有wifi，但沒有插座，環境安靜`
  assert.deepEqual(extractFacts(post), {
    name: '測試咖啡 西區店', address: '台中市西區測試路9號', hours: '11:00–18:30、週五-週日09:00–20:00',
    instagram: 'test.cafe__', priceLevel: '2', quiet: 'true', hasSockets: 'false', hasWifi: 'true', noTimeLimit: 'true',
  })
  const caption = extractFacts('📍某某咖啡\n🏠 台北市大安區測試街12巷3號\n⏰ 週一公休 12:00-20:00 看心情\n限時90分鐘 @some.cafe')
  assert.deepEqual([caption.name, caption.address, caption.hours, caption.noTimeLimit, caption.instagram, caption.hasWifi],
    ['某某咖啡', '台北市大安區測試街12巷3號', '', 'false', 'some.cafe', ''])
  assert.equal(extractFacts('https://www.instagram.com/reel/abc123/').instagram, '')
})

test('接續營業不算打烊：24 小時、午夜接著開', async () => {
  const [always, late] = [await cafe('不打烊'), await cafe('接續')]
  await db.query('insert into cafe_hours select $1, d * 1440, (d + 1) * 1440 from generate_series(0, 6) d', [always])
  await db.query('insert into cafe_hours values ($1, 480, 1440), ($1, 1440, 1560)', [late]) // 週一 08:00–24:00，週二 00:00–02:00
  const left = async (id: number) => (await call('GET', `/cafes/${id}`)).body.minutesLeft
  clock = new Date('2026-12-28T15:50:00Z') // 週一 23:50
  assert.deepEqual([await left(always), await left(late)], [null, 130])
  clock = new Date('2026-12-27T15:50:00Z') // 週日 23:50，隔天是下一週
  assert.deepEqual([await left(always), await left(late)], [null, null])
})

test('管理員可新增與修改店家，並保留出處', async () => {
  const [amy, boss] = [await signUp('amy'), await signUp('boss')]
  await db.query(`update users set is_admin = true where email = 'boss@example.com'`)
  const save = (token: string, body: object) => call('POST', '/admin/cafe', token, body)
  assert.equal((await save(amy, { fields: { name: 'X' }, ...HERE })).status, 403)
  assert.equal((await save(boss, { fields: { name: 'X' } })).status, 400)
  assert.equal((await save(boss, { fields: { star_sum: '99' }, ...HERE })).status, 400)
  const { id } = (await save(boss, { fields: { name: '新店', hours: '每天 08:00-20:00', hasSockets: 'true' }, ...HERE, sourceUrl: 'https://example.com/post' })).body
  let detail = (await call('GET', `/cafes/${id}`)).body
  assert.deepEqual([detail.name, detail.openNow, detail.minutesLeft, detail.hasSockets, detail.links], ['新店', true, 480, true, ['https://example.com/post']])
  assert.equal((await call('POST', '/admin/extract', boss, { text: '店名：新店' })).body.matches[0].id, id)
  await save(boss, { id, fields: { hours: '', hasSockets: '' } })
  detail = (await call('GET', `/cafes/${id}`)).body
  assert.deepEqual([detail.name, detail.openNow, detail.hasSockets], ['新店', null, null])
  assert.equal((await save(boss, { id: 999, fields: {} })).status, 404)
})

test('Overture 匯入：轉換 IG，重跑不覆蓋已審核的修正', async () => {
  const source = { id: 'x1', name: '測試咖啡', address: '台北市大安區某路1號', ...HERE, instagram: 'https://www.instagram.com/test_cafe/?igsh=abc', website: 'javascript:alert(1)' }
  await importSource(db, [source])
  const detail = (await call('GET', `/cafes/${(await list())[0]!.id}`)).body
  assert.deepEqual([detail.instagram, detail.website], ['test_cafe', null])
  await db.query(`update cafes set name = '改過的名字', reviewed_fields = '{name}'`)
  await importSource(db, [{ ...source, address: '新地址' }])
  const { rows } = await db.query('select name, address from cafes')
  assert.deepEqual(rows, [{ name: '改過的名字', address: '新地址' }])
})

async function resetCode(email: string): Promise<string> {
  mails.length = 0
  assert.equal((await call('POST', '/auth/forgot', undefined, { email })).status, 204)
  for (let i = 0; i < 100 && !mails.length; i++) await new Promise((r) => setTimeout(r, 20))
  return /\d{8}/.exec(mails[0]!.text)![0]
}

test('忘記密碼：驗證碼只能用一次，舊登入失效', async () => {
  const old = await signUp('amy')
  const code = await resetCode('AMY@example.com')
  assert.equal(mails[0]!.to, 'amy@example.com')
  const reset = (c: string) => call('POST', '/auth/reset', undefined, { email: 'amy@example.com', code: c, password: 'newpassword' })
  const both = await Promise.all([reset(code), reset(code)])
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 400])
  assert.equal((await call('GET', '/me', old)).status, 401)
  assert.equal((await call('GET', '/me', both.find((r) => r.status === 200)!.body.token)).status, 200)
  assert.equal((await call('POST', '/auth/login', undefined, { email: 'amy@example.com', password: 'password1' })).status, 401)
})

test('忘記密碼：猜錯 5 次或過期就作廢，未註冊也回應相同', async () => {
  await signUp('amy')
  const reset = (code: string) => call('POST', '/auth/reset', undefined, { email: 'amy@example.com', code, password: 'newpassword' })
  const code = await resetCode('amy@example.com')
  for (let i = 0; i < 5; i++) assert.equal((await reset('nope')).status, 400)
  assert.equal((await reset(code)).status, 400)
  await db.query(`update password_resets set attempts = 0, created_at = now() - interval '16 minutes'`)
  assert.equal((await reset(code)).status, 400)
  assert.equal((await call('POST', '/auth/forgot', undefined, { email: 'nobody@example.com' })).status, 204)
})

test('檢舉與封鎖：自己立刻看不到，管理員可移除', async () => {
  const id = await cafe('A')
  const [amy, bob, boss] = [await signUp('amy'), await signUp('bob'), await signUp('boss')]
  await db.query(`update users set is_admin = true where email = 'boss@example.com'`)
  await call('PUT', `/cafes/${id}/review`, bob, { stars: 1, comment: '不當內容' })
  const bobId = (await call('GET', '/me', bob)).body.id
  const seen = async (token?: string) => (await call('GET', `/cafes/${id}/reviews`, token)).body.reviews.length
  const report = (token: string | undefined, reason = '其他不當內容') => call('POST', `/cafes/${id}/reviews/${bobId}/report`, token, { reason })

  await call('PUT', `/blocks/${bobId}`, amy)
  assert.deepEqual([await seen(amy), await seen(boss), await seen()], [0, 1, 1])
  assert.equal((await call('GET', '/blocks', amy)).body.users[0].displayName, 'bob')
  await call('DELETE', `/blocks/${bobId}`, amy)
  assert.equal(await seen(amy), 1)

  assert.equal((await report(undefined)).status, 401)
  assert.equal((await report(bob)).status, 400)
  assert.equal((await report(amy)).status, 204)
  assert.equal((await report(amy)).status, 204)
  assert.deepEqual([await seen(amy), await seen()], [0, 1])
  assert.equal((await call('GET', '/admin/reports', amy)).status, 403)
  assert.equal((await call('GET', '/admin/reports', boss)).body.reports[0].reports, 1)
  await call('POST', `/admin/reports/${id}/${bobId}`, boss, { remove: true })
  assert.equal((await call('GET', '/admin/reports', boss)).body.reports.length, 0)
  assert.deepEqual([await seen(), (await list())[0]!.votes], [0, 0])
})
