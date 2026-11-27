import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import path from 'path';
import { fileURLToPath } from 'url';
import { RoomManager, TIERS } from './engine/RoomManager.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
});

const PORT = process.env.PORT || 3000;

// Phục vụ Client tĩnh và Shared module
app.use(express.static(path.join(rootDir, 'client')));
app.use('/shared', express.static(path.join(rootDir, 'shared')));

const roomManager = new RoomManager(io);

// API kiểm tra tình trạng server
app.get('/api/health', (req, res) => {
  res.json({
    status: 'online',
    roomsCount: roomManager.rooms.size,
    timestamp: Date.now()
  });
});

app.get('/api/tiers', (req, res) => {
  res.json(TIERS);
});

// Socket.io Realtime Controller
io.on('connection', (socket) => {
  console.log(`[Socket] Client connected: ${socket.id}`);

  // Gửi danh sách phòng và cấu hình tiers khi mới kết nối
  socket.emit('initData', {
    tiers: TIERS,
    rooms: roomManager.getRoomsList()
  });

  // Chơi ngay (Quick Join)
  socket.on('quickJoin', (profile = {}) => {
    const gold = profile.gold || 50000;
    const room = roomManager.quickJoin(gold);
    if (!room) {
      socket.emit('errorMsg', 'Không tìm thấy bàn chơi phù hợp');
      return;
    }

    const joinRes = room.addPlayer(socket, profile);
    if (!joinRes.success) {
      socket.emit('errorMsg', joinRes.message);
      return;
    }

    socket.emit('joinedRoom', {
      roomId: room.id,
      seatIndex: joinRes.seatIndex,
      tier: room.tier,
      minBet: room.minBet
    });
  });

  // Tham gia phòng cụ thể
  socket.on('joinRoom', ({ roomId, tier = 'tapsu', profile = {} }) => {
    let room = roomManager.getRoom(roomId);
    if (!room) {
      room = roomManager.findAvailableRoom(tier);
    }

    const joinRes = room.addPlayer(socket, profile);
    if (!joinRes.success) {
      socket.emit('errorMsg', joinRes.message);
      return;
    }

    socket.emit('joinedRoom', {
      roomId: room.id,
      seatIndex: joinRes.seatIndex,
      tier: room.tier,
      minBet: room.minBet
    });
  });

  // Rời bàn chơi
  socket.on('leaveRoom', () => {
    if (socket.roomId) {
      const room = roomManager.getRoom(socket.roomId);
      if (room) {
        room.removePlayer(socket.id);
      }
      socket.leave(socket.roomId);
      socket.roomId = null;
      socket.seatIndex = -1;
      socket.emit('leftRoom');
      // Cập nhật lại danh sách phòng
      socket.emit('roomsUpdated', roomManager.getRoomsList());
    }
  });

  // Đặt cược (1x, 2x, 5x)
  socket.on('placeBet', ({ multiplier }) => {
    if (!socket.roomId) return;
    const room = roomManager.getRoom(socket.roomId);
    if (room) {
      room.placeBet(socket.seatIndex, multiplier);
    }
  });

  // Nhà Con rút bài (Hit)
  socket.on('playerHit', () => {
    if (!socket.roomId) return;
    const room = roomManager.getRoom(socket.roomId);
    if (room) {
      const res = room.playerHit(socket.seatIndex);
      if (!res.success) {
        socket.emit('actionError', res.message);
      }
    }
  });

  // Nhà Con dằn bài (Stand)
  socket.on('playerStand', () => {
    if (!socket.roomId) return;
    const room = roomManager.getRoom(socket.roomId);
    if (room) {
      const res = room.playerStand(socket.seatIndex);
      if (!res.success) {
        socket.emit('actionError', res.message);
      }
    }
  });

  // Nhà Cái rút bài (Banker Hit)
  socket.on('bankerHit', () => {
    if (!socket.roomId || socket.seatIndex !== 0) return;
    const room = roomManager.getRoom(socket.roomId);
    if (room) {
      const res = room.bankerHit();
      if (!res.success) {
        socket.emit('actionError', res.message);
      }
    }
  });

  // Nhà Cái xét 1 Nhà Con cụ thể
  socket.on('revealPlayer', ({ targetSeatIndex }) => {
    if (!socket.roomId || socket.seatIndex !== 0) return;
    const room = roomManager.getRoom(socket.roomId);
    if (room) {
      const res = room.revealPlayer(targetSeatIndex);
      if (!res.success) {
        socket.emit('actionError', res.message);
      }
    }
  });

  // Nhà Cái xét tất cả
  socket.on('revealAll', () => {
    if (!socket.roomId || socket.seatIndex !== 0) return;
    const room = roomManager.getRoom(socket.roomId);
    if (room) {
      const res = room.revealAll();
      if (!res.success) {
        socket.emit('actionError', res.message);
      }
    }
  });

  // Chat hoặc gửi Sticker
  socket.on('sendChat', ({ message, type = 'text' }) => {
    if (!socket.roomId) return;
    const room = roomManager.getRoom(socket.roomId);
    if (room) {
      room.sendChat(socket.id, message, type);
    }
  });

  // Nhận Vàng cứu trợ tân thủ / xem quảng cáo
  socket.on('claimAdReward', () => {
    socket.emit('adRewardGranted', { goldBonus: 5000 });
  });

  // Ngắt kết nối
  socket.on('disconnect', () => {
    console.log(`[Socket] Client disconnected: ${socket.id}`);
    if (socket.roomId) {
      const room = roomManager.getRoom(socket.roomId);
      if (room) {
        room.removePlayer(socket.id);
      }
    }
  });
});

server.listen(PORT, () => {
  console.log(`\n======================================================`);
  console.log(`🚀 Xì Dách Online Server running on: http://localhost:${PORT}`);
  console.log(`🎮 Ready for Facebook Instant Games & Web Multiplayers`);
  console.log(`======================================================\n`);
});
