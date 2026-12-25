#!/usr/bin/env bash
# 備份資料庫與菜單照片到 deploy/backups/<時間>/。舊備份不會自動刪除。
set -euo pipefail
cd "$(dirname "$0")"
umask 077
out="backups/$(date +%Y%m%d-%H%M%S)"
mkdir -p "$out.partial"
docker compose exec -T db pg_dump -U paoka -Fc paoka > "$out.partial/db.dump"
docker compose exec -T api tar -C /uploads -cf - . > "$out.partial/uploads.tar"
mv "$out.partial" "$out" # 走到這裡才算完整的備份
echo "已備份到 deploy/$out"
