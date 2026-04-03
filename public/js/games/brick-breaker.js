// Brick Breaker 3D
class BrickBreakerGame3D {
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

        this.fieldW = 14;
        this.fieldH = 18;
        this.bricks = [];
        this.brickMeshes = [];
        this.balls = [];
        this.paddles = [];
        this.score = 0;
        this.combo = 0;
        this.level = 1;
        this.lives = 3;
        this.gameOver = false;
    }

    start() {
        this.mount.appendChild(this.renderer.domElement);
        this.running = true;

        this.scene.background = new THREE.Color(0x0a0a2a);
        this.scene.add(new THREE.AmbientLight(0x334466, 0.5));
        const light = new THREE.DirectionalLight(0xffffff, 1);
        light.position.set(5, 15, 8);
        this.scene.add(light);

        // Field floor (dark)
        const floor = new THREE.Mesh(
            new THREE.PlaneGeometry(this.fieldW, this.fieldH),
            new THREE.MeshStandardMaterial({ color:0x0a0a1a, roughness:0.9 })
        );
        floor.rotation.x = -Math.PI/2;
        this.scene.add(floor);

        // Side walls
        const wallMat = new THREE.MeshStandardMaterial({ color:0x222244, transparent:true, opacity:0.3 });
        [[-this.fieldW/2,0.5,0, 0.2,1,this.fieldH],[this.fieldW/2,0.5,0, 0.2,1,this.fieldH],[0,0.5,-this.fieldH/2, this.fieldW,1,0.2]].forEach(([x,y,z,w,h,d])=>{
            const wall = new THREE.Mesh(new THREE.BoxGeometry(w,h,d), wallMat);
            wall.position.set(x,y,z);
            this.scene.add(wall);
        });

        // Paddles
        this.players.forEach((p, i) => {
            const geo = new THREE.BoxGeometry(2.5, 0.3, 0.4);
            const mat = new THREE.MeshStandardMaterial({ color:new THREE.Color(p.color), emissive:new THREE.Color(p.color), emissiveIntensity:0.3 });
            const mesh = new THREE.Mesh(geo, mat);
            mesh.position.set((i-(this.players.length-1)/2)*3, 0.15, this.fieldH/2-1);
            this.scene.add(mesh);
            this.paddles.push({ mesh, index:p.index, color:p.color, name:p.name, sliderVal:0.5 });
        });

        this.generateBricks();
        this.spawnBall();

        this.camera.position.set(0, 15, 14);
        this.camera.lookAt(0, 0, 0);
        this.animate();
    }

    stop() { this.running = false; this.renderer.dispose(); }
    resize() {
        this.camera.aspect = window.innerWidth/window.innerHeight;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(window.innerWidth, window.innerHeight);
    }

    generateBricks() {
        this.brickMeshes.forEach(m => this.scene.remove(m));
        this.bricks = [];
        this.brickMeshes = [];
        const cols = 8;
        const rows = Math.min(4+this.level, 6);
        const brickW = 1.4;
        const brickH = 0.5;
        const colors = [0xff4444, 0xff8844, 0xffaa00, 0x44cc44, 0x4488ff, 0xcc44ff];
        const startX = -(cols-1)*brickW/2;

        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                const color = colors[r % colors.length];
                const geo = new THREE.BoxGeometry(brickW-0.1, 0.4, brickH-0.05);
                const mat = new THREE.MeshStandardMaterial({ color, emissive:color, emissiveIntensity:0.15 });
                const mesh = new THREE.Mesh(geo, mat);
                mesh.position.set(startX+c*brickW, 0.2, -this.fieldH/2+2+r*brickH);
                this.scene.add(mesh);
                this.bricks.push({ mesh, hits: r<1?2:1 });
                this.brickMeshes.push(mesh);
            }
        }
    }

    spawnBall() {
        const geo = new THREE.SphereGeometry(0.2, 12, 12);
        const mat = new THREE.MeshStandardMaterial({ color:0xffffff, emissive:0x00aaff, emissiveIntensity:0.5 });
        const mesh = new THREE.Mesh(geo, mat);
        const ballLight = new THREE.PointLight(0x00aaff, 0.5, 4);
        mesh.add(ballLight);
        mesh.position.set(0, 0.25, this.fieldH/2-2);
        this.scene.add(mesh);
        const angle = -Math.PI/2 + (Math.random()-.5)*.5;
        this.balls.push({ mesh, vx:Math.cos(angle)*0.12, vz:Math.sin(angle)*0.12, speed:0.12 });
    }

    handleInput(data) {
        const p = this.paddles.find(p => p.index === data.playerIndex);
        if (!p) return;
        if (data.input === 'slider') p.sliderVal = data.value;
        if (data.action === 'press') {
            if (data.input === 'left') p.sliderVal = Math.max(0, p.sliderVal-.1);
            if (data.input === 'right') p.sliderVal = Math.min(1, p.sliderVal+.1);
        }
    }

    animate() {
        if (!this.running) return;
        requestAnimationFrame(() => this.animate());

        if (!this.gameOver) {
            // Move paddles
            this.paddles.forEach(p => {
                const targetX = (p.sliderVal - 0.5) * (this.fieldW - 3);
                p.mesh.position.x += (targetX - p.mesh.position.x) * 0.15;
            });

            // Move balls
            this.balls.forEach(ball => {
                ball.mesh.position.x += ball.vx;
                ball.mesh.position.z += ball.vz;
                ball.mesh.rotation.x += 0.1;

                // Walls
                if (Math.abs(ball.mesh.position.x) > this.fieldW/2-0.3) {
                    ball.vx = -ball.vx;
                    ball.mesh.position.x = Math.sign(ball.mesh.position.x)*(this.fieldW/2-0.3);
                }
                if (ball.mesh.position.z < -this.fieldH/2+0.3) {
                    ball.vz = -ball.vz;
                    ball.mesh.position.z = -this.fieldH/2+0.3;
                }

                // Paddle collision
                this.paddles.forEach(p => {
                    const bx = ball.mesh.position.x;
                    const bz = ball.mesh.position.z;
                    const px = p.mesh.position.x;
                    const pz = p.mesh.position.z;
                    if (ball.vz > 0 && Math.abs(bx-px)<1.5 && Math.abs(bz-pz)<0.4) {
                        const hit = (bx-px)/1.25;
                        ball.speed = Math.min(ball.speed+.005, 0.2);
                        ball.vx = Math.sin(hit*0.8)*ball.speed;
                        ball.vz = -Math.cos(hit*0.8)*ball.speed;
                        this.combo = 0;
                    }
                });

                // Brick collision
                for (let i = this.bricks.length-1; i >= 0; i--) {
                    const b = this.bricks[i];
                    const bx = ball.mesh.position.x;
                    const bz = ball.mesh.position.z;
                    const mx = b.mesh.position.x;
                    const mz = b.mesh.position.z;
                    if (Math.abs(bx-mx)<0.8 && Math.abs(bz-mz)<0.35) {
                        ball.vz = -ball.vz;
                        b.hits--;
                        if (b.hits <= 0) {
                            this.combo++;
                            this.score += 10*this.combo;
                            this.scene.remove(b.mesh);
                            this.bricks.splice(i, 1);
                            this.brickMeshes.splice(i, 1);
                        } else {
                            b.mesh.material.opacity = 0.5;
                            b.mesh.material.transparent = true;
                        }
                        break;
                    }
                }

                // Lost
                if (ball.mesh.position.z > this.fieldH/2+1) {
                    ball.dead = true;
                    this.scene.remove(ball.mesh);
                    this.lives--;
                }
            });

            this.balls = this.balls.filter(b => !b.dead);
            if (this.balls.length === 0) {
                if (this.lives <= 0) this.gameOver = true;
                else this.spawnBall();
            }

            if (this.bricks.length === 0) {
                this.level++;
                this.generateBricks();
                this.balls.forEach(b => this.scene.remove(b.mesh));
                this.balls = [];
                this.spawnBall();
            }
        }

        this.renderer.render(this.scene, this.camera);
        this.renderHUD();
    }

    renderHUD() {
        const ctx = this.ctx;
        const w = this.overlay.width;
        const h = this.overlay.height;
        ctx.clearRect(0, 0, w, h);

        ctx.fillStyle = '#fff';
        ctx.font = 'bold 16px Orbitron';
        ctx.textAlign = 'left';
        ctx.fillText(`Skor: ${this.score}`, 20, 80);
        ctx.textAlign = 'center';
        ctx.fillText(`Level ${this.level}`, w/2, 80);

        // Lives
        ctx.textAlign = 'right';
        for (let i = 0; i < this.lives; i++) {
            ctx.fillStyle = '#ff4444';
            ctx.beginPath();
            ctx.arc(w-20-i*22, 75, 7, 0, Math.PI*2);
            ctx.fill();
        }

        if (this.combo > 1) {
            ctx.fillStyle = '#ffaa00';
            ctx.font = '14px Orbitron';
            ctx.textAlign = 'center';
            ctx.fillText(`x${this.combo} COMBO!`, w/2, 100);
        }

        if (this.gameOver) {
            ctx.fillStyle = 'rgba(0,0,0,.7)';
            ctx.fillRect(0, 0, w, h);
            ctx.fillStyle = '#ff4444';
            ctx.font = 'bold 48px Orbitron';
            ctx.textAlign = 'center';
            ctx.fillText('OYUN BITTI', w/2, h/2-20);
            ctx.fillStyle = '#fff';
            ctx.font = '24px Orbitron';
            ctx.fillText(`Skor: ${this.score}`, w/2, h/2+30);
        }
    }
}

window.BrickBreakerGame3D = BrickBreakerGame3D;
