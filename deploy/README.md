# 部署伺服器

一台 Linux 雲端主機，跑三個容器：資料庫、API、web（Caddy：提供網頁版，並自動申請、更新 HTTPS 憑證）。

## 先準備

- **主機**：Ubuntu 24.04，記憶體 2 GB 以上。選離台灣近的機房，例如台灣、東京、香港。
- **網域**：例如 `paoka.你的網域`，新增一筆 A 記錄指向主機 IP。
- **防火牆**：開放 TCP 22、80、443。80 不能關，申請憑證要用。

以下指令都在主機上執行。

## 第一次安裝

安裝 Docker：

```bash
curl -fsSL https://get.docker.com | sudo sh
```

讓目前的使用者可以直接用 Docker，完成後登出再登入一次：

```bash
sudo usermod -aG docker $USER
```

下載程式並產生設定檔：

```bash
git clone https://github.com/limli007-web/paoka.git && cd paoka/deploy && ./setup.sh
```

填寫 `DOMAIN`、`OPERATOR_NAME`、`CONTACT_EMAIL`（寄信設定可以之後再填）：

```bash
nano .env
```

啟動：

```bash
docker compose up -d --build --wait
```

匯入台北、台中的店家：

```bash
docker compose run --rm api npm run import
```

用瀏覽器開 `https://你的網域`，看到咖啡廳地圖就完成了。手機可用瀏覽器選單的「加入主畫面」，之後像 app 一樣開啟。

打不開時，先看 `https://你的網域/api/health` 有沒有顯示 `{"ok":true}`。

接著在網頁上註冊，回到主機把自己設為管理員，再登出登入一次：

```bash
docker compose exec api npm run make-admin -- 你的Email
```

## 讓手機 app 連到這台伺服器（選用）

網頁版不需要這步。在自己的電腦上，建置 app 時指定網址，結尾要有 `/api`：

```bash
cd app && EXPO_PUBLIC_API_URL=https://你的網域/api npx expo run:ios
```

## 日常維護

更新到最新版（資料表會自動更新，更新前先備份）：

```bash
./backup.sh && git pull && docker compose up -d --build --wait
```

改過 `.env` 之後套用：

```bash
docker compose up -d --wait
```

看錯誤紀錄：

```bash
docker compose logs --tail 100 api
```

## 備份

手動備份，存到 `deploy/backups/<時間>/`：

```bash
./backup.sh
```

每天凌晨自動備份：執行 `crontab -e`，加入這一行（路徑換成你的）：

```
17 4 * * * /home/ubuntu/paoka/deploy/backup.sh >> /home/ubuntu/paoka-backup.log 2>&1
```

- 備份含用戶 Email，請妥善保管，並**定期複製到另一台機器**；只放在同一台主機，主機壞了就一起消失。
- 舊備份不會自動刪除，請留意硬碟空間。

## 還原

這會把資料庫換回備份當時的內容，之後新增的資料會消失。把 `<時間>` 換成備份資料夾名稱，依序執行：

```bash
docker compose stop api
```

```bash
docker compose exec -T db pg_restore -U paoka -d paoka --clean --if-exists --single-transaction < backups/<時間>/db.dump
```

```bash
docker compose run --rm -T --no-deps api tar -C /uploads -xf - < backups/<時間>/uploads.tar
```

```bash
docker compose up -d --wait
```

## 注意

`docker compose down -v` 的 `-v` 會**刪除全部資料**。要停止服務請用 `docker compose stop`。
