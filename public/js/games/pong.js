// Pong 3D
class PongGame3D {
    constructor(mount, overlay, players, socket) {
        this.mount = mount;
        this.overlay = overlay;
        this.ctx = overlay.getContext('2d');
        this.players = players;
        this.socket = socket;
        this.running = false;

        this.scene = new THREE.Scene();
        this.camera = new THREE.PerspectiveCamera(50, window.innerWidth/window.innerHeight, 0.1, 100);
        this.renderer = new THREE.WebGLRenderer({ antialias: true });
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        this.renderer.shadowMap.enabled = true;

        this.tableW = 12;
        this.tableH = 8;
        this.scores = [0, 0];
        this.maxScore = 7;
        this.winner = null;
    }

    start() {
        this.mount.appendChild(this.renderer.domElement);
        this.running = true;

        this.scene.background = new THREE.Color(0x0a0a2a);

        // Lights
        const ambient = new THREE.AmbientLight(0x334466, 0.5);
        this.scene.add(ambient);
        const spot = new THREE.SpotLight(0xffffff, 1.5, 30, Math.PI/4);
        spot.position.set(0, 12, 0);
        spot.castShadow = true;
        this.scene.add(spot);

        // Table
        const tableGeo = new THREE.BoxGeometry(this.tableW, 0.3, this.tableH);
        const tableMat = new THREE.MeshStandardMaterial({ color:0x0f1a3a, roughness:0.8 });
        this.table = new THREE.Mesh(tableGeo, tableMat);
        this.table.receiveShadow = true;
        this.table.position.y = -0.15;
        this.scene.add(this.table);

        // Center line
        const lineMat = new THREE.MeshBasicMaterial({ color:0x224466 });
        const line = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.02, this.tableH), lineMat);
        line.position.y = 0.01;
        this.scene.add(line);

        // Side walls (glow)
        const wallGeo = new THREE.BoxGeometry(this.tableW+0.5, 0.5, 0.15);
        const wallMat = new THREE.MeshBasicMaterial({ color:0x003366, transparent:true, opacity:0.5 });
        const wall1 = new THREE.Mesh(wallGeo, wallMat);
        wall1.position.set(0, 0.25, this.tableH/2+0.07);
        this.scene.add(wall1);
        const wall2 = wall1.clone();
        wall2.position.z = -this.tableH/2-0.07;
        this.scene.add(wall2);

        // Paddles
        const colors = [this.players[0]?.color || '#ff4444', this.players[1]?.color || '#4488ff'];
        this.paddles = colors.map((c, i) => {
            const geo = new THREE.BoxGeometry(0.3, 0.4, 2.5);
            const mat = new THREE.MeshStandardMaterial({ color:new THREE.Color(c), emissive:new THREE.Color(c), emissiveIntensity:0.3 });
            const mesh = new THREE.Mesh(geo, mat);
            mesh.castShadow = true;
            mesh.position.set(i === 0 ? -this.tableW/2+0.5 : this.tableW/2-0.5, 0.2, 0);
            this.scene.add(mesh);

            const light = new THREE.PointLight(new THREE.Color(c), 0.5, 5);
            light.position.copy(mesh.position);
            this.scene.add(light);

            return { mesh, light, targetZ: 0, sliderVal: 0.5 };
        });

        // Ball
        const ballGeo = new THREE.SphereGeometry(0.25, 16, 16);
        const ballMat = new THREE.MeshStandardMaterial({ color:0xffffff, emissive:0x00aaff, emissiveIntensity:0.4 });
        this.ball = new THREE.Mesh(ballGeo, ballMat);
        this.ball.castShadow = true;
        this.ball.position.y = 0.25;
        this.scene.add(this.ball);

        const ballLight = new THREE.PointLight(0x00aaff, 0.8, 5);
        this.ball.add(ballLight);

        this.ballVel = { x: 0.08 * (Math.random()>.5?1:-1), z: (Math.random()-.5)*0.06 };
        this.ballSpeed = 0.08;

        this.camera.position.set(0, 10, 8);
        this.camera.lookAt(0, 0, 0);

        this.animate();
    }

    stop() { this.running = false; this.renderer.dispose(); }
    resize() {
        this.camera.aspect = window.innerWidth/window.innerHeight;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(window.innerWidth, window.innerHeight);
    }

    handleInput(data) {
        const idx = data.playerIndex;
        if (idx > 1) return;
        if (data.input === 'slider') {
            this.paddles[idx].sliderVal = data.value;
        }
        // D-pad fallback
        if (data.action === 'press') {
            if (data.input === 'up') this.paddles[idx].sliderVal = Math.max(0, this.paddles[idx].sliderVal - 0.15);
            if (data.input === 'down') this.paddles[idx].sliderVal = Math.min(1, this.paddles[idx].sliderVal + 0.15);
        }
    }

    resetBall() {
        this.ball.position.set(0, 0.25, 0);
        const angle = (Math.random()-.5)*0.5;
        const dir = Math.random()>.5?1:-1;
        this.ballSpeed = 0.08;
        this.ballVel = { x: Math.cos(angle)*this.ballSpeed*dir, z: Math.sin(angle)*this.ballSpeed };
    }

    animate() {
        if (!this.running) return;
        requestAnimationFrame(() => this.animate());

        if (!this.winner) {
            // Move paddles
            this.paddles.forEach(p => {
                const targetZ = (p.sliderVal - 0.5) * (this.tableH - 2.5);
                p.mesh.position.z += (targetZ - p.mesh.position.z) * 0.15;
                p.light.position.z = p.mesh.position.z;
            });

            // Move ball
            this.ball.position.x += this.ballVel.x;
            this.ball.position.z += this.ballVel.z;

            // Wall bounce
            if (Math.abs(this.ball.position.z) > this.tableH/2 - 0.3) {
                this.ballVel.z = -this.ballVel.z;
                this.ball.position.z = Math.sign(this.ball.position.z) * (this.tableH/2 - 0.3);
            }

            // Paddle collision
            this.paddles.forEach((p, i) => {
                const px = p.mesh.position.x;
                const pz = p.mesh.position.z;
                const bx = this.ball.position.x;
                const bz = this.ball.position.z;

                if (Math.abs(bx - px) < 0.5 && Math.abs(bz - pz) < 1.5) {
                    const hitPos = (bz - pz) / 1.25;
                    this.ballSpeed = Math.min(this.ballSpeed + 0.005, 0.18);
                    const angle = hitPos * 0.6;
                    this.ballVel.x = Math.cos(angle) * this.ballSpeed * (i === 0 ? 1 : -1);
                    this.ballVel.z = Math.sin(angle) * this.ballSpeed;
                    this.ball.position.x = px + (i === 0 ? 0.5 : -0.5);
                }
            });

            // Score
            if (this.ball.position.x < -this.tableW/2 - 1) {
                this.scores[1]++;
                if (this.scores[1] >= this.maxScore) this.winner = this.players[1] || { name:'P2', color:'#4488ff' };
                this.resetBall();
            }
            if (this.ball.position.x > this.tableW/2 + 1) {
                this.scores[0]++;
                if (this.scores[0] >= this.maxScore) this.winner = this.players[0] || { name:'P1', color:'#ff4444' };
                this.resetBall();
            }
        }

        // Ball spin effect
        this.ball.rotation.x += 0.05;
        this.ball.rotation.z += 0.03;

        this.renderer.render(this.scene, this.camera);
        this.renderHUD();
    }

    renderHUD() {
        const ctx = this.ctx;
        const w = this.overlay.width;
        const h = this.overlay.height;
        ctx.clearRect(0, 0, w, h);

        // Scores
        ctx.font = 'bold 60px Orbitron';
        ctx.textAlign = 'center';
        ctx.fillStyle = (this.players[0]?.color||'#ff4444')+'55';
        ctx.fillText(this.scores[0], w*0.3, 80);
        ctx.fillStyle = (this.players[1]?.color||'#4488ff')+'55';
        ctx.fillText(this.scores[1], w*0.7, 80);

        // Names
        ctx.font = '14px Orbitron';
        ctx.fillStyle = this.players[0]?.color||'#ff4444';
        ctx.fillText(this.players[0]?.name||'P1', w*0.3, h-30);
        ctx.fillStyle = this.players[1]?.color||'#4488ff';
        ctx.fillText(this.players[1]?.name||'P2', w*0.7, h-30);

        if (this.winner) {
            ctx.fillStyle = 'rgba(0,0,0,.6)';
            ctx.fillRect(0, 0, w, h);
            ctx.fillStyle = this.winner.color;
            ctx.font = 'bold 48px Orbitron';
            ctx.fillText(this.winner.name, w/2, h/2-20);
            ctx.fillStyle = '#ffaa00';
            ctx.font = '24px Orbitron';
            ctx.fillText('KAZANDI!', w/2, h/2+30);
        }
    }
}

window.PongGame3D = PongGame3D;
