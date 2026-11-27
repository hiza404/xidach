import {
  createDeck,
  shuffleDeck,
  evaluateHand,
  compareHands,
  CARD_TYPES
} from '../../shared/XiDachRules.js';

export const GAME_STATES = {
  WAITING: 'WAITING',
  CHOOSING_BANKER: 'CHOOSING_BANKER',
  BETTING: 'BETTING',
  DEALING: 'DEALING',
  PLAYING_PLAYERS: 'PLAYING_PLAYERS',
  PLAYING_BANKER: 'PLAYING_BANKER',
  SETTLEMENT: 'SETTLEMENT'
};

export class GameRoom {
  constructor(id, tier, name, minBet, io) {
    this.id = id;
    this.tier = tier; // 'tapsu', 'danchoi', 'daigia'
    this.name = name;
    this.minBet = minBet;
    this.io = io;

    // 6 ghế: 0: Nhà Cái (Banker), 1-5: Nhà Con (Players)
    this.seats = [
      null, // Seat 0 (Banker)
      null, // Seat 1
      null, // Seat 2
      null, // Seat 3
      null, // Seat 4
      null  // Seat 5
    ];

    this.state = GAME_STATES.WAITING;
    this.deck = [];
    this.bankerSeat = 0;
    this.currentTurnSeat = -1;
    this.timer = null;
    this.turnDeadline = 0;
    this.roundNumber = 0;

    // Lịch sử cược và ván đấu
    this.bets = [0, 0, 0, 0, 0, 0];
    this.hands = [[], [], [], [], [], []];
    this.evaluated = [null, null, null, null, null, null];
    this.revealed = [false, false, false, false, false, false];
    this.results = null;

    // Tạo sẵn Bot Nhà Cái mặc định cho ghế 0 nếu cần
    this.setupDefaultBankerBot();
  }

  setupDefaultBankerBot() {
    this.seats[0] = {
      id: 'bot_banker',
      name: 'Hệ Thống (Cái)',
      avatar: 'https://api.dicebear.com/7.x/bottts/svg?seed=Banker',
      gold: 5000000,
      isBot: true,
      ready: true
    };
  }

  getOccupiedSeatsCount() {
    return this.seats.filter(s => s !== null && !s.isBot).length;
  }

