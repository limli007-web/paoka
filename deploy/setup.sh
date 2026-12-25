#!/usr/bin/env bash
# 產生 .env（只在第一次執行；已存在就不動）
set -euo pipefail
cd "$(dirname "$0")"
if [ -e .env ]; then echo ".env 已存在，沒有更動"; exit 0; fi
umask 077
cat > .env <<EOF
# 伺服器網域，DNS 的 A 記錄要指向這台主機
DOMAIN=
# 顯示在隱私權政策。值有空格時請用單引號包起來
OPERATOR_NAME=
CONTACT_EMAIL=
# 寄信（可之後再填）。例：smtps://帳號:密碼@smtp.服務商:465
# 帳號或密碼有 @ : / 等符號時要先做網址編碼，例如 @ 寫成 %40
SMTP_URL=
# 例：'跑咖 <no-reply@你的網域>'
MAIL_FROM=
# 自動產生。資料庫建立後不要修改
DB_PASSWORD=$(od -An -N24 -tx1 /dev/urandom | tr -d ' \n')
EOF
echo "已建立 deploy/.env，請填寫 DOMAIN、OPERATOR_NAME、CONTACT_EMAIL"
