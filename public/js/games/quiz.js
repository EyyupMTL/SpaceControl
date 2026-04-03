// Quiz 3D
class QuizGame3D {
    constructor(mount, overlay, players, socket) {
        this.mount = mount;
        this.overlay = overlay;
        this.ctx = overlay.getContext('2d');
        this.players = players;
        this.socket = socket;
        this.running = false;

        this.scene = new THREE.Scene();
        this.camera = new THREE.PerspectiveCamera(50, window.innerWidth/window.innerHeight, 0.1, 100);
        this.renderer = new THREE.WebGLRenderer({ antialias:true });
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

        this.questions = this.getQuestions();
        this.currentQ = 0;
        this.phase = 'showing';
        this.phaseTimer = 0;
        this.scores = {};
        this.answers = {};
        this.roundResult = null;
        this.gameOver = false;
        this.podiums = [];
        this.optionBoxes = [];
        this.players.forEach(p => this.scores[p.index] = 0);
    }

    getQuestions() {
        return [
            { q:"Dunyanin en buyuk okyanusu?", o:["Atlas","Buyuk Okyanus","Hint","Kuzey Buz"], c:1 },
            { q:"Isik hizi saniyede kac km?", o:["100.000","200.000","300.000","400.000"], c:2 },
            { q:"Kizil Gezegen hangisi?", o:["Venus","Jupiter","Mars","Saturn"], c:2 },
            { q:"Insan vucudundaki en buyuk organ?", o:["Kalp","Karaciger","Beyin","Deri"], c:3 },
            { q:"FIFA Dunya Kupasi ilk yil?", o:["1926","1930","1934","1938"], c:1 },
            { q:"Periyodik tabloda O simgesi?", o:["Altin","Oksijen","Osmiyum","Oganesson"], c:1 },
            { q:"Dunyanin en uzun nehri?", o:["Amazon","Nil","Mississippi","Yangtze"], c:1 },
            { q:"Futbol takiminda kac oyuncu?", o:["9","10","11","12"], c:2 },
            { q:"Turkiye'nin baskenti?", o:["Istanbul","Ankara","Izmir","Bursa"], c:1 },
            { q:"Pi sayisinin ilk iki basamagi?", o:["3.12","3.14","3.16","3.18"], c:1 }
        ];
    }

    start() {
        this.mount.appendChild(this.renderer.domElement);
        this.running = true;

        this.scene.background = new THREE.Color(0x0a0a2a);
        this.scene.add(new THREE.AmbientLight(0x334466, 0.8));
        const spot = new THREE.SpotLight(0xffffff, 1.2, 40);
        spot.position.set(0, 15, 5);
        this.scene.add(spot);

        // Stage floor
        const floor = new THREE.Mesh(
            new THREE.CylinderGeometry(8, 8, 0.3, 32),
            new THREE.MeshStandardMaterial({ color:0x1a1a3a })
        );
        floor.position.y = -0.15;
        this.scene.add(floor);

        // Player podiums
        this.players.forEach((p, i) => {
            const angle = (i / this.players.length) * Math.PI * 2 - Math.PI/2;
            const x = Math.cos(angle) * 5;
            const z = Math.sin(angle) * 5;

            const podium = new THREE.Mesh(
                new THREE.CylinderGeometry(0.5, 0.6, 0.8, 8),
                new THREE.MeshStandardMaterial({ color:new THREE.Color(p.color), emissive:new THREE.Color(p.color), emissiveIntensity:0.2 })
            );
            podium.position.set(x, 0.4, z);
            this.scene.add(podium);

            const sphere = new THREE.Mesh(
                new THREE.SphereGeometry(0.4, 16, 16),
                new THREE.MeshStandardMaterial({ color:new THREE.Color(p.color), emissive:new THREE.Color(p.color), emissiveIntensity:0.3 })
            );
            sphere.position.set(x, 1.2, z);
            this.scene.add(sphere);

            this.podiums.push({ podium, sphere, baseY:1.2, angle });
        });

        // Option pillars
        const optColors = [0xff4444, 0x4488ff, 0xffaa00, 0x44cc44];
        const labels = ['A','B','C','D'];
        for (let i = 0; i < 4; i++) {
            const angle = (i / 4) * Math.PI - Math.PI/4;
            const x = Math.cos(angle) * 3;
            const z = Math.sin(angle) * 3 - 1;
            const box = new THREE.Mesh(
                new THREE.BoxGeometry(1.2, 0.8, 0.15),
                new THREE.MeshStandardMaterial({ color:optColors[i], emissive:optColors[i], emissiveIntensity:0.1 })
            );
            box.position.set(x, 0.4, z);
            box.lookAt(0, 0.4, 0);
            this.scene.add(box);
            this.optionBoxes.push(box);
        }

        this.camera.position.set(0, 8, 10);
        this.camera.lookAt(0, 1, 0);

        this.showQuestion();
        this.animate();
    }

    stop() { this.running = false; this.renderer.dispose(); }
    resize() {
        this.camera.aspect = window.innerWidth/window.innerHeight;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(window.innerWidth, window.innerHeight);
    }

    showQuestion() {
        if (this.currentQ >= this.questions.length) { this.gameOver = true; return; }
        this.phase = 'showing';
        this.phaseTimer = 60;
        this.answers = {};
    }

