<?php
require_once __DIR__ . '/XiDachRules.php';

/**
 * GameManager.php - Bộ quản lý bàn chơi Xì Dách Tố (21 Stud / Đấu Trí 21) - GDD v3.0
 * Vòng lặp đấu trí chuẩn ~3,5 – 4 phút/ván:
 * 1. Góp Sàn & Chia 2 Lá Đầu + Chọn Lá Ngửa (15s)
 * 2. Vòng Tố Mở Màn - 2 Lá (~50s)
 * 3. Vòng Rút & Tố - Lá Thứ 3 (~50-60s)
 * 4. Vòng Rút & Tố - Lá Thứ 4 (~50-60s)
 * 5. Vòng Rút & Tố - Lá Thứ 5 Chốt Hạ (~45-60s)
 * 6. Mở Bài & Chia Hũ Pot (15s)
 */
class GameManager {
    private string $storageFile;

    public const BOT_PERSONALITIES = [
        ['name' => 'A. Phong', 'type' => 'MAU_LIEU', 'avatar' => "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'><rect width='64' height='64' fill='%23c0392b' rx='10'/><circle cx='32' cy='24' r='13' fill='%23f1c40f'/><path d='M12 58 C12 40 22 36 32 36 C42 36 52 40 52 58 Z' fill='%232c3e50'/></svg>"],
        ['name' => 'Phương Thảo', 'type' => 'CAN_TRONG', 'avatar' => "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'><rect width='64' height='64' fill='%2327ae60' rx='10'/><circle cx='32' cy='24' r='13' fill='%23f5b7b1'/><path d='M12 58 C12 40 22 36 32 36 C42 36 52 40 52 58 Z' fill='%238e44ad'/></svg>"],
        ['name' => 'Bách Nhát Gan', 'type' => 'NHAT_GAN', 'avatar' => "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'><rect width='64' height='64' fill='%232980b9' rx='10'/><circle cx='32' cy='24' r='13' fill='%23f39c12'/><path d='M12 58 C12 40 22 36 32 36 C42 36 52 40 52 58 Z' fill='%2334495e'/></svg>"],
        ['name' => 'Thuần Biến Ảo', 'type' => 'BIEN_AO', 'avatar' => "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'><rect width='64' height='64' fill='%238e44ad' rx='10'/><circle cx='32' cy='24' r='13' fill='%23f1c40f'/><path d='M12 58 C12 40 22 36 32 36 C42 36 52 40 52 58 Z' fill='%23e67e22'/></svg>"],
        ['name' => 'Hoàng Tân Thủ', 'type' => 'TAN_THU', 'avatar' => "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'><rect width='64' height='64' fill='%23f39c12' rx='10'/><circle cx='32' cy='24' r='13' fill='%23fad7a0'/><path d='M12 58 C12 40 22 36 32 36 C42 36 52 40 52 58 Z' fill='%2316a085'/></svg>"]
    ];

    public function __construct() {
        $dataDir = dirname(__DIR__) . '/data';
        if (!is_dir($dataDir)) {
            mkdir($dataDir, 0777, true);
        }
        $this->storageFile = $dataDir . '/rooms_v2.json';
    }

    private function loadRooms(): array {
        if (!file_exists($this->storageFile)) {
            return $this->initDefaultRooms();
        }
        $content = file_get_contents($this->storageFile);
        $rooms = json_decode($content, true);
        return is_array($rooms) ? $rooms : $this->initDefaultRooms();
    }

