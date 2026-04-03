// SpaceControl - Screen Logic
const socket = io({ transports: ['websocket'], upgrade: false });
let roomCode = null;
let players = [];
let currentGame = null;
let gameInstance = null;
let selectedIndex = 0;

const GAMES = [
    { id:'space-race', name:'Space Race', emoji:'\u{1F680}', desc:'Uzay gemilerini asteroid alani icinden yaristir! Joystick ile yon ver, boost ile hizlan.', players:'1-4', genre:'Yaris', minPlayers:1, maxPlayers:4, color1:'#0f3460', color2:'#e94560' },
    { id:'pong', name:'Pong Savaslari', emoji:'\u{1F3D3}', desc:'3D pong masasinda rakibini yen! Slider ile pedali kontrol et.', players:'2', genre:'Spor', minPlayers:2, maxPlayers:2, color1:'#1a1a2e', color2:'#16213e' },
    { id:'quiz', name:'Quiz Arena', emoji:'\u{1F3B2}', desc:'Bilgi yarismasinda rakiplerini yen! Hizli cevap daha cok puan.', players:'1-8', genre:'Bilgi', minPlayers:1, maxPlayers:8, color1:'#533483', color2:'#0f3460' },
    { id:'snake-battle', name:'Yilan Savasi', emoji:'\u{1F40D}', desc:'3D arenada yilanini buyut! D-pad ile yon degistir.', players:'1-4', genre:'Strateji', minPlayers:1, maxPlayers:4, color1:'#1b4332', color2:'#2d6a4f' },
    { id:'tap-race', name:'Hiz Yarisi', emoji:'\u26A1', desc:'Butona en hizli basan kazanir! 3D yaris pistinde kosu.', players:'2-8', genre:'Parti', minPlayers:2, maxPlayers:8, color1:'#ff6b35', color2:'#d62828' },
    { id:'brick-breaker', name:'Tugla Kirici', emoji:'\u{1F9F1}', desc:'3D tugla duvarini yik! Slider ile pedali kaydir.', players:'1-4', genre:'Arcade', minPlayers:1, maxPlayers:4, color1:'#7209b7', color2:'#3a0ca3' },
    { id:'sumo-push', name:'Sumo Arena', emoji:'\u{1F93C}', desc:'3D arenada rakiplerini it! Joystick + Dash ile saldir.', players:'2-4', genre:'Dovus', minPlayers:2, maxPlayers:4, color1:'#e63946', color2:'#1d3557' },
    { id:'tank-battle', name:'Tank Savasi', emoji:'\u{1F3AF}', desc:'3D arenada tank savasi! Joystick ile hareket, ates butonu ile vur.', players:'2-4', genre:'Aksiyon', minPlayers:2, maxPlayers:4, color1:'#2d2d2d', color2:'#4a4a00' },
    { id:'flappy-race', name:'Flappy Yaris', emoji:'\u{1F426}', desc:'Kanatlarin var ama zor ucuyorsun! Engelleri as, en uzaga git.', players:'2-4', genre:'Arcade', minPlayers:2, maxPlayers:4, color1:'#1a3a5a', color2:'#2a6a4a' },
    { id:'color-match', name:'Renk Eslestir', emoji:'\u{1F3A8}', desc:'Dogru rengi en hizli sec! Hizli refleks, yuksek puan.', players:'1-8', genre:'Parti', minPlayers:1, maxPlayers:8, color1:'#aa2244', color2:'#2244aa' },
    { id:'bomberman', name:'Bomberman', emoji:'\u{1F4A3}', desc:'Bomba birak, dusman yok et! Klasik bomberman 3D.', players:'2-4', genre:'Strateji', minPlayers:2, maxPlayers:4, color1:'#4a3a00', color2:'#2a4a2a' },
    { id:'aim-trainer', name:'Nisanci', emoji:'\u{1F52B}', desc:'Hedefleri vur! Joystick ile nisan al, ates butonu ile pat!', players:'1-4', genre:'Beceri', minPlayers:1, maxPlayers:4, color1:'#1a1a3a', color2:'#3a1a1a' }
];

