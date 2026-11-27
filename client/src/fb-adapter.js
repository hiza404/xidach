/**
 * fb-adapter.js - Cầu nối tích hợp Facebook Instant Games SDK
 * Tự động chuyển đổi giữa Mock cục bộ (khi test trên máy tính/trình duyệt)
 * và Facebook SDK thật (khi chạy trong iframe Instant Games / Messenger)
 */

export class FBAdapter {
  constructor() {
    this.isInstantGame = typeof window.FBInstant !== 'undefined';
    this.player = null;
  }

  async init() {
    if (this.isInstantGame) {
      try {
        await window.FBInstant.initializeAsync();
        await window.FBInstant.startGameAsync();
        this.player = {
          id: window.FBInstant.player.getID(),
          name: window.FBInstant.player.getName(),
          avatar: window.FBInstant.player.getPhoto(),
          gold: 50000
        };
        console.log('[FBInstant] Loaded real player:', this.player);
      } catch (err) {
        console.warn('[FBInstant] SDK init error, fallback to mock:', err);
        this.initMockPlayer();
      }
    } else {
      this.initMockPlayer();
    }
    return this.player;
  }

  initMockPlayer() {
    let saved = localStorage.getItem('xidach_player');
    if (saved) {
      try {
        this.player = JSON.parse(saved);
        return;
      } catch (e) {}
    }

    const randomSeeds = ['Thần Bài', 'Công Tử Bạc Liêu', 'Bảo Long', 'Minh Tuấn', 'Hoàng Kim', 'Bá Đạo'];
    const randomName = randomSeeds[Math.floor(Math.random() * randomSeeds.length)] + ' ' + Math.floor(Math.random() * 900 + 100);
    const id = 'user_' + Math.random().toString(36).substring(2, 9);
    const avatar = `https://api.dicebear.com/7.x/avataaars/svg?seed=${id}`;

    this.player = {
      id: id,
      name: randomName,
      avatar: avatar,
      gold: 50000
    };
    this.savePlayer();
    console.log('[FBAdapter] Created mock player:', this.player);
  }

  savePlayer() {
    if (this.player) {
      localStorage.setItem('xidach_player', JSON.stringify(this.player));
    }
  }

  updateGold(newGold) {
    if (this.player) {
      this.player.gold = newGold;
      this.savePlayer();
    }
  }

  async showRewardedVideo() {
    if (this.isInstantGame) {
      try {
        const ad = await window.FBInstant.getRewardedVideoAsync('YOUR_PLACEMENT_ID');
        await ad.loadAsync();
        await ad.showAsync();
        return true;
      } catch (e) {
        console.log('[FBInstant] Rewarded video simulated');
        return true;
      }
    } else {
      // Mock xem quảng cáo 1 giây trên trình duyệt
      await new Promise(r => setTimeout(r, 800));
      return true;
    }
  }
}

export const fbAdapter = new FBAdapter();
