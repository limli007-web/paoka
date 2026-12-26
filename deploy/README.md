# 部署伺服器

一台 Linux 雲端主機，跑三個容器：資料庫、API、web（Caddy：提供網頁版，並自動申請、更新 HTTPS 憑證）。

## 1. 租主機

向任一家主機商租一台：

- 系統 **Ubuntu 24.04**，記憶體 2 GB 以上，硬碟 20 GB 以上
- 機房選台灣、東京或香港
- 防火牆開放 TCP **22、80、443**

## 2. 設定網域

在買網域的地方新增一筆 **A 記錄**（例如 `paoka.你的網域`），指向主機 IP。

還沒有網域也能先測試：安裝時直接按 Enter，會使用免費網址 `主機IP.sslip.io`。這是第三方的公益服務，**正式公開前請換成自己的網域**。

## 3. 安裝

在主機商後台開啟主機的終端機（常叫 Console 或 SSH），貼上：

```bash
sudo bash -c "$(curl -fsSL https://raw.githubusercontent.com/limli007-web/paoka/main/deploy/install.sh)"
```

它會問網域、營運者名稱、聯絡信箱（後兩項會公開顯示在隱私權政策，請用願意公開的信箱），接著安裝 Docker、啟動網站並匯入店家。記憶體較小的主機會加上 2 GB 虛擬記憶體。

看到「完成！」就能用瀏覽器開網站。手機可用瀏覽器選單的「加入主畫面」。

以下指令都要先進入這個資料夾，並取得管理權限：

```bash
sudo -i
```

```bash
cd /opt/paoka/deploy
```

## 4. 設定管理員

先在網頁上註冊，再回到主機執行，然後在網頁登出再登入：

```bash
docker compose exec api npm run make-admin -- 你的Email
```

## 讓手機 app 連到這台伺服器（選用）

網頁版不需要這步。在自己的電腦上，建置 app 時指定網址，結尾要有 `/api`：

```bash
cd app && EXPO_PUBLIC_API_URL=https://你的網域/api npx expo run:ios
```

## 日常維護

更新到最新版：再執行一次上面的安裝指令。它會先備份，不會動到設定與資料。

更換網域或補上寄信設定：修改 `.env`，再執行下一個指令。

```bash
nano .env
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

每天凌晨自動備份：執行 `crontab -e`，加入這一行：

```
17 4 * * * /opt/paoka/deploy/backup.sh >> /var/log/paoka-backup.log 2>&1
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