// DOM
const waitingOverlay = document.getElementById('waitingOverlay');
const mainUI = document.getElementById('mainUI');
const gameContainer = document.getElementById('gameContainer');
const gameMount = document.getElementById('gameMount');
const gameOverlay = document.getElementById('gameOverlay');
const roomCodeBig = document.getElementById('roomCodeBig');
const roomCodeSmall = document.getElementById('roomCodeSmall');
const serverUrlEl = document.getElementById('serverUrl');
const playersBar = document.getElementById('playersBar');
const gameCarousel = document.getElementById('gameCarousel');
const selectedGameTitle = document.getElementById('selectedGameTitle');
const selectedGameDesc = document.getElementById('selectedGameDesc');
const selectedGamePlayers = document.getElementById('selectedGamePlayers');
const selectedGameGenre = document.getElementById('selectedGameGenre');
const startPrompt = document.getElementById('startPrompt');
const gameTitleEl = document.getElementById('gameTitle');
const exitBtn = document.getElementById('exitGame');

serverUrlEl.textContent = window.location.host;

// BG particles
const particlesEl = document.getElementById('psBgParticles');
for (let i = 0; i < 50; i++) {
    const p = document.createElement('div');
    p.className = 'ps-particle';
    p.style.left = Math.random()*100+'%';
    p.style.top = Math.random()*100+'%';
    p.style.animationDelay = Math.random()*8+'s';
    p.style.animationDuration = (5+Math.random()*10)+'s';
    particlesEl.appendChild(p);
}

// Create room
socket.emit('create-room', function(data) {
    roomCode = data.code;
    roomCodeBig.textContent = roomCode;
    roomCodeSmall.textContent = roomCode;
    console.log('Room created:', roomCode);
});

// Carousel
function buildCarousel() {
    gameCarousel.innerHTML = '';
    GAMES.forEach(function(game, i) {
        const card = document.createElement('div');
        card.className = 'ps-game-card' + (i === selectedIndex ? ' selected' : '');
        card.style.setProperty('--card-color1', game.color1);
        card.style.setProperty('--card-color2', game.color2);
        card.innerHTML = '<div class="ps-card-bg"></div><div class="ps-card-emoji">'+game.emoji+'</div><div class="ps-card-name">'+game.name+'</div><div class="ps-card-players">'+game.players+' Oyuncu</div>';
        gameCarousel.appendChild(card);
    });
    updateCarouselPosition();
    updateGameInfo();
}

function updateCarouselPosition() {
    const cards = gameCarousel.querySelectorAll('.ps-game-card');
    cards.forEach(function(card, i) {
        card.classList.toggle('selected', i === selectedIndex);
        const offset = i - selectedIndex;
        const absOffset = Math.abs(offset);
        card.style.transform = 'translateX('+offset*220+'px) scale('+(i===selectedIndex?1.15:Math.max(.7,1-absOffset*.12))+')';
        card.style.opacity = Math.max(.3, 1-absOffset*.25);
        card.style.zIndex = 100 - absOffset;
    });
}

function updateGameInfo() {
    const g = GAMES[selectedIndex];
    selectedGameTitle.textContent = g.name;
    selectedGameDesc.textContent = g.desc;
    selectedGamePlayers.textContent = g.players+' Oyuncu';
    selectedGameGenre.textContent = g.genre;
    const ok = players.length >= g.minPlayers;
    startPrompt.innerHTML = ok
        ? '<span class="ps-btn-icon">&#9654;</span> Baslatmak icin <strong>A</strong> tusuna bas'
        : '<span class="ps-warn">En az '+g.minPlayers+' oyuncu gerekli</span>';
    var grad = document.querySelector('.ps-gradient');
    if (grad) grad.style.background = 'radial-gradient(ellipse at 50% 80%,'+g.color1+'44 0%,transparent 70%),radial-gradient(ellipse at 80% 20%,'+g.color2+'33 0%,transparent 50%)';
}

