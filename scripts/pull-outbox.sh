#!/bin/sh
# Kéo mục mới của crawler từ server về rồi đưa vào hàng chờ. Không xoá gì trên server, chạy lại bao nhiêu lần cũng được.
set -eu
cd "$(dirname "$0")/.."

from=${CRAWLER_OUTBOX:-dcn-prod:/opt/vozkeebs/crawler/data/outbox}
outbox=${OUTBOX_DIR:-${DATA_DIR:-data}/outbox}
done=${DATA_DIR:-data}/outbox-done
incoming=$outbox/.incoming
mkdir -p "$incoming" "$done/imported" "$done/failed"

# App chỉ đọc outbox, nên bản chép đã nhập xong được xoá ở đây.
for entry in "$outbox"/*-*; do
  if [ -e "$done/imported/$(basename "$entry")" ]; then rm -rf "$entry"; fi
done

known=$(mktemp)
trap 'rm -f "$known"' EXIT
# Mục đã nhập, đã lỗi hoặc đang chờ nhập thì không tải lại.
{ ls "$outbox"; ls "$done/imported"; ls "$done/failed"; } | grep -E '^[0-9]+-[0-9]+-[0-9a-f]+$' | sed 's|^|/|' > "$known" || true

# Không có -l nên symlink bị bỏ qua.
rsync -rt --max-size=10m --exclude='.*' --exclude-from="$known" "$from/" "$incoming/"

# App có thể đang tự nhập, nên mục chỉ xuất hiện trong outbox khi đã tải đủ.
for entry in "$incoming"/*-*; do
  [ -d "$entry" ] && mv "$entry" "$outbox/"
done
[ -f "$incoming/status.json" ] && mv "$incoming/status.json" "$outbox/status.json"

npm run --silent outbox:import
