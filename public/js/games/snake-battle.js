// Snake Battle 3D
class SnakeBattleGame3D {
    constructor(mount, overlay, players, socket) {
        this.mount = mount;
        this.overlay = overlay;
        this.ctx = overlay.getContext('2d');
        this.players = players;
        this.socket = socket;
        this.running = false;

        this.scene = new THREE.Scene();
        this.camera = new THREE.PerspectiveCamera(55, window.innerWidth/window.innerHeight, 0.1, 200);
        this.renderer = new THREE.WebGLRenderer({ antialias:true });
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

        this.gridSize = 1;
        this.gridW = 30;
        this.gridH = 30;
        this.snakes = [];
        this.food = [];
        this.foodMeshes = [];
        this.tickRate = 120;
        this.lastTick = 0;
        this.winner = null;
    }

    start() {
        this.mount.appendChild(this.renderer.domElement);
        this.running = true;

        this.scene.background = new THREE.Color(0x050510);
        this.scene.add(new THREE.AmbientLight(0x335533, 0.6));
        const light = new THREE.DirectionalLight(0xffffff, 0.8);
        light.position.set(10, 20, 10);
        this.scene.add(light);

        // Grid floor
        const floorGeo = new THREE.PlaneGeometry(this.gridW, this.gridH);
        const floorMat = new THREE.MeshStandardMaterial({ color:0x0a1a0a, roughness:0.9 });
        const floor = new THREE.Mesh(floorGeo, floorMat);
        floor.rotation.x = -Math.PI/2;
        this.scene.add(floor);

        // Grid lines
        const gridHelper = new THREE.GridHelper(this.gridW, this.gridW, 0x112211, 0x112211);
        gridHelper.position.y = 0.01;
        this.scene.add(gridHelper);

        // Walls
        const wallMat = new THREE.MeshStandardMaterial({ color:0x224422, transparent:true, opacity:0.3 });
        const wallH = 1;
        [[0,0,this.gridW/2, this.gridW,wallH,0.2], [0,0,-this.gridW/2, this.gridW,wallH,0.2],
         [this.gridH/2,0,0, 0.2,wallH,this.gridH], [-this.gridH/2,0,0, 0.2,wallH,this.gridH]].forEach(([x,y,z,w,h,d]) => {
            const wall = new THREE.Mesh(new THREE.BoxGeometry(w,h,d), wallMat);
            wall.position.set(x, wallH/2, z);
            this.scene.add(wall);
        });

        // Init snakes
        const starts = [
            {x:-8,z:0,dx:1,dz:0}, {x:8,z:0,dx:-1,dz:0},
            {x:0,z:-8,dx:0,dz:1}, {x:0,z:8,dx:0,dz:-1}
        ];
        this.players.forEach((p, i) => {
            const s = starts[i]||starts[0];
            const body = [];
            const meshes = [];
            for (let j = 0; j < 4; j++) {
                const seg = new THREE.Mesh(
                    j===0 ? new THREE.SphereGeometry(0.45,8,8) : new THREE.BoxGeometry(0.85,0.4,0.85),
                    new THREE.MeshStandardMaterial({ color:new THREE.Color(p.color), emissive:new THREE.Color(p.color), emissiveIntensity:j===0?0.4:0.15 })
                );
                seg.position.set(s.x - s.dx*j, j===0?0.3:0.2, s.z - s.dz*j);
                this.scene.add(seg);
                body.push({x:s.x-s.dx*j, z:s.z-s.dz*j});
                meshes.push(seg);
            }
            this.snakes.push({
                body, meshes, dir:{x:s.dx,z:s.dz}, nextDir:{x:s.dx,z:s.dz},
                color:p.color, name:p.name, index:p.index, alive:true, score:0
            });
        });

        for (let i = 0; i < 5; i++) this.spawnFood();

        this.camera.position.set(0, 25, 18);
        this.camera.lookAt(0, 0, 0);
        this.lastTick = Date.now();
        this.animate();
    }

    stop() { this.running = false; this.renderer.dispose(); }
    resize() {
        this.camera.aspect = window.innerWidth/window.innerHeight;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(window.innerWidth, window.innerHeight);
    }

    spawnFood() {
        let x, z;
        do {
            x = Math.floor(Math.random()*(this.gridW-2))-this.gridW/2+1;
            z = Math.floor(Math.random()*(this.gridH-2))-this.gridH/2+1;
        } while (false);
        const mesh = new THREE.Mesh(
            new THREE.SphereGeometry(0.3,8,8),
            new THREE.MeshStandardMaterial({ color:0xff4444, emissive:0xff2222, emissiveIntensity:0.5 })
        );
        mesh.position.set(x, 0.3, z);
        this.scene.add(mesh);
        this.food.push({x, z});
        this.foodMeshes.push(mesh);
    }

