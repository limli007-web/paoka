import nodemailer from 'nodemailer'

export type SendMail = (to: string, subject: string, text: string) => Promise<void>

/** 任何支援 SMTP 的寄信服務都可用。沒設定時回傳 undefined，忘記密碼會告知用戶暫不開放。 */
export function smtpMailer(url = process.env.SMTP_URL, from = process.env.MAIL_FROM): SendMail | undefined {
  if (!url || !from) return undefined
  const transport = nodemailer.createTransport(url)
  return async (to, subject, text) => { await transport.sendMail({ from, to, subject, text }) }
}
