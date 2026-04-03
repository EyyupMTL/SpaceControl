// SpaceControl - Controller with per-game layouts & joystick
const socket = io();
let myPlayer = null;
let isHost = false;
let activeJoysticks = [];
let activeSliders = [];

// All screens
const screens = {
    join: document.getElementById('joinScreen'),
    hostLobby: document.getElementById('hostLobby'),
    guestWaiting: document.getElementById('guestWaiting'),
    closed: document.getElementById('closedScreen'),
    // Game-specific gamepads
    'space-race': document.getElementById('gp-space-race'),
    'pong': document.getElementById('gp-pong'),
    'quiz': document.getElementById('gp-quiz'),
    'snake-battle': document.getElementById('gp-snake-battle'),
    'tap-race': document.getElementById('gp-tap-race'),
    'brick-breaker': document.getElementById('gp-brick-breaker'),
    'sumo-push': document.getElementById('gp-sumo-push')
};

function showScreen(key) {
    Object.values(screens).forEach(s => { if (s) s.style.display = 'none'; });
    if (screens[key]) screens[key].style.display = '';
    // Cleanup joysticks/sliders when switching screens
    activeJoysticks.forEach(j => j.destroy());
    activeJoysticks = [];
    activeSliders.forEach(s => s.destroy());
    activeSliders = [];
}

// ==================== JOIN ====================
const roomCodeInput = document.getElementById('roomCodeInput');
const playerNameInput = document.getElementById('playerNameInput');
const joinBtn = document.getElementById('joinBtn');
const errorMsg = document.getElementById('errorMsg');

joinBtn.addEventListener('click', joinRoom);
roomCodeInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') playerNameInput.focus(); });
playerNameInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') joinRoom(); });

function joinRoom() {
    const code = roomCodeInput.value.trim();
    const name = playerNameInput.value.trim() || 'Oyuncu';
    if (code.length < 6) { errorMsg.textContent = '6 haneli oda kodunu girin!'; return; }
    joinBtn.disabled = true; joinBtn.textContent = 'BAGLANIYOR...'; errorMsg.textContent = '';

    socket.emit('join-room', { code, playerName: name }, (res) => {
        joinBtn.disabled = false; joinBtn.textContent = 'BAGLAN';
        if (res.error) { errorMsg.textContent = res.error; return; }
        myPlayer = res.player;
        isHost = myPlayer.isHost;
        if (res.currentGame) showGamepad(res.currentGame);
        else if (isHost) showHostLobby();
        else showGuestWaiting();
        vibrate(50);
    });
}

function showHostLobby() {
    document.getElementById('hostName').textContent = myPlayer.name;
    document.getElementById('hostBadge').style.background = myPlayer.color;
    document.getElementById('hostRoom').textContent = roomCodeInput.value.toUpperCase();
    showScreen('hostLobby');
}

function showGuestWaiting() {
    document.getElementById('guestName').textContent = myPlayer.name;
    document.getElementById('guestBadge').style.background = myPlayer.color;
    document.getElementById('guestRoom').textContent = roomCodeInput.value.toUpperCase();
    showScreen('guestWaiting');
}

function hostExitGame() {
    if (!isHost) return;
    socket.emit('host-exit-game');
    vibrate([30, 50, 30]);
}
// Make it global for onclick
window.hostExitGame = hostExitGame;

function showGamepad(game) {
    showScreen(game);

    // Set indicators for the active gamepad
    const gpEl = screens[game];
    if (!gpEl) return;

    const ind = gpEl.querySelector('.ctrl-gp-indicator');
    if (ind) ind.style.background = myPlayer.color;

    // Show/hide host-only buttons
    gpEl.querySelectorAll('.host-only').forEach(btn => {
        btn.style.display = isHost ? '' : 'none';
    });

    vibrate([30, 50, 30]);

    // Initialize game-specific controls
    setTimeout(() => {
        if (game === 'space-race') {
            activeJoysticks.push(new VirtualJoystick('joy-space-race', handleJoystick));
        } else if (game === 'pong') {
            activeSliders.push(new VerticalSlider('pong-slider', handlePongSlider));
        } else if (game === 'brick-breaker') {
            activeSliders.push(new HorizontalSlider('brick-slider', handleBrickSlider));
        } else if (game === 'sumo-push') {
            activeJoysticks.push(new VirtualJoystick('joy-sumo', handleJoystick));
        }
    }, 100);
}

// ==================== JOYSTICK ====================
class VirtualJoystick {
    constructor(zoneId, callback) {
        this.zone = document.getElementById(zoneId);
        if (!this.zone) return;
        this.base = this.zone.querySelector('.joystick-base');
        this.stick = this.zone.querySelector('.joystick-stick');
        this.callback = callback;
        this.active = false;
        this.maxDist = 50;
        this.x = 0; this.y = 0;
        this.lastSentX = 0; this.lastSentY = 0;
        this.sendInterval = null;
        this.destroyed = false;

        this._onStart = this.onStart.bind(this);
        this._onMove = this.onMove.bind(this);
        this._onEnd = this.onEnd.bind(this);

        this.zone.addEventListener('touchstart', this._onStart, { passive: false });
        document.addEventListener('touchmove', this._onMove, { passive: false });
        document.addEventListener('touchend', this._onEnd);
        this.zone.addEventListener('mousedown', this._onStart);
        document.addEventListener('mousemove', this._onMove);
        document.addEventListener('mouseup', this._onEnd);

        this.sendInterval = setInterval(() => this.sendState(), 50);
    }