    handleInput(data) {
        const snake = this.snakes.find(s => s.index === data.playerIndex);
        if (!snake || !snake.alive || data.action !== 'press') return;
        const dirs = {up:{x:0,z:-1},down:{x:0,z:1},left:{x:-1,z:0},right:{x:1,z:0}};
        const d = dirs[data.input];
        if (!d) return;
        if (d.x !== -snake.dir.x || d.z !== -snake.dir.z) snake.nextDir = d;
    }

    animate() {
        if (!this.running) return;
        requestAnimationFrame(() => this.animate());

        const now = Date.now();
        if (now - this.lastTick >= this.tickRate) {
            this.tick();
            this.lastTick = now;
        }

        // Animate food
        const t = now/1000;
        this.foodMeshes.forEach((m, i) => {
            m.position.y = 0.3 + Math.sin(t*3+i)*0.15;
            m.rotation.y = t*2;
        });

        this.renderer.render(this.scene, this.camera);
        this.renderHUD();
    }

    tick() {
        if (this.winner) return;

        this.snakes.forEach(snake => {
            if (!snake.alive) return;
            snake.dir = {...snake.nextDir};
            const head = snake.body[0];
            const nx = head.x + snake.dir.x;
            const nz = head.z + snake.dir.z;

            // Walls
            if (Math.abs(nx) >= this.gridW/2 || Math.abs(nz) >= this.gridH/2) {
                snake.alive = false; return;
            }
            // Self + others
            for (const s of this.snakes) {
                if (!s.alive) continue;
                for (const seg of (s===snake ? s.body : s.body)) {
                    if (seg.x === nx && seg.z === nz) { snake.alive = false; return; }
                }
            }

            snake.body.unshift({x:nx, z:nz});

            // Food
            let ate = false;
            for (let i = this.food.length-1; i >= 0; i--) {
                if (this.food[i].x === nx && this.food[i].z === nz) {
                    ate = true; snake.score += 10;
                    this.scene.remove(this.foodMeshes[i]);
                    this.food.splice(i,1);
                    this.foodMeshes.splice(i,1);
                    this.spawnFood();
                    break;
                }
            }
            if (!ate) {
                snake.body.pop();
                const lastMesh = snake.meshes.pop();
                this.scene.remove(lastMesh);
            }

            // Add head mesh
            const headMesh = new THREE.Mesh(
                new THREE.SphereGeometry(0.45,8,8),
                new THREE.MeshStandardMaterial({ color:new THREE.Color(snake.color), emissive:new THREE.Color(snake.color), emissiveIntensity:0.4 })
            );
            headMesh.position.set(nx, 0.3, nz);
            this.scene.add(headMesh);
            snake.meshes.unshift(headMesh);

            // Update old head to body style
            if (snake.meshes.length > 1) {
                const old = snake.meshes[1];
                old.geometry.dispose();
                old.geometry = new THREE.BoxGeometry(0.85,0.4,0.85);
                old.material.emissiveIntensity = 0.15;
                old.position.y = 0.2;
            }
        });

        // Dead snake cleanup - remove meshes
        this.snakes.forEach(s => {
            if (!s.alive && s.meshes.length > 0) {
                s.meshes.forEach(m => { m.material.opacity = 0.3; m.material.transparent = true; });
            }
        });

        // Check winner
        const alive = this.snakes.filter(s => s.alive);
        if (alive.length <= 1 && this.snakes.length > 1) {
            this.winner = alive[0] || this.snakes.reduce((a,b) => a.score>b.score?a:b);
        }
    }

    renderHUD() {
        const ctx = this.ctx;
        const w = this.overlay.width;
        const h = this.overlay.height;
        ctx.clearRect(0, 0, w, h);

        ctx.fillStyle = 'rgba(0,0,0,.4)';
        ctx.fillRect(10, 10, 180, 15+this.snakes.length*22);
        this.snakes.forEach((s, i) => {
            ctx.fillStyle = s.alive ? s.color : s.color+'44';
            ctx.font = 'bold 12px Inter';
            ctx.textAlign = 'left';
            ctx.fillText(`${s.alive?'':'💀 '}${s.name}: ${s.score}`, 20, 28+i*22);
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

window.SnakeBattleGame3D = SnakeBattleGame3D;
