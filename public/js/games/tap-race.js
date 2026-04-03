// Tap Race 3D
class TapRaceGame3D {
    constructor(mount, overlay, players, socket) {
        this.mount = mount;
        this.overlay = overlay;
        this.ctx = overlay.getContext('2d');
        this.players = players;
        this.socket = socket;
        this.running = false;

        this.scene = new THREE.Scene();
        this.camera = new THREE.PerspectiveCamera(50, window.innerWidth/window.innerHeight, 0.1, 200);
        this.renderer = new THREE.WebGLRenderer({ antialias:true });
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

        this.trackLen = 40;
        this.tapGoal = 150;
        this.racers = [];
        this.phase = 'countdown';
        this.countdown = 180;
        this.winner = null;
    }

    start() {
        this.mount.appendChild(this.renderer.domElement);
        this.running = true;

        this.scene.background = new THREE.Color(0x1a0a0a);
        this.scene.fog = new THREE.Fog(0x1a0a0a, 30, 60);
        this.scene.add(new THREE.AmbientLight(0x554433, 0.6));
        const sun = new THREE.DirectionalLight(0xffffff, 1);
        sun.position.set(10, 15, 5);
        this.scene.add(sun);

        // Track
        const trackGeo = new THREE.PlaneGeometry(this.players.length*3+2, this.trackLen);
        const trackMat = new THREE.MeshStandardMaterial({ color:0x332211, roughness:0.8 });
        const track = new THREE.Mesh(trackGeo, trackMat);
        track.rotation.x = -Math.PI/2;
        track.position.z = -this.trackLen/2;
        this.scene.add(track);

        // Lane lines
        for (let i = 0; i <= this.players.length; i++) {
            const x = (i - this.players.length/2) * 3;
            const lineGeo = new THREE.BoxGeometry(0.05, 0.02, this.trackLen);
            const line = new THREE.Mesh(lineGeo, new THREE.MeshBasicMaterial({ color:0x554422 }));
            line.position.set(x, 0.01, -this.trackLen/2);
            this.scene.add(line);
        }

        // Finish line
        const finishGeo = new THREE.BoxGeometry(this.players.length*3+2, 0.02, 0.3);
        const finish = new THREE.Mesh(finishGeo, new THREE.MeshBasicMaterial({ color:0xffaa00 }));
        finish.position.set(0, 0.02, -this.trackLen);
        this.scene.add(finish);

        // Racers (running characters as capsules)
        this.players.forEach((p, i) => {
            const x = (i - (this.players.length-1)/2) * 3;
            const group = new THREE.Group();

            // Body
            const body = new THREE.Mesh(
                new THREE.CapsuleGeometry(0.3, 0.8, 4, 8),
                new THREE.MeshStandardMaterial({ color:new THREE.Color(p.color) })
            );
            body.position.y = 0.7;
            group.add(body);

            // Head
            const head = new THREE.Mesh(
                new THREE.SphereGeometry(0.25, 8, 8),
                new THREE.MeshStandardMaterial({ color:new THREE.Color(p.color), emissive:new THREE.Color(p.color), emissiveIntensity:0.2 })
            );
            head.position.y = 1.35;
            group.add(head);

            group.position.set(x, 0, 0);
            this.scene.add(group);

            this.racers.push({
                mesh: group, name:p.name, color:p.color, index:p.index,
                taps:0, progress:0, bobPhase:0
            });
        });

        this.camera.position.set(0, 8, 6);
        this.camera.lookAt(0, 0, -10);
        this.animate();
    }

    stop() { this.running = false; this.renderer.dispose(); }
    resize() {
        this.camera.aspect = window.innerWidth/window.innerHeight;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(window.innerWidth, window.innerHeight);
    }

    handleInput(data) {
        if (this.phase !== 'racing') return;
        if (data.action !== 'press' || data.input !== 'a') return;
        const r = this.racers.find(r => r.index === data.playerIndex);
        if (!r || r.progress >= this.tapGoal) return;

        r.taps++;
        r.progress++;
        r.bobPhase += 0.8;

        if (!this.winner && r.progress >= this.tapGoal) {
            this.winner = r;
            this.phase = 'finish';
        }
    }

    animate() {
        if (!this.running) return;
        requestAnimationFrame(() => this.animate());

        if (this.phase === 'countdown') {
            this.countdown--;
            if (this.countdown <= 0) this.phase = 'racing';
        }

        // Move racers
        this.racers.forEach(r => {
            const targetZ = -(r.progress / this.tapGoal) * this.trackLen;
            r.mesh.position.z += (targetZ - r.mesh.position.z) * 0.1;

            // Running animation
            if (this.phase === 'racing' && r.progress < this.tapGoal) {
                r.mesh.children[0].position.y = 0.7 + Math.abs(Math.sin(r.bobPhase)) * 0.15;
                r.mesh.children[1].position.y = 1.35 + Math.abs(Math.sin(r.bobPhase)) * 0.15;
            }
        });

        // Camera follow
        let leadZ = 0;
        this.racers.forEach(r => { if (r.mesh.position.z < leadZ) leadZ = r.mesh.position.z; });
        this.camera.position.z += (leadZ + 8 - this.camera.position.z) * 0.03;
        this.camera.lookAt(0, 0, leadZ - 5);

        this.renderer.render(this.scene, this.camera);
        this.renderHUD();
    }

    renderHUD() {
        const ctx = this.ctx;
        const w = this.overlay.width;
        const h = this.overlay.height;
        ctx.clearRect(0, 0, w, h);

        // Progress bars
        this.racers.forEach((r, i) => {
            const barW = 200;
            const barH = 20;
            const x = 20;
            const y = h - 50 - i * 30;
            const pct = r.progress / this.tapGoal;

            ctx.fillStyle = 'rgba(0,0,0,.4)';
            ctx.fillRect(x, y, barW, barH);
            ctx.fillStyle = r.color;
            ctx.fillRect(x, y, barW * pct, barH);
            ctx.strokeStyle = 'rgba(255,255,255,.2)';
            ctx.strokeRect(x, y, barW, barH);

            ctx.fillStyle = r.color;
            ctx.font = 'bold 11px Inter';
            ctx.textAlign = 'right';
            ctx.fillText(`${r.name}: ${r.taps}`, x - 5, y + 14);
        });

        // Countdown
        if (this.phase === 'countdown') {
            ctx.fillStyle = 'rgba(0,0,0,.6)';
            ctx.fillRect(0, 0, w, h);
            const sec = Math.ceil(this.countdown/60);
            ctx.fillStyle = sec>0?'#fff':'#44ff44';
            ctx.font = 'bold 80px Orbitron';
            ctx.textAlign = 'center';
            ctx.fillText(sec>0?sec:'BASLA!', w/2, h/2+20);
        }

        // Winner
        if (this.winner) {
            ctx.fillStyle = 'rgba(0,0,0,.5)';
            ctx.fillRect(0, 0, w, h);
            ctx.fillStyle = this.winner.color;
            ctx.font = 'bold 48px Orbitron';
            ctx.textAlign = 'center';
            ctx.fillText(this.winner.name, w/2, h/2-20);
            ctx.fillStyle = '#ffaa00';
            ctx.font = '24px Orbitron';
            ctx.fillText(`KAZANDI! (${this.winner.taps} tap)`, w/2, h/2+30);
        }
    }
}

window.TapRaceGame3D = TapRaceGame3D;
