import assert from 'node:assert/strict'
import { test } from 'node:test'
import { formatHours, minuteOfWeek, parseHours } from '../src/hours.ts'

const DAY = 1440
test('解析 OSM 與中文寫法，結果相同', () => {
  const want = [
    { opens: 5 * DAY + 600, closes: 5 * DAY + 1080 },
    { opens: 6 * DAY + 600, closes: 6 * DAY + 1080 },
  ]
  assert.deepEqual(parseHours('Sa-Su 10:00-18:00'), want)
  assert.deepEqual(parseHours('週六、週日 10:00–18:00；週一至週五 公休'), want)
  assert.deepEqual(parseHours('星期六-星期日 10：00~18：00'), want)
})
test('跨夜與 24/7', () => {
  assert.deepEqual(parseHours('Su 22:00-02:00'), [{ opens: 6 * DAY + 1320, closes: 7 * DAY + 120 }])
  assert.deepEqual(parseHours('24/7'), [{ opens: 0, closes: 7 * DAY }])
  assert.equal(parseHours('每天 08:00-20:00')?.length, 7)
  assert.equal(parseHours('08:00-20:00')?.length, 7)
})
test('後面的規則覆蓋前面、一天多段', () => {
  assert.deepEqual(parseHours('Mo-Tu 08:00-12:00,13:00-17:00; Tu off'), [
    { opens: 480, closes: 720 }, { opens: 780, closes: 1020 },
  ])
})
test('論壇常見寫法：平日在前、頓號接週末', () => {
  const spans = parseHours('11:00–18:30、週五-週日09:00–20:00')!
  assert.equal(spans.length, 7)
  assert.deepEqual([spans[0], spans[4]], [{ opens: 660, closes: 1110 }, { opens: 4 * DAY + 540, closes: 4 * DAY + 1200 }])
})
test('看不懂就回傳 null，不亂猜', () => {
  for (const t of ['', '看心情', 'Mo-Fr 25:00-26:99', 'Jun-Aug 08:00-10:00', 'Mo 08:00+', '週一 公休']) assert.equal(parseHours(t), null, t)
})
test('minuteOfWeek 使用台北時區', () => {
  // 2026-12-27 16:30Z = 台北 12/28 週一 00:30
  assert.equal(minuteOfWeek(new Date('2026-12-27T16:30:00Z')), 30)
})
test('formatHours 每天一行', () => {
  const lines = formatHours(parseHours('Mo 08:00-12:00,13:00-17:00; Su 22:00-02:00')!)
  assert.equal(lines.length, 7)
  assert.deepEqual(lines[0], { day: '週一', text: '08:00–12:00、13:00–17:00' })
  assert.deepEqual(lines[1], { day: '週二', text: '公休' })
  assert.deepEqual(lines[6], { day: '週日', text: '22:00–02:00' })
})
