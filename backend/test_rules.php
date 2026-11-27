<?php
require_once __DIR__ . '/XiDachRules.php';

echo "Running PHP XiDachRules Tests...\n";

// 1. Kiểm tra bộ bài 52 lá
$deck = XiDachRules::createDeck();
assert(count($deck) === 52, 'Deck must have 52 cards');

// 2. Xì Bàng
$res = XiDachRules::evaluateHand(['AS', 'AD']);
assert($res['type'] === XiDachRules::XI_BANG, '2 Aces must be XI_BANG');
assert($res['canStand'] === true, 'XI_BANG must stand');

// 3. Xì Dách
$res = XiDachRules::evaluateHand(['AS', '10H']);
assert($res['type'] === XiDachRules::XI_DACH, 'A + 10 must be XI_DACH');

// 4. Ngũ Linh
$res = XiDachRules::evaluateHand(['2S', '3H', '4D', '2C', '5S']);
assert($res['type'] === XiDachRules::NGU_LINH, '5 cards <= 21 must be NGU_LINH');
assert($res['score'] === 16, 'Score must be 16');

// 5. Cả Cái và Con cùng Quắc = HÒA TIỀN
$cmp = XiDachRules::compareHands(['10S', '7H', '6C'], ['10H', '8D', '5C']);
assert($cmp['winner'] === 'tie', 'Both busted must be TIE');

// 6. Cái Quắc còn Con Non -> Con thắng
$cmp = XiDachRules::compareHands(['10S', '7H', '6C'], ['10H', '5D']);
assert($cmp['winner'] === 'player', 'Banker bust vs Non player: Player must win');

// 7. Con Quắc còn Cái Đủ tuổi -> Cái thắng
$cmp = XiDachRules::compareHands(['10S', '6H'], ['10H', '7D', '8C']);
assert($cmp['winner'] === 'banker', 'Player bust vs normal banker: Banker must win');

// 8. Đủ tuổi Cái (15đ) vs Con (16đ)
$resP = XiDachRules::evaluateHand(['10S', '5H'], false);
assert($resP['type'] === XiDachRules::NON, 'Player with 15 is NON');
assert($resP['canStand'] === false, 'Player with 15 cannot stand');

$resB = XiDachRules::evaluateHand(['10S', '5H'], true);
assert($resB['type'] === XiDachRules::DU_TUOI, 'Banker with 15 is DU_TUOI');
assert($resB['canStand'] === true, 'Banker with 15 can stand');

echo "✅ All 8 PHP Unit Test Cases PASSED 100%!\n";
