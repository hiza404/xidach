#!/bin/bash
# ==============================================================================
# Script đóng gói game Xì Dách Online cho Facebook Instant Games (Meta Web Hosting)
# ==============================================================================

set -e

WORKSPACE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PUBLIC_DIR="$WORKSPACE_DIR/public"
DIST_DIR="$WORKSPACE_DIR/dist"
OUTPUT_ZIP="$DIST_DIR/xidach-fb-instant.zip"

echo "=========================================================="
echo "🚀 BẮT ĐẦU ĐÓNG GÓI XÌ DÁCH ONLINE CHO FACEBOOK INSTANT GAMES"
echo "=========================================================="

# 1. Đảm bảo index.php đồng bộ với index.html
echo "👉 1. Đồng bộ file giao diện HTML..."
cp "$PUBLIC_DIR/index.html" "$PUBLIC_DIR/index.php"

# 2. Tạo thư mục dist nếu chưa có
mkdir -p "$DIST_DIR"
rm -f "$OUTPUT_ZIP"

# 3. Đóng gói các asset client cần thiết vào file zip
# Meta Instant Games yêu cầu index.html và fbapp-config.json nằm ở root của zip
echo "👉 2. Nén các tài nguyên WebGL Three.js, CSS, JS, Audio, Assets bài vào zip..."
cd "$PUBLIC_DIR"
zip -r "$OUTPUT_ZIP" \
    index.html \
    fbapp-config.json \
    css/ \
    js/ \
    assets/ \
    vendor/ \
    -x "*.DS_Store" "*__MACOSX*" "*.git*"

echo ""
echo "✅ ĐÃ TẠO THÀNH CÔNG BẢN BUILD META WEB HOSTING:"
echo "📁 Đường dẫn: $OUTPUT_ZIP"
echo "📦 Kích thước: $(du -h "$OUTPUT_ZIP" | cut -f1)"
echo ""
echo "=========================================================="
echo "📋 DANH SÁCH FILE TRONG GÓI ZIP (Chuẩn Facebook Instant Games):"
unzip -l "$OUTPUT_ZIP"
echo "=========================================================="
echo "🎉 Xong! Bạn có thể tải file này lên Meta Developer Portal -> Web Hosting."
