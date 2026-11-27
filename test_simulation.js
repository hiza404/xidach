import { io } from 'socket.io-client';

console.log('Testing Socket.io connection and game loop simulation...');

const socket = io('http://localhost:3000');
let hasBetInRound = false;
let currentPhase = '';
let actedAtCardCount = 0;

socket.on('connect', () => {
  console.log('Client connected successfully with ID:', socket.id);

  // Quick join
  socket.emit('quickJoin', {
    id: 'test_player_1',
    name: 'Kiểm Thử Viên',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=tester',
    gold: 50000
  });
});

socket.on('joinedRoom', (data) => {
  console.log('Successfully joined room:', data);
});

socket.on('gameState', (state) => {
  if (state.state !== currentPhase) {
    currentPhase = state.state;
    console.log(`\n=== [State Changed: ${state.state}] ===`);
  }

  if (state.state === 'BETTING' && !hasBetInRound) {
    hasBetInRound = true;
    console.log('Placing 2x bet...');
    socket.emit('placeBet', { multiplier: 2 });
  }

  if (state.state === 'DEALING') {
    hasBetInRound = false;
    actedAtCardCount = 0;
  }

  if (state.state === 'PLAYING_PLAYERS' && state.currentTurnSeat === state.viewerSeat) {
    const mySeat = state.seats[state.viewerSeat];
    if (mySeat && mySeat.cards.length !== actedAtCardCount) {
      actedAtCardCount = mySeat.cards.length;
      console.log(`It's my turn! Cards count: ${mySeat.cards.length}, Score: ${mySeat.evaluated ? mySeat.evaluated.score : 'N/A'}`);

      setTimeout(() => {
        if (mySeat.evaluated && mySeat.evaluated.canStand) {
          console.log(`Score is ${mySeat.evaluated.score} (>=16). Standing!`);
          socket.emit('playerStand');
        } else {
          console.log(`Score is ${mySeat.evaluated ? mySeat.evaluated.score : 'Non'} (<16). Hitting a card...`);
          socket.emit('playerHit');
        }
      }, 500);
    }
  }

  if (state.state === 'SETTLEMENT') {
    console.log('Settlement reached! Result summary:');
    if (state.results && state.results.settlements) {
      state.results.settlements.forEach(s => {
        console.log(` - Seat ${s.seatIndex}: Winner: ${s.winner}, Reason: "${s.reason}", Gold Change: ${s.goldChange}`);
      });
    }
    console.log('🎉 Full game loop test PASSED successfully!');
    socket.disconnect();
    process.exit(0);
  }
});

socket.on('connect_error', (err) => {
  console.error('Socket connection error:', err.message);
  process.exit(1);
});

// Timeout fail-safe
setTimeout(() => {
  console.log('Simulation timeout reached.');
  socket.disconnect();
  process.exit(1);
}, 30000);
