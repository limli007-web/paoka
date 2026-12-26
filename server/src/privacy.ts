const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

/** 內容必須與程式實際行為一致：改了資料的收集或保存方式，就要同步修改這裡。 */
export function privacyPage(operator: string, contact: string | undefined): string {
  const who = escape(operator)
  const mail = contact ? `<a href="mailto:${escape(contact)}">${escape(contact)}</a>` : '（營運者尚未設定聯絡信箱）'
  return `<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>跑咖隱私權政策與社群守則</title><style>body{font:17px/1.8 system-ui,sans-serif;color:#10291F;max-width:42rem;margin:0 auto;padding:24px 20px 64px}h1{font-size:1.7rem;line-height:1.35}h2{font-size:1.2rem;margin-top:2em}a{color:#0B6B4F}</style></head><body>
<h1>跑咖隱私權政策與社群守則</h1>
<p>更新日期：2026 年 12 月 25 日。營運者：${who}。聯絡方式：${mail}</p>
<h2>我們保存哪些資料</h2>
<ul>
<li><b>帳號</b>：Email、暱稱，以及無法還原的密碼雜湊值。用於登入和重設密碼。</li>
<li><b>你留下的內容</b>：評分、評論、收藏、店家資訊回報、菜單照片、檢舉和封鎖名單。評分、評論和暱稱會公開顯示。</li>
<li><b>推薦紀錄</b>：曾推薦給你的店與日期，用來避免重複通知。</li>
</ul>
<h2>位置</h2>
<p>你允許後，app 會把目前位置傳到我們的伺服器，用來計算附近的店。位置只用於當次查詢，不會存入資料庫。</p>
<p>只有在你開啟「附近高分推薦」時，app 才會在背景取得位置。你可以隨時在「我的」分頁或系統設定關閉。</p>
<h2>照片</h2>
<p>菜單照片上傳前會重新編碼，去除拍攝地點等資訊。審核通過後會公開顯示。</p>
<h2>提供給第三方</h2>
<p>我們不販售你的資料，也不用於廣告追蹤。寄送重設密碼信時，Email 會交給寄信服務處理。手機 app 的地圖由 Apple 或 Google 提供，適用其隱私權政策。網頁版的地圖圖片由內政部國土測繪中心提供，瀏覽器載入時，對方會收到你的 IP 位址和正在看的地圖範圍。開啟 Instagram、Threads、Facebook 或 Google 連結後，適用該網站的規定。</p>
<h2>保存與刪除</h2>
<p>資料保存到你刪除帳號為止。在 app 的「我的」→「刪除帳號」可立即刪除帳號、評分、評論、收藏、檢舉與封鎖名單。你回報的店家資訊與菜單照片會保留，但不再與你連結。無法使用 app 時，請用註冊的 Email 聯絡我們。</p>
<p>你也可以來信要求查詢、更正或停止使用你的個人資料。</p>
<h2 id="rules">社群守則</h2>
<ul><li>寫自己真實去過的經驗。</li><li>不騷擾、不歧視，不公開他人個資。</li><li>不張貼廣告、不實或違法內容。</li></ul>
<p>看到不當評論，可以在評論旁檢舉，或封鎖該用戶。違規評論會被移除。</p>
</body></html>`
}
