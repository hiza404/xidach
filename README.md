# ♠️ Xì Dách Online 3D - Chuẩn Tiến Lên Miền Nam (GameVH) ♥️
### Facebook Instant Games & Web HTML5 + Three.js + PHP 8.4 Backend

Dự án game **Xì Dách Online (Blackjack Việt Nam)** nhiều người chơi, sở hữu đồ họa 3D WebGL chân thực bằng **Three.js** kết hợp giao diện chuẩn 100% theo phong cách cổng game bài Tiến Lên Miền Nam nổi tiếng, cùng Backend xử lý toàn bộ luật chơi và phòng đấu viết bằng **PHP 8.4**.

---

## 🌟 Điểm Nổi Bật & Tính Năng

### 1. Đồ Họa 3D Three.js & Giao Diện Chuẩn Ảnh Mẫu
- **Bàn Chơi 3D Casino Cao Cấp**: Mặt nỉ xanh ngọc bích sang trọng, thành bàn viền da khâu chỉ nâu tỉ mỉ, bóng đổ và ánh sáng spotlight phản chiếu chân thực.
- **Lá Bài 3D Độc Quyền**: Mặt sau hoa văn Trống Đồng Đông Sơn truyền thống, mặt trước hiển thị chất Cơ - Rô - Chuồn - Bích rõ nét; hiệu ứng chia bài bay 3D hình parabol và lật bài mượt mà bằng Tween.js.
- **Tái hiện 100% theo 11 Ảnh Mẫu**:
  - Sảnh chờ cảnh quan đảo biển nhiệt đới.
  - 3 thẻ chế độ lớn: **Chơi nhanh** (Cam), **Chơi với bạn** (Xanh dương), **Chọn bàn** (Hồng tím).
  - Cụm nút tím tròn nổi: Mời bạn (`👤+`), Quà nhận xu (`🎁`), Xem video (`▶️`), Xếp hạng (`🏆`), Giải đấu (`🏆 Giải đấu 1`), Menu (`☰`), Bạn bè (`👥`), Tin nhắn (`💬`), Luật chơi (`📖`).
  - Đầy đủ 7 popup/modal: Menu tùy chọn, Tạo bàn cược (5 xu - 25k xu), Chọn phòng lịch sử (Chi Lăng, Bạch Đằng, Chương Dương, Hàm Tử...), Hồ sơ người chơi, Cập nhật thông tin, Nạp/Thêm xu, Danh sách bạn bè.
- **Âm thanh sống động Web Audio API**: Tiếng chia bài, gõ bàn, tiếng xu reo, chuông đếm ngược và nhạc hiệu thắng thua.

### 2. Backend PHP 8.4 & Luật Chơi Chuẩn Xì Dách Việt Nam
- **Thư viện luật (`backend/XiDachRules.php`)**:
  - Tính điểm lá Át (A): 2 lá đầu tính 10 hoặc 11 (2 Át = Xì Bàng); từ 3 lá trở lên tự động tính 1 hoặc 10 để tối ưu điểm và chống Quắc.
  - Phân cấp bài: **Xì Bàng** > **Xì Dách** > **Ngũ Linh** (ít điểm hơn thắng) > **Đủ Tuổi** (Con $\ge 16$, Cái $\ge 15$) > **Non** (< 16) > **Quắc** (> 21).
  - **Quy tắc vàng**: Cả Nhà Cái và Nhà Con cùng Quắc $\rightarrow$ **HÒA TIỀN**.
  - 8/8 PHP Unit Test Cases kiểm định tự động (`php backend/test_rules.php`).
- **Quản lý phòng đấu (`backend/GameManager.php`)**:
  - Tự động luân chuyển State Machine: `BETTING` (10s) $\rightarrow$ `DEALING` (3s) $\rightarrow$ `PLAYING_PLAYERS` (15s/lượt) $\rightarrow$ `PLAYING_BANKER` $\rightarrow$ `SETTLEMENT` (trả thưởng).
  - Bot Nhà Cái thông minh: tự rút khi < 15 điểm, tự xét khi đủ tuổi.
  - Bảo mật bài kín: ẩn lá bài của đối thủ cho đến khi mở bài.

---

## 🚀 Hướng Dẫn Chạy & Thử Nghiệm

### 1. Khởi động PHP Server
Mở terminal tại thư mục dự án `/home/vinicorp/laravel/xidach`:
```bash
php -S 0.0.0.0:8000 -t public
```
Server sẽ chạy tại: **`http://localhost:8000`**

### 2. Trải nghiệm trên trình duyệt
1. Mở trình duyệt truy cập: **`http://localhost:8000`**
2. Bấm **Chơi nhanh** để vào bàn 3D Chi Lăng.
3. Chọn mức cược (1x, 2x, 5x), trải nghiệm hiệu ứng chia bài 3D bay vào ghế, kiểm tra điểm số và bấm **Rút Bài** hoặc **Dằn Bài**.

### 3. Chạy kiểm thử tự động
```bash
# Kiểm tra bộ luật Xì Dách trên PHP
php backend/test_rules.php
```

---

## 📦 Hướng Dẫn Đóng Gói & Đưa Lên Facebook Instant Games

Game đã được tối ưu hoàn toàn cho nền tảng **Facebook Instant Games (Meta Web Hosting)**.

### Bước 1: Chạy lệnh đóng gói tự động
Trong thư mục dự án, chạy script đóng gói:
```bash
./build_fb_zip.sh
```
Script sẽ tự động nén toàn bộ client, 3D WebGL, CSS, JS, Audio và cấu hình `fbapp-config.json` vào file:
👉 **`dist/xidach-fb-instant.zip`**

### Bước 2: Tải lên Meta Developer Portal
1. Truy cập [developers.facebook.com](https://developers.facebook.com/) và đăng nhập tài khoản Nhà phát triển Facebook.
2. Tạo ứng dụng mới: Chọn **Loại ứng dụng (App Type)** là **Game (Trò chơi)** $\rightarrow$ **Instant Games**.
3. Trong menu quản trị ứng dụng:
   - Vào **Instant Games** $\rightarrow$ **Web Hosting**.
   - Bấm nút **Upload Version (Tải lên phiên bản)** và chọn file `dist/xidach-fb-instant.zip`.
   - Chờ hệ thống xử lý (khoảng 30 giây), sau đó bấm vào biểu tượng dấu sao để chuyển phiên bản này thành **Production** (hoặc dùng chế độ **Push to Testing** để mời bạn bè thử nghiệm).
4. Thiết lập Backend API (Tùy chọn cho chế độ Online Multiplayer nhiều thiết bị):
   - Triển khai thư mục `backend/` và `public/api.php` lên hosting hỗ trợ PHP (như VPS, Heroku, cPanel, Cloud).
   - Trong file cấu hình hoặc `public/js/app.js`, trỏ `window.XIDACH_API_URL` về URL backend của bạn (ví dụ: `https://your-server.com/api.php`).
5. Vào Messenger trên điện thoại hoặc mở đường link Instant Games của ứng dụng để trải nghiệm trực tiếp!
