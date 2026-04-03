// SpaceControl Controller - Optimized for low latency
const socket = io({ transports: ['websocket'], upgrade: false });
let myPlayer = null;
let isHost = false;
let activeJoysticks = [];
let activeSliders = [];

const screens = {
    join: document.getElementById('joinScreen'),
    hostLobby: document.getElementById('hostLobby'),
    guestWaiting: document.getElementById('guestWaiting'),
    closed: document.getElementById('closedScreen'),
    'space-race': document.getElementById('gp-space-race'),
    'pong': document.getElementById('gp-pong'),
    'quiz': document.getElementById('gp-quiz'),
    'snake-battle': document.getElementById('gp-snake-battle'),
    'tap-race': document.getElementById('gp-tap-race'),
    'brick-breaker': document.getElementById('gp-brick-breaker'),
    'sumo-push': document.getElementById('gp-sumo-push'),
    'tank-battle': document.getElementById('gp-tank-battle'),
    'flappy-race': document.getElementById('gp-flappy-race'),
    'color-match': document.getElementById('gp-color-match'),
    'bomberman': document.getElementById('gp-bomberman'),
    'aim-trainer': document.getElementById('gp-aim-trainer')
};

function showScreen(key) {
    Object.values(screens).forEach(s => { if (s) s.style.display = 'none'; });
    if (screens[key]) screens[key].style.display = '';
    activeJoysticks.forEach(j => j.destroy()); activeJoysticks = [];
    activeSliders.forEach(s => s.destroy()); activeSliders = [];
}

// JOIN
const roomCodeInput = document.getElementById('roomCodeInput');
const playerNameInput = document.getElementById('playerNameInput');
const joinBtn = document.getElementById('joinBtn');
const errorMsg = document.getElementById('errorMsg');

joinBtn.addEventListener('click', joinRoom);
roomCodeInput.addEventListener('keydown', e => { if (e.key==='Enter') playerNameInput.focus(); });
playerNameInput.addEventListener('keydown', e => { if (e.key==='Enter') joinRoom(); });

