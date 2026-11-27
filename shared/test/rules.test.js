import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createDeck,
  shuffleDeck,
  evaluateHand,
  compareHands,
  CARD_TYPES
} from '../XiDachRules.js';

test('createDeck and shuffleDeck', () => {
  const deck = createDeck();
  assert.equal(deck.length, 52);
  const shuffled = shuffleDeck(deck);
  assert.equal(shuffled.length, 52);
  // Ensure all 52 card ids are unique
  const uniqueIds = new Set(shuffled.map(c => c.id));
  assert.equal(uniqueIds.size, 52);
});

test('Xì Bàng (2 lá Át)', () => {
  const hand = ['AS', 'AD'];
  const res = evaluateHand(hand);
  assert.equal(res.type, CARD_TYPES.XI_BANG);
  assert.equal(res.canStand, true);
  assert.equal(res.isInstantWin, true);
});

test('Xì Dách (1 Át + 1 lá 10, J, Q, K)', () => {
  const hands = [
    ['AS', '10H'],
    ['AH', 'JD'],
    ['AC', 'QC'],
    ['AD', 'KS']
  ];
  for (const h of hands) {
    const res = evaluateHand(h);
    assert.equal(res.type, CARD_TYPES.XI_DACH);
    assert.equal(res.canStand, true);
    assert.equal(res.isInstantWin, true);
  }
});

test('Át tính linh hoạt ở 2 lá và 3 lá', () => {
  // A + 9 = 20 (Đủ tuổi)
  const h1 = evaluateHand(['AS', '9H']);
  assert.equal(h1.score, 20);
  assert.equal(h1.type, CARD_TYPES.DU_TUOI);

  // A + 2 = 13 (Non với Player vì < 16)
  const h2 = evaluateHand(['AS', '2H'], false);
  assert.equal(h2.score, 13);
  assert.equal(h2.type, CARD_TYPES.NON);
  assert.equal(h2.canStand, false);

  // A + 2 + 5 = 18 (Át tính 11)
  const h3 = evaluateHand(['AS', '2H', '5C']);
  assert.equal(h3.score, 18);
  assert.equal(h3.type, CARD_TYPES.DU_TUOI);

  // A + 8 + 8 = 17 (Át tính 1 để không bị Quắc)
  const h4 = evaluateHand(['AS', '8H', '8C']);
  assert.equal(h4.score, 17);
  assert.equal(h4.type, CARD_TYPES.DU_TUOI);
});

test('Ngũ Linh (5 lá <= 21)', () => {
  const hand = ['2S', '3H', '4D', '2C', '5S']; // Tổng 16
  const res = evaluateHand(hand);
  assert.equal(res.type, CARD_TYPES.NGU_LINH);
  assert.equal(res.score, 16);
  assert.equal(res.canStand, true);
});

test('Ngũ Linh thất bại nếu tổng > 21', () => {
  const hand = ['5S', '5H', '5D', '5C', '2S']; // Tổng 22 -> Quắc
  const res = evaluateHand(hand);
  assert.equal(res.type, CARD_TYPES.QUAC);
  assert.equal(res.score, 22);
  assert.equal(res.canStand, false);
});

test('Đủ tuổi cho Nhà Cái (15đ) và Nhà Con (16đ)', () => {
  const cards15 = ['10S', '5H'];
  const playerEval = evaluateHand(cards15, false);
  assert.equal(playerEval.type, CARD_TYPES.NON); // Con 15đ là Non
  assert.equal(playerEval.canStand, false);

  const bankerEval = evaluateHand(cards15, true);
  assert.equal(bankerEval.type, CARD_TYPES.DU_TUOI); // Cái 15đ là Đủ Tuổi
  assert.equal(bankerEval.canStand, true);
});

test('So sánh bài: Cả Cái và Con cùng Quắc = HÒA TIỀN', () => {
  const bankerCards = ['10S', '7H', '6C']; // 23 (Quắc)
  const playerCards = ['10H', '8D', '5C'];  // 23 (Quắc)
  const cmp = compareHands(bankerCards, playerCards);
  assert.equal(cmp.winner, 'tie');
});

test('So sánh bài: Cái Quắc còn Con Non -> Con thắng (Cái đền tiền)', () => {
  const bankerCards = ['10S', '7H', '6C']; // 23 (Quắc)
  const playerCards = ['10H', '5D'];        // 15 (Non)
  const cmp = compareHands(bankerCards, playerCards);
  assert.equal(cmp.winner, 'player');
});

test('So sánh bài: Con Quắc còn Cái Đủ Tuổi -> Cái thắng', () => {
  const bankerCards = ['10S', '6H'];        // 16
  const playerCards = ['10H', '7D', '8C'];  // 25 (Quắc)
  const cmp = compareHands(bankerCards, playerCards);
  assert.equal(cmp.winner, 'banker');
});

test('So sánh bài: Ngũ Linh đấu Ngũ Linh -> Ít điểm hơn thắng', () => {
  const bankerCards = ['2S', '2H', '3D', '3C', '4S']; // 14
  const playerCards = ['2D', '3C', '4H', '4D', '5S']; // 18
  const cmp = compareHands(bankerCards, playerCards);
  assert.equal(cmp.winner, 'banker'); // 14 < 18 -> Cái thắng
});

test('So sánh bài: Xì Dách thắng bài thường 21 điểm', () => {
  const bankerCards = ['AS', 'KH'];         // Xì Dách (2 lá)
  const playerCards = ['10S', '5D', '6C'];   // 21 điểm (3 lá)
  const cmp = compareHands(bankerCards, playerCards);
  assert.equal(cmp.winner, 'banker');
});
