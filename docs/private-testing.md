# 私人測試

後端跑在你的電腦上，用手機的 Expo Go 開啟 app。不需要租主機、網域或開發者帳號，資料也只存在你的電腦。

## 先安裝（只需一次）

- 電腦：[Docker Desktop](https://www.docker.com/products/docker-desktop/)、[Node.js 22 以上](https://nodejs.org/)、[Git](https://git-scm.com/)
- 手機：在 App Store 或 Google Play 安裝 **Expo Go**
- 手機和電腦連**同一個 Wi-Fi**

## 啟動

先開啟 Docker Desktop。下載程式（只需一次）：

```bash
git clone https://github.com/limli007-web/paoka.git
```

啟動後端，第一次約需幾分鐘下載：

```bash
docker compose -f paoka/deploy/local.yaml up -d --build --wait
```

安裝 app 需要的套件（只需一次）：

```bash
npm --prefix paoka/app install
```

啟動 app：

```bash
npm --prefix paoka/app start -- --go
```

終端機會出現 QR code。iPhone 用內建相機掃，Android 用 Expo Go 裡的掃描功能。

## 建立示範評分（選用）

真實店家一開始都沒有評分，所以看不到高分推薦。想看效果，可以在台北車站和台中車站附近加入店名標「示範」的假店家：

```bash
docker compose -f paoka/deploy/local.yaml exec api npm run seed:demo
```

## 試用管理員功能

先在 app 註冊，把 Email 換成你註冊的，執行後在 app 登出再登入：

```bash
docker compose -f paoka/deploy/local.yaml exec api npm run make-admin -- 你的Email
```

## 建議測試的項目

- [ ] 允許定位後，附近的店和距離正確
- [ ] 搜尋「大安區」或店名找得到
- [ ] 註冊、評分、收藏，關掉 app 再打開資料還在
- [ ] 「帶我去」能開啟 Google 地圖
- [ ] 上傳菜單照片，用管理員帳號審核
- [ ] 貼一段 IG 或 Threads 貼文，看欄位拆得對不對

## 這個方式測不到的

- **走到附近自動通知**：Expo Go 不支援背景定位，需要建置安裝版。
- **忘記密碼**：沒有設定寄信服務，會顯示無法寄送。
- **離開家裡的 Wi-Fi**：手機要連得到你的電腦才能用。

## 常見問題

- **app 顯示「連不上伺服器」**：用手機瀏覽器開 `http://電腦IP:3000/health`。打不開通常是電腦防火牆擋住，請允許 3000 埠；公司或咖啡廳的 Wi-Fi 也常禁止裝置互連。
- **掃描 QR code 沒反應**：確認同一個 Wi-Fi，並關掉 VPN。
- **Expo Go 說版本不相容**：把 Expo Go 更新到最新版；這個專案使用 Expo SDK 58。

## 停止

資料會保留，下次啟動還在：

```bash
docker compose -f paoka/deploy/local.yaml stop
```
