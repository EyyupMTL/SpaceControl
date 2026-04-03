// Sumo Push 3D
class SumoPushGame3D {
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

        this.arenaR = 8;
        this.fighters = [];
        this.scores = {};
        this.round = 1;
        this.maxRounds = 5;
        this.phase = 'countdown';
        this.countdown = 180;
        this.roundTimer = 0;
        this.winner = null;
    }

    start() {
        this.mount.appendChild(this.renderer.domElement);
        this.running = true;

        this.scene.background = new THREE.Color(0x0a0a1a);
        this.scene.add(new THREE.AmbientLight(0x443333, 0.5));
        const spot = new THREE.SpotLight(0xffffff, 1.5, 40, Math.PI/3);
        spot.position.set(0, 18, 0);
        this.scene.add(spot);

        // Arena
        const arenaGeo = new THREE.CylinderGeometry(this.arenaR, this.arenaR, 0.5, 32);
        const arenaMat = new THREE.MeshStandardMaterial({ color:0x1a1a3a, roughness:0.7 });
        const arena = new THREE.Mesh(arenaGeo, arenaMat);
        arena.position.y = -0.25;
        this.scene.add(arena);

        // Arena edge ring
        const ring = new THREE.Mesh(
            new THREE.TorusGeometry(this.arenaR, 0.15, 8, 64),
            new THREE.MeshStandardMaterial({ color:0xff3333, emissive:0xff0000, emissiveIntensity:0.3 })
        );
        ring.rotation.x = -Math.PI/2;
        ring.position.y = 0.01;
        this.scene.add(ring);

        // Inner circle
        const inner = new THREE.Mesh(
            new THREE.TorusGeometry(this.arenaR*0.5, 0.05, 8, 32),
            new THREE.MeshBasicMaterial({ color:0x222244 })
        );
        inner.rotation.x = -Math.PI/2;
        inner.position.y = 0.02;
        this.scene.add(inner);

        this.players.forEach(p => this.scores[p.index] = 0);
        this.spawnFighters();

        this.camera.position.set(0, 14, 12);
        this.camera.lookAt(0, 0, 0);
        this.animate();
    }

    stop() { this.running = false; this.renderer.dispose(); }
    resize() {
        this.camera.aspect = window.innerWidth/window.innerHeight;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(window.innerWidth, window.innerHeight);
    }

    spawnFighters() {
        // Remove old
        this.fighters.forEach(f => this.scene.remove(f.mesh));
        this.fighters = [];

        const angles = [0, Math.PI, Math.PI/2, Math.PI*1.5];
        this.players.forEach((p, i) => {
            const angle = angles[i]||0;
            const dist = this.arenaR * 0.5;
            const group = new THREE.Group();

            // Body (sphere)
            const body = new THREE.Mesh(
                new THREE.SphereGeometry(0.7, 16, 16),
                new THREE.MeshStandardMaterial({ color:new THREE.Color(p.color), roughness:0.4 })
            );
            body.position.y = 0.7;
            group.add(body);

            // Head
            const head = new THREE.Mesh(
                new THREE.SphereGeometry(0.35, 12, 12),
                new THREE.MeshStandardMaterial({ color:new THREE.Color(p.color), emissive:new THREE.Color(p.color), emissiveIntensity:0.2 })
            );
            head.position.y = 1.45;
            group.add(head);

            // Eyes
            const eyeMat = new THREE.MeshBasicMaterial({ color:0xffffff });
            const pupilMat = new THREE.MeshBasicMaterial({ color:0x000000 });
            [-0.12, 0.12].forEach(xOff => {
                const eye = new THREE.Mesh(new THREE.SphereGeometry(0.08,8,8), eyeMat);
                eye.position.set(xOff, 1.5, 0.3);
                group.add(eye);
                const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.04,8,8), pupilMat);
                pupil.position.set(xOff, 1.5, 0.36);
                group.add(pupil);
            });

            // Light
            const light = new THREE.PointLight(new THREE.Color(p.color), 0.3, 5);
            light.position.y = 1;
            group.add(light);

            group.position.set(Math.cos(angle)*dist, 0, Math.sin(angle)*dist);
            this.scene.add(group);

            this.fighters.push({
                mesh: group, color:p.color, name:p.name, index:p.index,
                x: Math.cos(angle)*dist, z: Math.sin(angle)*dist,
                vx:0, vz:0, alive:true,
                joyX:0, joyY:0, dashCooldown:0, stunTimer:0
            });
        });
    }

    handleInput(data) {
        const f = this.fighters.find(f => f.index === data.playerIndex);
        if (!f || !f.alive) return;

        if (data.input === 'joystick') {
            f.joyX = data.x;
            f.joyY = data.y;
        }
        // D-pad fallback
        if (data.action === 'press') {
            if (data.input === 'up') f.joyY = -1;
            if (data.input === 'down') f.joyY = 1;
            if (data.input === 'left') f.joyX = -1;
            if (data.input === 'right') f.joyX = 1;
            if (data.input === 'a' && f.dashCooldown <= 0 && f.stunTimer <= 0) {
                let dx = f.joyX, dz = f.joyY;
                if (Math.abs(dx)<0.1 && Math.abs(dz)<0.1) {
                    const nearest = this.fighters.filter(o => o!==f && o.alive)
                        .sort((a,b) => Math.hypot(a.x-f.x,a.z-f.z)-Math.hypot(b.x-f.x,b.z-f.z))[0];
                    if (nearest) { dx = nearest.x-f.x; dz = nearest.z-f.z; }
                    else dz = -1;
                }
                const len = Math.hypot(dx, dz)||1;
                f.vx += (dx/len)*0.5;
                f.vz += (dz/len)*0.5;
                f.dashCooldown = 30;
            }
        }
        if (data.action === 'release') {
            if (data.input === 'up' || data.input === 'down') f.joyY = 0;
            if (data.input === 'left' || data.input === 'right') f.joyX = 0;
        }
    }

    animate() {
        if (!this.running) return;
        requestAnimationFrame(() => this.animate());

        if (this.phase === 'countdown') {
            this.countdown--;
            if (this.countdown <= 0) { this.phase = 'fighting'; this.roundTimer = 600; }
        }

        if (this.phase === 'roundEnd') {
            this.countdown--;
            if (this.countdown <= 0) {
                this.round++;
                if (this.round > this.maxRounds) {
                    this.phase = 'gameOver';
                    const maxS = Math.max(...Object.values(this.scores));
                    const wIdx = Object.entries(this.scores).find(([k,v])=>v===maxS);
                    this.winner = this.players.find(p=>p.index===parseInt(wIdx[0]))||this.players[0];
                } else {
                    this.spawnFighters();
                    this.countdown = 120;
                    this.phase = 'countdown';
                }
            }
        }

        if (this.phase === 'fighting') {
            this.roundTimer--;

            this.fighters.forEach(f => {
                if (!f.alive) return;
                if (f.dashCooldown > 0) f.dashCooldown--;
                if (f.stunTimer > 0) { f.stunTimer--; return; }

                f.vx += f.joyX * 0.015;
                f.vz += f.joyY * 0.015;
                f.vx *= 0.95;
                f.vz *= 0.95;
                f.x += f.vx;
                f.z += f.vz;

                f.mesh.position.x = f.x;
                f.mesh.position.z = f.z;

                // Lean
                f.mesh.rotation.z = -f.vx * 0.5;
                f.mesh.rotation.x = f.vz * 0.5;

                // Out of arena?
                if (Math.hypot(f.x, f.z) > this.arenaR + 1) {
                    f.alive = false;
                    f.mesh.position.y = -5;
                }

                // Edge pull
                const dist = Math.hypot(f.x, f.z);
                if (dist > this.arenaR * 0.8) {
                    const pull = (dist - this.arenaR*0.8)/(this.arenaR*0.2)*0.008;
                    const angle = Math.atan2(f.z, f.x);
                    f.vx -= Math.cos(angle)*pull;
                    f.vz -= Math.sin(angle)*pull;
                }
            });

            // Collisions
            for (let i = 0; i < this.fighters.length; i++) {
                for (let j = i+1; j < this.fighters.length; j++) {
                    const a = this.fighters[i], b = this.fighters[j];
                    if (!a.alive || !b.alive) continue;
                    const dx = b.x-a.x, dz = b.z-a.z;
                    const dist = Math.hypot(dx, dz);
                    if (dist < 1.4 && dist > 0) {
                        const nx = dx/dist, nz = dz/dist;
                        const overlap = 1.4-dist;
                        a.x -= nx*overlap/2; a.z -= nz*overlap/2;
                        b.x += nx*overlap/2; b.z += nz*overlap/2;

                        const rel = a.vx*nx + a.vz*nz - b.vx*nx - b.vz*nz;
                        if (rel > 0) {
                            const imp = rel*1.2;
                            a.vx -= imp*nx; a.vz -= imp*nz;
                            b.vx += imp*nx; b.vz += imp*nz;
                            if (Math.abs(a.vx)+Math.abs(a.vz)>0.3) b.stunTimer = 8;
                            if (Math.abs(b.vx)+Math.abs(b.vz)>0.3) a.stunTimer = 8;
                        }
                    }
                }
            }

            const alive = this.fighters.filter(f => f.alive);
            if (alive.length <= 1 || this.roundTimer <= 0) {
                alive.forEach(f => this.scores[f.index] = (this.scores[f.index]||0)+1);
                this.phase = 'roundEnd';
                this.countdown = 120;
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

        // Scores
        ctx.fillStyle = 'rgba(0,0,0,.4)';
        ctx.fillRect(10, 60, 180, 20+this.players.length*22);
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 12px Orbitron';
        ctx.textAlign = 'left';
        ctx.fillText(`Round ${this.round}/${this.maxRounds}`, 20, 78);
        this.players.forEach((p, i) => {
            ctx.fillStyle = p.color;
            ctx.font = '12px Inter';
            ctx.fillText(`${p.name}: ${this.scores[p.index]||0}`, 20, 98+i*22);
        });

        // Timer
        if (this.phase === 'fighting') {
            const secs = Math.ceil(this.roundTimer/60);
            ctx.fillStyle = secs<=3?'#ff4444':'#fff';
            ctx.font = 'bold 20px Orbitron';
            ctx.textAlign = 'center';
            ctx.fillText(secs, w/2, 80);
        }

        // Countdown
        if (this.phase === 'countdown') {
            ctx.fillStyle = 'rgba(0,0,0,.5)';
            ctx.fillRect(0, 0, w, h);
            const sec = Math.ceil(this.countdown/60);
            ctx.fillStyle = sec>0?'#fff':'#ff4444';
            ctx.font = 'bold 72px Orbitron';
            ctx.textAlign = 'center';
            ctx.fillText(sec>0?sec:'SAVAS!', w/2, h/2+20);
            ctx.fillStyle = '#888';
            ctx.font = '18px Inter';
            ctx.fillText(`Round ${this.round}`, w/2, h/2-50);
        }

        // Round end
        if (this.phase === 'roundEnd') {
            ctx.fillStyle = 'rgba(0,0,0,.5)';
            ctx.fillRect(0, 0, w, h);
            const alive = this.fighters.filter(f => f.alive);
            ctx.font = 'bold 36px Orbitron';
            ctx.textAlign = 'center';
            if (alive.length > 0) {
                ctx.fillStyle = alive[0].color;
                ctx.fillText(`${alive[0].name} kazandi!`, w/2, h/2);
            } else {
                ctx.fillStyle = '#888';
                ctx.fillText('Berabere!', w/2, h/2);
            }
        }

        // Game over
        if (this.phase === 'gameOver' && this.winner) {
            ctx.fillStyle = 'rgba(0,0,0,.7)';
            ctx.fillRect(0, 0, w, h);
            ctx.fillStyle = this.winner.color;
            ctx.font = 'bold 48px Orbitron';
            ctx.textAlign = 'center';
            ctx.fillText(this.winner.name, w/2, h/2-20);
            ctx.fillStyle = '#ffaa00';
            ctx.font = '24px Orbitron';
            ctx.fillText('SAMPIYON!', w/2, h/2+30);
        }
    }
}

window.SumoPushGame3D = SumoPushGame3D;
