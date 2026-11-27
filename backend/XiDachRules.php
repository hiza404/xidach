<?php
/**
 * XiDachRules.php - Bộ luật Xì Dách Tố (21 Stud / Đấu Trí 21) - GDD v2.0
 * Hỗ trợ so bài nhiều người chơi, Bộ 21 Đặc Biệt (6-7-8, 7-7-7), Phá hòa chất bài, và Chia Hũ Pot (70/30).
 */

class XiDachRules {
    public const XI_BANG = 'XI_BANG';               // 2 lá Át (Hạng 1)
    public const XI_DACH = 'XI_DACH';               // 1 Át + 1 lá 10, J, Q, K (Hạng 2)
    public const NGU_LINH = 'NGU_LINH';             // 5 lá có tổng <= 21 (Hạng 3, ít điểm hơn thắng)
    public const BO_21_DAC_BIET = 'BO_21_DAC_BIET'; // 3 lá tạo Sảnh (6-7-8) hoặc Sám cô (7-7-7) = 21đ (Hạng 4)
    public const DU_TUOI = 'DU_TUOI';               // 16-21 điểm (Hạng 5)
    public const NON = 'NON';                       // Dưới 16 điểm (Bài Non)
    public const QUAC = 'QUAC';                     // Trên 21 điểm (Quắc)

    // Thứ tự chất bài phá hòa: Bích (♠) > Cơ (♥) > Rô (♦) > Nhép (♣)
    public const SUIT_RANKS = [
        'spade' => 4,
        'heart' => 3,
        'diamond' => 2,
        'club' => 1
    ];

    public const SUITS = ['spade', 'club', 'diamond', 'heart'];
    public const RANKS = [
        ['value' => 1, 'name' => 'A'],
        ['value' => 2, 'name' => '2'],
        ['value' => 3, 'name' => '3'],
        ['value' => 4, 'name' => '4'],
        ['value' => 5, 'name' => '5'],
        ['value' => 6, 'name' => '6'],
        ['value' => 7, 'name' => '7'],
        ['value' => 8, 'name' => '8'],
        ['value' => 9, 'name' => '9'],
        ['value' => 10, 'name' => '10'],
        ['value' => 11, 'name' => 'J'],
        ['value' => 12, 'name' => 'Q'],
        ['value' => 13, 'name' => 'K']
    ];

    public static function createDeck(): array {
        $deck = [];
        foreach (self::SUITS as $suit) {
            foreach (self::RANKS as $rank) {
                $deck[] = [
                    'id' => $rank['name'] . '_' . $suit,
                    'rank' => $rank['value'],
                    'name' => $rank['name'],
                    'suit' => $suit
                ];
            }
        }
        return $deck;
    }

    public static function shuffleDeck(array $deck): array {
        $shuffled = $deck;
        shuffle($shuffled);
        return $shuffled;
    }

    public static function parseCard(mixed $card): array {
        if (is_string($card)) {
            $suitChar = strtoupper(substr($card, -1));
            $rankStr = strtoupper(substr($card, 0, -1));
            $suitMap = ['S' => 'spade', 'C' => 'club', 'D' => 'diamond', 'H' => 'heart'];
            $suit = $suitMap[$suitChar] ?? 'spade';

            $rankVal = match ($rankStr) {
                'A' => 1,
                'J' => 11,
                'Q' => 12,
                'K' => 13,
                default => (int)$rankStr
            };

            return [
                'id' => $rankStr . '_' . $suit,
                'rank' => $rankVal,
                'name' => $rankStr,
                'suit' => $suit
            ];
        }
        return $card;
    }

    /**
     * Tính điểm tối ưu linh hoạt cho lá Át (A)
     */
    public static function calculateBestScore(array $cards): int {
        $parsed = array_map([self::class, 'parseCard'], $cards);
        $count = count($parsed);
        if ($count === 0) return 0;

        $aceCount = 0;
        $baseScore = 0;

        foreach ($parsed as $c) {
            if ($c['rank'] === 1) {
                $aceCount++;
            } else {
                $baseScore += ($c['rank'] >= 10) ? 10 : $c['rank'];
            }
        }

        if ($aceCount === 0) {
            return $baseScore;
        }

        // Trường hợp 2 lá
        if ($count === 2) {
            if ($aceCount === 2) return 22; // Xì Bàng
            $options = [$baseScore + 11, $baseScore + 10, $baseScore + 1];
            $valid = array_filter($options, fn($s) => $s <= 21);
            return count($valid) > 0 ? max($valid) : min($options);
        }

        // Trường hợp 3 đến 5 lá
        $options = [10, 1, 11];
        $possibleTotals = [$baseScore];

        for ($i = 0; $i < $aceCount; $i++) {
            $nextTotals = [];
            foreach ($possibleTotals as $total) {
                foreach ($options as $opt) {
                    $nextTotals[] = $total + $opt;
                }
            }
            $possibleTotals = array_unique($nextTotals);
        }

        $valid = array_filter($possibleTotals, fn($s) => $s <= 21);
        return count($valid) > 0 ? max($valid) : min($possibleTotals);
    }

