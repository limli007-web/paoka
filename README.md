# 跑咖

給跑咖族的 app：找附近咖啡廳、篩選、評分、收藏，走到高分店附近時提醒你。首發台北、台中。

- `app/`：網頁版與 iOS／Android app，共用同一套程式（Expo）
- `server/`：API（Node 22.18+、PostgreSQL 16）
- `deploy/`：[部署到雲端主機的步驟](deploy/README.md)
- [目前進度與下一步](docs/status.md)
- [私人測試步驟](docs/private-testing.md)
- [設計文件](docs/superpowers/specs/2026-12-25-paoka-design.md)

目前以網頁版優先。瀏覽器無法在背景取得位置，所以「走到附近自動通知」只有手機 app 有；網頁版改在開啟時顯示附近高分店。

想先自己試用，看[私人測試步驟](docs/private-testing.md)，不需要租主機。

## 在電腦上跑起來

先建立 PostgreSQL 資料庫 `paoka`，連線位置用 `DATABASE_URL` 指定（預設 `postgres://paoka:paoka@localhost/paoka`）。

```bash
cd server && npm install && npm run import && npm start
```

`npm run import` 匯入 `server/data/cafes.json`（台北、台中真實店家，來自 Overture Maps）。要更新資料，先執行 `python scripts/fetch_overture.py`（需 `pip install pyarrow`）再匯入；不會蓋掉審核過的修正。
只想先看畫面，改用 `npm run seed:demo` 建立示範資料（不要用在正式環境）。

另開一個終端機：

```bash
cd app && npm install && npm run web
```

## 在手機上測試

地圖與背景推薦需要自行建置的版本（development build）。`EXPO_PUBLIC_API_URL` 要填手機連得到的位址，不能是 localhost。

```bash
cd app && EXPO_PUBLIC_API_URL=http://你的電腦IP:3000 npx expo run:ios
```

Android 改用 `npx expo run:android`，並需設定 `GOOGLE_MAPS_ANDROID_KEY`（Google Maps SDK for Android 金鑰）。iOS 用 Apple 地圖，不需金鑰。

## 管理員

先在 app 註冊，再執行：

```bash
cd server && npm run make-admin -- 你的Email
```

「我的」分頁會出現「審核用戶回報」、「處理被檢舉的評論」與「貼上貼文，建立店家資料」。

## 測試

需要空的 `paoka_test` 資料庫（測試會清空它），可用 `TEST_DATABASE_URL` 指定。

```bash
cd server && npm test
```

## 伺服器設定

| 變數 | 用途 |
|---|---|
| `DATABASE_URL` | PostgreSQL 連線 |
| `PORT` | 預設 3000 |
| `UPLOADS_DIR` | 菜單照片存放處，需備份，預設 `uploads` |
| `SMTP_URL`、`MAIL_FROM` | 寄送重設密碼信，例如 `smtps://帳號:密碼@smtp.服務商:465`。沒設定時忘記密碼會顯示暫不開放 |
| `OPERATOR_NAME`、`CONTACT_EMAIL` | 顯示在隱私權政策（`/privacy`），上架前必填 |
| `TRUST_PROXY=1` | 前面有反向代理時必設，否則限流會把所有人當成同一人 |

## 手機 app 上架前還缺

- 選定寄信服務並設定 `SMTP_URL`、`MAIL_FROM`
- 確認 `/privacy` 的內容，填入營運者與聯絡信箱
- 商店後台的隱私問卷與背景定位用途說明
- 把伺服器部署到主機（設定檔已備妥，見 [deploy/README.md](deploy/README.md)）
- 在實體手機測試背景推薦
