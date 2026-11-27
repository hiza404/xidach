import { GameRoom } from './GameRoom.js';

export const TIERS = {
  tapsu: {
    id: 'tapsu',
    name: 'Kênh Tập Sự',
    minBet: 100,
    maxBet: 500,
    minGoldRequired: 1000,
    badgeColor: '#4CAF50'
  },
  danchoi: {
    id: 'danchoi',
    name: 'Kênh Dân Chơi',
    minBet: 1000,
    maxBet: 5000,
    minGoldRequired: 10000,
    badgeColor: '#2196F3'
  },
  daigia: {
    id: 'daigia',
    name: 'Kênh Đại Gia',
    minBet: 10000,
    maxBet: 50000,
    minGoldRequired: 100000,
    badgeColor: '#FF9800'
  }
};

export class RoomManager {
  constructor(io) {
    this.io = io;
    this.rooms = new Map();
    this.initDefaultRooms();
  }

  initDefaultRooms() {
    // Tạo sẵn ít nhất 1 phòng cho mỗi tier
    Object.keys(TIERS).forEach(tierKey => {
      const tierInfo = TIERS[tierKey];
      const roomId = `room_${tierKey}_1`;
      const room = new GameRoom(roomId, tierKey, `${tierInfo.name} #1`, tierInfo.minBet, this.io);
      this.rooms.set(roomId, room);
    });
  }

  getRoom(roomId) {
    return this.rooms.get(roomId);
  }

  getRoomsList() {
    return Array.from(this.rooms.values()).map(r => ({
      id: r.id,
      tier: r.tier,
      name: r.name,
      minBet: r.minBet,
      state: r.state,
      playersCount: r.getOccupiedSeatsCount(),
      maxPlayers: 5
    }));
  }

  findAvailableRoom(tierKey) {
    // Tìm phòng trong tier còn trống ghế
    for (const room of this.rooms.values()) {
      if (room.tier === tierKey && room.getOccupiedSeatsCount() < 5) {
        return room;
      }
    }

    // Nếu các phòng trong tier đã đầy, tự động sinh thêm phòng mới
    const tierInfo = TIERS[tierKey] || TIERS.tapsu;
    const newRoomId = `room_${tierKey}_${Date.now()}`;
    const newRoom = new GameRoom(newRoomId, tierKey, `${tierInfo.name} #${this.rooms.size + 1}`, tierInfo.minBet, this.io);
    this.rooms.set(newRoomId, newRoom);
    return newRoom;
  }

  quickJoin(playerGold) {
    // Chọn tier phù hợp với số tiền người chơi
    let selectedTier = 'tapsu';
    if (playerGold >= TIERS.daigia.minGoldRequired) {
      selectedTier = 'daigia';
    } else if (playerGold >= TIERS.danchoi.minGoldRequired) {
      selectedTier = 'danchoi';
    }
    return this.findAvailableRoom(selectedTier);
  }

  createPrivateRoom(tierKey, roomName) {
    const tierInfo = TIERS[tierKey] || TIERS.tapsu;
    const roomId = `private_${Date.now()}`;
    const room = new GameRoom(roomId, tierKey, roomName || `Bàn Riêng của bạn`, tierInfo.minBet, this.io);
    this.rooms.set(roomId, room);
    return room;
  }
}
