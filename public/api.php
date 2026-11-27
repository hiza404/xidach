<?php
header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    exit(0);
}

require_once dirname(__DIR__) . '/backend/GameManager.php';

$manager = new GameManager();

$action = $_GET['action'] ?? $_POST['action'] ?? '';
$rawInput = file_get_contents('php://input');
$body = json_decode($rawInput, true) ?? [];

$params = array_merge($_GET, $_POST, $body);

$roomId = $params['roomId'] ?? 'room_chilang';
$playerId = $params['playerId'] ?? '';

switch ($action) {
    case 'get_state':
        $room = $manager->processTurn($roomId);
        if (!$room) {
            echo json_encode(['error' => 'Phòng không tồn tại']);
            exit;
        }
        echo json_encode($manager->filterRoomForPlayer($room, $playerId));
        break;

    case 'quick_join':
        $player = [
            'id' => $params['playerId'] ?? 'user_' . uniqid(),
            'name' => $params['name'] ?? 'Siêu Yêu Anh',
            'avatar' => $params['avatar'] ?? "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'><rect width='64' height='64' fill='%2334495e' rx='10'/><circle cx='32' cy='24' r='13' fill='%23f39c12'/><path d='M12 58 C12 40 22 36 32 36 C42 36 52 40 52 58 Z' fill='%23e74c3c'/></svg>",
            'gold' => (int)($params['gold'] ?? 50000)
        ];
        $res = $manager->quickJoin($player);
        echo json_encode($res);
        break;

    case 'swap_card':
        $seatIdx = (int)($params['seatIndex'] ?? 3);
        $res = $manager->swapCard($roomId, $seatIdx);
        echo json_encode($res);
        break;

    case 'select_face_up':
        $seatIdx = (int)($params['seatIndex'] ?? 3);
        $cardIdx = (int)($params['cardIndex'] ?? 1);
        $res = $manager->selectFaceUpCard($roomId, $seatIdx, $cardIdx);
        echo json_encode($res);
        break;

    case 'hit':
        $seatIdx = (int)($params['seatIndex'] ?? 3);
        $res = $manager->hit($roomId, $seatIdx);
        echo json_encode($res);
        break;

    case 'stand':
        $seatIdx = (int)($params['seatIndex'] ?? 3);
        $res = $manager->stand($roomId, $seatIdx);
        echo json_encode($res);
        break;

    case 'bet_action':
        $seatIdx = (int)($params['seatIndex'] ?? 3);
        $bAction = $params['betAction'] ?? 'call';
        $res = $manager->placeBetAction($roomId, $seatIdx, $bAction);
        echo json_encode($res);
        break;

    case 'claim_reward':
    case 'claim_reward_ad':
        $seatIdx = (int)($params['seatIndex'] ?? 3);
        $adType = $params['adType'] ?? 'win_40';
        $res = $manager->claimRewardAd($roomId, $seatIdx, $adType);
        echo json_encode($res);
        break;

    default:
        echo json_encode(['status' => 'online', 'server' => 'PHP 8.4', 'game' => 'Xì Dách Tố 21 Stud', 'time' => time()]);
        break;
}
