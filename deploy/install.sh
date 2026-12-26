#!/usr/bin/env bash
# 在全新的 Ubuntu 主機上安裝跑咖。重複執行等於更新到最新版（會先備份），不會動到設定與資料。
set -euo pipefail
DIR=/opt/paoka
say() { printf '\n==> %s\n' "$*"; }
die() { printf '\n錯誤：%s\n' "$*" >&2; exit 1; }

[ "$(id -u)" = 0 ] || die "請在指令前面加 sudo"
command -v apt-get >/dev/null || die "這個安裝程式只支援 Ubuntu 或 Debian"

if [ ! -e "$DIR/deploy/.env" ]; then
  ip=$(curl -4fsS --max-time 15 https://checkip.amazonaws.com) || die "查不到這台主機的公開 IP"
  free="${ip//./-}.sslip.io"
  echo "這台主機的 IP：$ip"
  echo "有網域的話，請先新增 A 記錄指向上面的 IP。還沒有就直接按 Enter，使用免費測試網址 $free"
  read -rp "網域：" domain; domain=${domain:-$free}
  [[ $domain =~ ^[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$ ]] || die "網域格式不對，不要包含 https:// 或斜線"
  read -rp "營運者名稱（會公開顯示在隱私權政策）：" operator
  read -rp "聯絡信箱（會公開顯示在隱私權政策）：" contact
  [ -n "$operator" ] && [ -n "$contact" ] || die "營運者名稱和聯絡信箱都要填"
  [[ $operator$contact != *[\'\\]* ]] || die "名稱和信箱不能有單引號或反斜線"
  # 沒指到這台就先停，避免憑證申請一直失敗而被暫時封鎖
  getent ahostsv4 "$domain" | grep -qE "^${ip//./\\.}[[:space:]]" || die "$domain 還沒有指向 $ip。設定 DNS 後等幾分鐘再執行一次"
fi

# 建置網頁版需要較多記憶體，小主機補上虛擬記憶體
if [ "$(awk '/MemTotal/{print $2}' /proc/meminfo)" -lt 3500000 ] && [ -z "$(swapon --noheadings)" ] && [ ! -e /swapfile ]; then
  say "加上 2 GB 虛擬記憶體"
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile >/dev/null && swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

command -v git >/dev/null || { say "安裝 Git"; apt-get update -qq && apt-get install -y -qq git; }
command -v docker >/dev/null || { say "安裝 Docker"; curl -fsSL https://get.docker.com | sh; }

if [ -d "$DIR/.git" ]; then
  if [ -e "$DIR/deploy/.env" ] && [ -n "$(cd "$DIR/deploy" && docker compose ps -q --status running db)" ]; then say "備份"; "$DIR/deploy/backup.sh"; fi
  say "下載最新版"; git -C "$DIR" pull --ff-only
else
  say "下載程式"; git clone --quiet https://github.com/limli007-web/paoka.git "$DIR"
fi
cd "$DIR/deploy"

if [ ! -e .env ]; then
  ./setup.sh >/dev/null
  tmp=$(mktemp .env.XXXXXX) # mktemp 建立的檔案只有 root 能讀
  while IFS= read -r line; do
    case $line in
      DOMAIN=) line="DOMAIN=$domain" ;;
      OPERATOR_NAME=) line="OPERATOR_NAME='$operator'" ;;
      CONTACT_EMAIL=) line="CONTACT_EMAIL='$contact'" ;;
    esac
    printf '%s\n' "$line"
  done < .env > "$tmp"
  mv "$tmp" .env
fi
domain=$(sed -n 's/^DOMAIN=//p' .env)

say "建置並啟動（第一次約需幾分鐘）"
docker compose up -d --build --wait
say "匯入台北、台中的店家"
docker compose run --rm api npm run -s import

say "等待 HTTPS 憑證"
for _ in $(seq 30); do
  if curl -fsS --max-time 5 "https://$domain/api/health" >/dev/null 2>&1; then
    say "完成！請用瀏覽器開 https://$domain"; exit 0
  fi
  sleep 4
done
die "程式已啟動，但 https://$domain 還連不上。請確認主機商的防火牆已開放 TCP 80 和 443，再看紀錄：cd $DIR/deploy && docker compose logs --tail 50 web"