    handleInput(data) {
        if (this.phase !== 'waiting') return;
        if (this.answers[data.playerIndex] !== undefined) return;
        const map = {'quiz-a':0,'quiz-b':1,'quiz-c':2,'quiz-d':3};
        const ans = map[data.input];
        if (ans === undefined) return;
        this.answers[data.playerIndex] = { answer:ans, time:Date.now() };
        if (Object.keys(this.answers).length >= this.players.length) this.showResult();
    }

    showResult() {
        this.phase = 'result';
        this.phaseTimer = 150;
        const q = this.questions[this.currentQ];
        this.roundResult = { correct:q.c, results:{} };
        this.players.forEach(p => {
            const a = this.answers[p.index];
            const correct = a && a.answer === q.c;
            if (correct) this.scores[p.index] += 100;
            this.roundResult.results[p.index] = correct;
        });
    }

    animate() {
        if (!this.running) return;
        requestAnimationFrame(() => this.animate());

        this.phaseTimer--;
        if (this.phase === 'showing' && this.phaseTimer <= 0) {
            this.phase = 'waiting'; this.phaseTimer = 600;
        }
        if (this.phase === 'waiting' && this.phaseTimer <= 0) this.showResult();
        if (this.phase === 'result' && this.phaseTimer <= 0) { this.currentQ++; this.showQuestion(); }

        // Animate podiums
        const t = Date.now()/1000;
        this.podiums.forEach((p, i) => {
            p.sphere.position.y = p.baseY + Math.sin(t*2 + i) * 0.1;
            if (this.phase === 'result' && this.roundResult?.results[this.players[i]?.index]) {
                p.sphere.position.y += Math.sin(t*8) * 0.3;
            }
        });

        // Highlight correct option
        this.optionBoxes.forEach((box, i) => {
            if (this.phase === 'result') {
                const q = this.questions[this.currentQ >= this.questions.length ? this.currentQ-1 : this.currentQ];
                box.material.emissiveIntensity = (i === q?.c) ? 0.8 + Math.sin(t*6)*0.2 : 0.05;
            } else {
                box.material.emissiveIntensity = 0.1;
            }
        });

        this.renderer.render(this.scene, this.camera);
        this.renderHUD();
    }

    renderHUD() {
        const ctx = this.ctx;
        const w = this.overlay.width;
        const h = this.overlay.height;
        ctx.clearRect(0, 0, w, h);

        if (this.gameOver) {
            ctx.fillStyle = 'rgba(0,0,0,.7)';
            ctx.fillRect(0, 0, w, h);
            ctx.fillStyle = '#ffaa00';
            ctx.font = 'bold 42px Orbitron';
            ctx.textAlign = 'center';
            ctx.fillText('OYUN BITTI!', w/2, h*0.2);
            const sorted = [...this.players].sort((a,b) => (this.scores[b.index]||0) - (this.scores[a.index]||0));
            sorted.forEach((p, i) => {
                ctx.fillStyle = p.color;
                ctx.font = `bold ${i===0?32:22}px Orbitron`;
                ctx.fillText(`${i===0?'🏆 ':''}${p.name}: ${this.scores[p.index]||0}`, w/2, h*0.35+i*50);
            });
            return;
        }

        const q = this.questions[this.currentQ];
        if (!q) return;

        // Question
        ctx.fillStyle = 'rgba(0,0,0,.5)';
        ctx.fillRect(w*0.1, 20, w*0.8, 60);
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 20px Inter';
        ctx.textAlign = 'center';
        ctx.fillText(`Soru ${this.currentQ+1}/${this.questions.length}: ${q.q}`, w/2, 58);

        // Options
        const labels = ['A','B','C','D'];
        const colors = ['#ff4444','#4488ff','#ffaa00','#44cc44'];
        q.o.forEach((opt, i) => {
            const x = w*0.1 + (i%2) * w*0.4;
            const y = h - 130 + Math.floor(i/2) * 50;
            ctx.fillStyle = (this.phase==='result' && i===q.c) ? '#44ff44' + '88' : colors[i]+'33';
            ctx.fillRect(x, y, w*0.35, 40);
            ctx.fillStyle = '#fff';
            ctx.font = '14px Inter';
            ctx.textAlign = 'left';
            ctx.fillText(`${labels[i]}: ${opt}`, x+10, y+26);
        });

        // Timer
        if (this.phase === 'waiting') {
            const secs = Math.ceil(this.phaseTimer/60);
            ctx.fillStyle = secs<=3?'#ff4444':'#00d4ff';
            ctx.font = 'bold 30px Orbitron';
            ctx.textAlign = 'center';
            ctx.fillText(secs, w/2, h-160);
        }

        // Scores
        ctx.fillStyle = 'rgba(0,0,0,.4)';
        ctx.fillRect(w-170, 80, 160, this.players.length*22+10);
        this.players.forEach((p, i) => {
            ctx.fillStyle = p.color;
            ctx.font = '11px Orbitron';
            ctx.textAlign = 'left';
            ctx.fillText(`${p.name}: ${this.scores[p.index]||0}`, w-160, 98+i*22);
        });
    }
}

window.QuizGame3D = QuizGame3D;