    /**
     * Kiểm tra "Bộ 21 Đặc Biệt" (GDD v2.0): 3 lá đạt 21 điểm dạng Sảnh (6-7-8) hoặc Sám cô (7-7-7)
     */
    public static function isSpecial21(array $parsedCards): bool {
        if (count($parsedCards) !== 3) return false;
        $score = self::calculateBestScore($parsedCards);
        if ($score !== 21) return false;

        $ranks = array_map(fn($c) => $c['rank'], $parsedCards);
        sort($ranks);

        // 1. Sám cô 7-7-7 (7 * 3 = 21)
        if ($ranks[0] === 7 && $ranks[1] === 7 && $ranks[2] === 7) {
            return true;
        }

        // 2. Sảnh 3 lá liền kề tổng 21: (6, 7, 8) -> 6 + 7 + 8 = 21
        if ($ranks[0] === 6 && $ranks[1] === 7 && $ranks[2] === 8) {
            return true;
        }

        return false;
    }

    /**
     * Tìm chất bài và điểm cao nhất của lá bài cao điểm nhất trong tụ bài
     */
    public static function getHighestCardSuit(array $parsedCards): int {
        $bestSuitRank = 0;
        $highestCardVal = -1;

        foreach ($parsedCards as $c) {
            $val = ($c['rank'] >= 10) ? 10 : ($c['rank'] === 1 ? 11 : $c['rank']);
            $sRank = self::SUIT_RANKS[$c['suit']] ?? 1;

            if ($val > $highestCardVal) {
                $highestCardVal = $val;
                $bestSuitRank = $sRank;
            } elseif ($val === $highestCardVal && $sRank > $bestSuitRank) {
                $bestSuitRank = $sRank;
            }
        }
        return $bestSuitRank;
    }

    /**
     * Đánh giá chi tiết thế bài theo chuẩn GDD v2.0
     */
    public static function evaluateHand(array $cards): array {
        $parsed = array_map([self::class, 'parseCard'], $cards);
        $count = count($parsed);

        if ($count < 2) {
            return [
                'type' => self::NON,
                'score' => 0,
                'tier' => 0,
                'description' => 'Chưa đủ bài',
                'canStand' => false,
                'isSpecial' => false
            ];
        }

        // 1. Cấp 6: Xì Bàng (2 lá Át)
        if ($count === 2) {
            $aceCount = count(array_filter($parsed, fn($c) => $c['rank'] === 1));
            if ($aceCount === 2) {
                return [
                    'type' => self::XI_BANG,
                    'score' => 22,
                    'tier' => 6,
                    'description' => 'Xì Bàng (Thắng Tuyệt Đối)',
                    'canStand' => true,
                    'isSpecial' => true,
                    'instantBonus' => 0.5
                ];
            }
            // 2. Cấp 5: Xì Dách (1 Át + 10/J/Q/K)
            if ($aceCount === 1) {
                $other = current(array_filter($parsed, fn($c) => $c['rank'] !== 1));
                if ($other && $other['rank'] >= 10) {
                    return [
                        'type' => self::XI_DACH,
                        'score' => 21,
                        'tier' => 5,
                        'description' => 'Xì Dách',
                        'canStand' => true,
                        'isSpecial' => true,
                        'instantBonus' => 0
                    ];
                }
            }
        }

        // 3. Cấp 4: Ngũ Linh (5 lá <= 21 điểm, ít điểm hơn thắng)
        if ($count === 5) {
            $score = self::calculateBestScore($parsed);
            if ($score <= 21) {
                return [
                    'type' => self::NGU_LINH,
                    'score' => $score,
                    'tier' => 4,
                    'description' => "Ngũ Linh ({$score} điểm)",
                    'canStand' => true,
                    'isSpecial' => true,
                    'instantBonus' => 0.5
                ];
            }
        }

        // 4. Cấp 3: Bộ 21 Đặc Biệt (Sảnh 6-7-8 hoặc Sám cô 7-7-7)
        if (self::isSpecial21($parsed)) {
            return [
                'type' => self::BO_21_DAC_BIET,
                'score' => 21,
                'tier' => 3,
                'description' => 'Bộ 21 Đặc Biệt (Sảnh/Sám 21đ)',
                'canStand' => true,
                'isSpecial' => true,
                'instantBonus' => 0
            ];
        }

        // 5. Cấp 2: Điểm thường (16 - 21 điểm) hoặc Quắc / Non
        $score = self::calculateBestScore($parsed);

        if ($score > 21) {
            return [
                'type' => self::QUAC,
                'score' => $score,
                'tier' => 1,
                'description' => "Quắc ({$score}đ) - Bí Mật",
                'canStand' => false,
                'isSpecial' => false,
                'isBusted' => true
            ];
        }

        if ($score >= 16) {
            return [
                'type' => self::DU_TUOI,
                'score' => $score,
                'tier' => 2,
                'cardCount' => $count,
                'highestSuitRank' => self::getHighestCardSuit($parsed),
                'description' => "{$score} điểm (Đủ tuổi)",
                'canStand' => true,
                'isSpecial' => false
            ];
        }

        return [
            'type' => self::NON,
            'score' => $score,
            'tier' => 1,
            'description' => "{$score} điểm (Non)",
            'canStand' => false,
            'isSpecial' => false
        ];
    }