function navigateCarousel(dir) {
    selectedIndex = Math.max(0, Math.min(GAMES.length-1, selectedIndex+dir));
    updateCarouselPosition();
    updateGameInfo();
}

function selectGame() {
    const g = GAMES[selectedIndex];
    if (players.length < g.minPlayers) return;
    startGameSession(g);
}

// Players
socket.on('player-joined', function(data) {
    players = data.players;
    updatePlayersBar();
    if (players.length === 1) {
        waitingOverlay.classList.add('fade-out');
        setTimeout(function() {
            waitingOverlay.style.display = 'none';
            mainUI.style.display = 'flex';
            mainUI.classList.add('fade-in');
            buildCarousel();
        }, 500);
    }
    updateGameInfo();
});

socket.on('player-left', function(data) {
    players = data.players;
    updatePlayersBar();
    updateGameInfo();
});

function updatePlayersBar() {
    playersBar.innerHTML = players.map(function(p) {
        return '<div class="ps-player-avatar" style="background:'+p.color+'" title="'+p.name+'">'
            +(p.isHost?'<span class="ps-host-crown">&#128081;</span>':'')
            +'<span>'+p.name.charAt(0).toUpperCase()+'</span></div>';
    }).join('');
}

// Host menu
socket.on('menu-navigate', function(data) {
    if (data.direction === 'left') navigateCarousel(-1);
    else if (data.direction === 'right') navigateCarousel(1);
});
socket.on('menu-select', function() { selectGame(); });

// Host exits game from phone
socket.on('host-exit-game', function() {
    if (gameInstance && gameInstance.stop) gameInstance.stop();
    gameInstance = null;
    currentGame = null;
    gameMount.innerHTML = '';
    gameContainer.style.display = 'none';
    mainUI.style.display = 'flex';
    buildCarousel();
});

// Game Session
function startGameSession(game) {
    currentGame = game.id;
    socket.emit('start-game', { game: game.id });
    mainUI.style.display = 'none';
    gameContainer.style.display = 'block';
    gameTitleEl.textContent = game.name;
    gameMount.innerHTML = '';
    gameOverlay.width = window.innerWidth;
    gameOverlay.height = window.innerHeight;

    var GameClasses = {
        'space-race': window.SpaceRaceGame3D,
        'pong': window.PongGame3D,
        'quiz': window.QuizGame3D,
        'snake-battle': window.SnakeBattleGame3D,
        'tap-race': window.TapRaceGame3D,
        'brick-breaker': window.BrickBreakerGame3D,
        'sumo-push': window.SumoPushGame3D,
        'tank-battle': window.TankBattleGame3D,
        'flappy-race': window.FlappyRaceGame3D,
        'color-match': window.ColorMatchGame3D,
        'bomberman': window.BombermanGame3D,
        'aim-trainer': window.AimTrainerGame3D
    };

    var GameClass = GameClasses[game.id];
    if (GameClass) {
        gameInstance = new GameClass(gameMount, gameOverlay, players, socket);
        gameInstance.start();
    }
}

socket.on('controller-input', function(data) {
    if (gameInstance && gameInstance.handleInput) gameInstance.handleInput(data);
});

exitBtn.addEventListener('click', function() {
    if (gameInstance && gameInstance.stop) gameInstance.stop();
    gameInstance = null;
    currentGame = null;
    gameMount.innerHTML = '';
    gameContainer.style.display = 'none';
    mainUI.style.display = 'flex';
    buildCarousel();
    socket.emit('back-to-lobby');
});

window.addEventListener('resize', function() {
    if (gameContainer.style.display !== 'none') {
        gameOverlay.width = window.innerWidth;
        gameOverlay.height = window.innerHeight;
        if (gameInstance && gameInstance.resize) gameInstance.resize();
    }
});
