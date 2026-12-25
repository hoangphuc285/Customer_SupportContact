#!/usr/bin/env bash
# ==============================================================================
# LotusCare VPS Automated Backup Script (P2.10)
# Sao lưu định kỳ: MySQL + n8n SQLite (an toàn không làm hỏng WAL) + Qdrant + Uploads
# Tự động xoay vòng giữ lại 7 bản sao lưu gần nhất.
# ==============================================================================
set -euo pipefail

BACKUP_BASE="${BACKUP_BASE:-/var/backups/lotuscare}"
RETENTION_DAYS="${RETENTION_DAYS:-7}"
MYSQL_CONTAINER="${MYSQL_CONTAINER:-support-mysql}"
N8N_CONTAINER="${N8N_CONTAINER:-support-n8n}"
QDRANT_CONTAINER="${QDRANT_CONTAINER:-support-qdrant}"
BACKEND_CONTAINER="${BACKEND_CONTAINER:-support-backend}"
DB_NAME="${DB_NAME:-customer_support}"
DB_USER="${DB_USER:-root}"
DB_PASSWORD="${DB_PASSWORD:-root123}"

TIMESTAMP="$(date '+%Y%m%d_%H%M%S')"
DEST="${BACKUP_BASE}/${TIMESTAMP}"
mkdir -p "${DEST}"

log() {
    printf '[%s] %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$*"
}

log "=== Bắt đầu sao lưu LotusCare vào ${DEST} ==="

# 1. Sao lưu MySQL (mysqldump --single-transaction --routines --triggers)
if docker ps --format '{{.Names}}' | grep -qx "${MYSQL_CONTAINER}"; then
    log "[1/4] Đang dump MySQL (${MYSQL_CONTAINER}/${DB_NAME})..."
    docker exec "${MYSQL_CONTAINER}" sh -c \
        "mysqldump -u'${DB_USER}' -p'${DB_PASSWORD}' --single-transaction --routines --triggers --hex-blob '${DB_NAME}'" \
        | gzip -9 > "${DEST}/mysql_${DB_NAME}.sql.gz"
    log "  -> OK: $(du -h "${DEST}/mysql_${DB_NAME}.sql.gz" | awk '{print $1}')"
else
    log "[1/4] CẢNH BÁO: Không tìm thấy container ${MYSQL_CONTAINER} đang chạy — bỏ qua MySQL."
fi

# 2. Sao lưu n8n SQLite an toàn (Online SQLite backup API qua Python + config/encryption key)
if docker ps -a --format '{{.Names}}' | grep -qx "${N8N_CONTAINER}"; then
    log "[2/4] Đang sao lưu n8n (${N8N_CONTAINER})..."
    N8N_TMP="${DEST}/n8n_tmp"
    mkdir -p "${N8N_TMP}"

    # Tìm đường dẫn volume thực tế của /home/node/.n8n trên host
    N8N_SRC="$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/home/node/.n8n"}}{{.Source}}{{end}}{{end}}' "${N8N_CONTAINER}" 2>/dev/null || true)"
    if [ -n "${N8N_SRC}" ] && [ -f "${N8N_SRC}/database.sqlite" ] && command -v python3 >/dev/null 2>&1; then
        python3 - "${N8N_SRC}/database.sqlite" "${N8N_TMP}/database.sqlite" <<'PY'
import sqlite3, sys
src_path, dst_path = sys.argv[1], sys.argv[2]
src = sqlite3.connect(f"file:{src_path}?mode=ro", uri=True, timeout=30.0)
dst = sqlite3.connect(dst_path)
src.backup(dst)
dst.execute("PRAGMA journal_mode=DELETE;")
dst.commit()
chk = dst.execute("PRAGMA integrity_check;").fetchone()[0]
dst.close()
src.close()
if chk != "ok":
    raise SystemExit(f"SQLite backup integrity_check failed: {chk}")