    destroy() {
        this.destroyed = true;
        if (this.sendInterval) clearInterval(this.sendInterval);
        if (!this.zone) return;
        this.zone.removeEventListener('touchstart', this._onStart);
        document.removeEventListener('touchmove', this._onMove);
        document.removeEventListener('touchend', this._onEnd);
        this.zone.removeEventListener('mousedown', this._onStart);
        document.removeEventListener('mousemove', this._onMove);
        document.removeEventListener('mouseup', this._onEnd);
    }

    onStart(e) {
        e.preventDefault();
        this.active = true;
        this.base.classList.add('active');
        this.updatePosition(e);
    }

    onMove(e) {
        if (!this.active) return;
        e.preventDefault();
        this.updatePosition(e);
    }

    onEnd(e) {
        if (!this.active) return;
        this.active = false;
        this.x = 0; this.y = 0;
        this.stick.style.transform = 'translate(-50%, -50%)';
        this.base.classList.remove('active');
        this.sendState();
    }

    updatePosition(e) {
        const touch = e.touches ? e.touches[0] : e;
        const rect = this.base.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;

        let dx = touch.clientX - cx;
        let dy = touch.clientY - cy;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist > this.maxDist) {
            dx = (dx / dist) * this.maxDist;
            dy = (dy / dist) * this.maxDist;
        }

        this.x = dx / this.maxDist; // -1 to 1
        this.y = dy / this.maxDist;

        this.stick.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    }

    sendState() {
        if (this.destroyed) return;
        if (Math.abs(this.x - this.lastSentX) > 0.05 || Math.abs(this.y - this.lastSentY) > 0.05) {
            this.callback(this.x, this.y);
            this.lastSentX = this.x;
            this.lastSentY = this.y;
        }
    }
}

function handleJoystick(x, y) {
    socket.emit('controller-input', { input: 'joystick', action: 'move', x, y, timestamp: Date.now() });
}

// ==================== VERTICAL SLIDER (Pong) ====================
class VerticalSlider {
    constructor(zoneId, callback) {
        this.zone = document.getElementById(zoneId);
        if (!this.zone) return;
        this.track = this.zone.querySelector('.pong-slider-track');
        this.thumb = this.zone.querySelector('.pong-slider-thumb');
        this.callback = callback;
        this.active = false;
        this.value = 0.5;
        this.lastSent = 0.5;
        this.destroyed = false;

        this._onStart = this.onStart.bind(this);
        this._onMove = this.onMove.bind(this);
        this._onEnd = this.onEnd.bind(this);

        this.track.addEventListener('touchstart', this._onStart, { passive: false });
        document.addEventListener('touchmove', this._onMove, { passive: false });
        document.addEventListener('touchend', this._onEnd);
        this.track.addEventListener('mousedown', this._onStart);
        document.addEventListener('mousemove', this._onMove);
        document.addEventListener('mouseup', this._onEnd);

        this.sendInterval = setInterval(() => this.sendState(), 50);
    }

    destroy() {
        this.destroyed = true;
        if (this.sendInterval) clearInterval(this.sendInterval);
        if (!this.zone) return;
        this.track.removeEventListener('touchstart', this._onStart);
        document.removeEventListener('touchmove', this._onMove);
        document.removeEventListener('touchend', this._onEnd);
        this.track.removeEventListener('mousedown', this._onStart);
        document.removeEventListener('mousemove', this._onMove);
        document.removeEventListener('mouseup', this._onEnd);
    }

    onStart(e) { e.preventDefault(); this.active = true; this.updatePos(e); }
    onMove(e) { if (!this.active) return; e.preventDefault(); this.updatePos(e); }
    onEnd() { this.active = false; }

    updatePos(e) {
        const touch = e.touches ? e.touches[0] : e;
        const rect = this.track.getBoundingClientRect();
        let y = (touch.clientY - rect.top) / rect.height;
        y = Math.max(0, Math.min(1, y));
        this.value = y;
        this.thumb.style.top = (y * 100) + '%';
    }

    sendState() {
        if (this.destroyed) return;
        if (Math.abs(this.value - this.lastSent) > 0.02) {
            this.callback(this.value);
            this.lastSent = this.value;
        }
    }
}

function handlePongSlider(val) {
    socket.emit('controller-input', { input: 'slider', action: 'move', value: val, timestamp: Date.now() });
}