  addPlayer(socket, profile) {
    // Tìm ghế trống từ 1-5 cho Nhà Con
    let seatIdx = this.seats.findIndex((s, idx) => idx > 0 && s === null);
    if (seatIdx === -1) {
      return { success: false, message: 'Bàn chơi đã kín chỗ' };
    }

    const player = {
      socketId: socket.id,
      id: profile.id || socket.id,
      name: profile.name || `Tay chơi ${seatIdx}`,
      avatar: profile.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${socket.id}`,
      gold: profile.gold !== undefined ? profile.gold : 50000,
      isBot: false,
      ready: true,
      requestedBanker: false
    };

    this.seats[seatIdx] = player;
    socket.join(this.id);
    socket.seatIndex = seatIdx;
    socket.roomId = this.id;

    this.broadcastState();

    // Nếu phòng đang WAITING và có ít nhất 1 người chơi thật, bắt đầu ván sau 3s
    if (this.state === GAME_STATES.WAITING) {
      this.scheduleStateTransition(GAME_STATES.BETTING, 2000);
    }

    return { success: true, seatIndex: seatIdx };
  }

  removePlayer(socketId) {
    const idx = this.seats.findIndex(s => s && s.socketId === socketId);
    if (idx !== -1) {
      const player = this.seats[idx];
      this.seats[idx] = null;
      this.bets[idx] = 0;
      this.hands[idx] = [];
      this.evaluated[idx] = null;
      this.revealed[idx] = false;

      // Nếu đang trong lượt của người này, tự động chuyển lượt
      if (this.currentTurnSeat === idx && (this.state === GAME_STATES.PLAYING_PLAYERS || this.state === GAME_STATES.PLAYING_BANKER)) {
        this.nextPlayerTurn();
      }

      // Nếu không còn người chơi thật nào, reset về WAITING
      if (this.getOccupiedSeatsCount() === 0) {
        this.resetToWaiting();
      }

      this.broadcastState();
    }
  }

  resetToWaiting() {
    this.clearTimer();
    this.state = GAME_STATES.WAITING;
    this.currentTurnSeat = -1;
    this.bets = [0, 0, 0, 0, 0, 0];
    this.hands = [[], [], [], [], [], []];
    this.evaluated = [null, null, null, null, null, null];
    this.revealed = [false, false, false, false, false, false];
    this.results = null;
    this.setupDefaultBankerBot();
  }

  clearTimer() {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    if (this.botTimer) {
      clearTimeout(this.botTimer);
      this.botTimer = null;
    }
  }

  scheduleStateTransition(nextState, delayMs, callback) {
    this.clearTimer();
    this.turnDeadline = Date.now() + delayMs;
    this.timer = setTimeout(() => {
      this.timer = null;
      if (callback) {
        callback();
      } else {
        this.transitionTo(nextState);
      }
    }, delayMs);
  }

  transitionTo(nextState) {
    this.state = nextState;
    console.log(`[Room ${this.id}] Transitioning to ${nextState}`);

    switch (nextState) {
      case GAME_STATES.BETTING:
        this.startBettingPhase();
        break;
      case GAME_STATES.DEALING:
        this.startDealingPhase();
        break;
      case GAME_STATES.PLAYING_PLAYERS:
        this.startPlayersTurnPhase();
        break;
      case GAME_STATES.PLAYING_BANKER:
        this.startBankerTurnPhase();
        break;
      case GAME_STATES.SETTLEMENT:
        this.startSettlementPhase();
        break;
      default:
        break;
    }
    this.broadcastState();
  }

  /**
   * Bước 2: Đặt cược (10 giây)
   */
  startBettingPhase() {
    // Kiểm tra xem có đủ người chơi không
    if (this.getOccupiedSeatsCount() === 0) {
      this.resetToWaiting();
      return;
    }

    this.roundNumber++;
    this.deck = shuffleDeck(createDeck());
    this.bets = [0, 0, 0, 0, 0, 0];
    this.hands = [[], [], [], [], [], []];
    this.evaluated = [null, null, null, null, null, null];
    this.revealed = [false, false, false, false, false, false];
    this.results = null;

    // Đặt cược mặc định 1x cho tất cả người chơi có mặt
    for (let i = 1; i < this.seats.length; i++) {
      if (this.seats[i]) {
        this.bets[i] = this.minBet;
      }
    }

    // 10 giây cho người chơi điều chỉnh mức cược (1x, 2x, 5x)
    this.scheduleStateTransition(GAME_STATES.DEALING, 10000);
  }

  placeBet(seatIndex, multiplier) {
    if (this.state !== GAME_STATES.BETTING) return false;
    if (seatIndex <= 0 || !this.seats[seatIndex]) return false;

    const validMultipliers = [1, 2, 5];
    const mult = validMultipliers.includes(multiplier) ? multiplier : 1;
    const betAmount = this.minBet * mult;

    const player = this.seats[seatIndex];
    if (player.gold < betAmount) {
      this.bets[seatIndex] = this.minBet;
    } else {
      this.bets[seatIndex] = betAmount;
    }

    this.broadcastState();
    return true;
  }

  /**
   * Bước 3: Chia 2 lá đầu & Kiểm tra Xì Bàng / Xì Dách (3 giây)
   */
  startDealingPhase() {
    // Chia 2 lá cho Nhà Cái và tất cả Nhà Con đang cược
    for (let round = 0; round < 2; round++) {
      // Chia cho Nhà Con trước
      for (let i = 1; i < this.seats.length; i++) {
        if (this.seats[i] && this.bets[i] > 0) {
          this.hands[i].push(this.deck.pop());
        }
      }
      // Chia cho Nhà Cái
      if (this.seats[0]) {
        this.hands[0].push(this.deck.pop());
      }
    }

    // Đánh giá 2 lá đầu
    for (let i = 0; i < this.seats.length; i++) {
      if (this.seats[i] && (i === 0 || this.bets[i] > 0)) {
        this.evaluated[i] = evaluateHand(this.hands[i], i === 0);
      }
    }

    // Kiểm tra Xì Bàng / Xì Dách ngay lập tức
    const bankerEval = this.evaluated[0];
    const hasInstantWinBanker = bankerEval && (bankerEval.type === CARD_TYPES.XI_BANG || bankerEval.type === CARD_TYPES.XI_DACH);

    // Lật ngửa bài của những Nhà Con có Xì Bàng / Xì Dách
    for (let i = 1; i < this.seats.length; i++) {
      if (this.evaluated[i] && (this.evaluated[i].type === CARD_TYPES.XI_BANG || this.evaluated[i].type === CARD_TYPES.XI_DACH)) {
        this.revealed[i] = true;
      }
    }

    // Nếu Nhà Cái có Xì Bàng hoặc Xì Dách: lật bài Cái và vào thẳng Kết Quả (Settlement)
    if (hasInstantWinBanker) {
      this.revealed[0] = true;
      this.scheduleStateTransition(GAME_STATES.SETTLEMENT, 3500);
      return;
    }

    // Nếu Nhà Cái không có Xì Bàng/Dách -> chuyển sang vòng rút bài của Nhà Con sau 3s
    this.scheduleStateTransition(GAME_STATES.PLAYING_PLAYERS, 3000);
  }

  /**
   * Bước 4: Vòng rút bài của Nhà Con (15s/người)
   */
  startPlayersTurnPhase() {
    this.currentTurnSeat = 0;
    this.nextPlayerTurn();
  }

  nextPlayerTurn() {
    this.clearTimer();

    // Tìm Nhà Con tiếp theo cần rút bài (ghế 1..5)
    let nextSeat = -1;
    const startIdx = this.currentTurnSeat <= 0 ? 1 : this.currentTurnSeat + 1;

    for (let i = startIdx; i <= 5; i++) {
      if (this.seats[i] && this.bets[i] > 0) {
        const ev = this.evaluated[i];
        // Nếu đã Xì Bàng hoặc Xì Dách thì không cần rút nữa
        if (ev && (ev.type === CARD_TYPES.XI_BANG || ev.type === CARD_TYPES.XI_DACH)) {
          continue;
        }
        nextSeat = i;
        break;
      }
    }

    if (nextSeat !== -1) {
      this.currentTurnSeat = nextSeat;
      console.log(`[Room ${this.id}] Turn for seat ${this.currentTurnSeat}`);

      // Nếu là bot, tự động xử lý
      if (this.seats[nextSeat].isBot) {
        this.handleBotPlayerTurn(nextSeat);
        return;
      }

      // Người chơi thật: 15 giây/lượt
      this.turnDeadline = Date.now() + 15000;
      this.broadcastState();

      this.timer = setTimeout(() => {
        this.autoPlayForPlayer(this.currentTurnSeat);
      }, 15000);
    } else {
      // Hết lượt tất cả Nhà Con -> chuyển sang Nhà Cái
      this.transitionTo(GAME_STATES.PLAYING_BANKER);
    }
  }

  /**
   * Nhà Con rút bài (Hit)
   */
  playerHit(seatIndex) {
    if (this.state !== GAME_STATES.PLAYING_PLAYERS || this.currentTurnSeat !== seatIndex) {
      return { success: false, message: 'Chưa tới lượt hoặc sai trạng thái' };
    }

    if (this.hands[seatIndex].length >= 5) {
      return { success: false, message: 'Đã đủ tối đa 5 lá bài' };
    }

    // Rút thêm 1 lá từ cọc bài
    const newCard = this.deck.pop();
    this.hands[seatIndex].push(newCard);

    // Đánh giá lại
    const ev = evaluateHand(this.hands[seatIndex], false);
    this.evaluated[seatIndex] = ev;

    // Nếu Quắc (> 21) hoặc Ngũ Linh (5 lá) -> tự động kết thúc lượt người này
    if (ev.type === CARD_TYPES.QUAC || ev.type === CARD_TYPES.NGU_LINH || this.hands[seatIndex].length === 5) {
      if (ev.type === CARD_TYPES.QUAC || ev.type === CARD_TYPES.NGU_LINH) {
        this.revealed[seatIndex] = true; // Hiện bài khi quắc hoặc ngũ linh
      }
      this.broadcastState();
      setTimeout(() => this.nextPlayerTurn(), 1000);
      return { success: true, card: newCard, autoTurnEnd: true };
    }

    // Gia hạn thêm 15s cho lượt tiếp theo của người chơi này
    this.clearTimer();
    this.turnDeadline = Date.now() + 15000;
    this.timer = setTimeout(() => {
      this.autoPlayForPlayer(this.currentTurnSeat);
    }, 15000);

    this.broadcastState();
    return { success: true, card: newCard, autoTurnEnd: false };
  }

  /**
   * Nhà Con dằn bài (Stand)
   */
  playerStand(seatIndex) {
    if (this.state !== GAME_STATES.PLAYING_PLAYERS || this.currentTurnSeat !== seatIndex) {
      return { success: false, message: 'Chưa tới lượt của bạn' };
    }

    const ev = this.evaluated[seatIndex];
    if (!ev || !ev.canStand) {
      return { success: false, message: 'Chưa đủ 16 điểm (Non), không được Dằn!' };
    }

    this.nextPlayerTurn();
    return { success: true };
  }

  /**
   * Tự động đánh cho người chơi khi hết thời gian (Auto fallback)
   */
  autoPlayForPlayer(seatIndex) {
    if (this.currentTurnSeat !== seatIndex) return;

    const ev = this.evaluated[seatIndex];
    // Nếu chưa đủ 16 điểm, bắt buộc rút thêm
    if (ev && !ev.canStand && this.hands[seatIndex].length < 5) {
      this.playerHit(seatIndex);
    } else {
      // Đã đủ điểm hoặc không thể rút -> Dằn
      this.nextPlayerTurn();
    }
  }

  handleBotPlayerTurn(seatIndex) {
    setTimeout(() => {
      const ev = this.evaluated[seatIndex];
      if (ev.score < 16 && this.hands[seatIndex].length < 5) {
        this.playerHit(seatIndex);
        this.handleBotPlayerTurn(seatIndex);
      } else {
        this.nextPlayerTurn();
      }
    }, 1200);
  }

  /**
   * Bước 5: Vòng của Nhà Cái (20 giây)
   */
  startBankerTurnPhase() {
    this.currentTurnSeat = 0;
    this.turnDeadline = Date.now() + 20000;

    const banker = this.seats[0];
    if (banker && banker.isBot) {
      this.handleBotBankerTurn();
    } else {
      // Người chơi thật làm Cái: 20 giây
      this.timer = setTimeout(() => {
        this.autoPlayForBanker();
      }, 20000);
    }

    this.broadcastState();
  }

  bankerHit() {
    if (this.state !== GAME_STATES.PLAYING_BANKER || this.currentTurnSeat !== 0) {
      return { success: false, message: 'Chưa tới lượt Nhà Cái' };
    }

    if (this.hands[0].length >= 5) {
      return { success: false, message: 'Nhà Cái đã đủ 5 lá bài' };
    }

    const newCard = this.deck.pop();
    this.hands[0].push(newCard);
    const ev = evaluateHand(this.hands[0], true);
    this.evaluated[0] = ev;

    // Nếu Cái Quắc hoặc Ngũ Linh -> chuyển thẳng sang Settlement
    if (ev.type === CARD_TYPES.QUAC || ev.type === CARD_TYPES.NGU_LINH || this.hands[0].length === 5) {
      this.revealed[0] = true;
      this.broadcastState();
      setTimeout(() => this.transitionTo(GAME_STATES.SETTLEMENT), 1200);
      return { success: true, card: newCard };
    }

    this.broadcastState();
    return { success: true, card: newCard };
  }

  revealPlayer(seatIndex) {
    if (this.state !== GAME_STATES.PLAYING_BANKER || this.currentTurnSeat !== 0) {
      return { success: false, message: 'Chưa tới lượt Nhà Cái' };
    }

    const bankerEv = this.evaluated[0];
    if (!bankerEv || bankerEv.score < 15) {
      return { success: false, message: 'Nhà Cái chưa đủ 15 điểm để xét bài!' };
    }

    if (seatIndex <= 0 || !this.seats[seatIndex] || this.bets[seatIndex] === 0) {
      return { success: false, message: 'Ghế không hợp lệ' };
    }

    this.revealed[seatIndex] = true;
    this.broadcastState();

    // Kiểm tra xem tất cả các ghế đã được xét hết chưa
    const allRevealed = this.seats.every((s, idx) => {
      if (idx === 0 || !s || this.bets[idx] === 0) return true;
      return this.revealed[idx] === true;
    });

    if (allRevealed) {
      this.transitionTo(GAME_STATES.SETTLEMENT);
    }

    return { success: true };
  }

  revealAll() {
    if (this.state !== GAME_STATES.PLAYING_BANKER || this.currentTurnSeat !== 0) {
      return { success: false, message: 'Chưa tới lượt Nhà Cái' };
    }

    const bankerEv = this.evaluated[0];
    if (!bankerEv || bankerEv.score < 15) {
      return { success: false, message: 'Nhà Cái chưa đủ 15 điểm để xét bài!' };
    }

    this.revealed[0] = true;
    for (let i = 1; i <= 5; i++) {
      if (this.seats[i] && this.bets[i] > 0) {
        this.revealed[i] = true;
      }
    }

    this.transitionTo(GAME_STATES.SETTLEMENT);
    return { success: true };
  }

  handleBotBankerTurn() {
    const act = () => {
      if (this.state !== GAME_STATES.PLAYING_BANKER) return;
      const ev = this.evaluated[0];
      if (!ev) return;

      // Nhà Cái phải rút nếu < 15 điểm
      if (ev.score < 15 && this.hands[0].length < 5) {
        this.bankerHit();
        this.botTimer = setTimeout(act, 1200);
      } else if (ev.score >= 15 && ev.score <= 16 && this.hands[0].length < 4) {
        // Tỷ lệ bot mạo hiểm rút tiếp nếu 15-16 điểm
        if (Math.random() < 0.45) {
          this.bankerHit();
          this.botTimer = setTimeout(act, 1200);
        } else {
          this.revealAll();
        }
      } else {
        // >= 17 điểm hoặc đủ bài: Xét tất cả
        this.botTimer = setTimeout(() => {
          if (this.state === GAME_STATES.PLAYING_BANKER) {
            this.revealAll();
          }
        }, 1500);
      }
    };

    this.botTimer = setTimeout(act, 1500);
  }

  autoPlayForBanker() {
    const ev = this.evaluated[0];
    if (ev && ev.score < 15 && this.hands[0].length < 5) {
      this.bankerHit();
      this.autoPlayForBanker();
    } else {
      this.revealAll();
    }
  }

  /**
   * Bước 6: Tổng kết & Trả thưởng (5 giây)
   */
  startSettlementPhase() {
    // Lật ngửa toàn bộ bài
    for (let i = 0; i < this.seats.length; i++) {
      if (this.seats[i] && (i === 0 || this.bets[i] > 0)) {
        this.revealed[i] = true;
      }
    }

    // Tính toán thắng thua từng người
    const bankerCards = this.hands[0];
    const settlements = [];
    let bankerGoldChange = 0;

    for (let i = 1; i <= 5; i++) {
      if (this.seats[i] && this.bets[i] > 0) {
        const bet = this.bets[i];
        const cmp = compareHands(bankerCards, this.hands[i]);
        let goldChange = 0;

        if (cmp.winner === 'player') {
          goldChange = bet; // Thắng ăn 1:1
          bankerGoldChange -= bet;
        } else if (cmp.winner === 'banker') {
          goldChange = -bet; // Thua mất tiền cược
          bankerGoldChange += bet;
        } else {
          goldChange = 0; // Hòa tiền
        }

        // Cập nhật số dư người chơi
        this.seats[i].gold += goldChange;
        settlements.push({
          seatIndex: i,
          winner: cmp.winner,
          reason: cmp.reason,
          bet: bet,
          goldChange: goldChange,
          currentGold: this.seats[i].gold
        });
      }
    }

    // Cập nhật số dư Nhà Cái
    if (this.seats[0]) {
      this.seats[0].gold += bankerGoldChange;
    }

    this.results = {
      bankerGoldChange: bankerGoldChange,
      bankerCurrentGold: this.seats[0] ? this.seats[0].gold : 0,
      settlements: settlements
    };

    this.broadcastState();

    // 5 giây sau bắt đầu ván mới
    this.scheduleStateTransition(GAME_STATES.BETTING, 6000);
  }

  /**
   * Gói dữ liệu gửi về từng socket (che giấu bài người khác nếu chưa được lật)
   */
  getStateForSocket(socketId) {
    const viewerSeat = this.seats.findIndex(s => s && s.socketId === socketId);

    const safeSeats = this.seats.map((seat, idx) => {
      if (!seat) return null;

      const rawCards = this.hands[idx] || [];
      const isOwner = viewerSeat === idx;
      const isRev = this.revealed[idx] === true;

      // Bảo mật bài: chỉ gửi card thật nếu là bài của chính mình hoặc bài đã được lật ngửa
      const cards = rawCards.map(c => {
        if (isOwner || isRev) {
          return c;
        }
        return { isHidden: true };
      });

      return {
        id: seat.id,
        name: seat.name,
        avatar: seat.avatar,
        gold: seat.gold,
        isBot: seat.isBot,
        seatIndex: idx,
        bet: this.bets[idx],
        cards: cards,
        cardCount: rawCards.length,
        evaluated: (isOwner || isRev) ? this.evaluated[idx] : null,
        isRevealed: isRev,
        isCurrentTurn: this.currentTurnSeat === idx
      };
    });

    return {
      roomId: this.id,
      tier: this.tier,
      minBet: this.minBet,
      state: this.state,
      currentTurnSeat: this.currentTurnSeat,
      turnDeadline: this.turnDeadline,
      remainingSeconds: Math.max(0, Math.ceil((this.turnDeadline - Date.now()) / 1000)),
      seats: safeSeats,
      results: this.results,
      viewerSeat: viewerSeat
    };
  }

  broadcastState() {
    for (const [socketId, socket] of this.io.sockets.sockets) {
      if (socket.roomId === this.id) {
        socket.emit('gameState', this.getStateForSocket(socketId));
      }
    }
  }

  sendChat(senderSocketId, message, type = 'text') {
    const senderSeat = this.seats.findIndex(s => s && s.socketId === senderSocketId);
    if (senderSeat === -1) return;

    this.io.to(this.id).emit('chatMessage', {
      seatIndex: senderSeat,
      senderName: this.seats[senderSeat].name,
      message: message,
      type: type, // 'text' | 'sticker'
      timestamp: Date.now()
    });
  }
}
