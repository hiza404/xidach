import { ThreeTable3D } from './ThreeTable3D.js';
import { sounds } from './sound.js';
import { fbAdapter } from './fb-adapter.js';

/**
 * GameAppPHP - Client điều phối Xì Dách Tố (21 Stud / Đấu Trí 21) - GDD v2.0
 * Vòng lặp siêu tốc 25 giây:
 * - Bước 1 (3s): Góp Sàn (Ante) & Chia 1 Úp 1 Ngửa (Có nút Đổi bài tẩy trong 2s đầu)
 * - Bước 2 (10s): Nhịp 1 — Rút Bài Đồng Loạt (Tối đa 5 lá, Quắc Bí Mật)
 * - Bước 3 (8s): Nhịp 2 — Vòng Tố Chốt Hạ Duy Nhất (Úp bỏ / Theo / Tố +1x, Đấu trí bluff)
 * - Bước 4 (4s): Mở Bài Toàn Bàn & Chia Hũ Pot (70% Giải Nhất, 30% Giải Nhì, Thưởng Nóng 0.5x, Jackpot Rollover)
 */
class GameAppPHP {
  constructor() {
    this.threeTable = null;
    this.player = null;
    this.currentRoom = null;
    this.gameState = null;
    this.mySeatIndex = 3; // Ghế chính diện đáy bàn theo GDD
    this.activeBetMultiplier = 1;
    this.syncInterval = null;
    this.prevCardCounts = [0, 0, 0, 0, 0, 0];
    this.prevInvested = [0, 0, 0, 0, 0, 0];
    this.prevFolded = [false, false, false, false, false, false];
    this.hasCelebratedShowdown = false;
    this.lastAnnouncedState = null;
    // Quản lý trạng thái 30s Nặn bài & Chọn lá ngửa (Yêu cầu mới)
    this.userRevealedCards = [false, false];
    this.userFaceUpChoice = 1;
    this.currentCardBack = 'assets/cards/card_back.png';
  }

  async init() {
    // 1. Gắn sự kiện giao diện ngay lập tức để người chơi luôn bấm được
    this.bindEvents();

    // 2. Tải thông tin người chơi FB / Mock
    try {
      this.player = await fbAdapter.init();
      this.renderUserProfile();
    } catch (e) {
      console.warn('Lỗi tải user profile:', e);
    }

    // 3. Khởi tạo Three.js 3D Viewport
    try {
      const threeContainer = document.getElementById('threejs-canvas-container');
      if (threeContainer) {
        this.threeTable = new ThreeTable3D(threeContainer);
      }
    } catch (e) {
      console.warn('Lỗi khởi tạo Three.js:', e);
    }

    // 4. Bắt đầu vòng lặp đồng bộ dữ liệu với Backend PHP
    this.startSyncLoop();

    // 5. Tự động vào bàn nếu có query param ?autojoin=1 hoặc mở modal ?modal=...
    const urlParams = new URLSearchParams(window.location.search);
    const modalParam = urlParams.get('modal');
    if (modalParam) {
      setTimeout(() => {
        this.openModal(modalParam);
        if (modalParam === 'modal-lucky-wheel') this.initLuckyWheel();
      }, 300);
    }

    if (urlParams.get('autojoin') === '1') {
      setTimeout(() => this.quickJoinPHP(), 300);
    }
  }

  renderUserProfile() {
    if (!this.player) return;
    const myAv = document.getElementById('my-avatar');
    if (myAv) myAv.src = this.player.avatar;
    const myNm = document.getElementById('my-name');
    if (myNm) myNm.textContent = this.player.name;
    const myGd = document.getElementById('my-gold');
    if (myGd) myGd.textContent = this.player.gold.toLocaleString('vi-VN');
    const s3gold = document.getElementById('seat-3-gold');
    if (s3gold) s3gold.textContent = this.player.gold.toLocaleString('vi-VN');
  }

