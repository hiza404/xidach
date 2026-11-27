import { sounds } from './sound.js';
import { fbAdapter } from './fb-adapter.js';

const SUIT_SYMBOLS = {
  spade: '♠',
  club: '♣',
  diamond: '♦',
  heart: '♥'
};

const SUIT_COLORS = {
  spade: 'black',
  club: 'black',
  diamond: 'red',
  heart: 'red'
};

class TienLenXiDachApp {
  constructor() {
    this.socket = null;
    this.player = null;
    this.currentRoom = null;
    this.gameState = null;
    this.mySeatIndex = -1;
    this.activeBetMultiplier = 1;
    this.timerInterval = null;
    this.prevCardCounts = [0, 0, 0, 0, 0, 0];
  }

  async init() {
    this.player = await fbAdapter.init();
    this.renderUserProfile();
    this.initSocket();
    this.bindEvents();
  }

  renderUserProfile() {
    document.getElementById('my-avatar').src = this.player.avatar;
    document.getElementById('my-name').textContent = this.player.name;
    document.getElementById('my-gold').textContent = this.player.gold.toLocaleString('vi-VN');
    const s3gold = document.getElementById('seat-3-gold');
    if (s3gold) s3gold.textContent = this.player.gold.toLocaleString('vi-VN');
  }

  initSocket() {
    this.socket = io();

    this.socket.on('connect', () => {
      console.log('[Game] Đã kết nối máy chủ Socket.io:', this.socket.id);
    });

    this.socket.on('joinedRoom', (data) => {
      console.log('[Game] Đã vào phòng:', data);
      this.currentRoom = data;
      this.mySeatIndex = data.seatIndex;
      this.showTableScreen();
    });

    this.socket.on('leftRoom', () => {
      this.currentRoom = null;
      this.mySeatIndex = -1;
      this.showLobbyScreen();
    });

    this.socket.on('gameState', (state) => {
      this.handleGameState(state);
    });

    this.socket.on('actionError', (msg) => {
      this.showToast(msg);
    });

    this.socket.on('errorMsg', (msg) => {
      this.showToast(msg);
    });

    this.socket.on('adRewardGranted', (data) => {
      this.player.gold += data.goldBonus;
      fbAdapter.updateGold(this.player.gold);
      this.renderUserProfile();
      this.showToast(`🎁 Đã nhận +${data.goldBonus.toLocaleString('vi-VN')} Xu!`);
      sounds.playWin();
    });
  }

