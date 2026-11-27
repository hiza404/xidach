/**
 * XiDachRules.js - Core Engine Xì Dách chuẩn Việt Nam
 * Hỗ trợ chạy Isomorphic trên cả Node.js (Server) và Browser (Client)
 */

export const CARD_TYPES = {
  XI_BANG: 'XI_BANG',       // 2 lá Át
  XI_DACH: 'XI_DACH',       // 1 Át + 1 lá (10, J, Q, K)
  NGU_LINH: 'NGU_LINH',     // 5 lá có tổng <= 21
  DU_TUOI: 'DU_TUOI',       // 16-21 điểm (hoặc 15-21 đối với Nhà Cái)
  NON: 'NON',               // Dưới 16 điểm (Nhà Con) hoặc dưới 15 điểm (Nhà Cái)
  QUAC: 'QUAC'              // Trên 21 điểm (Bù)
};

export const SUITS = ['spade', 'club', 'diamond', 'heart']; // Bích, Chuồn, Rô, Cơ
export const RANKS = [
  { value: 1, name: 'A' },
  { value: 2, name: '2' },
  { value: 3, name: '3' },
  { value: 4, name: '4' },
  { value: 5, name: '5' },
  { value: 6, name: '6' },
  { value: 7, name: '7' },
  { value: 8, name: '8' },
  { value: 9, name: '9' },
  { value: 10, name: '10' },
  { value: 11, name: 'J' },
  { value: 12, name: 'Q' },
  { value: 13, name: 'K' }
];

/**
 * Tạo bộ bài 52 lá
 */
export function createDeck() {
  const deck = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({
        id: `${rank.name}_${suit}`,
        rank: rank.value,
        name: rank.name,
        suit: suit
      });
    }
  }
  return deck;
}

/**
 * Trộn bài theo thuật toán Fisher-Yates
 */
