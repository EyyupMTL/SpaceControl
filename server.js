const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));
app.get('/screen', (req, res) => res.sendFile(path.join(__dirname, 'public', 'screen.html')));
app.get('/controller', (req, res) => res.sendFile(path.join(__dirname, 'public', 'controller.html')));

// Room management
const rooms = new Map();
const PLAYER_COLORS = ['#FF4444', '#4488FF', '#44CC44', '#FFAA00', '#CC44FF', '#44CCCC', '#FF6699', '#88FF44'];

function generateRoomCode() {
    let code;
    do { code = String(Math.floor(100000 + Math.random() * 900000)); } while (rooms.has(code));
    return code;
}

io.on('connection', (socket) => {
    console.log(`Connected: ${socket.id}`);

    // Screen creates a room
    socket.on('create-room', (callback) => {
        const code = generateRoomCode();
        rooms.set(code, {
            screenId: socket.id,
            players: [],
            hostIndex: null,
            currentGame: null,
            menuSelection: 0
        });
        socket.join(code);
        socket.roomCode = code;
        socket.role = 'screen';
        console.log(`Room created: ${code}`);
        callback({ code });
    });

    // Controller joins a room
    socket.on('join-room', ({ code, playerName }, callback) => {
        const upperCode = code.toUpperCase();
        const room = rooms.get(upperCode);
        if (!room) return callback({ error: 'Oda bulunamadi. Kodu kontrol edin.' });
        if (room.players.length >= 8) return callback({ error: 'Oda dolu (max 8 oyuncu).' });

        const player = {
            id: socket.id,
            name: playerName || `Oyuncu ${room.players.length + 1}`,
            color: PLAYER_COLORS[room.players.length],
            index: room.players.length,
            isHost: room.players.length === 0
        };

        room.players.push(player);
        if (player.isHost) room.hostIndex = player.index;

        socket.join(upperCode);
        socket.roomCode = upperCode;
        socket.role = 'controller';
        socket.playerIndex = player.index;

        // Notify screen
        io.to(room.screenId).emit('player-joined', { players: room.players });

        // Notify all controllers about updated player list
        room.players.forEach(p => {
            io.to(p.id).emit('players-updated', { players: room.players });
        });

        console.log(`${player.name} joined room ${upperCode}${player.isHost ? ' (HOST)' : ''}`);
        callback({ success: true, player, currentGame: room.currentGame });
    });

    // Host navigates menu
    socket.on('menu-navigate', (data) => {
        if (!socket.roomCode) return;
        const room = rooms.get(socket.roomCode);
        if (!room) return;
        if (socket.playerIndex !== room.hostIndex) return; // Only host

        io.to(room.screenId).emit('menu-navigate', data);
    });

    // Host selects game
    socket.on('menu-select', (data) => {
        if (!socket.roomCode) return;
        const room = rooms.get(socket.roomCode);
        if (!room) return;
        if (socket.playerIndex !== room.hostIndex) return;

        io.to(room.screenId).emit('menu-select', data);
    });

    // Screen confirms game start
    socket.on('start-game', ({ game }) => {
        if (!socket.roomCode) return;
        const room = rooms.get(socket.roomCode);
        if (!room) return;
        room.currentGame = game;
        io.to(socket.roomCode).emit('game-started', { game });
    });

    // Host exits game from controller
    socket.on('host-exit-game', () => {
        if (!socket.roomCode) return;
        const room = rooms.get(socket.roomCode);
        if (!room) return;
        if (socket.playerIndex !== room.hostIndex) return;
        room.currentGame = null;
        io.to(room.screenId).emit('host-exit-game');
        io.to(socket.roomCode).emit('back-to-lobby');
    });

    // Controller sends input
    socket.on('controller-input', (data) => {
        if (!socket.roomCode) return;
        const room = rooms.get(socket.roomCode);
        if (!room) return;
        io.to(room.screenId).emit('controller-input', {
            playerIndex: socket.playerIndex,
            ...data
        });
    });

    // Back to lobby
    socket.on('back-to-lobby', () => {
        if (!socket.roomCode) return;
        const room = rooms.get(socket.roomCode);
        if (!room) return;
        room.currentGame = null;
        io.to(socket.roomCode).emit('back-to-lobby');
    });

    socket.on('disconnect', () => {
        if (!socket.roomCode) return;
        const room = rooms.get(socket.roomCode);
        if (!room) return;

        if (socket.role === 'screen') {
            io.to(socket.roomCode).emit('room-closed');
            rooms.delete(socket.roomCode);
            console.log(`Room ${socket.roomCode} destroyed`);
        } else if (socket.role === 'controller') {
            const wasHost = socket.playerIndex === room.hostIndex;
            room.players = room.players.filter(p => p.id !== socket.id);

            // Reassign host if needed
            if (wasHost && room.players.length > 0) {
                room.players[0].isHost = true;
                room.hostIndex = room.players[0].index;
                io.to(room.players[0].id).emit('you-are-host');
            }

            io.to(room.screenId).emit('player-left', { players: room.players });
            room.players.forEach(p => {
                io.to(p.id).emit('players-updated', { players: room.players });
            });
            console.log(`Player left room ${socket.roomCode}`);
        }
    });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`SpaceControl running at http://localhost:${PORT}`);
});