PY
        [ -f "${N8N_SRC}/config" ] && cp -a "${N8N_SRC}/config" "${N8N_TMP}/config"
        tar -czf "${DEST}/n8n_data.tar.gz" -C "${N8N_TMP}" .
        rm -rf "${N8N_TMP}"
        log "  -> OK (Python sqlite3.backup + integrity_check=ok): $(du -h "${DEST}/n8n_data.tar.gz" | awk '{print $1}')"
    else
        # Fallback: copy trực tiếp qua docker cp nếu không có host mount hoặc python3
        docker cp "${N8N_CONTAINER}:/home/node/.n8n/database.sqlite" "${N8N_TMP}/database.sqlite" 2>/dev/null || true
        docker cp "${N8N_CONTAINER}:/home/node/.n8n/config" "${N8N_TMP}/config" 2>/dev/null || true
        tar -czf "${DEST}/n8n_data.tar.gz" -C "${N8N_TMP}" .
        rm -rf "${N8N_TMP}"
        log "  -> OK (docker cp fallback): $(du -h "${DEST}/n8n_data.tar.gz" | awk '{print $1}')"
    fi
else
    log "[2/4] CẢNH BÁO: Không tìm thấy container ${N8N_CONTAINER} — bỏ qua n8n."
fi

# 3. Sao lưu Qdrant vector storage
if docker ps -a --format '{{.Names}}' | grep -qx "${QDRANT_CONTAINER}"; then
    log "[3/4] Đang sao lưu Qdrant (${QDRANT_CONTAINER})..."
    QDRANT_SRC="$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/qdrant/storage"}}{{.Source}}{{end}}{{end}}' "${QDRANT_CONTAINER}" 2>/dev/null || true)"
    if [ -n "${QDRANT_SRC}" ] && [ -d "${QDRANT_SRC}" ]; then
        tar -czf "${DEST}/qdrant_storage.tar.gz" -C "${QDRANT_SRC}" .
        log "  -> OK: $(du -h "${DEST}/qdrant_storage.tar.gz" | awk '{print $1}')"
    else
        log "  -> Không tìm thấy mount /qdrant/storage, bỏ qua."
    fi
else
    log "[3/4] CẢNH BÁO: Không tìm thấy container ${QDRANT_CONTAINER} — bỏ qua Qdrant."
fi

# 4. Sao lưu tệp tải lên bằng chứng (uploadsdata)
if docker ps -a --format '{{.Names}}' | grep -qx "${BACKEND_CONTAINER}"; then
    log "[4/4] Đang sao lưu tệp đính kèm (${BACKEND_CONTAINER}:/app/uploads)..."
    UPLOADS_SRC="$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/app/uploads"}}{{.Source}}{{end}}{{end}}' "${BACKEND_CONTAINER}" 2>/dev/null || true)"
    if [ -n "${UPLOADS_SRC}" ] && [ -d "${UPLOADS_SRC}" ]; then
        tar -czf "${DEST}/uploads.tar.gz" -C "${UPLOADS_SRC}" .
        log "  -> OK: $(du -h "${DEST}/uploads.tar.gz" | awk '{print $1}')"
    else
        log "  -> Chưa có volume /app/uploads, bỏ qua."
    fi
else
    log "[4/4] CẢNH BÁO: Không tìm thấy container ${BACKEND_CONTAINER} — bỏ qua uploads."
fi

# Tạo symlink latest + checksum
(cd "${DEST}" && sha256sum * > SHA256SUMS 2>/dev/null || true)
ln -sfn "${DEST}" "${BACKUP_BASE}/latest"

# Xoay vòng bản sao lưu cũ hơn RETENTION_DAYS ngày
log "Đang dọn các bản sao lưu cũ hơn ${RETENTION_DAYS} ngày..."
find "${BACKUP_BASE}" -mindepth 1 -maxdepth 1 -type d -name '20*' -mtime +"${RETENTION_DAYS}" -exec rm -rf {} +

TOTAL_SIZE="$(du -sh "${DEST}" | awk '{print $1}')"
log "=== Hoàn tất sao lưu (${TOTAL_SIZE}) -> ${DEST} ==="
