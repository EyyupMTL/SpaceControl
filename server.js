const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
    cors: { origin: '*' },
    transports: ['websocket'],       // Skip polling, direct WebSocket
    pingInterval: 5000,
    pingTimeout: 10000,
    maxHttpBufferSize: 1e5
});

app.use(express.static(path.join(__dirname, 'public')));
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));
app.get('/screen', (req, res) => res.sendFile(path.join(__dirname, 'public', 'screen.html')));
app.get('/controller', (req, res) => res.sendFile(path.join(__dirname, 'public', 'controller.html')));

const rooms = new Map();
const PLAYER_COLORS = ['#FF4444','#4488FF','#44CC44','#FFAA00','#CC44FF','#44CCCC','#FF6699','#88FF44'];

function generateRoomCode() {
    let code;
    do { code = String(Math.floor(100000 + Math.random() * 900000)); } while (rooms.has(code));
    return code;
}

io.on('connection', (socket) => {
    socket.on('create-room', (cb) => {
        const code = generateRoomCode();
        rooms.set(code, { screenId: socket.id, players: [], hostIndex: null, currentGame: null });
        socket.join(code);
        socket.roomCode = code;
        socket.role = 'screen';
        cb({ code });
    });

    socket.on('join-room', ({ code, playerName }, cb) => {
        const room = rooms.get(code);
        if (!room) return cb({ error: 'Oda bulunamadi.' });
        if (room.players.length >= 8) return cb({ error: 'Oda dolu.' });

        const player = {
            id: socket.id,
            name: playerName || 'Oyuncu ' + (room.players.length + 1),
            color: PLAYER_COLORS[room.players.length],
            index: room.players.length,
            isHost: room.players.length === 0
        };
        room.players.push(player);
        if (player.isHost) room.hostIndex = player.index;

        socket.join(code);
        socket.roomCode = code;
        socket.role = 'controller';
        socket.playerIndex = player.index;

        io.to(room.screenId).emit('player-joined', { players: room.players });
        room.players.forEach(p => io.to(p.id).emit('players-updated', { players: room.players }));
        cb({ success: true, player, currentGame: room.currentGame });
    });

    socket.on('menu-navigate', (data) => {
        const room = rooms.get(socket.roomCode);
        if (!room || socket.playerIndex !== room.hostIndex) return;
        io.to(room.screenId).emit('menu-navigate', data);
    });

    socket.on('menu-select', () => {
        const room = rooms.get(socket.roomCode);
        if (!room || socket.playerIndex !== room.hostIndex) return;
        io.to(room.screenId).emit('menu-select');
    });

    socket.on('start-game', ({ game }) => {
        const room = rooms.get(socket.roomCode);
        if (!room) return;
        room.currentGame = game;
        io.to(socket.roomCode).emit('game-started', { game });
    });

    // Use volatile for controller input - drop packets if too many
    socket.on('controller-input', (data) => {
        const room = rooms.get(socket.roomCode);
        if (!room) return;
        io.to(room.screenId).volatile.emit('controller-input', {
            playerIndex: socket.playerIndex,
            input: data.input,
            action: data.action,
            x: data.x,
            y: data.y,
            value: data.value
        });
    });

    socket.on('host-exit-game', () => {
        const room = rooms.get(socket.roomCode);
        if (!room || socket.playerIndex !== room.hostIndex) return;
        room.currentGame = null;
        io.to(room.screenId).emit('host-exit-game');
        io.to(socket.roomCode).emit('back-to-lobby');
    });

    socket.on('back-to-lobby', () => {
        const room = rooms.get(socket.roomCode);
        if (!room) return;
        room.currentGame = null;
        io.to(socket.roomCode).emit('back-to-lobby');
    });

    socket.on('disconnect', () => {
        const room = rooms.get(socket.roomCode);
        if (!room) return;
        if (socket.role === 'screen') {
            io.to(socket.roomCode).emit('room-closed');
            rooms.delete(socket.roomCode);
        } else {
            const wasHost = socket.playerIndex === room.hostIndex;
            room.players = room.players.filter(p => p.id !== socket.id);
            if (wasHost && room.players.length > 0) {
                room.players[0].isHost = true;
                room.hostIndex = room.players[0].index;
                io.to(room.players[0].id).emit('you-are-host');
            }
            io.to(room.screenId).emit('player-left', { players: room.players });
            room.players.forEach(p => io.to(p.id).emit('players-updated', { players: room.players }));
        }
    });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log('SpaceControl running on port ' + PORT));