function joinRoom() {
    const code = roomCodeInput.value.trim();
    const name = playerNameInput.value.trim() || 'Oyuncu';
    if (code.length < 6) { errorMsg.textContent = '6 haneli oda kodunu girin!'; return; }
    joinBtn.disabled = true; joinBtn.textContent = 'BAGLANIYOR...'; errorMsg.textContent = '';
    socket.emit('join-room', { code, playerName: name }, res => {
        joinBtn.disabled = false; joinBtn.textContent = 'BAGLAN';
        if (res.error) { errorMsg.textContent = res.error; return; }
        myPlayer = res.player; isHost = myPlayer.isHost;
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
    vibrate([30,50,30]);
}
window.hostExitGame = hostExitGame;

function showGamepad(game) {
    showScreen(game);
    const gpEl = screens[game];
    if (!gpEl) return;
    const ind = gpEl.querySelector('.ctrl-gp-indicator');
    if (ind) ind.style.background = myPlayer.color;
    gpEl.querySelectorAll('.host-only').forEach(b => b.style.display = isHost ? '' : 'none');
    vibrate([30,50,30]);

    setTimeout(() => {
        if (game==='space-race'||game==='tank-battle'||game==='aim-trainer')
            activeJoysticks.push(new Joystick('joy-'+game, onJoystick));
        if (game==='sumo-push') activeJoysticks.push(new Joystick('joy-sumo', onJoystick));
        if (game==='pong') activeSliders.push(new VSlider('pong-slider', onSlider));
        if (game==='brick-breaker') activeSliders.push(new HSlider('brick-slider', onSlider));
    }, 50);
}

// OPTIMIZED JOYSTICK - sends at 30fps max, uses rAF
class Joystick {
    constructor(id, cb) {
        this.zone = document.getElementById(id);
        if (!this.zone) return;
        this.base = this.zone.querySelector('.joystick-base');
        this.stick = this.zone.querySelector('.joystick-stick');
        this.cb = cb; this.x = 0; this.y = 0; this.active = false;
        this.maxDist = 50; this.dead = false; this.dirty = false;

        this._s = this.onStart.bind(this); this._m = this.onMove.bind(this); this._e = this.onEnd.bind(this);
        this.zone.addEventListener('touchstart', this._s, {passive:false});
        document.addEventListener('touchmove', this._m, {passive:false});
        document.addEventListener('touchend', this._e);
        this.zone.addEventListener('mousedown', this._s);
        document.addEventListener('mousemove', this._m);
        document.addEventListener('mouseup', this._e);

        this.loop();
    }
    destroy() { this.dead = true; if(!this.zone)return;
        this.zone.removeEventListener('touchstart',this._s);
        document.removeEventListener('touchmove',this._m);
        document.removeEventListener('touchend',this._e);
        this.zone.removeEventListener('mousedown',this._s);
        document.removeEventListener('mousemove',this._m);
        document.removeEventListener('mouseup',this._e);
    }
    onStart(e) { e.preventDefault(); this.active=true; this.base.classList.add('active'); this.update(e); }
    onMove(e) { if(!this.active)return; e.preventDefault(); this.update(e); }
    onEnd() { this.active=false; this.x=0; this.y=0; this.dirty=true;
        this.stick.style.transform='translate(-50%,-50%)'; this.base.classList.remove('active'); }
    update(e) {
        const t=e.touches?e.touches[0]:e;
        const r=this.base.getBoundingClientRect();
        let dx=t.clientX-(r.left+r.width/2), dy=t.clientY-(r.top+r.height/2);
        const d=Math.sqrt(dx*dx+dy*dy);
        if(d>this.maxDist){dx=dx/d*this.maxDist;dy=dy/d*this.maxDist;}
        this.x=dx/this.maxDist; this.y=dy/this.maxDist; this.dirty=true;
        this.stick.style.transform=`translate(calc(-50% + ${dx}px),calc(-50% + ${dy}px))`;
    }
    loop() {
        if(this.dead)return;
        if(this.dirty){this.cb(this.x,this.y);this.dirty=false;}
        requestAnimationFrame(()=>this.loop());
    }
}
function onJoystick(x,y) { socket.volatile.emit('controller-input',{input:'joystick',action:'move',x,y}); }

// VERTICAL SLIDER
class VSlider {
    constructor(id,cb){this.zone=document.getElementById(id);if(!this.zone)return;
        this.track=this.zone.querySelector('.pong-slider-track');
        this.thumb=this.zone.querySelector('.pong-slider-thumb');
        this.cb=cb;this.v=.5;this.active=false;this.dead=false;this.dirty=false;
        this._s=e=>{e.preventDefault();this.active=true;this.up(e);};
        this._m=e=>{if(!this.active)return;e.preventDefault();this.up(e);};
        this._e=()=>{this.active=false;};
        this.track.addEventListener('touchstart',this._s,{passive:false});
        document.addEventListener('touchmove',this._m,{passive:false});
        document.addEventListener('touchend',this._e);
        this.track.addEventListener('mousedown',this._s);
        document.addEventListener('mousemove',this._m);
        document.addEventListener('mouseup',this._e);
        this.loop();
    }
    destroy(){this.dead=true;if(!this.zone)return;
        this.track.removeEventListener('touchstart',this._s);
        document.removeEventListener('touchmove',this._m);
        document.removeEventListener('touchend',this._e);
        this.track.removeEventListener('mousedown',this._s);
        document.removeEventListener('mousemove',this._m);
        document.removeEventListener('mouseup',this._e);}
    up(e){const t=e.touches?e.touches[0]:e;const r=this.track.getBoundingClientRect();
        this.v=Math.max(0,Math.min(1,(t.clientY-r.top)/r.height));
        this.thumb.style.top=this.v*100+'%';this.dirty=true;}
    loop(){if(this.dead)return;
        if(this.dirty){this.cb(this.v);this.dirty=false;}
        requestAnimationFrame(()=>this.loop());}
}
function onSlider(v){socket.volatile.emit('controller-input',{input:'slider',action:'move',value:v});}

// HORIZONTAL SLIDER
class HSlider {
    constructor(id,cb){this.zone=document.getElementById(id);if(!this.zone)return;
        this.track=this.zone.querySelector('.horizontal-slider-track');
        this.thumb=this.zone.querySelector('.horizontal-slider-thumb');
        this.cb=cb;this.v=.5;this.active=false;this.dead=false;this.dirty=false;
        this._s=e=>{e.preventDefault();this.active=true;this.up(e);};
        this._m=e=>{if(!this.active)return;e.preventDefault();this.up(e);};
        this._e=()=>{this.active=false;};
        this.track.addEventListener('touchstart',this._s,{passive:false});
        document.addEventListener('touchmove',this._m,{passive:false});
        document.addEventListener('touchend',this._e);
        this.track.addEventListener('mousedown',this._s);
        document.addEventListener('mousemove',this._m);
        document.addEventListener('mouseup',this._e);
        this.loop();
    }
    destroy(){this.dead=true;if(!this.zone)return;
        this.track.removeEventListener('touchstart',this._s);
        document.removeEventListener('touchmove',this._m);
        document.removeEventListener('touchend',this._e);
        this.track.removeEventListener('mousedown',this._s);
        document.removeEventListener('mousemove',this._m);
        document.removeEventListener('mouseup',this._e);}
    up(e){const t=e.touches?e.touches[0]:e;const r=this.track.getBoundingClientRect();
        this.v=Math.max(0,Math.min(1,(t.clientX-r.left)/r.width));
        this.thumb.style.left=this.v*100+'%';this.dirty=true;}
    loop(){if(this.dead)return;
        if(this.dirty){this.cb(this.v);this.dirty=false;}
        requestAnimationFrame(()=>this.loop());}
}

// BUTTONS
document.addEventListener('touchmove',e=>{
    const active=Object.values(screens).find(s=>s&&s.classList.contains('ctrl-gamepad')&&s.style.display!=='none');
    if(active)e.preventDefault();
},{passive:false});

document.querySelectorAll('[data-input]').forEach(btn=>{
    const input=btn.dataset.input;
    const press=e=>{e.preventDefault();btn.classList.add('pressed');
        socket.volatile.emit('controller-input',{input,action:'press'});vibrate(10);};
    const release=e=>{if(e)e.preventDefault();btn.classList.remove('pressed');
        socket.volatile.emit('controller-input',{input,action:'release'});};
    btn.addEventListener('touchstart',press,{passive:false});
    btn.addEventListener('touchend',release);
    btn.addEventListener('touchcancel',()=>{btn.classList.remove('pressed');release();});
    btn.addEventListener('mousedown',press);
    btn.addEventListener('mouseup',release);
    btn.addEventListener('mouseleave',()=>{if(btn.classList.contains('pressed'))release();});
});

// PLAYER LISTS
function updatePlayerLists(pl){
    const h=pl.map(p=>`<div class="ctrl-plist-item" style="border-left:3px solid ${p.color}">${p.isHost?'👑 ':''}${p.name}</div>`).join('');
    document.querySelectorAll('.ctrl-player-list').forEach(el=>el.innerHTML=h);
}

// SOCKET EVENTS
socket.on('players-updated',d=>updatePlayerLists(d.players));
socket.on('you-are-host',()=>{isHost=true;myPlayer.isHost=true;
    const g=Object.keys(screens).find(k=>screens[k]?.classList?.contains('ctrl-gamepad')&&screens[k].style.display!=='none');
    if(!g)showHostLobby();});
socket.on('game-started',d=>showGamepad(d.game));
socket.on('back-to-lobby',()=>isHost?showHostLobby():showGuestWaiting());
socket.on('room-closed',()=>showScreen('closed'));

document.getElementById('navLeft').addEventListener('click',()=>{socket.emit('menu-navigate',{direction:'left'});vibrate(15);});
document.getElementById('navRight').addEventListener('click',()=>{socket.emit('menu-navigate',{direction:'right'});vibrate(15);});
document.getElementById('navSelect').addEventListener('click',()=>{socket.emit('menu-select');vibrate([20,30,20]);});

function vibrate(p){if(navigator.vibrate)navigator.vibrate(p);}
(async()=>{try{if('wakeLock' in navigator)await navigator.wakeLock.request('screen');}catch(e){}})();
if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});