  bindEvents() {
    // 1. Ba thẻ lớn ở Sảnh (Theo ảnh 11)
    // Thẻ 1: Chơi nhanh
    document.getElementById('card-mode-fast').addEventListener('click', () => {
      sounds.playCoin();
      this.socket.emit('quickJoin', this.player);
    });

    // Thẻ 2: Chơi với bạn -> Mở Tạo Bàn (Ảnh 3)
    document.getElementById('card-mode-friends').addEventListener('click', () => {
      sounds.playCoin();
      this.openModal('modal-create-table');
    });

    // Thẻ 3: Chọn bàn -> Mở Danh sách phòng (Ảnh 9)
    document.getElementById('card-mode-select').addEventListener('click', () => {
      sounds.playCoin();
      this.openModal('modal-rooms-ancient');
    });

    // 2. Profile người chơi góc trên bên phải
    document.getElementById('btn-open-my-profile').addEventListener('click', () => {
      this.openModal('modal-player-profile');
    });

    // 3. Các nút tím tròn (Purple Circular Buttons - Ảnh 11)
    document.getElementById('btn-open-main-menu').addEventListener('click', () => {
      this.openModal('modal-menu');
    });

    document.getElementById('btn-table-menu').addEventListener('click', () => {
      this.openModal('modal-menu');
    });

    document.getElementById('btn-open-rules').addEventListener('click', () => {
      this.openModal('modal-rules');
    });

    document.getElementById('btn-open-friends').addEventListener('click', () => {
      this.openModal('modal-friends-list');
    });

    document.getElementById('btn-lobby-invite').addEventListener('click', () => {
      this.openModal('modal-friends-list');
    });

    document.getElementById('btn-open-gold-shop').addEventListener('click', (e) => {
      e.stopPropagation();
      this.openModal('modal-shop-gold');
    });

    document.getElementById('btn-lobby-video').addEventListener('click', () => {
      this.openModal('modal-shop-gold');
    });

    document.getElementById('btn-lobby-gift').addEventListener('click', () => {
      this.openModal('modal-shop-gold');
    });

    // Đóng Modal khi bấm nút X đỏ
    document.querySelectorAll('.modal-close-red-x').forEach(btn => {
      btn.addEventListener('click', () => {
        const modalId = btn.dataset.close;
        this.closeModal(modalId);
      });
    });

    // Tạo bàn với mức cược đã chọn
    document.getElementById('btn-submit-create-table').addEventListener('click', () => {
      const selectedRadio = document.querySelector('input[name="create-bet"]:checked');
      const betVal = selectedRadio ? parseInt(selectedRadio.value, 10) : 25;
      this.closeModal('modal-create-table');
      sounds.playCoin();
      this.socket.emit('quickJoin', this.player);
    });

    // Chọn phòng lịch sử (Chi Lăng, Bạch Đằng, ...)
    document.querySelectorAll('.room-card-ancient').forEach(card => {
      card.addEventListener('click', () => {
        const roomName = card.dataset.room;
        this.closeModal('modal-rooms-ancient');
        sounds.playCoin();
        this.socket.emit('quickJoin', this.player);
      });
    });

    // Nhận Xu miễn phí từ Modal Shop
    document.getElementById('btn-claim-free-coins').addEventListener('click', () => {
      this.socket.emit('claimAdReward');
      this.closeModal('modal-shop-gold');
    });

    // Âm thanh bật/tắt trong Menu Modal
    document.getElementById('btn-menu-sound').addEventListener('click', (e) => {
      const enabled = sounds.toggle();
      document.getElementById('btn-menu-sound').innerHTML = enabled ? '<span>🔊</span> ÂM THANH' : '<span>🔇</span> TẮT TIẾNG';
    });

    // Rời bàn chơi (Nút tím góc trên bên phải bàn)
    document.getElementById('btn-table-leave').addEventListener('click', () => {
      if (confirm('Bạn có chắc chắn muốn rời bàn chơi?')) {
        this.socket.emit('leaveRoom');
      }
    });

    // Đặt cược 1x, 2x, 5x
    document.querySelectorAll('.btn-bet-radio-pill').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.btn-bet-radio-pill').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        const mult = parseInt(btn.dataset.mult, 10);
        this.activeBetMultiplier = mult;
        sounds.playCoin();
        this.socket.emit('placeBet', { multiplier: mult });
      });
    });

    // Rút bài
    document.getElementById('btn-hit').addEventListener('click', () => {
      sounds.playCardDeal();
      this.socket.emit('playerHit');
    });

    // Dằn bài
    document.getElementById('btn-stand').addEventListener('click', () => {
      sounds.playCardSnap();
      this.socket.emit('playerStand');
    });

    // Nhà Cái rút bài
    document.getElementById('btn-banker-hit').addEventListener('click', () => {
      sounds.playCardDeal();
      this.socket.emit('bankerHit');
    });

    // Nhà Cái xét tất cả
    document.getElementById('btn-reveal-all').addEventListener('click', () => {
      sounds.playTurnAlert();
      this.socket.emit('revealAll');
    });

    // Bấm ghế trống để ngồi vào
    document.querySelectorAll('.empty-seat-card').forEach(btn => {
      btn.addEventListener('click', () => {
        sounds.playCoin();
        this.showToast('Bạn đã vào bàn chơi thành công!');
      });
    });
  }

  openModal(id) {
    const modal = document.getElementById(id);
    if (modal) modal.classList.remove('hidden');
  }

  closeModal(id) {
    const modal = document.getElementById(id);
    if (modal) modal.classList.add('hidden');
  }

  showLobbyScreen() {
    document.getElementById('lobby-screen').classList.remove('hidden');
    document.getElementById('table-screen').classList.add('hidden');
    this.clearTimerInterval();
  }

  showTableScreen() {
    document.getElementById('lobby-screen').classList.add('hidden');
    document.getElementById('table-screen').classList.remove('hidden');

    if (this.currentRoom) {
      document.getElementById('table-room-title').textContent = `Xì Dách - ${this.currentRoom.tier === 'daigia' ? 'Bình Than' : (this.currentRoom.tier === 'danchoi' ? 'Bạch Đằng' : 'Chi Lăng')}`;
      document.getElementById('table-room-bet').textContent = `Mức cược: ${this.currentRoom.minBet.toLocaleString('vi-VN')} xu`;
    }
  }

  mapServerSeatToDom(serverSeatIndex) {
    if (serverSeatIndex === 0) return 0;
    if (this.mySeatIndex > 0) {
      if (serverSeatIndex === this.mySeatIndex) return 3; // Bạn luôn ở Ghế 3 đáy bàn
      const otherSeats = [1, 2, 4, 5];
      const remainingServerSeats = [1, 2, 3, 4, 5].filter(s => s !== this.mySeatIndex);
      const idx = remainingServerSeats.indexOf(serverSeatIndex);
      return idx !== -1 ? otherSeats[idx] : serverSeatIndex;
    }
    return serverSeatIndex;
  }

  mapDomToSeatServer(domSeatIndex) {
    if (domSeatIndex === 0) return 0;
    if (this.mySeatIndex > 0) {
      if (domSeatIndex === 3) return this.mySeatIndex;
      const otherSeats = [1, 2, 4, 5];
      const remainingServerSeats = [1, 2, 3, 4, 5].filter(s => s !== this.mySeatIndex);
      const idx = otherSeats.indexOf(domSeatIndex);
      return idx !== -1 ? remainingServerSeats[idx] : domSeatIndex;
    }
    return domSeatIndex;
  }

  handleGameState(state) {
    this.gameState = state;
    this.mySeatIndex = state.viewerSeat;

    if (this.mySeatIndex !== -1 && state.seats[this.mySeatIndex]) {
      this.player.gold = state.seats[this.mySeatIndex].gold;
      fbAdapter.updateGold(this.player.gold);
      this.renderUserProfile();
    }

    this.renderRoundBanner(state);
    this.renderSeats(state);
    this.renderActionControls(state);
    this.updateTurnTimer(state);

    // Âm thanh chia bài
    state.seats.forEach((seat, idx) => {
      const count = seat ? seat.cardCount : 0;
      if (count > this.prevCardCounts[idx]) {
        sounds.playCardDeal();
      }
      this.prevCardCounts[idx] = count;
    });

    if (state.state === 'SETTLEMENT' && state.results && this.mySeatIndex > 0) {
      const myRes = state.results.settlements.find(s => s.seatIndex === this.mySeatIndex);
      if (myRes) {
        if (myRes.winner === 'player') sounds.playWin();
        else if (myRes.winner === 'banker') sounds.playLose();
      }
    }
  }

  renderRoundBanner(state) {
    const bannerText = document.getElementById('banner-text');
    switch (state.state) {
      case 'WAITING':
        bannerText.textContent = 'Đang chờ người chơi vào bàn...';
        break;
      case 'BETTING':
        bannerText.textContent = `Chọn mức cược (${state.remainingSeconds}s)`;
        break;
      case 'DEALING':
        bannerText.textContent = 'Đang chia bài & Soát Xì Dách...';
        break;
      case 'PLAYING_PLAYERS':
        const curSeat = state.currentTurnSeat;
        const curName = state.seats[curSeat] ? state.seats[curSeat].name : `Ghế ${curSeat}`;
        bannerText.textContent = `Lượt rút: ${curName} (${state.remainingSeconds}s)`;
        break;
      case 'PLAYING_BANKER':
        bannerText.textContent = `Lượt Nhà Cái xét bài (${state.remainingSeconds}s)`;
        break;
      case 'SETTLEMENT':
        bannerText.textContent = 'Tổng kết ván đấu & Trả thưởng';
        break;
      default:
        bannerText.textContent = state.state;
    }
  }

  renderSeats(state) {
    for (let domIdx = 0; domIdx < 6; domIdx++) {
      const serverSeatIdx = this.mapDomToSeatServer(domIdx);
      const seatData = state.seats[serverSeatIdx];

      const emptyCard = document.getElementById(`empty-card-${domIdx}`);
      const occupiedCard = document.getElementById(`occupied-card-${domIdx}`);
      const cardsCont = document.getElementById(`cards-${domIdx}`);
      const statusPill = document.getElementById(`eval-status-${domIdx}`);
      const betBadge = document.getElementById(`bet-badge-${domIdx}`);

      if (!seatData) {
        // Ghế trống: hiện empty-card (nút silhouette +)
        if (emptyCard) emptyCard.classList.remove('hidden');
        if (occupiedCard) occupiedCard.classList.add('hidden');
        if (cardsCont) cardsCont.innerHTML = '';
        if (statusPill) statusPill.classList.add('hidden');
        if (betBadge) betBadge.classList.add('hidden');
        continue;
      }

      // Ghế có người: ẩn empty-card, hiện occupied-card
      if (emptyCard) emptyCard.classList.add('hidden');
      if (occupiedCard) {
        occupiedCard.classList.remove('hidden');
        const img = occupiedCard.querySelector('img');
        if (img) img.src = seatData.avatar;
        const nameLbl = occupiedCard.querySelector('.seat-player-name-label');
        const isMe = serverSeatIdx === state.viewerSeat;
        if (nameLbl) nameLbl.textContent = (isMe ? '⭐ ' : '') + seatData.name;
        const coinBadge = occupiedCard.querySelector('.seat-coin-badge');
        if (coinBadge) coinBadge.textContent = seatData.gold.toLocaleString('vi-VN');
      }

      // Cược
      if (betBadge) {
        if (seatData.bet > 0) {
          betBadge.textContent = `${seatData.bet.toLocaleString('vi-VN')} xu`;
          betBadge.classList.remove('hidden');
        } else {
          betBadge.classList.add('hidden');
        }
      }

      // Render lá bài
      if (cardsCont) {
        const isMe = serverSeatIdx === state.viewerSeat;
        this.renderCards(cardsCont, seatData.cards, isMe, domIdx === 3);
      }

      // Thẻ thế bài
      if (statusPill) {
        const isMe = serverSeatIdx === state.viewerSeat;
        if (seatData.evaluated && (isMe || seatData.isRevealed || state.state === 'SETTLEMENT')) {
          statusPill.textContent = seatData.evaluated.description;
          statusPill.className = 'seat-eval-status-pill';
          if (seatData.evaluated.type === 'QUAC') statusPill.classList.add('quac');
          if (seatData.evaluated.type === 'XI_DACH') statusPill.classList.add('xidach');
          if (seatData.evaluated.type === 'XI_BANG') statusPill.classList.add('xibang');
          if (seatData.evaluated.type === 'NGU_LINH') statusPill.classList.add('ngulinh');
          statusPill.classList.remove('hidden');
        } else {
          statusPill.classList.add('hidden');
        }
      }
    }
  }

  renderCards(container, cards, isMe, isBig = false) {
    container.innerHTML = '';
    if (!cards || cards.length === 0) return;

    cards.forEach((card) => {
      const cardEl = document.createElement('div');
      cardEl.className = 'p-card';

      if (card.isHidden) {
        cardEl.classList.add('hidden-card');
      } else {
        const color = SUIT_COLORS[card.suit] || 'black';
        const symbol = SUIT_SYMBOLS[card.suit] || '';
        cardEl.classList.add(color);

        cardEl.innerHTML = `
          <div>
            <div class="p-card-rank">${card.name}</div>
            <div class="p-card-suit-small">${symbol}</div>
          </div>
          <div class="p-card-suit-big">${symbol}</div>
        `;
      }

      container.appendChild(cardEl);
    });
  }

  renderActionControls(state) {
    const betPanel = document.getElementById('bet-panel');
    const actionPanel = document.getElementById('action-panel');
    const btnHit = document.getElementById('btn-hit');
    const btnStand = document.getElementById('btn-stand');
    const btnBankerHit = document.getElementById('btn-banker-hit');
    const btnRevealAll = document.getElementById('btn-reveal-all');

    // 1. Pha Đặt Cược
    if (state.state === 'BETTING' && this.mySeatIndex > 0) {
      betPanel.classList.remove('hidden');
    } else {
      betPanel.classList.add('hidden');
    }

    // 2. Lượt Nhà Con
    if (state.state === 'PLAYING_PLAYERS' && state.currentTurnSeat === this.mySeatIndex && this.mySeatIndex > 0) {
      actionPanel.classList.remove('hidden');
      btnHit.classList.remove('hidden');
      btnStand.classList.remove('hidden');
      btnBankerHit.classList.add('hidden');
      btnRevealAll.classList.add('hidden');

      const myData = state.seats[this.mySeatIndex];
      const ev = myData ? myData.evaluated : null;
      if (ev && ev.canStand) {
        btnStand.disabled = false;
        btnStand.title = 'Đã đủ 16 điểm. Bấm để Dằn bài!';
      } else {
        btnStand.disabled = true;
        btnStand.title = 'Chưa đủ 16 điểm (Non), không được Dằn!';
      }
      return;
    }

    // 3. Lượt Nhà Cái
    if (state.state === 'PLAYING_BANKER' && this.mySeatIndex === 0) {
      actionPanel.classList.remove('hidden');
      btnHit.classList.add('hidden');
      btnStand.classList.add('hidden');
      btnBankerHit.classList.remove('hidden');
      btnRevealAll.classList.remove('hidden');

      const bankerData = state.seats[0];
      const bankerEv = bankerData ? bankerData.evaluated : null;
      if (bankerEv && bankerEv.score >= 15) {
        btnRevealAll.disabled = false;
      } else {
        btnRevealAll.disabled = true;
      }
      return;
    }

    actionPanel.classList.add('hidden');
  }

  updateTurnTimer(state) {
    this.clearTimerInterval();

    const curTurnServer = state.currentTurnSeat;
    if (curTurnServer < 0 || curTurnServer > 5 || (state.state !== 'PLAYING_PLAYERS' && state.state !== 'PLAYING_BANKER' && state.state !== 'BETTING')) {
      for (let i = 0; i < 6; i++) {
        const ring = document.getElementById(`countdown-ring-${i}`);
        if (ring) ring.classList.add('hidden');
      }
      return;
    }

    const curTurnDom = this.mapServerSeatToDom(curTurnServer);
    if (curTurnServer === this.mySeatIndex) {
      sounds.playTurnAlert();
    }

    for (let i = 0; i < 6; i++) {
      const ring = document.getElementById(`countdown-ring-${i}`);
      if (ring) {
        if (i === curTurnDom) {
          ring.classList.remove('hidden');
        } else {
          ring.classList.add('hidden');
        }
      }
    }

    const ring = document.getElementById(`countdown-ring-${curTurnDom}`);

    const updateRing = () => {
      const now = Date.now();
      const remainMs = Math.max(0, state.turnDeadline - now);
      const remainSec = Math.ceil(remainMs / 1000);

      if (ring) {
        ring.textContent = remainSec;
        if (remainSec <= 3 && curTurnServer === this.mySeatIndex) {
          sounds.playTick();
        }
      }
    };

    updateRing();
    this.timerInterval = setInterval(updateRing, 500);
  }

  clearTimerInterval() {
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = null;
    }
  }

  showToast(msg) {
    const banner = document.getElementById('round-banner');
    if (banner) {
      const bannerText = document.getElementById('banner-text');
      bannerText.textContent = msg;
      setTimeout(() => {
        if (this.gameState) this.renderRoundBanner(this.gameState);
      }, 2500);
    }
  }
}

// Khởi chạy khi DOM load
window.addEventListener('DOMContentLoaded', () => {
  const app = new TienLenXiDachApp();
  app.init();
});
