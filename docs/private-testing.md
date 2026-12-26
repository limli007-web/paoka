# 私人測試

網頁版和後端都跑在你的電腦上，不需要租主機、網域或開發者帳號，資料也只存在你的電腦。

## 先安裝（只需一次）

[Docker Desktop](https://www.docker.com/products/docker-desktop/) 和 [Git](https://git-scm.com/)。

## 啟動網頁版

先開啟 Docker Desktop。下載程式（只需一次）：

```bash
git clone https://github.com/limli007-web/paoka.git
```

啟動，第一次要下載和建置，會花幾分鐘：

```bash
docker compose -f paoka/deploy/local.yaml up -d --build --wait
```

用電腦瀏覽器開 <http://localhost:8080>。

手機連同一個 Wi-Fi，可以開 `http://電腦IP:8080` 看手機版畫面，但**抓不到目前位置**，因為瀏覽器只允許 HTTPS 網站定位；請改點「台北」或「台中」。要在手機上定位，需[部署到有網域的主機](../deploy/README.md)。

更新到最新版：先執行 `git -C paoka pull`，再執行一次啟動指令。

## 建立示範評分（選用）

真實店家一開始都沒有評分，所以看不到高分推薦。想看效果，可以在台北車站和台中車站附近加入店名標「示範」的假店家：

```bash
docker compose -f paoka/deploy/local.yaml exec api npm run seed:demo
```

## 試用管理員功能

先在網頁註冊，把 Email 換成你註冊的，執行後登出再登入：

```bash
docker compose -f paoka/deploy/local.yaml exec api npm run make-admin -- 你的Email
```

## 建議測試的項目

- [ ] 允許定位後，附近的店和距離正確
- [ ] 搜尋「大安區」或店名找得到
- [ ] 註冊、評分、收藏，關掉再打開資料還在
- [ ] 「帶我去」能開啟 Google 地圖
- [ ] 上傳菜單照片，用管理員帳號審核
- [ ] 貼一段 IG 或 Threads 貼文，看欄位拆得對不對

## 這個方式測不到的

- **忘記密碼**：沒有設定寄信服務，會顯示無法寄送。
- **走到附近自動通知**：只有自行建置的手機 app 才有。

## 用手機 app 測試（選用）

電腦另外安裝 [Node.js 22 以上](https://nodejs.org/)，手機安裝 **Expo Go**，兩者連同一個 Wi-Fi。後端先照上面啟動，再依序執行：

```bash
npm --prefix paoka/app install
```

```bash
npm --prefix paoka/app start -- --go
```

終端機會出現 QR code。iPhone 用內建相機掃，Android 用 Expo Go 裡的掃描功能。

## 常見問題

- **手機打不開，或顯示「連不上伺服器」**：通常是電腦防火牆擋住，網頁版請允許 8080 埠，手機 app 請允許 3000 埠。公司或咖啡廳的 Wi-Fi 也常禁止裝置互連。
- **地圖一片空白但有店家**：地圖圖片來自內政部國土測繪中心，請確認網路能連到 `wmts.nlsc.gov.tw`。
- **Expo Go 說版本不相容**：把 Expo Go 更新到最新版；這個專案使用 Expo SDK 58。

## 停止

資料會保留，下次啟動還在：

```bash
docker compose -f paoka/deploy/local.yaml stop
```
