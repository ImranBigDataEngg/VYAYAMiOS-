#!/usr/bin/env bash
# Creates a private Play upload key and prints the four GitHub secrets to add.
# Keep upload.jks and the password somewhere safe: losing it blocks future updates.
set -euo pipefail
OUT=${1:-upload.jks}
[ -e "$OUT" ] && { echo "$OUT already exists; refusing to overwrite."; exit 1; }
read -rsp "Choose a keystore password (6+ chars): " PW; echo
keytool -genkeypair -v -keystore "$OUT" -alias vyayam-upload -keyalg RSA -keysize 4096 \
  -validity 10000 -storepass "$PW" -keypass "$PW" -dname "CN=VYAYAM upload, O=ImranI"
echo
echo "Add these at GitHub > VYAYAMCLAUDE > Settings > Secrets and variables > Actions:"
echo "  VYAYAM_UPLOAD_KEYSTORE_B64  = output of: base64 -w0 $OUT"
echo "  VYAYAM_UPLOAD_STORE_PASSWORD = the password you chose"
echo "  VYAYAM_UPLOAD_KEY_PASSWORD   = the same password"
echo "  VYAYAM_UPLOAD_ALIAS          = vyayam-upload"