    /**
     * So sánh sức mạnh 2 bộ bài để phân định thứ bậc (Trả về >0 nếu A thắng, <0 nếu B thắng, =0 nếu hòa tuyệt đối)
     */
    public static function compareTwoHands(array $handA, array $handB): int {
        $evA = self::evaluateHand($handA);
        $evB = self::evaluateHand($handB);

        // So sánh theo Tier (Cấp độ bài)
        if ($evA['tier'] !== $evB['tier']) {
            return $evA['tier'] <=> $evB['tier'];
        }

        // Cả 2 cùng Quắc hoặc cùng Non -> hòa nhau ở nhóm thua
        if ($evA['tier'] === 1) {
            return 0;
        }

        // Cả 2 cùng Ngũ Linh: Ít điểm hơn thắng! (Ngũ Linh 16 > Ngũ Linh 19)
        if ($evA['type'] === self::NGU_LINH && $evB['type'] === self::NGU_LINH) {
            return $evB['score'] <=> $evA['score']; // Đảo ngược so sánh: ít hơn là lớn hơn
        }

        // Cùng Điểm Thường (16 - 21):
        if ($evA['type'] === self::DU_TUOI && $evB['type'] === self::DU_TUOI) {
            // 1. So điểm số trước (ai cao hơn thắng)
            if ($evA['score'] !== $evB['score']) {
                return $evA['score'] <=> $evB['score'];
            }
            // 2. Bằng điểm: Người ít lá bài hơn thắng (2 lá 20đ thắng 3 lá 20đ)
            $countA = count($handA);
            $countB = count($handB);
            if ($countA !== $countB) {
                return $countB <=> $countA; // Ít lá hơn thắng
            }
            // 3. Vẫn bằng số lá: So chất lá bài cao nhất (Bích > Cơ > Rô > Nhép)
            $suitA = self::getHighestCardSuit(array_map([self::class, 'parseCard'], $handA));
            $suitB = self::getHighestCardSuit(array_map([self::class, 'parseCard'], $handB));
            return $suitA <=> $suitB;
        }

        return 0;
    }