  bindEvents() {
    // ================= SẢNH CHỜ (LOBBY) =================
    // 1. Ba thẻ lớn ở Sảnh (Theo ảnh 11)
    const cardFast = document.getElementById('card-mode-fast');
    if (cardFast) {
      cardFast.addEventListener('click', () => {
        sounds.playCoin();
        this.quickJoinPHP();
      });
    }

    const cardFriends = document.getElementById('card-mode-friends');
    if (cardFriends) {
      cardFriends.addEventListener('click', () => {
        sounds.playCoin();
        this.openModal('modal-create-table');
      });
    }

    const cardSelect = document.getElementById('card-mode-select');
    if (cardSelect) {
      cardSelect.addEventListener('click', () => {
        sounds.playCoin();
        this.openModal('modal-rooms-ancient');
      });
    }

    // 2. Profile người chơi góc trên bên phải
    const btnProfile = document.getElementById('btn-open-my-profile');
    if (btnProfile) {
      btnProfile.addEventListener('click', () => {
        this.openModal('modal-player-profile');
      });
    }

    // 3. Các nút tím tròn ở Sảnh (Theo ảnh 11)
    const btnMainMenu = document.getElementById('btn-open-main-menu');
    if (btnMainMenu) {
      btnMainMenu.addEventListener('click', () => this.openModal('modal-menu'));
    }

    const btnTableMenu = document.getElementById('btn-table-menu');
    if (btnTableMenu) {
      btnTableMenu.addEventListener('click', () => this.openModal('modal-menu'));
    }

    const btnRules = document.getElementById('btn-open-rules');
    if (btnRules) {
      btnRules.addEventListener('click', () => this.openModal('modal-rules'));
    }

    const btnFriends = document.getElementById('btn-open-friends');
    if (btnFriends) {
      btnFriends.addEventListener('click', () => this.openModal('modal-friends-list'));
    }

    const btnInvite = document.getElementById('btn-lobby-invite');
    if (btnInvite) {
      btnInvite.addEventListener('click', () => fbAdapter.inviteFriends());
    }

    const btnGoldShop = document.getElementById('btn-open-gold-shop');
    if (btnGoldShop) {
      btnGoldShop.addEventListener('click', (e) => {
        e.stopPropagation();
        this.openModal('modal-shop-gold');
      });
    }

    const btnVideo = document.getElementById('btn-lobby-video');
    if (btnVideo) {
      btnVideo.addEventListener('click', () => this.openModal('modal-shop-gold'));
    }

    const btnGift = document.getElementById('btn-lobby-gift');
    if (btnGift) {
      btnGift.addEventListener('click', () => this.openModal('modal-shop-gold'));
    }

    const btnTournament = document.getElementById('btn-lobby-tournament');
    if (btnTournament) {
      btnTournament.addEventListener('click', () => {
        sounds.playCoin();
        this.showToast('🏆 Giải Đấu Chi Lăng mở vào 20:00 tối nay!');
      });
    }

    const btnTrophy = document.getElementById('btn-lobby-trophy');
    if (btnTrophy) {
      btnTrophy.addEventListener('click', () => {
        sounds.playCoin();
        this.showToast('⭐ Bạn đang đứng Top 12 Bảng xếp hạng bạn bè!');
      });
    }

    // Chat nhanh trên bàn
    // Bảng thả Emoji & Chat nhanh vui nhộn trên bàn (Instant Games Casual Vibe)
    const btnChat = document.getElementById('btn-table-chat');
    const emojiPanel = document.getElementById('table-emoji-panel');
    const btnCloseEmoji = document.getElementById('btn-close-emoji-panel');

    if (btnChat && emojiPanel) {
      btnChat.addEventListener('click', (e) => {
        e.stopPropagation();
        emojiPanel.classList.toggle('hidden');
        sounds.playCoin();
      });

      if (btnCloseEmoji) {
        btnCloseEmoji.addEventListener('click', () => {
          emojiPanel.classList.add('hidden');
        });
      }

      document.querySelectorAll('.btn-emoji-quick').forEach(b => {
        b.addEventListener('click', () => {
          const emoji = b.dataset.emoji;
          if (emoji) {
            this.spawnAvatarReaction(this.mySeatIndex, emoji);
            emojiPanel.classList.add('hidden');
          }
        });
      });

      document.querySelectorAll('.btn-quick-chat-item').forEach(b => {
        b.addEventListener('click', () => {
          const txt = b.textContent.trim();
          if (txt) {
            this.spawnAvatarReaction(this.mySeatIndex, txt, true);
            emojiPanel.classList.add('hidden');
          }
        });
      });

      // Tự đóng panel khi bấm ngoài
      window.addEventListener('click', (e) => {
        if (!emojiPanel.contains(e.target) && e.target !== btnChat) {
          emojiPanel.classList.add('hidden');
        }
      });
    }

    // Đóng Modal khi bấm nút X đỏ
    document.querySelectorAll('.modal-close-red-x').forEach(btn => {
      btn.addEventListener('click', () => {
        const modalId = btn.dataset.close;
        this.closeModal(modalId);
      });
    });

    // ================= XỬ LÝ TOÀN BỘ MODALS CHUẨN GAMEVH (ẢNH 2 ĐẾN 8) =================
    // 1. Tạo bàn với mức cược & màu lưng bài đã chọn (Ảnh 3)
    const btnCreateTable = document.getElementById('btn-submit-create-table');
    if (btnCreateTable) {
      btnCreateTable.addEventListener('click', () => {
        const selectedRadio = document.querySelector('input[name="create-bet"]:checked');
        const betVal = selectedRadio ? parseInt(selectedRadio.value, 10) : 25;
        const selectedBack = document.querySelector('input[name="card-back-choice"]:checked');
        if (selectedBack) {
          this.currentCardBack = `assets/cards/card_back_${selectedBack.value}.png`;
        }
        this.closeModal('modal-create-table');
        sounds.playCoin();
        this.quickJoinPHP(betVal);
      });
    }

    // 2. Chọn phòng lịch sử -> Mở Modal "Bàn Thần Bài" (Ảnh 2)
    document.querySelectorAll('.room-card-ancient').forEach(card => {
      card.addEventListener('click', () => {
        const roomName = card.querySelector('.room-ancient-name')?.textContent || 'Chi Lăng';
        const roomInfo = card.querySelector('.room-ancient-info')?.textContent || '25 xu';
        const betMatch = roomInfo.match(/(\d+)\s*xu/);
        const betVal = betMatch ? parseInt(betMatch[1], 10) : 25;
        this.selectedPreviewBet = betVal;

        const previewBetVal = document.getElementById('preview-bet-val');
        if (previewBetVal) previewBetVal.textContent = `${betVal} xu`;

        this.closeModal('modal-rooms-ancient');
        sounds.playCoin();
        this.openModal('modal-table-preview');
      });
    });

    // Các nút trong Modal Bàn Thần Bài (Ảnh 2)
    const btnPreviewPlay = document.getElementById('btn-preview-join-play');
    if (btnPreviewPlay) {
      btnPreviewPlay.addEventListener('click', () => {
        this.closeModal('modal-table-preview');
        sounds.playCoin();
        this.quickJoinPHP(this.selectedPreviewBet || 25);
      });
    }

    const btnPreviewWatch = document.getElementById('btn-preview-join-watch');
    if (btnPreviewWatch) {
      btnPreviewWatch.addEventListener('click', () => {
        this.closeModal('modal-table-preview');
        sounds.playCoin();
        this.showToast('👀 Bạn đang vào xem bàn đấu trí!');
        this.quickJoinPHP(this.selectedPreviewBet || 25);
      });
    }

    // 3. Chuyển sang Modal Cập Nhật Thông Tin từ Profile (Ảnh 4 & 5)
    const btnGotoUpdate = document.getElementById('btn-goto-update-profile');
    if (btnGotoUpdate) {
      btnGotoUpdate.addEventListener('click', () => {
        this.closeModal('modal-player-profile');
        this.openModal('modal-update-profile');
      });
    }

    // Xem lịch sử ván đấu từ Profile
    const btnViewHistory = document.getElementById('btn-view-match-history');
    if (btnViewHistory) {
      btnViewHistory.addEventListener('click', () => {
        this.closeModal('modal-player-profile');
        this.openModal('modal-match-history');
      });
    }

    // Lưu thông tin người chơi (Ảnh 4)
    const btnSaveProfile = document.getElementById('btn-save-profile');
    if (btnSaveProfile) {
      btnSaveProfile.addEventListener('click', () => {
        const nameInput = document.getElementById('input-profile-fullname');
        const statusInput = document.getElementById('input-profile-status');
        if (nameInput && nameInput.value.trim()) {
          this.player.name = nameInput.value.trim();
        }
        if (statusInput && statusInput.value.trim()) {
          this.player.status = statusInput.value.trim();
        }
        localStorage.setItem('xidach_custom_name', this.player.name);
        localStorage.setItem('xidach_custom_status', this.player.status || 'ai lớp Uyển Đan');

        // Cập nhật lên UI
        const myName = document.getElementById('my-name');
        if (myName) myName.textContent = this.player.name;
        const profName = document.getElementById('profile-name-text');
        if (profName) profName.textContent = this.player.name;
        const profStatus = document.getElementById('profile-display-status');
        if (profStatus) profStatus.textContent = this.player.status;

        sounds.playWin();
        this.showToast('🎉 Đã cập nhật hồ sơ thành công!');
        this.closeModal('modal-update-profile');
      });
    }

    // 4. Mua Xu & Xem Video Nhận Xu (Ảnh 6)
    document.querySelectorAll('.gamevh-shop-card').forEach(card => {
      card.addEventListener('click', () => {
        const packVal = parseInt(card.dataset.pack, 10) || 7300;
        this.player.gold += packVal;
        fbAdapter.updateGold(this.player.gold);
        this.renderUserProfile();
        sounds.playWin();
        this.showToast(`💰 Nạp thành công +${packVal.toLocaleString('vi-VN')} coin!`);
        this.closeModal('modal-shop-gold');
      });
    });

    const btnWatchAdShop = document.getElementById('btn-watch-ad-free-coins');
    if (btnWatchAdShop) {
      btnWatchAdShop.addEventListener('click', () => {
        this.showToast('📺 Đang xem video nhận thưởng 15s...');
        setTimeout(() => {
          this.player.gold += 3000;
          fbAdapter.updateGold(this.player.gold);
          this.renderUserProfile();
          sounds.playWin();
          this.showToast('🎁 Chúc mừng! Bạn nhận được +3.000 xu miễn phí!');
          this.closeModal('modal-shop-gold');
        }, 800);
      });
    }

    // 5. Bạn bè - Đổi tab & Gọi bạn (Ảnh 7)
    document.querySelectorAll('.friend-tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.friend-tab-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.showToast(`👥 Đã chuyển sang tab: ${btn.textContent}`);
      });
    });

    document.querySelectorAll('.btn-call-friend-pill').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const parent = btn.closest('.friend-cell-item');
        const fName = parent ? parent.querySelector('.friend-name-label')?.textContent : 'Bạn';
        sounds.playCoin();
        this.showToast(`📩 Đã gửi lời mời tham gia bàn chơi tới ${fName}!`);
      });
    });

    const btnInviteMoreFriends = document.getElementById('btn-friends-invite-more');
    if (btnInviteMoreFriends) {
      btnInviteMoreFriends.addEventListener('click', () => {
        fbAdapter.inviteFriends();
      });
    }

    // 6. Menu Cài Đặt (Ảnh 8)
    const btnMenuWheel = document.getElementById('btn-menu-wheel');
    if (btnMenuWheel) {
      btnMenuWheel.addEventListener('click', () => {
        this.closeModal('modal-menu');
        this.openModal('modal-lucky-wheel');
        this.initLuckyWheel();
      });
    }

    const btnMenuSupport = document.getElementById('btn-menu-support');
    if (btnMenuSupport) {
      btnMenuSupport.addEventListener('click', () => {
        sounds.playCoin();
        this.showToast('🎧 Hỗ trợ khách hàng: support@gamevh.net (Hotline: 1900-6868)');
      });
    }

    const btnMenuMessages = document.getElementById('btn-menu-messages');
    if (btnMenuMessages) {
      btnMenuMessages.addEventListener('click', () => {
        sounds.playCoin();
        this.showToast('✉ Hộp thư: Bạn có 2 lời mời chơi từ bạn bè Facebook!');
      });
    }

    const btnMenuInvite = document.getElementById('btn-menu-invite');
    if (btnMenuInvite) {
      btnMenuInvite.addEventListener('click', () => {
        fbAdapter.inviteFriends();
      });
    }

    // Bật/tắt âm thanh trong Menu
    const btnMenuSound = document.getElementById('btn-menu-sound');
    if (btnMenuSound) {
      btnMenuSound.addEventListener('click', () => {
        const enabled = sounds.toggle();
        const icon = document.getElementById('menu-sound-icon');
        const label = document.getElementById('menu-sound-label');
        if (icon) icon.textContent = enabled ? '🔊' : '🔇';
        if (label) label.textContent = enabled ? 'ÂM THANH' : 'TẮT TIẾNG';
        this.showToast(enabled ? '🔊 Đã bật âm thanh' : '🔇 Đã tắt âm thanh');
      });
    }

    // 7. Bấm vào ghế trống trên bàn để ngồi vào
    document.querySelectorAll('.empty-seat-card').forEach(seat => {
      seat.addEventListener('click', () => {
        const targetSeat = parseInt(seat.dataset.seat, 10);
        sounds.playCoin();
        this.showToast(`🪑 Bạn đã ngồi vào Ghế ${targetSeat + 1}!`);
      });
    });

    // Rời bàn chơi (Nút hoạt hình 3D góc trên bên phải)
    const btnLeave = document.getElementById('btn-table-leave');
    if (btnLeave) {
      btnLeave.addEventListener('click', () => {
        sounds.playClick();
        if (confirm('Bạn có chắc chắn muốn rời bàn chơi?')) {
          this.showLobbyScreen();
        }
      });
    }

    // ================= GIAI ĐOẠN 30S: NẶN BÀI 3D & LỰA CHỌN LÁ NGỬA (BƯỚC 1: ANTE_DEAL) =================
    const btnPeekMode = document.getElementById('btn-peek-mode');
    if (btnPeekMode) {
      btnPeekMode.addEventListener('click', () => {
        sounds.playCoin();
        this.openPeekingStage();
      });
    }

    const btnRevealAll = document.getElementById('btn-reveal-all');
    if (btnRevealAll) {
      btnRevealAll.addEventListener('click', () => {
        this.revealAllUserCards();
      });
    }

    const btnSwapFaceUp = document.getElementById('btn-swap-faceup');
    if (btnSwapFaceUp) {
      btnSwapFaceUp.addEventListener('click', () => {
        const nextChoice = (this.userFaceUpChoice === 0 ? 1 : 0);
        this.setFaceUpCard(nextChoice);
      });
    }

    const btnConfirmFaceUp = document.getElementById('btn-confirm-faceup');
    if (btnConfirmFaceUp) {
      btnConfirmFaceUp.addEventListener('click', () => {
        sounds.playCoin();
        this.showToast(`✔ Đã chốt Lá ${this.userFaceUpChoice + 1} làm Lá Ngửa! Đang chờ vào vòng Tố.`);
        this.closeModal('modal-card-peeking-stage');
      });
    }

    const btnClosePeekStage = document.getElementById('btn-close-peeking-stage');
    if (btnClosePeekStage) {
      btnClosePeekStage.addEventListener('click', () => {
        sounds.playCoin();
        this.showToast(`✔ Đã hoàn thành nặn bài! Chốt Lá ${this.userFaceUpChoice + 1} làm Lá Ngửa.`);
        this.closeModal('modal-card-peeking-stage');
      });
    }

    // Các nút lật nhanh và chọn lá ngửa trong Modal Nặn Bài 3D
    const btnQuickFlip0 = document.getElementById('btn-quick-flip-0');
    if (btnQuickFlip0) {
      btnQuickFlip0.addEventListener('click', () => this.flipCardInPeekingStage(0));
    }
    const btnQuickFlip1 = document.getElementById('btn-quick-flip-1');
    if (btnQuickFlip1) {
      btnQuickFlip1.addEventListener('click', () => this.flipCardInPeekingStage(1));
    }
    const btnChooseFaceUp0 = document.getElementById('btn-choose-faceup-0');
    if (btnChooseFaceUp0) {
      btnChooseFaceUp0.addEventListener('click', () => this.setFaceUpCard(0));
    }
    const btnChooseFaceUp1 = document.getElementById('btn-choose-faceup-1');
    if (btnChooseFaceUp1) {
      btnChooseFaceUp1.addEventListener('click', () => this.setFaceUpCard(1));
    }

    // 2. Nhịp 1: RÚT TIẾP (10s)
    const btnHit = document.getElementById('btn-hit');
    if (btnHit) {
      btnHit.addEventListener('click', async () => {
        sounds.playCardDeal();
        const res = await this.callApi('hit', { seatIndex: this.mySeatIndex });
        if (res && res.success) {
          sounds.playCardDeal();
          if (res.evaluated && res.evaluated.type === 'QUAC') {
            this.showToast(`⚠️ Quắc bí mật (${res.evaluated.score}đ)! Điểm được giấu kín, bạn vẫn có thể Tố Láo!`);
          } else if (res.evaluated && res.evaluated.isSpecial) {
            this.showToast(`🔥 Bài đặc biệt: ${res.evaluated.description}!`);
            sounds.playWin();
          }
        } else if (res && res.message) {
          this.showToast(res.message);
        }
      });
    }

    // 3. Nhịp 1: DẰN BÀI (>= 16đ)
    const btnStand = document.getElementById('btn-stand');
    if (btnStand) {
      btnStand.addEventListener('click', async () => {
        sounds.playCoin();
        const container3 = document.getElementById('seat-cards-3');
        if (container3) {
          container3.classList.add('cards-stood-locked');
        }
        const res = await this.callApi('stand', { seatIndex: this.mySeatIndex });
        if (res && res.success) {
          this.showToast('✋ Đã Dằn bài! Chờ vòng Tố chốt hạ...');
        } else if (res && res.message) {
          this.showToast(res.message);
        }
      });
    }

    // 4. Nhịp 2: ÚP BỎ (Fold)
    const btnFold = document.getElementById('btn-fold');
    if (btnFold) {
      btnFold.addEventListener('click', async () => {
        sounds.playFold();
        const res = await this.callApi('bet_action', {
          seatIndex: this.mySeatIndex,
          betAction: 'fold'
        });
        if (res && res.success) {
          this.showToast('✕ Đã Úp Bỏ bài! Chấp nhận mất tiền Ante.');
        }
      });
    }

    // 5. Nhịp 2: THEO / XEM (Call / Check)
    const btnCall = document.getElementById('btn-call');
    if (btnCall) {
      btnCall.addEventListener('click', async () => {
        sounds.playCoin();
        const res = await this.callApi('bet_action', {
          seatIndex: this.mySeatIndex,
          betAction: 'call'
        });
        if (res && res.success) {
          this.showToast('✔ Đã Theo bài! Sẵn sàng lật bài.');
        }
      });
    }

    // 6. TỐ +1x (Raise 1x)
    const btnRaise1x = document.getElementById('btn-raise-1x');
    if (btnRaise1x) {
      btnRaise1x.addEventListener('click', async () => {
        sounds.playCoin();
        const res = await this.callApi('bet_action', { seatIndex: this.mySeatIndex, betAction: 'raise_1x' });
        if (res && res.success) {
          this.showToast('▲ Đã Tố +1x Ante! Vòng cược được nâng lên.');
        } else if (res && res.message) {
          this.showToast(res.message);
        }
      });
    }

    // 7. TỐ +2x (Raise 2x)
    const btnRaise2x = document.getElementById('btn-raise-2x');
    if (btnRaise2x) {
      btnRaise2x.addEventListener('click', async () => {
        sounds.playCoin();
        const res = await this.callApi('bet_action', { seatIndex: this.mySeatIndex, betAction: 'raise_2x' });
        if (res && res.success) {
          this.showToast('▲▲ Đã Tố +2x Ante! Cân não đối thủ.');
        } else if (res && res.message) {
          this.showToast(res.message);
        }
      });
    }

    // 8. Nút Quảng Cáo Hồi Phục Nhanh (khi Fold sớm)
    const btnWaitAd = document.getElementById('btn-wait-reward-ad');
    if (btnWaitAd) {
      btnWaitAd.addEventListener('click', async () => {
        btnWaitAd.disabled = true;
        this.showToast('📺 Đang xem video 15s để nhận 3.000 xu...');
        setTimeout(async () => {
          const res = await this.callApi('claim_reward_ad', { seatIndex: this.mySeatIndex, adType: 'wait_ad_3000' });
          if (res && res.success) {
            sounds.playCoin();
            this.showToast(`🎉 Đã nhận +${(res.bonus || 3000).toLocaleString('vi-VN')} xu tiêu vặt!`);
            if (this.player) this.player.gold = res.newGold;
            this.renderUserProfile();
            btnWaitAd.classList.add('hidden');
          }
          btnWaitAd.disabled = false;
        }, 1200);
      });
    }

    // 10. Banner Quảng Cáo Thưởng / Bảo Hiểm Cuối Ván
    const btnClaimAd = document.getElementById('btn-claim-reward-ad');
    if (btnClaimAd) {
      btnClaimAd.addEventListener('click', async () => {
        btnClaimAd.disabled = true;
        this.showToast('📺 Đang xem video nhận thưởng...');
        setTimeout(async () => {
          const res = await this.callApi('claim_reward_ad', {
            seatIndex: this.mySeatIndex,
            adType: this.currentShowdownAdType || 'win_40'
          });
          if (res && res.success) {
            sounds.playWin();
            this.showToast(`🎉 Nhận thành công +${(res.bonus || 0).toLocaleString('vi-VN')} xu!`);
            if (this.player) this.player.gold = res.newGold;
            this.renderUserProfile();
            this.claimedAdThisHand = true;
            const banner = document.getElementById('showdown-ad-banner');
            if (banner) banner.classList.add('hidden');
          }
          btnClaimAd.disabled = false;
        }, 1200);
      });
    }

    const btnCloseAd = document.getElementById('btn-close-reward-ad');
    if (btnCloseAd) {
      btnCloseAd.addEventListener('click', () => {
        const banner = document.getElementById('showdown-ad-banner');
        if (banner) banner.classList.add('hidden');
      });
    }

    // Bấm ghế trống để ngồi vào
    document.querySelectorAll('.empty-seat-card').forEach(btn => {
      btn.addEventListener('click', () => {
        sounds.playCoin();
        this.showToast('Bạn đã có chỗ ngồi trên bàn!');
      });
    });
  }

  async callApi(action, data = {}) {
    try {
      const baseUrl = window.XIDACH_API_URL || 'api.php';
      const sep = baseUrl.includes('?') ? '&' : '?';
      const response = await fetch(`${baseUrl}${sep}action=${action}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          playerId: this.player ? this.player.id : 'user_fb_001',
          roomId: this.currentRoom ? this.currentRoom.roomId : 'room_chilang',
          ...data
        })
      });
      return await response.json();
    } catch (e) {
      console.warn('[PHP API] Request error:', e);
      return {};
    }
  }

  async quickJoinPHP(bet = 25) {
    this.userRevealedCards = [false, false];
    this.userFaceUpChoice = 1;
    this.prevInvested = [0, 0, 0, 0, 0, 0];
    this.prevFolded = [false, false, false, false, false, false];
    this.hasCelebratedShowdown = false;
    const c3 = document.getElementById('seat-cards-3');
    if (c3) delete c3.dataset.cardsSig;

    const res = await this.callApi('quick_join', {
      playerId: this.player.id,
      name: this.player.name,
      avatar: this.player.avatar,
      gold: this.player.gold,
      minBet: bet
    });

    if (res.success) {
      this.currentRoom = res;
      this.mySeatIndex = res.seatIndex;
      this.showTableScreen();
      if (res.room) {
        this.handleGameState(res.room);
      }
      const roomBet = document.getElementById('table-room-bet');
      if (roomBet) roomBet.textContent = `Mức cược: ${bet} xu`;
    } else {
      this.showToast(res.message || 'Không thể vào bàn');
    }
  }

  startSyncLoop() {
    this.syncInterval = setInterval(async () => {
      if (!this.currentRoom) return;

      const state = await this.callApi('get_state', {
        roomId: this.currentRoom.roomId || 'room_chilang',
        playerId: this.player.id
      });

      if (state && state.seats) {
        this.handleGameState(state);
      }
    }, 800);
  }

  openModal(id) {
    const modal = document.getElementById(id);
    if (modal) modal.classList.remove('hidden');
  }

  closeModal(id) {
    const modal = document.getElementById(id);
    if (modal) modal.classList.add('hidden');
  }

  initLuckyWheel() {
    const canvas = document.getElementById('lucky-wheel-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const btnSpin = document.getElementById('btn-spin-wheel');
    const msgLbl = document.getElementById('wheel-result-msg');

    const prizes = [
      { text: '+1.000 xu', gold: 1000, color: '#f39c12' },
      { text: '+2.000 xu', gold: 2000, color: '#e74c3c' },
      { text: 'Chúc may mắn', gold: 0, color: '#34495e' },
      { text: '+5.000 xu', gold: 5000, color: '#2ecc71' },
      { text: '+500 xu', gold: 500, color: '#3498db' },
      { text: '+10.000 xu', gold: 10000, color: '#9b59b6' },
      { text: '+1 Lượt quay', gold: 100, color: '#e67e22' },
      { text: '🔥 50.000 xu', gold: 50000, color: '#f1c40f' }
    ];

    const numSlices = prizes.length;
    const arc = (Math.PI * 2) / numSlices;
    let currentAngle = 0;
    let isSpinning = false;

    const drawWheel = (angle) => {
      const cx = canvas.width / 2;
      const cy = canvas.height / 2;
      const r = cx - 12;

      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Viền vàng ngoài cùng
      ctx.beginPath();
      ctx.arc(cx, cy, r + 6, 0, Math.PI * 2);
      ctx.fillStyle = '#b88648';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();

      for (let i = 0; i < numSlices; i++) {
        const sliceAngle = angle + (i * arc);
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, r, sliceAngle, sliceAngle + arc);
        ctx.fillStyle = prizes[i].color;
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();

        // Chữ phần thưởng
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(sliceAngle + (arc / 2));
        ctx.textAlign = 'right';
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 12px sans-serif';
        ctx.shadowColor = 'rgba(0,0,0,0.8)';
        ctx.shadowBlur = 4;
        ctx.fillText(prizes[i].text, r - 16, 4);
        ctx.restore();
      }

      // Nút tâm vòng quay
      ctx.beginPath();
      ctx.arc(cx, cy, 22, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#e65100';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, 14, 0, Math.PI * 2);
      ctx.fillStyle = '#f39c12';
      ctx.fill();
    };

    drawWheel(currentAngle);

    if (btnSpin && !btnSpin.dataset.bound) {
      btnSpin.dataset.bound = 'true';
      btnSpin.addEventListener('click', () => {
        if (isSpinning) return;
        isSpinning = true;
        btnSpin.disabled = true;
        if (msgLbl) msgLbl.classList.add('hidden');

        sounds.playCoin();
        const winningIdx = Math.floor(Math.random() * numSlices);
        const spinRounds = 5 + Math.random() * 3;
        // Góc dừng để mũi tên trên đỉnh trúng winningIdx
        // Mũi tên chỉ ở đỉnh (góc 3*PI/2 = -PI/2)
        const targetAngle = (Math.PI * 2 * spinRounds) + ((numSlices - winningIdx - 0.5) * arc) - (Math.PI / 2);

        let startTime = null;
        const duration = 4000;

        const animateWheel = (timestamp) => {
          if (!startTime) startTime = timestamp;
          const progress = Math.min((timestamp - startTime) / duration, 1);
          // Easing cubic out
          const easeOut = 1 - Math.pow(1 - progress, 3);
          const currentRotation = currentAngle + (targetAngle * easeOut);

          drawWheel(currentRotation);

          if (progress < 1) {
            requestAnimationFrame(animateWheel);
          } else {
            isSpinning = false;
            btnSpin.disabled = false;
            currentAngle = currentRotation % (Math.PI * 2);

            const won = prizes[winningIdx];
            if (won.gold > 0) {
              this.player.gold += won.gold;
              fbAdapter.updateGold(this.player.gold);
              this.renderUserProfile();
              sounds.playWin();
              if (msgLbl) {
                msgLbl.textContent = `🎉 Chúc mừng! Bạn trúng ${won.text}!`;
                msgLbl.classList.remove('hidden');
              }
              this.showToast(`🎁 VÒNG QUAY: Bạn nhận được ${won.text}!`);
            } else {
              sounds.playLose();
              if (msgLbl) {
                msgLbl.textContent = 'Chúc bạn may mắn lần sau!';
                msgLbl.classList.remove('hidden');
              }
            }
          }
        };

        requestAnimationFrame(animateWheel);
      });
    }
  }

  showLobbyScreen() {
    const lobby = document.getElementById('lobby-screen');
    const table = document.getElementById('table-screen');
    if (lobby) lobby.classList.remove('hidden');
    if (table) table.classList.add('hidden');
    this.currentRoom = null;
    this.mySeatIndex = 3;
    if (this.threeTable) {
      this.threeTable.clearAllCards();
    }
  }

  showTableScreen() {
    const lobby = document.getElementById('lobby-screen');
    const table = document.getElementById('table-screen');
    if (lobby) lobby.classList.add('hidden');
    if (table) table.classList.remove('hidden');

    if (this.threeTable) {
      this.threeTable.onWindowResize();
    }
  }

  mapServerSeatToDom(serverSeatIndex) {
    // Luôn giữ Ghế 3 là chính bạn ở đáy bàn
    if (serverSeatIndex === 3) return 3;
    return serverSeatIndex;
  }

  mapDomToSeatServer(domSeatIndex) {
    return domSeatIndex;
  }

  handleGameState(state) {
    this.gameState = state;

    // Cập nhật số dư người chơi
    if (this.mySeatIndex !== -1 && state.seats[this.mySeatIndex]) {
      this.player.gold = state.seats[this.mySeatIndex].gold;
      fbAdapter.updateGold(this.player.gold);
      this.renderUserProfile();
    }

    // Cập nhật Hũ Vàng Pot và Jackpot
    const potAmt = document.getElementById('pot-amount');
    if (potAmt) {
      potAmt.textContent = (state.pot || 0).toLocaleString('vi-VN') + ' xu';
    }

    const jackpotBadge = document.getElementById('jackpot-badge');
    if (jackpotBadge) {
      if (state.jackpot > 0) {
        jackpotBadge.textContent = `🔥 JACKPOT ${state.jackpot.toLocaleString('vi-VN')} XU!`;
        jackpotBadge.classList.remove('hidden');
      } else {
        jackpotBadge.classList.add('hidden');
      }
    }

    // Thanh tiến trình vòng đấu GDD v3.0
    this.renderRoundTracker(state);

    // Banner trạng thái ván đấu
    this.renderRoundBanner(state);

    // Render ghế và lá bài 2D + 3D
    this.renderSeatsAnd3DCards(state);

    // Cụm nút thao tác theo từng nhịp (GDD v3.0)
    this.renderActionControls(state);

    // Xử lý thông báo và âm thanh khi Showdown / Kết thúc ván
    if (state.state === 'SHOWDOWN_PAYOUT' && state.results && this.lastAnnouncedState !== 'SHOWDOWN_PAYOUT') {
      this.lastAnnouncedState = 'SHOWDOWN_PAYOUT';
      this.handleShowdownResults(state.results);
    } else if (state.state !== 'SHOWDOWN_PAYOUT') {
      this.lastAnnouncedState = state.state;
    }
  }

  renderRoundTracker(state) {
    const currentRound = state.roundNumber || 1;
    for (let r = 1; r <= 6; r++) {
      const stepEl = document.getElementById(`tracker-step-${r}`);
      if (stepEl) {
        stepEl.classList.remove('active', 'completed');
        if (r === currentRound) {
          stepEl.classList.add('active');
        } else if (r < currentRound) {
          stepEl.classList.add('completed');
        }
      }
    }
  }

  handleShowdownResults(results) {
    if (!results) return;

    if (results.type === 'BLUFF_WIN') {
      sounds.playWin();
      this.showToast('🏆 CHIẾN THẮNG TỐ LÁO! (Mọi đối thủ đều đã Úp Bỏ bài)');
      return;
    }

    if (results.type === 'JACKPOT_ROLLOVER') {
      sounds.playLose();
      this.showToast(`💥 TẤT CẢ ĐỀU QUẮC / NON! Pot ${(results.jackpotRollover || 0).toLocaleString('vi-VN')} xu tích lũy vào JACKPOT ván sau!`);
      return;
    }

    // Kiểm tra xem BẠN có trong danh sách thắng không
    const myWin = results.winners ? results.winners.find(w => w.seatIndex === this.mySeatIndex) : null;
    if (myWin) {
      sounds.playWin();
      const totalReward = myWin.payout + (myWin.bonusPayout || 0);
      const desc = myWin.evaluated ? myWin.evaluated.description : 'Bài thắng';
      this.showToast(`🎉 BẠN THẮNG +${totalReward.toLocaleString('vi-VN')} XU! (${desc})`);
    } else {
      const mySeat = this.gameState ? this.gameState.seats[this.mySeatIndex] : null;
      if (mySeat && mySeat.hasFolded) {
        sounds.playLose();
      } else {
        sounds.playLose();
        this.showToast('Chúc bạn may mắn hơn ở ván sau!');
      }
    }
  }

  renderRoundBanner(state) {
    const bannerText = document.getElementById('banner-text');
    if (!bannerText) return;

    const sec = state.remainingSeconds ?? 0;
    const roundName = state.roundName || state.state;

    if (state.state === 'WAITING') {
      bannerText.textContent = 'Đang chờ người chơi vào bàn...';
      return;
    }

    if (state.state === 'SHOWDOWN_PAYOUT') {
      bannerText.textContent = `Mở Toàn Bộ Bài & Chia Hũ Pot (${sec}s)`;
      return;
    }

    if (state.state === 'ANTE_DEAL') {
      bannerText.textContent = `Góp Sàn & Chọn Lá Ngửa (${sec}s)`;
      return;
    }

    const curSeat = state.currentTurnSeat;
    const isMyTurn = (curSeat === this.mySeatIndex);

    if (isMyTurn) {
      bannerText.textContent = `⭐ LƯỢT CỦA BẠN: ${roundName} (${sec}s)`;
    } else {
      const seatPlayer = (state.seats && curSeat !== undefined && state.seats[curSeat]) ? state.seats[curSeat] : null;
      const pName = seatPlayer ? seatPlayer.name : `Ghế ${curSeat + 1}`;
      bannerText.textContent = `Lượt của ${pName}: ${roundName} (${sec}s)...`;
    }
  }

  renderSeatsAnd3DCards(state) {
    // 1. Dọn bài 3D nếu ván mới bắt đầu (ANTE_DEAL)
    if (state.state === 'ANTE_DEAL') {
      const totalCards = (state.seats || []).reduce((acc, s) => acc + (s && s.cards ? s.cards.length : 0), 0);
      if (totalCards <= 12 && this.prevCardCounts.some(c => c > 2)) {
        if (this.threeTable) this.threeTable.clearAllCards();
        this.prevCardCounts = [0, 0, 0, 0, 0, 0];
      }
    }

    // 2. Render 6 ghế quanh bàn
    for (let sIdx = 0; sIdx < 6; sIdx++) {
      const seatData = state.seats[sIdx];
      const isMe = (sIdx === this.mySeatIndex);

      const emptyCard = document.getElementById(`empty-card-${sIdx}`);
      const occupiedCard = document.getElementById(`occupied-card-${sIdx}`);
      const statusPill = document.getElementById(`eval-status-${sIdx}`);
      const betBadge = document.getElementById(`bet-badge-${sIdx}`);
      const countdownRing = document.getElementById(`countdown-ring-${sIdx}`);

      if (!seatData) {
        if (emptyCard) emptyCard.classList.remove('hidden');
        if (occupiedCard) occupiedCard.classList.add('hidden');
        if (statusPill) statusPill.classList.add('hidden');
        if (betBadge) betBadge.classList.add('hidden');
        if (countdownRing) countdownRing.classList.add('hidden');
        continue;
      }

      // Ghế có người ngồi
      if (emptyCard) emptyCard.classList.add('hidden');
      if (occupiedCard) {
        occupiedCard.classList.remove('hidden');
        const img = occupiedCard.querySelector('img');
        if (img) {
          img.src = seatData.avatar;
          img.onerror = () => {
            img.src = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="%2334495e" rx="10"/><circle cx="32" cy="24" r="13" fill="%23f39c12"/><path d="M12 58 C12 42 22 38 32 38 C42 38 52 42 52 58 Z" fill="%23e74c3c"/></svg>';
          };
        }
        const nameLbl = occupiedCard.querySelector('.seat-player-name-label');
        const isMe = (sIdx === this.mySeatIndex);
        if (nameLbl) nameLbl.textContent = (isMe ? '⭐ ' : '') + seatData.name;
        const coinBadge = occupiedCard.querySelector('.seat-coin-badge');
        if (coinBadge) coinBadge.textContent = seatData.gold.toLocaleString('vi-VN');

        // Làm mờ ảnh đại diện nếu người chơi đã Úp Bỏ (Fold)
        if (seatData.hasFolded) {
          occupiedCard.style.opacity = '0.5';
        } else {
          occupiedCard.style.opacity = '1';
        }
      }

      // 1. Cập nhật số lá bài còn lại trong nọc (GDD v3.0)
      const deckVal = document.getElementById('deck-counter-val');
      if (deckVal && state.deckCount !== undefined) {
        deckVal.textContent = `${state.deckCount}/${state.totalDeck || 52}`;
      }

      // 2. Nhãn hành động (Speech bubble nổi phía trên Avatar)
      const actionTag = document.getElementById(`action-tag-${sIdx}`);
      if (actionTag) {
        if (seatData.actionLabel) {
          actionTag.textContent = seatData.actionLabel;
          actionTag.classList.remove('hidden');
        } else {
          actionTag.classList.add('hidden');
        }
      }

      // Ẩn invested-badge riêng lẻ để tránh xếp chồng 3-4 dòng text gây đè nhau
      const investedBadge = document.getElementById(`invested-badge-${sIdx}`);
      if (investedBadge) {
        investedBadge.classList.add('hidden');
      }

      // 3. Đếm ngược vòng tròn quanh Avatar & Viền sáng khi tới lượt
      const isThisSeatTurn = (state.currentTurnSeat === sIdx && state.state !== 'SHOWDOWN_PAYOUT' && state.state !== 'WAITING');
      if (occupiedCard) {
        if (isThisSeatTurn) {
          occupiedCard.classList.add('active-turn');
        } else {
          occupiedCard.classList.remove('active-turn');
        }
      }

      if (countdownRing) {
        if (isThisSeatTurn || state.state === 'ANTE_DEAL') {
          countdownRing.textContent = state.remainingSeconds;
          countdownRing.classList.remove('hidden');
        } else {
          countdownRing.classList.add('hidden');
        }
      }

      // Badge mức cược trên bàn: Hiển thị gọn gàng 1 dòng duy nhất 🪙 X xu
      if (betBadge) {
        const betAmt = (seatData.totalInvested && seatData.totalInvested > 0) ? seatData.totalInvested : (seatData.bet || 0);
        if (betAmt > 0) {
          betBadge.innerHTML = `🪙 ${betAmt.toLocaleString('vi-VN')} xu`;
          betBadge.classList.remove('hidden');
        } else {
          betBadge.classList.add('hidden');
        }

        // Tự động kích hoạt hiệu ứng ném xu bay vào Pot khi có lượt cược mới
        const prevAmt = this.prevInvested ? (this.prevInvested[sIdx] || 0) : 0;
        if (betAmt > prevAmt && state.state !== 'SHOWDOWN_PAYOUT' && state.state !== 'WAITING') {
          this.spawnFlyingChips(sIdx, true, 2);
          if (this.prevInvested) this.prevInvested[sIdx] = betAmt;
        }
      }

      // Thế bài & Cơ chế Quắc Bí Mật (GDD v2.0)
      if (statusPill) {
        const isMe = (sIdx === this.mySeatIndex);
        if (seatData.hasFolded) {
          if (this.prevFolded && !this.prevFolded[sIdx]) {
            this.prevFolded[sIdx] = true;
            const foldEmojis = ['🏳️', '😭', '💥', '🤦‍♂️'];
            this.spawnAvatarReaction(sIdx, foldEmojis[Math.floor(Math.random() * foldEmojis.length)]);
          }
          statusPill.textContent = 'ĐÃ ÚP BỎ';
          statusPill.className = 'seat-eval-status-pill quac';
          statusPill.classList.remove('hidden');
        } else if (isMe && seatData.evaluated) {
          // Người chơi xem được bài của mình
          const ev = seatData.evaluated;
          if (ev.type === 'QUAC') {
            if (state.state === 'SIMULTANEOUS_HIT' || state.state === 'BETTING_ROUND') {
              statusPill.textContent = `QUẮC BÍ MẬT (${ev.score}đ)`;
              statusPill.className = 'seat-eval-status-pill secret-bust';
            } else {
              statusPill.textContent = `QUẮC (${ev.score}đ)`;
              statusPill.className = 'seat-eval-status-pill quac';
            }
          } else {
            statusPill.textContent = ev.description;
            statusPill.className = 'seat-eval-status-pill';
            if (ev.type === 'XI_DACH') statusPill.classList.add('xidach');
            else if (ev.type === 'XI_BANG') statusPill.classList.add('xibang');
            else if (ev.type === 'NGU_LINH') statusPill.classList.add('ngulinh');
            else if (ev.type === 'BO_21_DAC_BIET') statusPill.classList.add('bo21');
          }
          statusPill.classList.remove('hidden');
        } else if (state.state === 'SHOWDOWN_PAYOUT' && seatData.evaluated) {
          // Showdown: lật điểm công khai toàn bộ bàn
          const ev = seatData.evaluated;
          statusPill.textContent = ev.description;
          statusPill.className = 'seat-eval-status-pill';
          if (ev.type === 'QUAC') statusPill.classList.add('quac');
          else if (ev.type === 'XI_DACH') statusPill.classList.add('xidach');
          else if (ev.type === 'XI_BANG') statusPill.classList.add('xibang');
          else if (ev.type === 'NGU_LINH') statusPill.classList.add('ngulinh');
          else if (ev.type === 'BO_21_DAC_BIET') statusPill.classList.add('bo21');
          statusPill.classList.remove('hidden');
        } else {
          statusPill.classList.add('hidden');
        }
      }

      // Hiển thị các lá bài sắc nét 2.5D DOM (kèm animation chia, bốc, dằn mượt mà)
      this.renderDOMSeatCards(sIdx, seatData, isMe, state);
    }

    // Kích hoạt hiệu ứng ăn Hũ Vàng & Trao thưởng tại SHOWDOWN_PAYOUT
    if (state.state === 'SHOWDOWN_PAYOUT' && !this.hasCelebratedShowdown) {
      this.hasCelebratedShowdown = true;
      let winnerIdx = 0;
      let winningEval = null;
      let bestRank = -1;

      state.seats.forEach((st, idx) => {
        if (st && !st.hasFolded && st.evaluated && st.evaluated.type !== 'QUAC') {
          const typeWeights = { XI_BANG: 10, XI_DACH: 9, NGU_LINH: 8, BO_21_DAC_BIET: 7, DIEM_21: 6, DIEM_THUONG: 5 };
          const weight = typeWeights[st.evaluated.type] || 1;
          if (weight > bestRank) {
            bestRank = weight;
            winnerIdx = idx;
            winningEval = st.evaluated;
          }
        }
      });

      // Tung xu bay từ Pot về phía người thắng
      this.spawnPotPayout(winnerIdx);

      // Nếu người thắng (đặc biệt là BẠN) có thế bài đặc biệt -> Banner chúc mừng hoành tráng
      if (winningEval && ['XI_DACH', 'XI_BANG', 'NGU_LINH', 'BO_21_DAC_BIET'].includes(winningEval.type)) {
        this.showSpecialHandBanner(winningEval.description, 'Thắng Tuyệt Đối x2 Thưởng Pot!');
      }
    } else if (state.state === 'ANTE_DEAL') {
      this.hasCelebratedShowdown = false;
      this.prevFolded = [false, false, false, false, false, false];
    }
  }

  /**
   * Render các lá bài DOM sắc nét 2.5D cắt từ Spritesheet:
   * - Cơ chế Cache Signature: Tuyệt đối KHÔNG render lại nếu bài không đổi -> Triệt tiêu 100% hiện tượng nhấp nháy!
   * - Animation mượt mà: Chỉ chạy 1 lần duy nhất khi lá mới xuất hiện.
   */
  renderDOMSeatCards(sIdx, seatData, isMe, state) {
    const container = document.getElementById(`seat-cards-${sIdx}`);
    if (!container) return;

    if (!seatData || !seatData.cards || seatData.cards.length === 0) {
      if (container.dataset.cardsSig !== 'empty') {
        container.innerHTML = '';
        container.dataset.cardsSig = 'empty';
      }
      return;
    }

    const curCount = seatData.cards.length;
    const prevCount = this.prevCardCounts[sIdx] || 0;
    const isNewRound = (state.state === 'ANTE_DEAL');
    const faceUpIdx = seatData.faceUpIndex ?? 1;

    const myRevealSig = isMe ? (this.userRevealedCards.map(r => r ? '1' : '0').join('') + '_' + this.userFaceUpChoice) : '';
    // Signature đại diện cho trạng thái bài hiện tại
    const cardsSig = [
      curCount,
      seatData.hasStood ? '1' : '0',
      seatData.hasFolded ? '1' : '0',
      faceUpIdx,
      state.state,
      myRevealSig,
      seatData.cards.map(c => (c.isHidden ? 'H' : `${c.name}_${c.suit}`)).join(',')
    ].join('|');

    // NẾU DỮ LIỆU BÀI KHÔNG ĐỔI -> GIỮ NGUYÊN DOM, TUYỆT ĐỐI KHÔNG NHẤP NHÁY
    if (container.dataset.cardsSig === cardsSig) {
      return;
    }
    container.dataset.cardsSig = cardsSig;

    // Cập nhật class trạng thái Dằn bài / Úp bỏ
    if (seatData.hasStood) {
      container.classList.add('cards-stood-locked');
    } else {
      container.classList.remove('cards-stood-locked');
    }

    if (seatData.hasFolded) {
      container.classList.add('cards-folded-dim');
    } else {
      container.classList.remove('cards-folded-dim');
    }

    // Góc nghiêng xòe nan quạt (Fan rotations) nhẹ nhàng, thanh thoát
    const fanRotations = {
      1: [0],
      2: [-4, 4],
      3: [-7, 0, 7],
      4: [-10, -3, 3, 10],
      5: [-12, -6, 0, 6, 12]
    };
    const rots = fanRotations[curCount] || [0, 0, 0, 0, 0];

    // Tính toán vector quỹ đạo bay chính xác từ Nọc bài (#table-center-deck) tới vị trí ghế này
    let flyX = 0;
    let flyY = -120;
    const deckEl = document.getElementById('table-center-deck');
    if (deckEl && container) {
      const dRect = deckEl.getBoundingClientRect();
      const cRect = container.getBoundingClientRect();
      if (dRect.width > 0 && cRect.width > 0) {
        flyX = Math.round((dRect.left + dRect.width / 2) - (cRect.left + cRect.width / 2));
        flyY = Math.round((dRect.top + dRect.height / 2) - (cRect.top + cRect.height / 2));
      }
    }

    let cardsHtml = '';

    seatData.cards.forEach((c, idx) => {
      const rot = rots[idx] || 0;
      let isHidden = false;
      const backImg = this.currentCardBack || 'assets/cards/card_back.png';
      let cardImg = backImg;
      let badgeHtml = '';
      let faceUpClass = '';

      if (isMe) {
        if (state.state === 'ANTE_DEAL') {
          // Giai đoạn 30s nặn bài: Úp cả 2 lá cho đến khi người chơi mở/nặn
          const isOpened = !!this.userRevealedCards[idx];
          if (!isOpened) {
            isHidden = true;
            cardImg = backImg;
            badgeHtml = `<div class="card-flip-prompt-badge">👆 BẤM ĐỂ MỞ</div>`;
          } else {
            isHidden = false;
            if (c.name && c.suit) {
              cardImg = `assets/cards/${c.name}_${c.suit}.png`;
            }
            if (idx === this.userFaceUpChoice) {
              faceUpClass = 'is-selected-faceup';
              badgeHtml = `<div class="card-faceup-badge">👁️ LÁ NGỬA</div>`;
            } else {
              faceUpClass = 'is-selected-hole';
              badgeHtml = `<div class="card-hole-badge">🔒 BÀI TẨY</div>`;
            }
          }
        } else {
          // Các vòng tiếp theo: Người chơi luôn xem được bài của mình
          isHidden = false;
          if (c.name && c.suit) {
            cardImg = `assets/cards/${c.name}_${c.suit}.png`;
          }
          if (curCount === 2 && idx !== faceUpIdx) {
            badgeHtml = `<div class="hole-card-badge">🃏 BÀI TẨY</div>`;
          }
        }
      } else {
        // ĐỐI THỦ:
        if (state.state === 'ANTE_DEAL') {
          // Trong 30s đầu, đối thủ cũng úp toàn bộ bài
          isHidden = true;
          cardImg = backImg;
        } else if (c.isHidden && state.state !== 'SHOWDOWN_PAYOUT') {
          isHidden = true;
          cardImg = backImg;
        } else if (c.name && c.suit) {
          isHidden = false;
          cardImg = `assets/cards/${c.name}_${c.suit}.png`;
        }
      }

      // Chỉ gán animation cho lá bài MỚI bốc vào, quỹ đạo bay chân thực từ Nọc
      let animClass = '';
      let animStyle = '';
      if (curCount > prevCount && idx >= prevCount) {
        animClass = isNewRound ? 'anim-deal-fly' : 'anim-hit-pop';
        const delay = (idx * 0.12 + sIdx * 0.04).toFixed(2);
        animStyle = `--fly-x: ${flyX}px; --fly-y: ${flyY}px; animation-delay: ${delay}s;`;
        if (isMe || sIdx === 0) {
          setTimeout(() => sounds.playCardDeal(), Math.round((idx * 120 + sIdx * 40)));
        }
      }

      const shineClass = !isHidden ? 'anim-flip-shine' : '';

      cardsHtml += `
        <div class="game-card-item ${isHidden ? 'is-hidden' : 'is-revealed'} ${shineClass} ${faceUpClass} ${animClass}"
             data-card-idx="${idx}"
             style="--rot: ${rot}deg; transform: rotate(${rot}deg); ${animStyle}">
          ${badgeHtml}
          <div class="game-card-inner">
            <div class="game-card-front">
              <img src="${cardImg}" alt="Card" draggable="false" />
              <div class="card-specular-glare"></div>
            </div>
            <div class="game-card-back">
              <img src="${backImg}" alt="Úp" draggable="false" />
            </div>
          </div>
        </div>
      `;
    });

    if (seatData.hasStood && !container.querySelector('.stand-locked-badge')) {
      cardsHtml += `<div class="stand-locked-badge">🔒 ĐÃ DẰN BÀI</div>`;
    }

    container.innerHTML = cardsHtml;
    this.prevCardCounts[sIdx] = curCount;

    // Gắn sự kiện click lật mở hoặc chọn lá ngửa trực tiếp trên bàn
    if (isMe && state.state === 'ANTE_DEAL') {
      const cardEls = container.querySelectorAll('.game-card-item');
      cardEls.forEach((cardEl, cIdx) => {
        cardEl.style.cursor = 'pointer';
        cardEl.addEventListener('click', (e) => {
          e.stopPropagation();
          const isOpened = !!this.userRevealedCards[cIdx];
          if (!isOpened) {
            // Mở lá bài này kèm hiệu ứng âm thanh & vệt sáng lật bài
            this.userRevealedCards[cIdx] = true;
            sounds.playCardFlip();
            const cObj = seatData.cards[cIdx];
            const name = cObj ? `${cObj.rank || ''} ${cObj.suit || ''}` : `Lá ${cIdx + 1}`;
            this.showToast(`✨ Đã lật mở ${name}! Bấm để chọn làm Lá Ngửa.`);
            delete container.dataset.cardsSig;
            this.renderDOMSeatCards(sIdx, seatData, isMe, state);
          } else {
            // Đã mở rồi -> bấm để chọn làm LÁ NGỬA
            this.setFaceUpCard(cIdx);
            delete container.dataset.cardsSig;
            this.renderDOMSeatCards(sIdx, seatData, isMe, state);
          }
        });
      });
    }
  }

  setFaceUpCard(cardIdx) {
    this.userFaceUpChoice = (cardIdx === 0) ? 0 : 1;
    sounds.playCoin();
    this.callApi('select_face_up', {
      roomId: (this.currentRoom ? this.currentRoom.roomId : 'room_chilang'),
      seatIndex: this.mySeatIndex,
      cardIndex: this.userFaceUpChoice
    });
    this.showToast(`👁️ Bạn đã chọn Lá ${this.userFaceUpChoice + 1} làm LÁ NGỬA cho cả bàn thấy!`);
    this.updatePeekingStageUI();
    const container3 = document.getElementById('seat-cards-3');
    if (container3 && this.gameState) {
      delete container3.dataset.cardsSig;
      this.renderDOMSeatCards(3, this.gameState.seats[3], true, this.gameState);
    }
  }

  revealAllUserCards() {
    this.userRevealedCards = [true, true];
    sounds.playCardFlip();
    this.showToast('⚡ Đã mở cả 2 lá bài! Hãy chọn lá bạn muốn lật ngửa.');
    this.updatePeekingStageUI();
    const container3 = document.getElementById('seat-cards-3');
    if (container3 && this.gameState) {
      delete container3.dataset.cardsSig;
      this.renderDOMSeatCards(3, this.gameState.seats[3], true, this.gameState);
    }
  }

  openPeekingStage() {
    this.openModal('modal-card-peeking-stage');
    this.updatePeekingStageUI();
    this.initPeekingStageTouch();
  }

  updatePeekingStageUI() {
    if (!this.gameState || !this.gameState.seats || !this.gameState.seats[this.mySeatIndex]) return;
    const myCards = this.gameState.seats[this.mySeatIndex].cards;
    if (!myCards || myCards.length < 2) return;

    const backImg = this.currentCardBack || 'assets/cards/card_back.png';
    const c0 = myCards[0];
    const c1 = myCards[1];

    const img0 = document.getElementById('peek-front-img-0');
    const img1 = document.getElementById('peek-front-img-1');
    if (img0 && c0.name && c0.suit) img0.src = `assets/cards/${c0.name}_${c0.suit}.png`;
    if (img1 && c1.name && c1.suit) img1.src = `assets/cards/${c1.name}_${c1.suit}.png`;

    const cover0 = document.getElementById('peek-cover-0');
    const cover1 = document.getElementById('peek-cover-1');
    if (cover0) {
      const coverImg0 = cover0.querySelector('img');
      if (coverImg0) coverImg0.src = backImg;
      if (this.userRevealedCards[0]) {
        cover0.style.transform = 'translateY(-220px)';
      } else {
        cover0.style.transform = 'translateY(0)';
      }
    }
    if (cover1) {
      const coverImg1 = cover1.querySelector('img');
      if (coverImg1) coverImg1.src = backImg;
      if (this.userRevealedCards[1]) {
        cover1.style.transform = 'translateY(-220px)';
      } else {
        cover1.style.transform = 'translateY(0)';
      }
    }

    const badge0 = document.getElementById('peek-badge-0');
    const badge1 = document.getElementById('peek-badge-1');
    const btnChoice0 = document.getElementById('btn-choose-faceup-0');
    const btnChoice1 = document.getElementById('btn-choose-faceup-1');

    if (this.userFaceUpChoice === 0) {
      if (badge0) { badge0.textContent = 'LÁ BÀI 1 (LÁ NGỬA)'; badge0.classList.add('active-faceup'); }
      if (badge1) { badge1.textContent = 'LÁ BÀI 2 (BÀI TẨY)'; badge1.classList.remove('active-faceup'); }
      if (btnChoice0) { btnChoice0.textContent = 'ĐANG LÀ LÁ NGỬA'; btnChoice0.classList.add('active-selected'); }
      if (btnChoice1) { btnChoice1.textContent = 'CHỌN LÁ NGỬA'; btnChoice1.classList.remove('active-selected'); }
    } else {
      if (badge1) { badge1.textContent = 'LÁ BÀI 2 (LÁ NGỬA)'; badge1.classList.add('active-faceup'); }
      if (badge0) { badge0.textContent = 'LÁ BÀI 1 (BÀI TẨY)'; badge0.classList.remove('active-faceup'); }
      if (btnChoice1) { btnChoice1.textContent = 'ĐANG LÀ LÁ NGỬA'; btnChoice1.classList.add('active-selected'); }
      if (btnChoice0) { btnChoice0.textContent = 'CHỌN LÁ NGỬA'; btnChoice0.classList.remove('active-selected'); }
    }
  }

  flipCardInPeekingStage(idx) {
    this.userRevealedCards[idx] = true;
    sounds.playCardFlip();
    const cover = document.getElementById(`peek-cover-${idx}`);
    if (cover) cover.style.transform = 'translateY(-220px)';
    this.showToast(`✨ Đã lật mở Lá ${idx + 1}!`);
    const container3 = document.getElementById('seat-cards-3');
    if (container3 && this.gameState) {
      delete container3.dataset.cardsSig;
      this.renderDOMSeatCards(3, this.gameState.seats[3], true, this.gameState);
    }
  }

  initPeekingStageTouch() {
    [0, 1].forEach(idx => {
      const cover = document.getElementById(`peek-cover-${idx}`);
      if (!cover || cover.dataset.peekingInit) return;
      cover.dataset.peekingInit = 'true';

      let startY = 0;
      let isDragging = false;

      const onPointerDown = (e) => {
        if (this.userRevealedCards[idx]) return;
        isDragging = true;
        startY = e.clientY || (e.touches && e.touches[0].clientY) || 0;
        cover.style.transition = 'none';
      };

      const onPointerMove = (e) => {
        if (!isDragging) return;
        const curY = e.clientY || (e.touches && e.touches[0].clientY) || 0;
        const diffY = curY - startY;
        const dragDist = Math.min(0, Math.max(-200, diffY));
        const rot = dragDist * 0.04;
        cover.style.transform = `translateY(${dragDist}px) rotate(${rot}deg)`;
      };

      const onPointerUp = (e) => {
        if (!isDragging) return;
        isDragging = false;
        cover.style.transition = 'transform 0.25s ease-out';
        const curY = e.clientY || (e.changedTouches && e.changedTouches[0].clientY) || 0;
        const diffY = curY - startY;

        if (diffY < -40) {
          // Nặn bài thành công -> Mở hoàn toàn
          this.userRevealedCards[idx] = true;
          cover.style.transform = 'translateY(-220px)';
          sounds.playCardFlip();
          this.showToast(`✨ Đã nặn ra Lá ${idx + 1}!`);
          const container3 = document.getElementById('seat-cards-3');
          if (container3 && this.gameState) {
            delete container3.dataset.cardsSig;
            this.renderDOMSeatCards(3, this.gameState.seats[3], true, this.gameState);
          }
        } else {
          cover.style.transform = 'translateY(0)';
        }
      };

      cover.addEventListener('mousedown', onPointerDown);
      window.addEventListener('mousemove', onPointerMove);
      window.addEventListener('mouseup', onPointerUp);

      cover.addEventListener('touchstart', onPointerDown, { passive: true });
      window.addEventListener('touchmove', onPointerMove, { passive: true });
      window.addEventListener('touchend', onPointerUp);
    });
  }

  renderActionControls(state) {
    const panelAntePeek = document.getElementById('panel-ante-peek');
    const panelHitStand = document.getElementById('panel-hit-stand');
    const panelBetting = document.getElementById('panel-betting-round');
    const btnHit = document.getElementById('btn-hit');
    const btnStand = document.getElementById('btn-stand');
    const btnCall = document.getElementById('btn-call');
    const btnRaise1x = document.getElementById('btn-raise-1x');
    const btnRaise2x = document.getElementById('btn-raise-2x');
    const btnWaitAd = document.getElementById('btn-wait-reward-ad');
    const anteHint = document.getElementById('ante-peek-hint');

    const myData = state.seats[this.mySeatIndex];
    const isFolded = myData ? myData.hasFolded : false;
    const isMyTurn = (state.currentTurnSeat === this.mySeatIndex);

    // 1. Bước 1 (ANTE_DEAL): Bảng Nặn bài 3D & Lựa chọn lá ngửa (30s)
    if (state.state === 'ANTE_DEAL' && !isFolded) {
      if (panelAntePeek) panelAntePeek.classList.remove('hidden');
      if (anteHint) anteHint.classList.remove('hidden');
    } else {
      if (panelAntePeek) panelAntePeek.classList.add('hidden');
      if (anteHint) anteHint.classList.add('hidden');
      this.closeModal('modal-card-peeking-stage');
      // Khi đã qua ANTE_DEAL thì người chơi luôn thấy bài của mình
      this.userRevealedCards = [true, true, true, true, true];
    }

    // 2. Vòng Rút bài (ROUND_3_HIT_BET, ROUND_4_HIT_BET, ROUND_5_HIT_BET)
    const isHitRound = ['ROUND_3_HIT_BET', 'ROUND_4_HIT_BET', 'ROUND_5_HIT_BET'].includes(state.state);
    const hasDrawn = state.hasDrawnThisRound ? state.hasDrawnThisRound[this.mySeatIndex] : false;
    const hasStood = myData ? myData.hasStood : false;

    if (isHitRound && isMyTurn && !isFolded && !hasDrawn && !hasStood) {
      if (panelHitStand) panelHitStand.classList.remove('hidden');

      const ev = myData ? myData.evaluated : null;
      const cardCount = myData && myData.cards ? myData.cards.length : 0;

      if (btnStand) {
        if (ev && ev.canStand && !hasStood) {
          btnStand.disabled = false;
          btnStand.title = 'Đã đủ điểm hợp lệ, bấm để Dằn bài!';
        } else {
          btnStand.disabled = true;
          btnStand.title = 'Chưa đủ 16 điểm (Bài Non), không thể Dằn!';
        }
      }

      if (btnHit) {
        btnHit.disabled = (cardCount >= 5 || hasStood);
      }
    } else {
      if (panelHitStand) panelHitStand.classList.add('hidden');
    }

    // 3. Vòng Cược (ROUND_2_BETTING hoặc sau khi đã bốc/dằn trong Round 3/4/5)
    const isBettingRound = (state.state === 'ROUND_2_BETTING' || state.state === 'BETTING_ROUND');
    const canBetNow = isMyTurn && !isFolded && (isBettingRound || hasDrawn || hasStood);

    if (canBetNow) {
      if (panelBetting) panelBetting.classList.remove('hidden');

      const myGold = myData ? (myData.gold || 0) : 0;
      const diff = state.callAmount || 0;
      const maxRaises = !!state.maxRaisesReached;

      if (btnCall && myData) {
        const callText = btnCall.querySelector('.btn-action-text');
        if (callText) {
          if (state.canCheck) {
            callText.textContent = 'XEM (0 xu)';
          } else if (myGold < diff) {
            callText.textContent = `THEO (${myGold.toLocaleString('vi-VN')} xu)`;
          } else {
            callText.textContent = `THEO (${diff.toLocaleString('vi-VN')} xu)`;
          }
        }
      }

      if (btnRaise1x) {
        const r1 = state.raise1xAmount || state.ante || 25;
        const r1Text = btnRaise1x.querySelector('.btn-action-text');
        if (r1Text) r1Text.textContent = `TỐ +1x (+${r1.toLocaleString('vi-VN')})`;
        const disabled1 = maxRaises || (myGold < (diff + r1));
        btnRaise1x.disabled = disabled1;
        btnRaise1x.style.opacity = disabled1 ? '0.45' : '1';
        btnRaise1x.style.pointerEvents = disabled1 ? 'none' : 'auto';
        btnRaise1x.title = maxRaises ? 'Vòng này đã đạt giới hạn 2 lần Tố' : (myGold < (diff + r1) ? 'Không đủ xu để Tố' : '');
      }

      if (btnRaise2x) {
        const r2 = state.raise2xAmount || ((state.ante || 25) * 2);
        const r2Text = btnRaise2x.querySelector('.btn-action-text');
        if (r2Text) r2Text.textContent = `TỐ +2x (+${r2.toLocaleString('vi-VN')})`;
        const disabled2 = maxRaises || (myGold < (diff + r2));
        btnRaise2x.disabled = disabled2;
        btnRaise2x.style.opacity = disabled2 ? '0.45' : '1';
        btnRaise2x.style.pointerEvents = disabled2 ? 'none' : 'auto';
        btnRaise2x.title = maxRaises ? 'Vòng này đã đạt giới hạn 2 lần Tố' : (myGold < (diff + r2) ? 'Không đủ xu để Tố' : '');
      }
    } else {
      if (panelBetting) panelBetting.classList.add('hidden');
    }

    // 4. Nút Quảng Cáo Hồi Phục Nhanh (GDD v3.0: khi Fold sớm ngồi chờ)
    if (btnWaitAd) {
      if (isFolded && state.state !== 'SHOWDOWN_PAYOUT' && state.state !== 'WAITING') {
        btnWaitAd.classList.remove('hidden');
      } else {
        btnWaitAd.classList.add('hidden');
      }
    }

    // 5. Banner Nhận Thưởng / Bảo Hiểm sau ván (GDD v3.0)
    const adBanner = document.getElementById('showdown-ad-banner');
    if (adBanner) {
      if (state.state === 'SHOWDOWN_PAYOUT' && state.results) {
        const winners = state.results.winners || [];
        const myWin = winners.find(w => w.seatIndex === this.mySeatIndex);

        if (myWin && !this.claimedAdThisHand) {
          this.currentShowdownAdType = 'win_40';
          const bonusAmt = Math.round((myWin.payout || 0) * 0.4);
          const badge = document.getElementById('ad-banner-badge');
          if (badge) badge.textContent = '🎁 NHÂN THƯỞNG CHIẾN THẮNG!';
          const text = document.getElementById('ad-banner-text');
          if (text) text.textContent = `Xem video ngắn nhận thêm +40% tiền thưởng (+${bonusAmt.toLocaleString('vi-VN')} xu)!`;
          adBanner.classList.remove('hidden');
        } else if (!myWin && state.roundNumber >= 4 && (myData?.evaluated?.score >= 19) && !this.claimedAdThisHand) {
          this.currentShowdownAdType = 'loss_60';
          const refundAmt = Math.round((myData.totalInvested || 0) * 0.6);
          const badge = document.getElementById('ad-banner-badge');
          if (badge) badge.textContent = '🛡️ BẢO HIỂM HOÀN TIỀN THUA!';
          const text = document.getElementById('ad-banner-text');
          if (text) text.textContent = `Thua sát nút ở vòng ${state.roundNumber}! Xem video nhận lại 60% tiền cược (+${refundAmt.toLocaleString('vi-VN')} xu)!`;
          adBanner.classList.remove('hidden');
        } else {
          adBanner.classList.add('hidden');
        }
      } else {
        adBanner.classList.add('hidden');
        if (state.state === 'ANTE_DEAL') {
          this.claimedAdThisHand = false;
        }
      }
    }
  }

  /**
   * Hiệu ứng ném phỉnh cược (Flying Chips) bay từ ghế người chơi vào Hũ Vàng hoặc ngược lại.
   */
  spawnFlyingChips(fromSeatIdx, toPot = true, count = 2) {
    const fxLayer = document.getElementById('table-fx-layer');
    const potEl = document.getElementById('pot-display');
    const seatEl = document.getElementById(`seat-${fromSeatIdx}`);
    if (!fxLayer || !potEl || !seatEl) return;

    const layerRect = fxLayer.getBoundingClientRect();
    const potRect = potEl.getBoundingClientRect();
    const seatRect = seatEl.getBoundingClientRect();
    if (layerRect.width <= 0) return;

    const potX = potRect.left + potRect.width / 2 - layerRect.left;
    const potY = potRect.top + potRect.height / 2 - layerRect.top;

    const seatX = seatRect.left + seatRect.width / 2 - layerRect.left;
    const seatY = seatRect.top + seatRect.height / 2 - layerRect.top;

    const startX = toPot ? seatX : potX;
    const startY = toPot ? seatY : potY;
    const endX = toPot ? potX : seatX;
    const endY = toPot ? potY : seatY;

    for (let i = 0; i < count; i++) {
      setTimeout(() => {
        const chip = document.createElement('div');
        chip.className = 'flying-chip';
        chip.textContent = '🪙';
        const jitterX = (Math.random() - 0.5) * 16;
        const jitterY = (Math.random() - 0.5) * 16;

        chip.style.left = `${startX + jitterX - 11}px`;
        chip.style.top = `${startY + jitterY - 11}px`;
        chip.style.transform = 'scale(0.8) rotate(0deg)';
        chip.style.opacity = '1';
        fxLayer.appendChild(chip);

        // Force reflow
        void chip.offsetWidth;

        // Animate to end position
        const targetX = endX + (Math.random() - 0.5) * 12 - 11;
        const targetY = endY + (Math.random() - 0.5) * 12 - 11;
        const deltaX = targetX - (startX + jitterX - 11);
        const deltaY = targetY - (startY + jitterY - 11);
        const rot = Math.round((Math.random() - 0.5) * 360);

        chip.style.transform = `translate(${deltaX}px, ${deltaY}px) scale(1.05) rotate(${rot}deg)`;

        // Sound trigger
        sounds.playChipToss();

        setTimeout(() => {
          if (toPot) {
            potEl.classList.remove('pot-pulse-hit');
            void potEl.offsetWidth;
            potEl.classList.add('pot-pulse-hit');
          }
          chip.style.opacity = '0';
          setTimeout(() => {
            if (chip.parentNode) chip.parentNode.removeChild(chip);
          }, 200);
        }, 420);
      }, i * 75);
    }
  }

  /**
   * Hiệu ứng Hũ Vàng phát thưởng: Tung dòng xu vàng từ Pot về phía người chiến thắng.
   */
  spawnPotPayout(winnerSeatIdx) {
    const seatEl = document.getElementById(`seat-${winnerSeatIdx}`);
    const fxLayer = document.getElementById('table-fx-layer');
    if (!seatEl || !fxLayer) return;

    const layerRect = fxLayer.getBoundingClientRect();
    const seatRect = seatEl.getBoundingClientRect();
    const targetX = seatRect.left + seatRect.width / 2 - layerRect.left;
    const targetY = seatRect.top + seatRect.height / 2 - layerRect.top;

    // Tung 8-10 phỉnh vàng liên tục
    this.spawnFlyingChips(winnerSeatIdx, false, 8);

    setTimeout(() => {
      sounds.playGrandWin();
      this.spawnConfetti(targetX, targetY);
    }, 380);
  }

  /**
   * Pháo hoa giấy (Confetti) chúc mừng tại vị trí người thắng.
   */
  spawnConfetti(cx, cy) {
    const fxLayer = document.getElementById('table-fx-layer');
    if (!fxLayer) return;

    const colors = ['#ffd700', '#ff9800', '#00e676', '#00e5ff', '#ff4081', '#ffffff'];
    const count = 26;

    for (let i = 0; i < count; i++) {
      const p = document.createElement('div');
      p.className = 'confetti-particle';
      const col = colors[Math.floor(Math.random() * colors.length)];
      p.style.backgroundColor = col;
      p.style.boxShadow = `0 0 6px ${col}`;

      const fallX = (Math.random() - 0.5) * 180;
      const fallY = -40 + Math.random() * 160;
      const rot = (Math.random() - 0.5) * 720;

      p.style.left = `${cx}px`;
      p.style.top = `${cy}px`;
      p.style.setProperty('--fall-x', `${fallX}px`);
      p.style.setProperty('--fall-y', `${fallY}px`);
      p.style.setProperty('--fall-rot', `${rot}deg`);

      fxLayer.appendChild(p);
      setTimeout(() => {
        if (p.parentNode) p.parentNode.removeChild(p);
      }, 1300);
    }
  }

  /**
   * Hiển thị Banner Chúc Mừng Thế Bài Khủng (Xì Dách, Xì Bàng, Ngũ Linh).
   */
  showSpecialHandBanner(badgeTitle, descText) {
    const banner = document.getElementById('special-hand-banner');
    const badge = document.getElementById('special-hand-badge');
    const desc = document.getElementById('special-hand-desc');
    if (!banner) return;

    if (badge) badge.textContent = badgeTitle || '🔥 THẾ BÀI ĐẶC BIỆT 🔥';
    if (desc) desc.textContent = descText || 'Chúc mừng bạn đã giành chiến thắng ngoạn mục!';

    banner.classList.remove('hidden');
    sounds.playGrandWin();

    setTimeout(() => {
      banner.classList.add('hidden');
    }, 3200);
  }

  /**
   * Thả biểu cảm Emoji hoặc câu chat lơ lửng trên avatar người chơi / bot.
   */
  spawnAvatarReaction(seatIndex, content, isText = false) {
    const seatEl = document.getElementById(`seat-${seatIndex}`);
    if (!seatEl) return;

    sounds.playCoin();
    // Xóa reaction cũ nếu có
    const old = seatEl.querySelector('.floating-avatar-reaction');
    if (old) old.remove();

    const bubble = document.createElement('div');
    bubble.className = `floating-avatar-reaction ${isText ? 'text-type' : ''}`;
    bubble.textContent = content;
    seatEl.appendChild(bubble);

    setTimeout(() => {
      if (bubble.parentNode) bubble.parentNode.removeChild(bubble);
    }, 2000);
  }

  showToast(msg) {
    const banner = document.getElementById('round-banner');
    if (banner) {
      const bannerText = document.getElementById('banner-text');
      bannerText.textContent = msg;
      setTimeout(() => {
        if (this.gameState) this.renderRoundBanner(this.gameState);
      }, 2800);
    }
  }
}

window.addEventListener('DOMContentLoaded', () => {
  const app = new GameAppPHP();
  window.gameApp = app;
  app.init();
});
