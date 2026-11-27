<?php
require_once __DIR__ . '/XiDachRules.php';

function assertTest(string $desc, bool $condition): void {
    if ($condition) {
        echo "✅ [PASS] $desc\n";
    } else {
        echo "❌ [FAIL] $desc\n";
        exit(1);
    }
}

echo "=== KIỂM ĐỊNH BỘ LUẬT XÌ DÁCH TỐ (21 STUD) — GDD v2.0 ===\n";

// 1. Xì Bàng (2 Át)
$handAA = ['AS', 'AH'];
$evAA = XiDachRules::evaluateHand($handAA);
assertTest('2 lá Át nhận diện là Xì Bàng (Tier 6)', $evAA['type'] === XiDachRules::XI_BANG && $evAA['tier'] === 6);

// 2. Xì Dách (A + K)
$handAK = ['AS', 'KD'];
$evAK = XiDachRules::evaluateHand($handAK);
assertTest('1 Át + 1 K nhận diện là Xì Dách (Tier 5)', $evAK['type'] === XiDachRules::XI_DACH && $evAK['tier'] === 5);

// 3. Ngũ Linh ít điểm hơn thắng (16 điểm > 19 điểm)
$handNL16 = ['2S', '3H', '4D', '3C', '4S']; // 16đ 5 lá
$handNL19 = ['2S', '4H', '4D', '4C', '5S']; // 19đ 5 lá
assertTest('Ngũ Linh 16 điểm thắng Ngũ Linh 19 điểm', XiDachRules::compareTwoHands($handNL16, $handNL19) > 0);

// 4. Bộ 21 Đặc Biệt (Sảnh 6-7-8 hoặc Sám cô 7-7-7)
$hand678 = ['6S', '7H', '8D']; // 21đ sảnh
$ev678 = XiDachRules::evaluateHand($hand678);
assertTest('3 lá 6-7-8 nhận diện là Bộ 21 Đặc Biệt (Tier 3)', $ev678['type'] === XiDachRules::BO_21_DAC_BIET);

$hand777 = ['7S', '7H', '7D']; // 21đ sám cô
$ev777 = XiDachRules::evaluateHand($hand777);
assertTest('3 lá 7-7-7 nhận diện là Bộ 21 Đặc Biệt (Tier 3)', $ev777['type'] === XiDachRules::BO_21_DAC_BIET);

// Bộ 21 Đặc Biệt thắng 21 điểm thường (Tier 3 > Tier 2)
$hand21Normal = ['10S', '5H', '6D']; // 21đ thường
assertTest('Bộ 21 Đặc Biệt (6-7-8) thắng 21 điểm thường (10-5-6)', XiDachRules::compareTwoHands($hand678, $hand21Normal) > 0);

// 5. Phá hòa số lá: 2 lá 20 điểm thắng 3 lá 20 điểm
$hand20_2cards = ['10S', 'KD'];        // 20đ (2 lá)
$hand20_3cards = ['10H', '5D', '5C'];  // 20đ (3 lá)
assertTest('Cùng 20 điểm: 2 lá thắng 3 lá', XiDachRules::compareTwoHands($hand20_2cards, $hand20_3cards) > 0);

// 6. Phá hòa chất: Cùng 2 lá 20 điểm, Bích (♠) thắng Cơ (♥)
$hand20_Spade = ['10S', '10C']; // Lá cao nhất là 10 Bích (Spade = 4)
$hand20_Heart = ['10H', '10D']; // Lá cao nhất là 10 Cơ (Heart = 3)
assertTest('Cùng 2 lá 20 điểm: 10 Bích thắng 10 Cơ', XiDachRules::compareTwoHands($hand20_Spade, $hand20_Heart) > 0);

// 7. Thắng trắng nhờ Tố Láo (Tất cả đối thủ Úp Bỏ)
$activePlayers = [
    ['seatIndex' => 0, 'cards' => ['2S', '3D'], 'hasFolded' => true],
    ['seatIndex' => 1, 'cards' => ['10S', '10D', '5C'], 'hasFolded' => false], // Quắc 25đ nhưng đối thủ đã úp hết!
    ['seatIndex' => 2, 'cards' => ['7S', '8D'], 'hasFolded' => true]
];
$settleBluff = XiDachRules::settleShowdown(10000, 1000, $activePlayers);
assertTest('Tố Láo: Ăn 100% Pot khi tất cả đối thủ Úp Bỏ (kể cả khi Quắc)', $settleBluff['type'] === 'BLUFF_WIN' && $settleBluff['winners'][0]['seatIndex'] === 1);

// 8. Chia Hũ bài thường (Top 1: 70%, Top 2: 30%)
$playersNormal = [
    ['seatIndex' => 0, 'cards' => ['10S', '9D'], 'hasFolded' => false], // 19đ (Hạng 1)
    ['seatIndex' => 1, 'cards' => ['10H', '8D'], 'hasFolded' => false], // 18đ (Hạng 2)
    ['seatIndex' => 2, 'cards' => ['10C', '6S'], 'hasFolded' => false]  // 16đ (Hạng 3)
];
$settleNormal = XiDachRules::settleShowdown(100000, 10000, $playersNormal);
assertTest('Chia Hũ thường: Top 1 ăn 70%, Top 2 ăn 30%', 
    $settleNormal['type'] === 'NORMAL_WIN' && 
    $settleNormal['winners'][0]['sharePercent'] === 70 && 
    $settleNormal['winners'][1]['sharePercent'] === 30
);

// 9. Cả bàn cùng Quắc -> Jackpot Rollover
$playersAllBust = [
    ['seatIndex' => 0, 'cards' => ['10S', '10D', '5C'], 'hasFolded' => false], // 25đ Quắc
    ['seatIndex' => 1, 'cards' => ['9S', '8D', '6C'], 'hasFolded' => false]    // 23đ Quắc
];
$settleJackpot = XiDachRules::settleShowdown(50000, 5000, $playersAllBust);
assertTest('Cả bàn cùng Quắc: Hũ Vàng cộng dồn thành Jackpot', $settleJackpot['type'] === 'JACKPOT_ROLLOVER' && $settleJackpot['jackpotRollover'] === 50000);

echo "\n🎉 TẤT CẢ 9/9 TEST CASES CỦA GDD v2.0 ĐÃ VƯỢT QUA 100%!\n";