    /**
     * Phân định kết quả và chia Hũ Pot cho toàn bàn (Theo chuẩn GDD v2.0)
     * Trả về bảng xếp hạng, tỷ lệ chia Pot (70/30 hoặc 100%), Thưởng Nóng, và Jackpot tích lũy.
     */
    public static function settleShowdown(int $pot, int $ante, array $activePlayers): array {
        // activePlayers = [['seatIndex' => 0, 'cards' => [...], 'hasFolded' => false], ...]
        $contenders = array_filter($activePlayers, fn($p) => empty($p['hasFolded']));

        // Nếu chỉ còn 1 người trụ lại (Tất cả đối thủ đã Úp Bỏ) -> THẮNG TRẮNG 100% POT (Không cần mở bài)
        if (count($contenders) === 1) {
            $winner = reset($contenders);
            $rake = (int)floor($pot * 0.05);
            $netPot = $pot - $rake;
            return [
                'type' => 'BLUFF_WIN',
                'description' => 'Thắng trắng nhờ Tố Láo (Tất cả đối thủ đã Úp Bỏ)!',
                'rake' => $rake,
                'jackpotRollover' => 0,
                'winners' => [
                    [
                        'seatIndex' => $winner['seatIndex'],
                        'rank' => 1,
                        'payout' => $netPot,
                        'sharePercent' => 100,
                        'bonusPayout' => 0,
                        'eval' => self::evaluateHand($winner['cards'])
                    ]
                ]
            ];
        }

        // Đánh giá tất cả bài chưa úp bỏ
        $ranked = [];
        foreach ($contenders as $c) {
            $ev = self::evaluateHand($c['cards']);
            $ranked[] = [
                'seatIndex' => $c['seatIndex'],
                'cards' => $c['cards'],
                'eval' => $ev
            ];
        }

        // Sắp xếp người chơi từ cao xuống thấp
        usort($ranked, function ($a, $b) {
            return self::compareTwoHands($b['cards'], $a['cards']);
        });

        // Kiểm tra xem có ai đủ điều kiện hợp lệ không (loại bỏ Non và Quắc)
        $validContenders = array_filter($ranked, fn($r) => $r['eval']['tier'] >= 2);

        // Trường hợp cả bàn đều Quắc hoặc Non -> TOÀN BỘ POT TÍCH LŨY THÀNH JACKPOT CHO VÁN SAU
        if (empty($validContenders)) {
            return [
                'type' => 'JACKPOT_ROLLOVER',
                'description' => 'Cả bàn đều Quắc hoặc Bài Non! Hũ Vàng được cộng dồn sang ván tiếp theo!',
                'rake' => 0,
                'jackpotRollover' => $pot,
                'winners' => []
            ];
        }

        $validContenders = array_values($validContenders);
        $top1 = $validContenders[0];
        $rake = (int)floor($pot * 0.05);
        $netPot = $pot - $rake;

        $payouts = [];

        // Trường hợp 1: Thắng bằng BÀI ĐẶC BIỆT (Xì Bàng, Xì Dách, Ngũ Linh, Bộ 21 Đặc Biệt)
        if (!empty($top1['eval']['isSpecial'])) {
            $bonusTotal = 0;
            // Xì Bàng hoặc Ngũ Linh: Thưởng Nóng trích 0.5x Ante từ mỗi người thua
            if (!empty($top1['eval']['instantBonus'])) {
                $loserCount = count($activePlayers) - 1;
                $bonusTotal = (int)floor($loserCount * ($ante * $top1['eval']['instantBonus']));
            }

            $payouts[] = [
                'seatIndex' => $top1['seatIndex'],
                'rank' => 1,
                'payout' => $netPot,
                'sharePercent' => 100,
                'bonusPayout' => $bonusTotal,
                'eval' => $top1['eval']
            ];

            return [
                'type' => 'SPECIAL_WIN',
                'description' => "Thắng Tuyệt Đối: {$top1['eval']['description']} ăn trọn 100% Hũ!",
                'rake' => $rake,
                'jackpotRollover' => 0,
                'winners' => $payouts
            ];
        }

        // Trường hợp 2: Thắng bằng ĐIỂM THƯỜNG (Top 1: 70%, Top 2: 30%)
        if (count($validContenders) >= 2) {
            $top2 = $validContenders[1];
            $payout1 = (int)floor($netPot * 0.70);
            $payout2 = $netPot - $payout1;

            $payouts[] = [
                'seatIndex' => $top1['seatIndex'],
                'rank' => 1,
                'payout' => $payout1,
                'sharePercent' => 70,
                'bonusPayout' => 0,
                'eval' => $top1['eval']
            ];
            $payouts[] = [
                'seatIndex' => $top2['seatIndex'],
                'rank' => 2,
                'payout' => $payout2,
                'sharePercent' => 30,
                'bonusPayout' => 0,
                'eval' => $top2['eval']
            ];

            return [
                'type' => 'NORMAL_WIN',
                'description' => "Hạng 1 ({$top1['eval']['description']}) ăn 70%, Hạng 2 ({$top2['eval']['description']}) ăn 30% Hũ!",
                'rake' => $rake,
                'jackpotRollover' => 0,
                'winners' => $payouts
            ];
        }

        // Chỉ có 1 người hợp lệ duy nhất -> Ăn trọn 100%
        $payouts[] = [
            'seatIndex' => $top1['seatIndex'],
            'rank' => 1,
            'payout' => $netPot,
            'sharePercent' => 100,
            'bonusPayout' => 0,
            'eval' => $top1['eval']
        ];

        return [
            'type' => 'SOLO_WIN',
            'description' => "Chỉ có duy nhất {$top1['eval']['description']} đủ tuổi! Ăn trọn 100% Hũ!",
            'rake' => $rake,
            'jackpotRollover' => 0,
            'winners' => $payouts
        ];
    }
}
