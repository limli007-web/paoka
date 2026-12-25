import { parseInstagram } from './fields.ts'
import { parseHours } from './hours.ts'

/** 每人消費：1 = 150 元以下，2 = 151–300，3 = 超過 300 */
const priceLevel = (ntd: number) => (ntd <= 150 ? 1 : ntd <= 300 ? 2 : 3)

/** 否定先判斷，避免把「沒有插座」看成有插座。都沒提到就是未知。 */
const either = (text: string, no: RegExp, yes: RegExp) => (no.test(text) ? 'false' : yes.test(text) ? 'true' : '')

/** 從貼文（IG、Threads、論壇、部落格）文字拆出欄位。只取明確寫出的內容，結果一定要由管理員確認。 */
export function extractFacts(input: string): Record<string, string> {
  const text = input.normalize('NFKC')
  const line = (labels: string) =>
    new RegExp(`(?:^|\\n)[^\\S\\n]*[^\\p{L}\\p{N}\\n]*(?:${labels})[^\\S\\n]*[:：|][^\\S\\n]*([^\\n]+)`, 'u').exec(text)?.[1]?.trim() ?? ''
  const pinned = (emoji: string) => new RegExp(`${emoji}\\uFE0F?[^\\S\\n]*([^\\n]+)`, 'u').exec(text)?.[1]?.trim() ?? ''

  const address = line('地址|店址|位置') || (/[^\s,。]*[市縣][^\s,。]{1,4}區[^\s,。]*?\d+(?:-\d+)?號(?:之\d+|\d+樓|[BF]\d)*/u.exec(text)?.[0] ?? '').replace(/^\P{L}+/u, '')
  const hoursText = line('營業時間|時間|營業') || pinned('[⏰🕐🕘🕙🕒]')
  const ig = /instagram\.com\/(?!p\/|reels?\/|explore\/|stories\/)([A-Za-z0-9._]+)/i.exec(text)?.[1]
    ?? /(?:^|[^A-Za-z0-9._])@([A-Za-z0-9._]{2,30})/.exec(text)?.[1] ?? ''
  const price = /(?:均消|人均|低消|價位|平均|消費)[^\d\n]{0,8}(\d{2,4})/.exec(text)?.[1]
  return {
    name: line('餐廳名稱|店名|店家名稱|店家') || pinned('📍').replace(address, '').trim(),
    address,
    hours: hoursText && parseHours(hoursText) ? hoursText : '',
    instagram: parseInstagram(ig) ?? '',
    priceLevel: price ? String(priceLevel(Number(price))) : '',
    quiet: either(text, /吵雜|很吵|不安靜|偏吵/, /安靜|寧靜/),
    hasSockets: either(text, /(?:沒有?|無|不提供)(?:提供)?插[座頭]/, /插[座頭]/),
    hasWifi: either(text, /(?:沒有?|無|不提供)(?:提供)? ?wi-?fi/i, /wi-?fi/i),
    noTimeLimit: either(text, /(?<!不)限時|用餐時間.{0,4}\d+ ?(?:分|小時)/, /不限時|無限時|沒有?限時/),
  }
}
