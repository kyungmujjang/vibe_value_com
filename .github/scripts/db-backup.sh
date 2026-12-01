#!/usr/bin/env bash
# VIBEL DB 백업 (매주, .github/workflows/db-backup.yml): public 스키마 전체 + 회원 계정(auth.users·identities) 데이터
# → 하나로 묶어 AES256 암호화. 사진(Storage 파일)은 안 담음. 비밀값은 환경 변수로만 받고 출력하지 않음.
# 복구 방법: docs/백업복구.md
set -euo pipefail
: "${SUPABASE_DB_URL:?SUPABASE_DB_URL 비밀값이 없음}"
: "${BACKUP_PASSPHRASE:?BACKUP_PASSPHRASE 비밀값이 없음}"
OUT="${1:-backup}"
PGDUMP="${PGDUMP:-pg_dump}"
PGRESTORE="${PGRESTORE:-pg_restore}"
mkdir -p "$OUT"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

"$PGDUMP" "$SUPABASE_DB_URL" -Fc --no-owner --no-privileges --schema=public -f "$work/public.dump"
"$PGDUMP" "$SUPABASE_DB_URL" -Fc --no-owner --no-privileges --data-only \
  --table=auth.users --table=auth.identities -f "$work/auth.dump"

# 덤프가 제대로 읽히는지 (목록만 셈, 내용은 안 찍음)
for f in public auth; do
  n=$("$PGRESTORE" --list "$work/$f.dump" | grep -c "TABLE DATA" || true)
  [ "$n" -gt 0 ] || { echo "$f.dump 에 표 데이터가 없음" >&2; exit 1; }
  echo "$f: 표 데이터 $n개"
done

name="vibel-db-$(date -u +%Y%m%d-%H%M).tar.gpg"
tar -C "$work" -cf "$work/db.tar" public.dump auth.dump
gpg --batch --yes --quiet --pinentry-mode loopback --passphrase-fd 3 \
  --symmetric --cipher-algo AES256 -o "$OUT/$name" "$work/db.tar" 3<<<"$BACKUP_PASSPHRASE"
echo "만듦: $name ($(du -h "$OUT/$name" | cut -f1))"