    private function saveRooms(array $rooms): void {
        file_put_contents($this->storageFile, json_encode($rooms, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
    }

    private function initDefaultRooms(): array {
        $rooms = [
            'room_chilang' => [
                'id' => 'room_chilang',
                'name' => 'Quán Trà Đá',
                'ante' => 25,
                'pot' => 0,
                'jackpot' => 0,
                'state' => 'WAITING',
                'roundNumber' => 1,
                'roundName' => 'Góp Sàn & Chọn Lá Ngửa',
                'currentTurnSeat' => -1,
                'turnDeadline' => 0,
                'botActionTime' => 0,
                'currentHighestBet' => 25,
                'deck' => [],
                'seats' => array_fill(0, 6, null),
                'hands' => array_fill(0, 6, []),
                'faceUpIndices' => array_fill(0, 6, 1),
                'hasStood' => array_fill(0, 6, false),
                'hasFolded' => array_fill(0, 6, false),
                'bets' => array_fill(0, 6, 0),
                'totalInvested' => array_fill(0, 6, 0),
                'seatActions' => array_fill(0, 6, ''),
                'hasActedThisRound' => array_fill(0, 6, false),
                'hasDrawnThisRound' => array_fill(0, 6, false),
                'results' => null
            ]
        ];
        $this->saveRooms($rooms);
        return $rooms;
    }

    public function quickJoin(array $player): array {
        $rooms = $this->loadRooms();
        $roomId = 'room_chilang';
        $room = $rooms[$roomId] ?? $this->initDefaultRooms()[$roomId];

        $userSeat = 3;
        $room['seats'][$userSeat] = [
            'id' => $player['id'],
            'name' => $player['name'] ?? 'Siêu Yêu Anh',
            'avatar' => $player['avatar'] ?? "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'><rect width='64' height='64' fill='%2334495e' rx='10'/><circle cx='32' cy='24' r='13' fill='%23f39c12'/><path d='M12 58 C12 40 22 36 32 36 C42 36 52 40 52 58 Z' fill='%23e74c3c'/></svg>",
            'gold' => (int)($player['gold'] ?? 50000),
            'isBot' => false
        ];

        // Lấp đầy 5 ghế bằng Bot AI
        $botSeats = [0, 1, 2, 4, 5];
        foreach ($botSeats as $idx => $s) {
            $botConfig = self::BOT_PERSONALITIES[$idx % count(self::BOT_PERSONALITIES)];
            $room['seats'][$s] = [
                'id' => 'bot_' . $s,
                'name' => $botConfig['name'],
                'personality' => $botConfig['type'],
                'avatar' => $botConfig['avatar'],
                'gold' => 50000 + rand(1000, 20000),
                'isBot' => true
            ];
        }

        // Luôn luôn khởi động ván mới khi người chơi Vào Bàn chơi
        $this->startAnteAndDeal($room);

        $rooms[$roomId] = $room;
        $this->saveRooms($rooms);

        return [
            'success' => true,
            'roomId' => $roomId,
            'seatIndex' => $userSeat,
            'room' => $this->filterRoomForPlayer($room, $player['id'])
        ];
    }

    /**
     * BƯỚC 1: GÓP SÀN & CHIA 2 LÁ ĐẦU + CHỌN LÁ NGỬA (15 giây)
     */
    private function startAnteAndDeal(array &$room): void {
        $room['state'] = 'ANTE_DEAL';
        $room['roundNumber'] = 1;
        $room['roundName'] = 'Góp Sàn & Nặn Bài (30s)';
        $room['turnDeadline'] = time() + 30;
        $room['botActionTime'] = 0;
        $room['deck'] = XiDachRules::shuffleDeck(XiDachRules::createDeck());
        $room['hands'] = array_fill(0, 6, []);
        $room['hasStood'] = array_fill(0, 6, false);
        $room['hasFolded'] = array_fill(0, 6, false);
        $room['faceUpIndices'] = array_fill(0, 6, 1);
        $room['bets'] = array_fill(0, 6, 0);
        $room['totalInvested'] = array_fill(0, 6, 0);
        $room['seatActions'] = array_fill(0, 6, '');
        $room['hasActedThisRound'] = array_fill(0, 6, false);
        $room['hasDrawnThisRound'] = array_fill(0, 6, false);
        $room['raiseCountThisRound'] = 0;
        $room['currentHighestBet'] = $room['ante'];
        $room['results'] = null;
        $room['currentTurnSeat'] = -1;

        $room['pot'] = $room['jackpot'];
        $room['jackpot'] = 0;

        for ($s = 0; $s < 6; $s++) {
            if (!empty($room['seats'][$s])) {
                $room['seats'][$s]['gold'] -= $room['ante'];
                $room['bets'][$s] = $room['ante'];
                $room['totalInvested'][$s] = $room['ante'];
                $room['pot'] += $room['ante'];

                $room['hands'][$s][] = array_pop($room['deck']);
                $room['hands'][$s][] = array_pop($room['deck']);

                // Bot chọn lật lá có điểm nhỏ hơn hoặc lá bài chiến thuật
                if (!empty($room['seats'][$s]['isBot'])) {
                    $c0 = $room['hands'][$s][0]['rank'] ?? 10;
                    $c1 = $room['hands'][$s][1]['rank'] ?? 10;
                    $room['faceUpIndices'][$s] = ($c0 <= $c1) ? 0 : 1;
                }

                $room['seatActions'][$s] = 'Góp sàn ' . $room['ante'] . ' xu';
            }
        }
    }

    /**
     * Người chơi chọn lật ngửa lá bài 1 hoặc 2 (GDD v3.0)
     */
    public function selectFaceUpCard(string $roomId, int $seatIdx, int $cardIdx): array {
        $rooms = $this->loadRooms();
        $room = &$rooms[$roomId];
        if (!$room || $room['state'] !== 'ANTE_DEAL') {
            return ['success' => false, 'message' => 'Chỉ được chọn lá ngửa trong giai đoạn góp sàn'];
        }

        $room['faceUpIndices'][$seatIdx] = ($cardIdx === 0) ? 0 : 1;
        $this->saveRooms($rooms);
        return ['success' => true, 'faceUpIndex' => $room['faceUpIndices'][$seatIdx]];
    }

    public function swapCard(string $roomId, int $seatIdx): array {
        $rooms = $this->loadRooms();
        $room = &$rooms[$roomId];
        if (!$room || $room['state'] !== 'ANTE_DEAL') {
            return ['success' => false, 'message' => 'Chỉ được đổi bài trong giai đoạn góp sàn'];
        }

        $room['faceUpIndices'][$seatIdx] = ($room['faceUpIndices'][$seatIdx] === 1) ? 0 : 1;
        $this->saveRooms($rooms);
        return ['success' => true, 'faceUpIndex' => $room['faceUpIndices'][$seatIdx]];
    }

    /**
     * Tìm người có lá ngửa cao nhất để bắt đầu vòng Tố (Bích > Cơ > Rô > Nhép)
     */
    private function getHighestFaceUpStarter(array $room): int {
        $starter = 0;
        $bestScore = -1;
        for ($s = 0; $s < 6; $s++) {
            if (!empty($room['seats'][$s]) && empty($room['hasFolded'][$s])) {
                $idx = $room['faceUpIndices'][$s] ?? 1;
                $card = $room['hands'][$s][$idx] ?? null;
                if ($card) {
                    $score = $card['rank'] * 10 + (XiDachRules::SUIT_RANKS[$card['suit']] ?? 0);
                    if ($score > $bestScore) {
                        $bestScore = $score;
                        $starter = $s;
                    }
                }
            }
        }
        return $starter;
    }

    /**
     * BƯỚC 2: VÒNG TỐ MỞ MÀN — TẠI 2 LÁ ĐẦU (~50 giây)
     */
    private function startRound2Betting(array &$room): void {
        $room['state'] = 'ROUND_2_BETTING';
        $room['roundNumber'] = 2;
        $room['roundName'] = 'Vòng Tố 1 (2 Lá)';
        $room['bets'] = array_fill(0, 6, 0);
        $room['currentHighestBet'] = 0;
        $room['raiseCountThisRound'] = 0;
        $room['hasActedThisRound'] = array_fill(0, 6, false);
        $room['hasDrawnThisRound'] = array_fill(0, 6, false);

        $starter = $this->getHighestFaceUpStarter($room);
        $room['currentTurnSeat'] = $starter;
        $room['turnDeadline'] = time() + 15;
        $room['botActionTime'] = time() + rand(3, 5);
        $room['seatActions'][$starter] = 'Đang suy nghĩ...';
    }

    /**
     * BƯỚC 3, 4, 5: CÁC VÒNG RÚT & TỐ TUẦN TỰ (Lá 3, Lá 4, Lá 5 Chốt Hạ)
     */
    private function startNextHitBetRound(array &$room, int $cardTarget): void {
        // Kiểm tra xem chỉ còn 1 người trụ lại không
        $activeNonFolded = array_filter(array_keys($room['seats']), fn($s) => !empty($room['seats'][$s]) && empty($room['hasFolded'][$s]));
        if (count($activeNonFolded) <= 1) {
            $this->startShowdownAndPayout($room);
            return;
        }

        // Kiểm tra xem tất cả người chơi còn lại đã dằn bài chưa
        $allStood = true;
        foreach ($activeNonFolded as $s) {
            if (empty($room['hasStood'][$s])) {
                $allStood = false;
                break;
            }
        }

        if ($allStood && $cardTarget >= 4) {
            // Mọi người đều đã dằn bài -> Tiến thẳng vào Showdown
            $this->startShowdownAndPayout($room);
            return;
        }

        $room['roundNumber'] = $cardTarget;
        $room['state'] = match ($cardTarget) {
            3 => 'ROUND_3_HIT_BET',
            4 => 'ROUND_4_HIT_BET',
            5 => 'ROUND_5_HIT_BET',
            default => 'ROUND_3_HIT_BET'
        };
        $room['roundName'] = match ($cardTarget) {
            3 => 'Vòng Rút & Tố (Lá 3)',
            4 => 'Vòng Rút & Tố (Lá 4)',
            5 => 'Vòng Rút & Tố (Lá 5 - Chốt Hạ)'
        };

        $room['bets'] = array_fill(0, 6, 0);
        $room['currentHighestBet'] = 0;
        $room['raiseCountThisRound'] = 0;
        $room['hasActedThisRound'] = array_fill(0, 6, false);
        $room['hasDrawnThisRound'] = array_fill(0, 6, false);

        $starter = $this->getHighestFaceUpStarter($room);
        $room['currentTurnSeat'] = $starter;
        $room['turnDeadline'] = time() + 15;
        $room['botActionTime'] = time() + rand(3, 5);
        $room['seatActions'][$starter] = 'Đang suy nghĩ...';
    }

    /**
     * Chuyển lượt xoay vòng trong các vòng đấu trí
     */
    private function advanceTurnInRound(array &$room): void {
        $activeNonFolded = array_filter(array_keys($room['seats']), fn($s) => !empty($room['seats'][$s]) && empty($room['hasFolded'][$s]));

        if (count($activeNonFolded) <= 1) {
            $this->startShowdownAndPayout($room);
            return;
        }

        // Kiểm tra xem vòng cược đã hoàn tất chưa:
        // 1. Tất cả người chơi chưa úp bỏ đều đã có lượt hành động
        // 2. Mức cược của tất cả người chơi chưa úp bỏ đã cân bằng với currentHighestBet (HOẶC người đó đã hết xu: gold == 0)
        $roundComplete = true;
        foreach ($activeNonFolded as $s) {
            if (empty($room['hasActedThisRound'][$s])) {
                $roundComplete = false;
                break;
            }
            $gold = $room['seats'][$s]['gold'] ?? 0;
            if ($room['bets'][$s] < $room['currentHighestBet'] && $gold > 0) {
                $roundComplete = false;
                break;
            }
        }

        if ($roundComplete) {
            // Chuyển sang vòng tiếp theo
            match ($room['state']) {
                'ROUND_2_BETTING' => $this->startNextHitBetRound($room, 3),
                'ROUND_3_HIT_BET' => $this->startNextHitBetRound($room, 4),
                'ROUND_4_HIT_BET' => $this->startNextHitBetRound($room, 5),
                'ROUND_5_HIT_BET' => $this->startShowdownAndPayout($room),
                default => $this->startShowdownAndPayout($room)
            };
            return;
        }

        // Chuyển lượt sang người chơi tiếp theo theo chiều kim đồng hồ CẦN HÀNH ĐỘNG
        $curSeat = $room['currentTurnSeat'];
        $nextSeat = -1;

        for ($i = 1; $i <= 6; $i++) {
            $candidate = ($curSeat + $i) % 6;
            if (in_array($candidate, $activeNonFolded)) {
                $candGold = $room['seats'][$candidate]['gold'] ?? 0;
                $needsAction = false;
                if (empty($room['hasActedThisRound'][$candidate])) {
                    $needsAction = true;
                } elseif ($room['bets'][$candidate] < $room['currentHighestBet'] && $candGold > 0) {
                    $needsAction = true;
                }

                if ($needsAction) {
                    $nextSeat = $candidate;
                    break;
                }
            }
        }

        if ($nextSeat === -1) {
            // Không còn ai cần hành động nữa -> Vòng hoàn tất
            match ($room['state']) {
                'ROUND_2_BETTING' => $this->startNextHitBetRound($room, 3),
                'ROUND_3_HIT_BET' => $this->startNextHitBetRound($room, 4),
                'ROUND_4_HIT_BET' => $this->startNextHitBetRound($room, 5),
                'ROUND_5_HIT_BET' => $this->startShowdownAndPayout($room),
                default => $this->startShowdownAndPayout($room)
            };
        } else {
            $room['currentTurnSeat'] = $nextSeat;
            $room['turnDeadline'] = time() + 15;
            $room['botActionTime'] = time() + rand(2, 4);
            $room['seatActions'][$nextSeat] = 'Đang suy nghĩ...';
        }
    }

    /**
     * Người chơi thực hiện BƯỚC 1: RÚT 1 LÁ (HIT)
     */
    public function hit(string $roomId, int $seatIdx): array {
        $rooms = $this->loadRooms();
        $room = &$rooms[$roomId];
        if (!$room || !in_array($room['state'], ['ROUND_3_HIT_BET', 'ROUND_4_HIT_BET', 'ROUND_5_HIT_BET'])) {
            return ['success' => false, 'message' => 'Chưa tới vòng rút bài'];
        }

        if ($room['currentTurnSeat'] !== $seatIdx) {
            return ['success' => false, 'message' => 'Chưa tới lượt của bạn'];
        }

        if (!empty($room['hasDrawnThisRound'][$seatIdx])) {
            return ['success' => false, 'message' => 'Bạn đã rút bài ở vòng này'];
        }

        if (count($room['hands'][$seatIdx]) >= 5) {
            return ['success' => false, 'message' => 'Đã rút tối đa 5 lá'];
        }

        $card = array_pop($room['deck']);
        $room['hands'][$seatIdx][] = $card;
        $room['hasDrawnThisRound'][$seatIdx] = true;

        $ev = XiDachRules::evaluateHand($room['hands'][$seatIdx]);
        if (count($room['hands'][$seatIdx]) >= 5 || $ev['score'] > 21) {
            $room['hasStood'][$seatIdx] = true;
        }

        $room['seatActions'][$seatIdx] = 'Rút lá ' . count($room['hands'][$seatIdx]);
        $this->saveRooms($rooms);

        return [
            'success' => true,
            'card' => $card,
            'evaluated' => $ev,
            'canBetNow' => true
        ];
    }

    /**
     * Người chơi thực hiện BƯỚC 1: DẰN BÀI (STAND - chỉ khi >= 16 điểm)
     */
    public function stand(string $roomId, int $seatIdx): array {
        $rooms = $this->loadRooms();
        $room = &$rooms[$roomId];
        if (!$room || !in_array($room['state'], ['ROUND_3_HIT_BET', 'ROUND_4_HIT_BET', 'ROUND_5_HIT_BET'])) {
            return ['success' => false, 'message' => 'Chưa tới vòng rút bài'];
        }

        if ($room['currentTurnSeat'] !== $seatIdx) {
            return ['success' => false, 'message' => 'Chưa tới lượt của bạn'];
        }

        $ev = XiDachRules::evaluateHand($room['hands'][$seatIdx]);
        if ($ev['score'] < 16 && $ev['type'] !== XiDachRules::XI_BANG && $ev['type'] !== XiDachRules::XI_DACH) {
            return ['success' => false, 'message' => 'Chưa đủ 16 điểm (Bài Non), không thể dằn bài!'];
        }

        $room['hasStood'][$seatIdx] = true;
        $room['hasDrawnThisRound'][$seatIdx] = true;
        $room['seatActions'][$seatIdx] = 'Đã Dằn bài';

        $this->saveRooms($rooms);
        return ['success' => true, 'canBetNow' => true];
    }

    /**
     * Người chơi thực hiện BƯỚC 2: ĐẶT CƯỢC (Check / Call / Raise / Fold)
     */
    public function placeBetAction(string $roomId, int $seatIdx, string $betAction): array {
        $rooms = $this->loadRooms();
        $room = &$rooms[$roomId];
        if (!$room || !in_array($room['state'], ['ROUND_2_BETTING', 'ROUND_3_HIT_BET', 'ROUND_4_HIT_BET', 'ROUND_5_HIT_BET'])) {
            return ['success' => false, 'message' => 'Chưa tới vòng cược'];
        }

        if ($room['currentTurnSeat'] !== $seatIdx) {
            return ['success' => false, 'message' => 'Chưa tới lượt của bạn'];
        }

        $res = $this->applyBetAction($room, $seatIdx, $betAction);
        if ($res['success']) {
            $this->saveRooms($rooms);
        }
        return $res;
    }

    private function applyBetAction(array &$room, int $seatIdx, string $betAction): array {
        $ante = $room['ante'];
        $myBet = $room['bets'][$seatIdx] ?? 0;
        $highest = $room['currentHighestBet'] ?? 0;
        $diff = max(0, $highest - $myBet);
        $myGold = $room['seats'][$seatIdx]['gold'] ?? 0;

        switch ($betAction) {
            case 'check':
                if ($diff > 0) {
                    return ['success' => false, 'message' => 'Có người đã Tố trước đó, bạn phải Theo hoặc Úp Bỏ!'];
                }
                $room['seatActions'][$seatIdx] = 'Xem';
                break;

            case 'call':
                if ($diff > 0) {
                    $pay = min($diff, $myGold);
                    $room['seats'][$seatIdx]['gold'] -= $pay;
                    $room['bets'][$seatIdx] += $pay;
                    $room['totalInvested'][$seatIdx] += $pay;
                    $room['pot'] += $pay;
                    if ($pay > 0) {
                        $room['seatActions'][$seatIdx] = 'Theo ' . number_format($pay) . ' xu';
                    } else {
                        $room['seatActions'][$seatIdx] = 'Theo (Hết xu)';
                    }
                } else {
                    $room['seatActions'][$seatIdx] = 'Xem';
                }
                break;

            case 'raise_1x':
            case 'raise':
            case 'raise_2x':
                // Giới hạn số lần Tố trong một vòng: tối đa 2 lần Tố (1 Bet + 1 Re-raise)
                if (($room['raiseCountThisRound'] ?? 0) >= 2) {
                    return ['success' => false, 'message' => 'Vòng này đã đạt giới hạn Tố tối đa. Bạn chỉ có thể Theo hoặc Úp Bỏ!'];
                }

                $mult = ($betAction === 'raise_2x') ? 2 : 1;
                $raiseAmount = $ante * $mult;
                $totalPay = $diff + $raiseAmount;

                if ($myGold < $totalPay) {
                    return ['success' => false, 'message' => 'Bạn không đủ xu để Tố mức này!'];
                }

                $room['seats'][$seatIdx]['gold'] -= $totalPay;
                $room['bets'][$seatIdx] += $totalPay;
                $room['totalInvested'][$seatIdx] += $totalPay;
                $room['pot'] += $totalPay;
                $room['currentHighestBet'] = $room['bets'][$seatIdx];
                $room['raiseCountThisRound'] = ($room['raiseCountThisRound'] ?? 0) + 1;

                // Khi có người Tố, những người chơi khác CHƯA HẾT XU phải xác nhận lại
                foreach (array_keys($room['seats']) as $s) {
                    if ($s !== $seatIdx && ($room['seats'][$s]['gold'] ?? 0) > 0 && empty($room['hasFolded'][$s])) {
                        $room['hasActedThisRound'][$s] = false;
                    }
                }
                $room['seatActions'][$seatIdx] = 'Tố +' . $mult . 'x (' . number_format($raiseAmount) . ' xu)';
                break;

            case 'fold':
                $room['hasFolded'][$seatIdx] = true;
                $room['seatActions'][$seatIdx] = 'Úp Bỏ';
                break;

            default:
                return ['success' => false, 'message' => 'Hành động không hợp lệ'];
        }

        $room['hasActedThisRound'][$seatIdx] = true;
        $this->advanceTurnInRound($room);

        return ['success' => true, 'pot' => $room['pot'], 'highestBet' => $room['currentHighestBet']];
    }

    /**
     * Xử lý lượt hành động của Bot AI (theo tính cách và xác suất GDD v3.0)
     */
    private function executeBotStep(array &$room, int $seatIdx): void {
        if (empty($room['seats'][$seatIdx]['isBot'])) return;

        $bot = $room['seats'][$seatIdx];
        $type = $bot['personality'] ?? 'TAN_THU';
        $hand = &$room['hands'][$seatIdx];
        $ev = XiDachRules::evaluateHand($hand);
        $score = $ev['score'];

        // 1. Bước RÚT BÀI (nếu trong Round 3, 4, 5 và bot chưa rút ở vòng này)
        if (in_array($room['state'], ['ROUND_3_HIT_BET', 'ROUND_4_HIT_BET', 'ROUND_5_HIT_BET'])) {
            if (empty($room['hasDrawnThisRound'][$seatIdx]) && empty($room['hasStood'][$seatIdx])) {
                $shouldHit = false;
                if ($ev['type'] === XiDachRules::XI_BANG || $ev['type'] === XiDachRules::XI_DACH || $score > 21 || count($hand) >= 5) {
                    $room['hasStood'][$seatIdx] = true;
                } else {
                    $shouldHit = match ($type) {
                        'MAU_LIEU' => ($score < 18 || count($hand) < 4),
                        'CAN_TRONG' => ($score < 17),
                        'NHAT_GAN' => ($score < 16),
                        'BIEN_AO' => ($score < 18),
                        default => ($score < 16)
                    };

                    if ($shouldHit && count($room['deck']) > 0) {
                        $hand[] = array_pop($room['deck']);
                        $newEv = XiDachRules::evaluateHand($hand);
                        if ($newEv['score'] >= 21 || count($hand) >= 5) {
                            $room['hasStood'][$seatIdx] = true;
                        }
                    } else {
                        $room['hasStood'][$seatIdx] = true;
                    }
                }
                $room['hasDrawnThisRound'][$seatIdx] = true;
            }
        }

        // 2. Bước ĐẶT CƯỢC CỦA BOT
        $myBet = $room['bets'][$seatIdx] ?? 0;
        $highest = $room['currentHighestBet'] ?? 0;
        $diff = max(0, $highest - $myBet);
        $ante = $room['ante'];
        $myGold = $room['seats'][$seatIdx]['gold'] ?? 0;
        $raiseCount = $room['raiseCountThisRound'] ?? 0;

        // Cập nhật lại điểm sau khi bốc bài
        $ev = XiDachRules::evaluateHand($hand);
        $score = $ev['score'];
        $hasSpecial = in_array($ev['type'], [XiDachRules::XI_BANG, XiDachRules::XI_DACH, XiDachRules::NGU_LINH, XiDachRules::BO_21_DAC_BIET]);

        $canRaise = ($raiseCount < 2 && $myGold >= ($diff + $ante));
        $betAction = 'call';

        if ($diff === 0) {
            // Không có ai tố trước: Xem hoặc Tố nhẹ
            if ($canRaise && ($hasSpecial || $score === 21)) {
                $betAction = ($myGold >= ($diff + $ante * 2) && rand(1, 10) <= 6) ? 'raise_2x' : 'raise_1x';
            } elseif ($canRaise && $type === 'MAU_LIEU' && rand(1, 10) <= 4) {
                $betAction = 'raise_1x'; // Tố láo nhẹ
            } elseif ($canRaise && $score >= 19 && rand(1, 10) <= 5) {
                $betAction = 'raise_1x';
            } else {
                $betAction = 'check';
            }
        } else {
            // Đang bị Tố: Cân nhắc Theo hoặc Úp Bỏ
            if ($type === 'NHAT_GAN' && $score < 17 && $diff > $ante) {
                $betAction = 'fold';
            } elseif ($type === 'CAN_TRONG' && $score < 16 && $diff > $ante) {
                $betAction = 'fold';
            } elseif ($score > 21 && $type !== 'MAU_LIEU' && $diff > ($ante * 2)) {
                $betAction = 'fold';
            } elseif ($canRaise && ($hasSpecial || $score === 21) && rand(1, 10) <= 5) {
                $betAction = 'raise_1x';
            } else {
                $betAction = 'call';
            }
        }

        $this->applyBetAction($room, $seatIdx, $betAction);
    }

    /**
     * BƯỚC 6: MỞ BÀI TOÀN BÀN & CHIA HŨ POT (15 giây)
     */
    private function startShowdownAndPayout(array &$room): void {
        $room['state'] = 'SHOWDOWN_PAYOUT';
        $room['roundNumber'] = 6;
        $room['roundName'] = 'Mở Bài & Chia Hũ';
        $room['turnDeadline'] = time() + 15;
        $room['currentTurnSeat'] = -1;

        $activePlayers = [];
        for ($s = 0; $s < 6; $s++) {
            if (!empty($room['seats'][$s])) {
                $activePlayers[] = [
                    'seatIndex' => $s,
                    'cards' => $room['hands'][$s],
                    'hasFolded' => !empty($room['hasFolded'][$s])
                ];
            }
        }

        $settlement = XiDachRules::settleShowdown($room['pot'], $room['ante'], $activePlayers);
        $room['results'] = $settlement;

        if ($settlement['type'] === 'JACKPOT_ROLLOVER') {
            $room['jackpot'] = $settlement['jackpotRollover'];
        } else {
            foreach ($settlement['winners'] as $w) {
                $sIdx = $w['seatIndex'];
                if (!empty($room['seats'][$sIdx])) {
                    $room['seats'][$sIdx]['gold'] += ($w['payout'] + $w['bonusPayout']);
                }
            }
        }
    }

    /**
     * Nhận thưởng Quảng cáo Rewarded Video theo GDD v3.0:
     * - win_40: +40% tiền thưởng thắng Hũ
     * - loss_60: Hoàn 60% tiền cược thua nếu tới vòng 4/5
     * - wait_ad_3000: Nhận 3.000 xu tiêu vặt khi Úp Bỏ ngồi chờ
     */
    public function claimRewardAd(string $roomId, int $seatIdx, string $adType): array {
        $rooms = $this->loadRooms();
        $room = &$rooms[$roomId];
        if (!$room || empty($room['seats'][$seatIdx])) {
            return ['success' => false, 'message' => 'Ghế không tồn tại'];
        }

        $player = &$room['seats'][$seatIdx];
        $bonus = 0;

        switch ($adType) {
            case 'win_40':
                $myWin = 0;
                if (!empty($room['results']['winners'])) {
                    foreach ($room['results']['winners'] as $w) {
                        if ($w['seatIndex'] === $seatIdx) $myWin = $w['payout'];
                    }
                }
                $bonus = (int)round($myWin * 0.40);
                $player['gold'] += $bonus;
                break;

            case 'loss_60':
                $invested = $room['totalInvested'][$seatIdx] ?? 0;
                $bonus = (int)round($invested * 0.60);
                $player['gold'] += $bonus;
                break;

            case 'wait_ad_3000':
                $bonus = 3000;
                $player['gold'] += $bonus;
                break;
        }

        $this->saveRooms($rooms);
        return [
            'success' => true,
            'bonus' => $bonus,
            'newGold' => $player['gold'],
            'adType' => $adType
        ];
    }

    /**
     * Tiến trình tự động theo thời gian (Process Loop)
     */
    public function processTurn(string $roomId): ?array {
        $rooms = $this->loadRooms();
        if (!isset($rooms[$roomId])) return null;

        $room = &$rooms[$roomId];
        $now = time();
        $changed = false;

        // 1. Xử lý hành động của Bot AI theo lượt
        if (in_array($room['state'], ['ROUND_2_BETTING', 'ROUND_3_HIT_BET', 'ROUND_4_HIT_BET', 'ROUND_5_HIT_BET'])) {
            $curSeat = $room['currentTurnSeat'] ?? -1;
            if ($curSeat >= 0 && !empty($room['seats'][$curSeat]['isBot']) && empty($room['hasFolded'][$curSeat])) {
                if (!empty($room['botActionTime']) && $now >= $room['botActionTime']) {
                    $this->executeBotStep($room, $curSeat);
                    $changed = true;
                }
            }
        }

        // 2. Xử lý hết giờ (Timeout 15s)
        if ($room['turnDeadline'] > 0 && $now >= $room['turnDeadline']) {
            switch ($room['state']) {
                case 'ANTE_DEAL':
                    $this->startRound2Betting($room);
                    $changed = true;
                    break;

                case 'ROUND_2_BETTING':
                case 'ROUND_3_HIT_BET':
                case 'ROUND_4_HIT_BET':
                case 'ROUND_5_HIT_BET':
                    $curSeat = $room['currentTurnSeat'] ?? -1;
                    if ($curSeat >= 0) {
                        // Người chơi bị hết giờ: nếu có thể Xem thì Xem, ngược lại tự động Úp Bỏ
                        $diff = max(0, ($room['currentHighestBet'] ?? 0) - ($room['bets'][$curSeat] ?? 0));
                        if ($diff === 0) {
                            $this->applyBetAction($room, $curSeat, 'check');
                        } else {
                            $this->applyBetAction($room, $curSeat, 'fold');
                        }
                        $changed = true;
                    }
                    break;

                case 'SHOWDOWN_PAYOUT':
                    $this->startAnteAndDeal($room);
                    $changed = true;
                    break;
            }
        }

        if ($changed) {
            $this->saveRooms($rooms);
        }

        return $room;
    }

    /**
     * Lọc bảo mật dữ liệu bàn chơi cho người chơi (Quắc Bí Mật & Bài Tẩy)
     */
    public function filterRoomForPlayer(array $room, string $playerId): array {
        $filtered = $room;
        $filtered['remainingSeconds'] = max(0, $room['turnDeadline'] - time());
        $filtered['deckCount'] = count($room['deck']);
        $filtered['totalDeck'] = 52;

        $userSeat = -1;
        for ($s = 0; $s < 6; $s++) {
            if (!empty($room['seats'][$s]) && $room['seats'][$s]['id'] === $playerId) {
                $userSeat = $s;
                break;
            }
        }
        if ($userSeat === -1) {
            for ($s = 0; $s < 6; $s++) {
                if (!empty($room['seats'][$s]) && empty($room['seats'][$s]['isBot'])) {
                    $userSeat = $s;
                    break;
                }
            }
        }

        $isShowdown = ($room['state'] === 'SHOWDOWN_PAYOUT');

        for ($s = 0; $s < 6; $s++) {
            if (!empty($room['seats'][$s])) {
                $hand = $room['hands'][$s] ?? [];
                $faceUpIdx = $room['faceUpIndices'][$s] ?? 1;

                if ($s === $userSeat) {
                    $filtered['seats'][$s]['cards'] = $hand;
                    $filtered['seats'][$s]['evaluated'] = XiDachRules::evaluateHand($hand);
                    $filtered['seats'][$s]['faceUpIndex'] = $faceUpIdx;
                } elseif ($isShowdown) {
                    $filtered['seats'][$s]['cards'] = $hand;
                    $filtered['seats'][$s]['evaluated'] = XiDachRules::evaluateHand($hand);
                    $filtered['seats'][$s]['faceUpIndex'] = $faceUpIdx;
                } else {
                    $maskedCards = [];
                    foreach ($hand as $cIdx => $c) {
                        if ($cIdx === $faceUpIdx) {
                            $maskedCards[] = $c;
                        } else {
                            $maskedCards[] = ['isHidden' => true];
                        }
                    }
                    $filtered['seats'][$s]['cards'] = $maskedCards;
                    $filtered['seats'][$s]['evaluated'] = null; // Quắc bí mật!
                    $filtered['seats'][$s]['faceUpIndex'] = $faceUpIdx;
                }

                $filtered['seats'][$s]['hasFolded'] = !empty($room['hasFolded'][$s]);
                $filtered['seats'][$s]['hasStood'] = !empty($room['hasStood'][$s]);
                $filtered['seats'][$s]['bet'] = $room['bets'][$s] ?? 0;
                $filtered['seats'][$s]['totalInvested'] = $room['totalInvested'][$s] ?? 0;
                $filtered['seats'][$s]['actionLabel'] = $room['seatActions'][$s] ?? '';
            }
        }

        if ($userSeat >= 0 && !empty($room['seats'][$userSeat])) {
            $myBet = $room['bets'][$userSeat] ?? 0;
            $diff = max(0, ($room['currentHighestBet'] ?? 0) - $myBet);
            $filtered['canCheck'] = ($diff === 0);
            $filtered['callAmount'] = $diff;
            $filtered['raise1xAmount'] = $room['ante'];
            $filtered['raise2xAmount'] = $room['ante'] * 2;
            $filtered['raiseCountThisRound'] = $room['raiseCountThisRound'] ?? 0;
            $filtered['maxRaisesReached'] = (($room['raiseCountThisRound'] ?? 0) >= 2);
            $filtered['isMyTurn'] = ($room['currentTurnSeat'] === $userSeat);
            $filtered['mySeatIndex'] = $userSeat;
        }

        return $filtered;
    }
}
