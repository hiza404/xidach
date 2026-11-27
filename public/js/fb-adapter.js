/**
 * fb-adapter.js - Facebook Instant Games SDK v6.3 Adapter
 * Tự động nhận diện môi trường Facebook Instant Games và fallback mượt mà khi chạy Local/Web
 */
export class FBAdapter {
  constructor() {
    // Chỉ kích hoạt Instant Games khi thực sự chạy trong iframe của Facebook
    this.isInstant = typeof window.FBInstant !== 'undefined' && window.self !== window.top;
    this.player = null;
  }

  async init() {
    if (this.isInstant) {
      try {
        const timeout = new Promise((_, reject) => setTimeout(() => reject('timeout'), 1200));
        await Promise.race([
          (async () => {
            await window.FBInstant.initializeAsync();
            await window.FBInstant.startGameAsync();
          })(),
          timeout
        ]);

        this.player = {
          id: window.FBInstant.player.getID() || 'fb_' + Math.random().toString(36).substring(2, 8),
          name: window.FBInstant.player.getName() || 'Siêu Yêu Anh',
          avatar: window.FBInstant.player.getPhoto() || 'https://api.dicebear.com/7.x/avataaars/svg?seed=SiêuYêuAnh',
          gold: 50000
        };
        console.log('[FBInstant] Đã tải tài khoản FB:', this.player);
      } catch (e) {
        console.warn('[FBInstant] Hết thời gian chờ hoặc chạy ngoài Facebook, dùng tài khoản cục bộ:', e);
        this.initMock();
      }
    } else {
      this.initMock();
    }
    return this.player;
  }

  initMock() {
    let saved = localStorage.getItem('xidach_fb_player');
    if (saved) {
      try {
        this.player = JSON.parse(saved);
        return;
      } catch (e) {}
    }

    const defaultAvatar = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="%2334495e" rx="10"/><circle cx="32" cy="24" r="13" fill="%23f39c12"/><path d="M12 58 C12 42 22 38 32 38 C42 38 52 42 52 58 Z" fill="%23e74c3c"/></svg>';
    const id = 'fb_' + Math.random().toString(36).substring(2, 9);
    this.player = {
      id: id,
      name: 'Siêu Yêu Anh',
      avatar: defaultAvatar,
      gold: 50000
    };
    this.save();
  }

  save() {
    if (this.player) {
      localStorage.setItem('xidach_fb_player', JSON.stringify(this.player));
    }
  }

  updateGold(newGold) {
    if (this.player) {
      this.player.gold = newGold;
      this.save();
    }
  }

  async inviteFriends() {
    if (this.isInstant && window.FBInstant.context) {
      try {
        await window.FBInstant.context.chooseAsync();
        return true;
      } catch (e) {
        console.log('[FBInstant] Bỏ qua chọn ngữ cảnh');
      }
    } else {
      alert('Chia sẻ link game đến bạn bè qua Messenger để cùng chơi!');
    }
    return false;
  }
}

export const fbAdapter = new FBAdapter();