// ==================== HORIZONTAL SLIDER (Brick) ====================
class HorizontalSlider {
    constructor(zoneId, callback) {
        this.zone = document.getElementById(zoneId);
        if (!this.zone) return;
        this.track = this.zone.querySelector('.horizontal-slider-track');
        this.thumb = this.zone.querySelector('.horizontal-slider-thumb');
        this.callback = callback;
        this.active = false;
        this.value = 0.5;
        this.lastSent = 0.5;
        this.destroyed = false;

        this._onStart = this.onStart.bind(this);
        this._onMove = this.onMove.bind(this);
        this._onEnd = this.onEnd.bind(this);

        this.track.addEventListener('touchstart', this._onStart, { passive: false });
        document.addEventListener('touchmove', this._onMove, { passive: false });
        document.addEventListener('touchend', this._onEnd);
        this.track.addEventListener('mousedown', this._onStart);
        document.addEventListener('mousemove', this._onMove);
        document.addEventListener('mouseup', this._onEnd);

        this.sendInterval = setInterval(() => this.sendState(), 50);
    }

    destroy() {
        this.destroyed = true;
        if (this.sendInterval) clearInterval(this.sendInterval);
        if (!this.zone) return;
        this.track.removeEventListener('touchstart', this._onStart);
        document.removeEventListener('touchmove', this._onMove);
        document.removeEventListener('touchend', this._onEnd);
        this.track.removeEventListener('mousedown', this._onStart);
        document.removeEventListener('mousemove', this._onMove);
        document.removeEventListener('mouseup', this._onEnd);
    }

    onStart(e) { e.preventDefault(); this.active = true; this.updatePos(e); }
    onMove(e) { if (!this.active) return; e.preventDefault(); this.updatePos(e); }
    onEnd() { this.active = false; }

    updatePos(e) {
        const touch = e.touches ? e.touches[0] : e;
        const rect = this.track.getBoundingClientRect();
        let x = (touch.clientX - rect.left) / rect.width;
        x = Math.max(0, Math.min(1, x));
        this.value = x;
        this.thumb.style.left = (x * 100) + '%';
    }

    sendState() {
        if (this.destroyed) return;
        if (Math.abs(this.value - this.lastSent) > 0.02) {
            this.callback(this.value);
            this.lastSent = this.value;
        }
    }
}

function handleBrickSlider(val) {
    socket.emit('controller-input', { input: 'slider', action: 'move', value: val, timestamp: Date.now() });
}

// ==================== BUTTON HANDLERS ====================
document.addEventListener('touchmove', (e) => {
    const gp = Object.keys(screens).find(k => screens[k] && screens[k].classList.contains('ctrl-gamepad') && screens[k].style.display !== 'none');
    if (gp) e.preventDefault();
}, { passive: false });

document.querySelectorAll('[data-input]').forEach(btn => {
    const input = btn.dataset.input;
    const onPress = (e) => {
        e.preventDefault();
        btn.classList.add('pressed');
        socket.emit('controller-input', { input, action: 'press', timestamp: Date.now() });
        vibrate(15);
    };
    const onRelease = (e) => {
        if (e) e.preventDefault();
        btn.classList.remove('pressed');
        socket.emit('controller-input', { input, action: 'release', timestamp: Date.now() });
    };
    btn.addEventListener('touchstart', onPress, { passive: false });
    btn.addEventListener('touchend', onRelease);
    btn.addEventListener('touchcancel', () => { btn.classList.remove('pressed'); onRelease(); });
    btn.addEventListener('mousedown', onPress);
    btn.addEventListener('mouseup', onRelease);
    btn.addEventListener('mouseleave', () => { if (btn.classList.contains('pressed')) onRelease(); });
});

// ==================== PLAYER LISTS ====================
function updatePlayerLists(playersList) {
    const html = playersList.map(p => `
        <div class="ctrl-plist-item" style="border-left:3px solid ${p.color}">
            ${p.isHost ? '👑 ' : ''}${p.name}
        </div>
    `).join('');
    document.querySelectorAll('.ctrl-player-list').forEach(el => el.innerHTML = html);
}

// ==================== SOCKET EVENTS ====================
socket.on('players-updated', (data) => updatePlayerLists(data.players));
socket.on('you-are-host', () => {
    isHost = true; myPlayer.isHost = true;
    const activeGp = Object.keys(screens).find(k => screens[k]?.classList?.contains('ctrl-gamepad') && screens[k].style.display !== 'none');
    if (!activeGp) showHostLobby();
});
socket.on('game-started', (data) => showGamepad(data.game));
socket.on('back-to-lobby', () => isHost ? showHostLobby() : showGuestWaiting());
socket.on('room-closed', () => showScreen('closed'));

// Host nav
document.getElementById('navLeft').addEventListener('click', () => { socket.emit('menu-navigate', { direction: 'left' }); vibrate(15); });
document.getElementById('navRight').addEventListener('click', () => { socket.emit('menu-navigate', { direction: 'right' }); vibrate(15); });
document.getElementById('navSelect').addEventListener('click', () => { socket.emit('menu-select'); vibrate([20, 30, 20]); });

function vibrate(p) { if (navigator.vibrate) navigator.vibrate(p); }

// Wake lock
(async () => { try { if ('wakeLock' in navigator) await navigator.wakeLock.request('screen'); } catch(e) {} })();

// Register Service Worker (PWA)
if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
}
