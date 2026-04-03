// Space Race 3D
class SpaceRaceGame3D {
    constructor(mount, overlay, players, socket) {
        this.mount = mount;
        this.overlay = overlay;
        this.ctx = overlay.getContext('2d');
        this.players = players;
        this.socket = socket;
        this.running = false;

        this.scene = new THREE.Scene();
        this.camera = new THREE.PerspectiveCamera(70, window.innerWidth/window.innerHeight, 0.1, 2000);
        this.renderer = new THREE.WebGLRenderer({ antialias: true });
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

        this.ships = [];
        this.asteroids = [];
        this.stars = [];
        this.trackLength = 800;
        this.winner = null;
        this.winTimer = 0;
    }

    start() {
        this.mount.appendChild(this.renderer.domElement);
        this.running = true;

        // Lighting
        this.scene.fog = new THREE.FogExp2(0x000011, 0.003);
        this.scene.add(new THREE.AmbientLight(0x334466, 0.6));
        const sun = new THREE.DirectionalLight(0xffffff, 1);
        sun.position.set(50, 100, 50);
        this.scene.add(sun);

        // Starfield
        const starGeo = new THREE.BufferGeometry();
        const starPos = [];
        for (let i = 0; i < 2000; i++) {
            starPos.push((Math.random()-.5)*500, (Math.random()-.5)*500, -Math.random()*1000);
        }
        starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
        const starMat = new THREE.PointsMaterial({ color:0xffffff, size:0.5 });
        this.scene.add(new THREE.Points(starGeo, starMat));

        // Track markers
        for (let z = 0; z < this.trackLength; z += 20) {
            const ring = new THREE.Mesh(
                new THREE.TorusGeometry(15, 0.1, 8, 32),
                new THREE.MeshBasicMaterial({ color:0x113355, transparent:true, opacity:0.15 })
            );
            ring.position.z = -z;
            ring.rotation.y = Math.PI/2;
            this.scene.add(ring);
        }

        // Finish line
        const finishGeo = new THREE.TorusGeometry(15, 0.3, 8, 32);
        const finishMat = new THREE.MeshBasicMaterial({ color:0xffaa00 });
        const finish = new THREE.Mesh(finishGeo, finishMat);
        finish.position.z = -this.trackLength;
        this.scene.add(finish);

        // Asteroids
        for (let i = 0; i < 80; i++) {
            const size = Math.random()*2+0.5;
            const geo = new THREE.DodecahedronGeometry(size, 0);
            const mat = new THREE.MeshStandardMaterial({ color:0x556677, roughness:0.9 });
            const mesh = new THREE.Mesh(geo, mat);
            mesh.position.set((Math.random()-.5)*25, (Math.random()-.5)*25, -(Math.random()*this.trackLength*0.9+30));
            mesh.rotation.set(Math.random()*6, Math.random()*6, Math.random()*6);
            this.scene.add(mesh);
            this.asteroids.push({ mesh, rotSpeed: (Math.random()-.5)*0.02 });
        }

        // Ships
        const spread = 6;
        this.players.forEach((p, i) => {
            const group = new THREE.Group();

            // Body
            const bodyGeo = new THREE.ConeGeometry(0.5, 2, 6);
            const bodyMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(p.color), metalness:0.6, roughness:0.3 });
            const body = new THREE.Mesh(bodyGeo, bodyMat);
            body.rotation.x = Math.PI/2;
            group.add(body);

            // Wings
            const wingGeo = new THREE.BoxGeometry(2.5, 0.05, 0.8);
            const wing = new THREE.Mesh(wingGeo, bodyMat);
            wing.position.z = 0.3;
            group.add(wing);

            // Engine glow
            const glowMat = new THREE.MeshBasicMaterial({ color:0xff6600 });
            const glow = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 8), glowMat);
            glow.position.z = 1;
            group.add(glow);

            // Point light
            const light = new THREE.PointLight(new THREE.Color(p.color), 0.5, 10);
            group.add(light);

            const xPos = (i - (this.players.length-1)/2) * spread;
            group.position.set(xPos, 0, 0);
            this.scene.add(group);

            this.ships.push({
                mesh: group, glow, color: p.color, name: p.name, index: p.index,
                progress: 0, speed: 0, x: xPos, y: 0,
                joyX: 0, joyY: 0, boosting: false
            });
        });

        this.camera.position.set(0, 8, 15);
        this.camera.lookAt(0, 0, -20);

        this.animate();
    }

    stop() {
        this.running = false;
        this.renderer.dispose();
    }

    resize() {
        this.camera.aspect = window.innerWidth/window.innerHeight;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(window.innerWidth, window.innerHeight);
    }

    handleInput(data) {
        const ship = this.ships.find(s => s.index === data.playerIndex);
        if (!ship) return;

        if (data.input === 'joystick') {
            ship.joyX = data.x;
            ship.joyY = data.y;
        } else if (data.input === 'a') {
            ship.boosting = data.action === 'press';
        }
        // D-pad fallback
        if (data.action === 'press') {
            if (data.input === 'left') ship.joyX = -1;
            if (data.input === 'right') ship.joyX = 1;
            if (data.input === 'up') ship.joyY = -1;
        }
        if (data.action === 'release') {
            if (data.input === 'left' || data.input === 'right') ship.joyX = 0;
            if (data.input === 'up') ship.joyY = 0;
        }
    }

    animate() {
        if (!this.running) return;
        requestAnimationFrame(() => this.animate());

        // Update ships
        let maxProgress = 0;
        this.ships.forEach(ship => {
            const baseSpeed = 0.3;
            const boostMult = ship.boosting ? 2.5 : 1;
            const upMult = ship.joyY < -0.3 ? 1.5 : 1;
            ship.speed = baseSpeed * boostMult * upMult;
            ship.progress += ship.speed;

            ship.x += ship.joyX * 0.2;
            ship.y -= ship.joyY * 0.15;
            ship.x = Math.max(-12, Math.min(12, ship.x));
            ship.y = Math.max(-8, Math.min(8, ship.y));

            ship.mesh.position.x = ship.x;
            ship.mesh.position.y = ship.y;
            ship.mesh.position.z = -ship.progress;

            // Tilt
            ship.mesh.rotation.z = -ship.joyX * 0.4;
            ship.mesh.rotation.x = ship.joyY * 0.2;

            // Engine glow
            ship.glow.scale.setScalar(ship.boosting ? 1.5 + Math.random()*0.5 : 0.8);
            ship.glow.material.color.setHex(ship.boosting ? 0xff2200 : 0xff6600);

            if (ship.progress > maxProgress) maxProgress = ship.progress;

            // Win check
            if (!this.winner && ship.progress >= this.trackLength) {
                this.winner = ship;
                this.winTimer = 200;
            }
        });

        // Rotate asteroids
        this.asteroids.forEach(a => a.mesh.rotation.y += a.rotSpeed);

        // Camera follows leading ship
        const leadZ = -maxProgress;
        this.camera.position.z += (leadZ + 20 - this.camera.position.z) * 0.05;
        this.camera.lookAt(0, 0, leadZ - 30);

        if (this.winner) this.winTimer--;

        this.renderer.render(this.scene, this.camera);
        this.renderHUD();
    }

    renderHUD() {
        const ctx = this.ctx;
        const w = this.overlay.width;
        const h = this.overlay.height;
        ctx.clearRect(0, 0, w, h);

        // Progress
        ctx.fillStyle = 'rgba(0,0,0,.4)';
        ctx.fillRect(10, 10, 200, 15 + this.ships.length * 22);
        this.ships.forEach((s, i) => {
            const pct = Math.min(s.progress / this.trackLength * 100, 100).toFixed(0);
            ctx.fillStyle = s.color;
            ctx.font = 'bold 12px Inter';
            ctx.textAlign = 'left';
            ctx.fillText(`${s.name}: %${pct}`, 20, 28 + i * 22);
        });

        // Progress bar
        ctx.fillStyle = 'rgba(0,0,0,.4)';
        ctx.fillRect(w-25, 60, 12, h-120);
        this.ships.forEach(s => {
            const pct = Math.min(s.progress / this.trackLength, 1);
            ctx.fillStyle = s.color;
            ctx.beginPath();
            ctx.arc(w-19, 60+(h-120)*(1-pct), 4, 0, Math.PI*2);
            ctx.fill();
        });

        if (this.winner) {
            ctx.fillStyle = 'rgba(0,0,0,.6)';
            ctx.fillRect(0, 0, w, h);
            ctx.fillStyle = this.winner.color;
            ctx.font = 'bold 48px Orbitron';
            ctx.textAlign = 'center';
            ctx.fillText(this.winner.name, w/2, h/2-20);
            ctx.fillStyle = '#ffaa00';
            ctx.font = '24px Orbitron';
            ctx.fillText('KAZANDI!', w/2, h/2+30);
        }
    }
}

window.SpaceRaceGame3D = SpaceRaceGame3D;