export function shuffleDeck(deck) {
  const shuffled = [...deck];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

/**
 * Chuẩn hóa đầu vào của một lá bài
 */
export function parseCard(card) {
  if (typeof card === 'string') {
    // Ví dụ 'AS', '10H', 'KD', '7C'
    const suitChar = card.slice(-1).toUpperCase();
    const rankStr = card.slice(0, -1).toUpperCase();
    const suitMap = { S: 'spade', C: 'club', D: 'diamond', H: 'heart' };
    const rankObj = RANKS.find(r => r.name === rankStr) || { value: parseInt(rankStr, 10), name: rankStr };
    return {
      id: `${rankObj.name}_${suitMap[suitChar] || 'spade'}`,
      rank: rankObj.value,
      name: rankObj.name,
      suit: suitMap[suitChar] || 'spade'
    };
  }
  return card;
}

/**
 * Tính điểm các trường hợp của lá Át trong xấp bài
 * Quy tắc:
 * - 2 lá:
 *   + 2 Át: Xì Bàng
 *   + 1 Át + 1 lá 10 điểm: Xì Dách
 *   + 1 Át + 1 lá khác: Át tính là 11 hoặc 10 (hoặc 1 nếu cần) sao cho tối ưu
 * - >= 3 lá:
 *   + Át tính là 10 (nếu tổng <= 21) hoặc 1 (để tránh bị Quắc)
 * Hàm trả về điểm số tối ưu nhất trong khoảng <= 21 (nếu có), hoặc điểm thấp nhất nếu bị Quắc.
 */
export function calculateBestScore(cards) {
  const parsed = cards.map(parseCard);
  const numCards = parsed.length;
  if (numCards === 0) return 0;

  const aceCards = parsed.filter(c => c.rank === 1);
  const otherCards = parsed.filter(c => c.rank !== 1);

  // Điểm của các lá không phải Át
  const baseScore = otherCards.reduce((sum, c) => {
    if (c.rank >= 10) return sum + 10;
    return sum + c.rank;
  }, 0);

  const numAces = aceCards.length;
  if (numAces === 0) {
    return baseScore;
  }

  // Nếu có lá Át, tìm tất cả các khả năng giá trị hợp lệ của từng lá Át
  // Trường hợp 2 lá
  if (numCards === 2) {
    if (numAces === 2) {
      // 2 lá Át = Xì Bàng
      return 22; // Thể hiện đặc biệt cho Xì Bàng
    }
    // 1 Át + 1 lá khác
    const otherVal = otherCards[0].rank >= 10 ? 10 : otherCards[0].rank;
    // Có thể tính Át là 11, 10 hoặc 1. Ưu tiên đạt 21 -> [16-21] cao nhất
    const possibleScores = [baseScore + 11, baseScore + 10, baseScore + 1];
    const validScores = possibleScores.filter(s => s <= 21);
    if (validScores.length > 0) {
      return Math.max(...validScores);
    }
    return Math.min(...possibleScores);
  }

  // Trường hợp >= 3 lá: Mỗi lá Át có thể tính là 10 hoặc 1 (theo luật chuẩn GDD: 10 nếu <= 21, hoặc 1 để tránh quắc, có thể tính 11 nếu có lợi nhưng chuẩn GDD: 10 hoặc 1)
  // Thực tế một số nơi cho Át tính 11 hoặc 10 hoặc 1, nhưng không quá 21. Chúng ta tính các khả năng [10, 1, 11]
  const aceOptions = [10, 1, 11];
  let possibleTotals = [baseScore];

  for (let i = 0; i < numAces; i++) {
    const nextTotals = [];
    for (const total of possibleTotals) {
      for (const opt of aceOptions) {
        nextTotals.push(total + opt);
      }
    }
    possibleTotals = Array.from(new Set(nextTotals));
  }

  const validScores = possibleTotals.filter(s => s <= 21);
  if (validScores.length > 0) {
    return Math.max(...validScores);
  }
  // Nếu tất cả đều quắc, lấy điểm nhỏ nhất để giảm thiểu điểm bù
  return Math.min(...possibleTotals);
}

/**
 * Đánh giá chi tiết thế bài
 * @param {Array} cards Danh sách các lá bài
 * @param {boolean} isBanker true nếu là Nhà Cái (đủ tuổi từ 15), false nếu Nhà Con (đủ tuổi từ 16)
 */
export function evaluateHand(cards, isBanker = false) {
  const parsed = cards.map(parseCard);
  const count = parsed.length;

  if (count < 2) {
    return {
      type: CARD_TYPES.NON,
      score: 0,
      description: 'Chưa đủ bài',
      canStand: false
    };
  }

  const minStandScore = isBanker ? 15 : 16;

  // 1. Kiểm tra 2 lá đầu
  if (count === 2) {
    const aceCount = parsed.filter(c => c.rank === 1).length;
    // Xì Bàng (2 lá Át)
    if (aceCount === 2) {
      return {
        type: CARD_TYPES.XI_BANG,
        score: 22,
        description: 'Xì Bàng',
        canStand: true,
        isInstantWin: true
      };
    }
    // Xì Dách (1 Át + 1 lá 10, J, Q, K)
    if (aceCount === 1) {
      const otherCard = parsed.find(c => c.rank !== 1);
      if (otherCard && otherCard.rank >= 10) {
        return {
          type: CARD_TYPES.XI_DACH,
          score: 21,
          description: 'Xì Dách',
          canStand: true,
          isInstantWin: true
        };
      }
    }
  }

  // 2. Kiểm tra Ngũ Linh (5 lá và tổng điểm <= 21)
  if (count === 5) {
    const score = calculateBestScore(parsed);
    if (score <= 21) {
      return {
        type: CARD_TYPES.NGU_LINH,
        score: score,
        description: `Ngũ Linh (${score} điểm)`,
        canStand: true,
        isInstantWin: false
      };
    }
  }

  // 3. Tính điểm thường
  const score = calculateBestScore(parsed);

  if (score > 21) {
    return {
      type: CARD_TYPES.QUAC,
      score: score,
      description: `Quắc (${score} điểm)`,
      canStand: false, // Quắc rồi thì tự động dừng lượt
      isInstantWin: false
    };
  }

  if (score >= minStandScore) {
    return {
      type: CARD_TYPES.DU_TUOI,
      score: score,
      description: `${score} điểm (Đủ tuổi)`,
      canStand: true,
      isInstantWin: false
    };
  }

  return {
    type: CARD_TYPES.NON,
    score: score,
    description: `${score} điểm (Non)`,
    canStand: false,
    isInstantWin: false
  };
}

/**
 * So sánh bài giữa Nhà Cái (Banker) và Nhà Con (Player)
 * Trả về:
 *  1: Banker thắng
 * -1: Player thắng
 *  0: Hòa tiền
 */
export function compareHands(bankerCards, playerCards) {
  const banker = evaluateHand(bankerCards, true);
  const player = evaluateHand(playerCards, false);

  // ĐẶC BIỆT THEO LUẬT XÌ DÁCH VN:
  // Nếu cả Cái và Con đều Quắc (>21 điểm): HÒA TIỀN!
  if (banker.type === CARD_TYPES.QUAC && player.type === CARD_TYPES.QUAC) {
    return {
      winner: 'tie',
      reason: 'Cả Nhà Cái và Nhà Con đều Quắc (Hòa tiền)'
    };
  }

  // Nếu Nhà Con Quắc mà Nhà Cái không Quắc -> Nhà Cái thắng
  if (player.type === CARD_TYPES.QUAC && banker.type !== CARD_TYPES.QUAC) {
    return {
      winner: 'banker',
      reason: 'Nhà Con bị Quắc'
    };
  }

  // Nếu Nhà Cái Quắc mà Nhà Con không Quắc -> Nhà Con thắng (kể cả Nhà Con Non)
  if (banker.type === CARD_TYPES.QUAC && player.type !== CARD_TYPES.QUAC) {
    return {
      winner: 'player',
      reason: 'Nhà Cái bị Quắc'
    };
  }

  // Xì Bàng
  if (banker.type === CARD_TYPES.XI_BANG && player.type === CARD_TYPES.XI_BANG) {
    return { winner: 'tie', reason: 'Cùng Xì Bàng (Hòa)' };
  }
  if (banker.type === CARD_TYPES.XI_BANG) {
    return { winner: 'banker', reason: 'Nhà Cái có Xì Bàng' };
  }
  if (player.type === CARD_TYPES.XI_BANG) {
    return { winner: 'player', reason: 'Nhà Con có Xì Bàng' };
  }

  // Xì Dách
  if (banker.type === CARD_TYPES.XI_DACH && player.type === CARD_TYPES.XI_DACH) {
    return { winner: 'tie', reason: 'Cùng Xì Dách (Hòa)' };
  }
  if (banker.type === CARD_TYPES.XI_DACH) {
    return { winner: 'banker', reason: 'Nhà Cái có Xì Dách' };
  }
  if (player.type === CARD_TYPES.XI_DACH) {
    return { winner: 'player', reason: 'Nhà Con có Xì Dách' };
  }

  // Ngũ Linh (Thắng mọi bài thường, thua Xì Bàng & Xì Dách)
  if (banker.type === CARD_TYPES.NGU_LINH && player.type === CARD_TYPES.NGU_LINH) {
    // Luật chuẩn: Bên nào ít điểm hơn sẽ thắng
    if (banker.score < player.score) {
      return { winner: 'banker', reason: `Nhà Cái Ngũ Linh nhỏ điểm hơn (${banker.score} < ${player.score})` };
    } else if (player.score < banker.score) {
      return { winner: 'player', reason: `Nhà Con Ngũ Linh nhỏ điểm hơn (${player.score} < ${banker.score})` };
    } else {
      return { winner: 'tie', reason: `Cùng Ngũ Linh bằng điểm (${banker.score})` };
    }
  }
  if (banker.type === CARD_TYPES.NGU_LINH) {
    return { winner: 'banker', reason: 'Nhà Cái có Ngũ Linh' };
  }
  if (player.type === CARD_TYPES.NGU_LINH) {
    return { winner: 'player', reason: 'Nhà Con có Ngũ Linh' };
  }

  // So sánh điểm bài thường (Đủ tuổi / Non)
  if (banker.score > player.score) {
    return {
      winner: 'banker',
      reason: `Nhà Cái cao điểm hơn (${banker.score} > ${player.score})`
    };
  } else if (player.score > banker.score) {
    return {
      winner: 'player',
      reason: `Nhà Con cao điểm hơn (${player.score} > ${banker.score})`
    };
  } else {
    return {
      winner: 'tie',
      reason: `Hai bên bằng điểm (${banker.score})`
    };
  }
}
