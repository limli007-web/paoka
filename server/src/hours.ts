/** 一段營業時間，以「週一 00:00 起算的分鐘數」表示；跨夜時 closes 可超過當天甚至當週。 */
export type Span = { opens: number; closes: number }

const DAY = 1440
const CODES = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su']
const NAMES = ['週一', '週二', '週三', '週四', '週五', '週六', '週日']

function normalize(text: string): string {
  return text
    .normalize('NFKC')
    .replace(/每[天日]/g, 'Mo-Su')
    .replace(/(?:週|周|星期|禮拜)([一二三四五六日天])/g, (_, d: string) => CODES['一二三四五六日'.indexOf(d === '天' ? '日' : d)]!)
    .replace(/公休|休息|closed/gi, 'off')
    .replace(/\s*[–—~〜至到]\s*/g, '-')
    .replace(/、/g, ',')
    .replace(/\n/g, ';')
    .replace(/\s*([,;:-])\s*/g, '$1')
    .replace(/(\d|off),(?=[A-Z])/g, '$1;') // 「11:00-18:30、週五-週日 09:00-20:00」
    .trim()
}

function parseDays(text: string): number[] | null {
  const days: number[] = []
  for (const part of text.split(',')) {
    if (part === 'PH') continue
    const [a, b] = part.split('-').map((c) => CODES.indexOf(c))
    if (a === undefined || a < 0 || (b !== undefined && b < 0)) return null
    for (let d = a; ; d = (d + 1) % 7) {
      days.push(d)
      if (d === (b ?? a)) break
    }
  }
  return days
}

function parseTimes(text: string): Span[] | null {
  if (text === 'off') return []
  const spans: Span[] = []
  for (const part of text.split(',')) {
    const m = /^(\d{1,2}):(\d{2})-(\d{1,2}):(\d{2})$/.exec(part)
    if (!m) return null
    const [h1, m1, h2, m2] = m.slice(1).map(Number) as [number, number, number, number]
    if (h1 > 23 || h2 > 24 || m1 > 59 || m2 > 59) return null
    const opens = h1 * 60 + m1
    let closes = h2 * 60 + m2
    if (closes <= opens) closes += DAY
    spans.push({ opens, closes })
  }
  return spans
}

/** 支援 OSM opening_hours 的常見寫法與中文星期。看不懂時回傳 null，由呼叫端當成「未知」。 */
export function parseHours(input: string): Span[] | null {
  const text = normalize(input)
  if (text === '24/7') return [{ opens: 0, closes: 7 * DAY }]
  const week: Span[][] = CODES.map(() => [])
  for (const rule of text.split(';').filter(Boolean)) {
    if (/^PH /.test(rule)) continue // 國定假日規則：不影響一般週表
    const m = /^(?:([A-Z][A-Za-z,-]*) ?)?(off|\d.*)$/.exec(rule)
    if (!m) return null
    const days = m[1] ? parseDays(m[1]) : [0, 1, 2, 3, 4, 5, 6]
    const times = parseTimes(m[2]!)
    if (!days || !times) return null
    for (const d of days) week[d] = times.map((s) => ({ opens: s.opens + d * DAY, closes: s.closes + d * DAY }))
  }
  const spans = week.flat().sort((a, b) => a.opens - b.opens)
  return spans.length ? spans : null
}

export function minuteOfWeek(now: Date): number {
  const taipei = new Date(now.getTime() + 8 * 3_600_000) // 台灣無日光節約時間
  return ((taipei.getUTCDay() + 6) % 7) * DAY + taipei.getUTCHours() * 60 + taipei.getUTCMinutes()
}

const clock = (min: number) => {
  const t = min % DAY
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`
}

export function formatHours(spans: Span[]): { day: string; text: string }[] {
  if (spans.length === 1 && spans[0]!.closes - spans[0]!.opens >= 7 * DAY) return NAMES.map((day) => ({ day, text: '24 小時' }))
  return NAMES.map((day, i) => {
    const today = spans.filter((s) => Math.floor(s.opens / DAY) === i)
    const text = today.map((s) => (s.closes - s.opens === DAY ? '24 小時' : `${clock(s.opens)}–${clock(s.closes)}`)).join('、')
    return { day, text: text || '公休' }
  })
}
