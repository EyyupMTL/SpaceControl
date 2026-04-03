// Tank Battle 3D - Top-down tank shooter
class TankBattleGame3D {
    constructor(mount,overlay,players,socket){
        this.mount=mount;this.overlay=overlay;this.ctx=overlay.getContext('2d');
        this.players=players;this.socket=socket;this.running=false;
        this.scene=new THREE.Scene();
        this.camera=new THREE.PerspectiveCamera(55,innerWidth/innerHeight,.1,200);
        this.renderer=new THREE.WebGLRenderer({antialias:true});
        this.renderer.setSize(innerWidth,innerHeight);
        this.renderer.setPixelRatio(Math.min(devicePixelRatio,2));
        this.renderer.shadowMap.enabled=true;
        this.tanks=[];this.bullets=[];this.walls=[];this.particles=[];
        this.arenaSize=20;this.scores={};this.gameTimer=3600;this.winner=null;
    }
    start(){
        this.mount.appendChild(this.renderer.domElement);this.running=true;
        this.scene.background=new THREE.Color(0x111111);
        this.scene.add(new THREE.AmbientLight(0x666666,.8));
        const l=new THREE.DirectionalLight(0xffffff,1);l.position.set(10,20,10);l.castShadow=true;this.scene.add(l);
        // Floor
        const floor=new THREE.Mesh(new THREE.PlaneGeometry(this.arenaSize*2,this.arenaSize*2),
            new THREE.MeshStandardMaterial({color:0x1a1a1a,roughness:.9}));
        floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;this.scene.add(floor);
        // Grid
        const grid=new THREE.GridHelper(this.arenaSize*2,20,0x222222,0x222222);grid.position.y=.01;this.scene.add(grid);
        // Walls
        const wm=new THREE.MeshStandardMaterial({color:0x333344,roughness:.8});
        const S=this.arenaSize;
        [[0,.5,S,.2,1,S*2],[0,.5,-S,.2,1,S*2],[S,.5,0,S*2,1,.2],[-S,.5,0,S*2,1,.2]].forEach(([x,y,z,w,h,d])=>{
            const wall=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),wm);
            wall.position.set(x,y,z);wall.castShadow=true;this.scene.add(wall);
        });
        // Random obstacles
        for(let i=0;i<12;i++){
            const s=1+Math.random()*2;
            const box=new THREE.Mesh(new THREE.BoxGeometry(s,1.5,s),new THREE.MeshStandardMaterial({color:0x444455}));
            box.position.set((Math.random()-.5)*S*1.5,.75,(Math.random()-.5)*S*1.5);
            box.castShadow=true;this.scene.add(box);
            this.walls.push({mesh:box,x:box.position.x,z:box.position.z,hw:s/2,hd:s/2});
        }
        // Tanks
        const spawns=[{x:-8,z:-8,r:Math.PI/4},{x:8,z:8,r:-Math.PI*3/4},{x:-8,z:8,r:-Math.PI/4},{x:8,z:-8,r:Math.PI*3/4}];
        this.players.forEach((p,i)=>{
            const sp=spawns[i]||spawns[0];
            const g=new THREE.Group();
            const body=new THREE.Mesh(new THREE.BoxGeometry(1.6,0.6,2),
                new THREE.MeshStandardMaterial({color:new THREE.Color(p.color),metalness:.3,roughness:.5}));
            body.position.y=.4;body.castShadow=true;g.add(body);
            const turret=new THREE.Mesh(new THREE.CylinderGeometry(.35,.4,.4,8),
                new THREE.MeshStandardMaterial({color:new THREE.Color(p.color).multiplyScalar(.7)}));
            turret.position.y=.8;g.add(turret);
            const barrel=new THREE.Mesh(new THREE.CylinderGeometry(.08,.08,.9,6),
                new THREE.MeshStandardMaterial({color:0x888888}));
            barrel.rotation.x=Math.PI/2;barrel.position.set(0,.8,-.6);g.add(barrel);
            const light=new THREE.PointLight(new THREE.Color(p.color),.4,6);light.position.y=1;g.add(light);
            g.position.set(sp.x,0,sp.z);g.rotation.y=sp.r;
            this.scene.add(g);
            this.scores[p.index]=0;
            this.tanks.push({mesh:g,color:p.color,name:p.name,index:p.index,
                x:sp.x,z:sp.z,rot:sp.r,joyX:0,joyY:0,fireCool:0,hp:3,alive:true,
                respawnTimer:0,speed:0});
        });
        this.camera.position.set(0,25,18);this.camera.lookAt(0,0,0);
        this.animate();
    }
    stop(){this.running=false;this.renderer.dispose();}
    resize(){this.camera.aspect=innerWidth/innerHeight;this.camera.updateProjectionMatrix();this.renderer.setSize(innerWidth,innerHeight);}
    handleInput(d){
        const t=this.tanks.find(t=>t.index===d.playerIndex);if(!t||!t.alive)return;
        if(d.input==='joystick'){t.joyX=d.x;t.joyY=d.y;}
        if(d.input==='a'&&d.action==='press'&&t.fireCool<=0){this.fire(t);t.fireCool=20;}
        if(d.action==='press'){
            if(d.input==='up')t.joyY=-1;if(d.input==='down')t.joyY=1;
            if(d.input==='left')t.joyX=-1;if(d.input==='right')t.joyX=1;
        }
        if(d.action==='release'){
            if(d.input==='up'||d.input==='down')t.joyY=0;
            if(d.input==='left'||d.input==='right')t.joyX=0;
        }
    }
    fire(t){
        const geo=new THREE.SphereGeometry(.15,6,6);
        const mat=new THREE.MeshBasicMaterial({color:new THREE.Color(t.color)});
        const mesh=new THREE.Mesh(geo,mat);
        const speed=.3;
        mesh.position.set(t.x-Math.sin(t.rot)*.8,.5,t.z-Math.cos(t.rot)*.8);
        this.scene.add(mesh);
        this.bullets.push({mesh,vx:-Math.sin(t.rot)*speed,vz:-Math.cos(t.rot)*speed,owner:t.index,life:120});
    }
    animate(){
        if(!this.running)return;requestAnimationFrame(()=>this.animate());
        this.gameTimer--;
        // Tanks
        this.tanks.forEach(t=>{
            if(!t.alive){t.respawnTimer--;if(t.respawnTimer<=0){t.alive=true;t.hp=3;t.mesh.visible=true;}return;}
            if(t.fireCool>0)t.fireCool--;
            const moveLen=Math.sqrt(t.joyX*t.joyX+t.joyY*t.joyY);
            if(moveLen>.2){
                const targetRot=Math.atan2(-t.joyX,-t.joyY);
                let diff=targetRot-t.rot;
                while(diff>Math.PI)diff-=Math.PI*2;while(diff<-Math.PI)diff+=Math.PI*2;
                t.rot+=diff*.1;
                t.x+=(-Math.sin(t.rot))*.08*moveLen;
                t.z+=(-Math.cos(t.rot))*.08*moveLen;
            }
            const S=this.arenaSize-.5;
            t.x=Math.max(-S,Math.min(S,t.x));t.z=Math.max(-S,Math.min(S,t.z));
            t.mesh.position.x=t.x;t.mesh.position.z=t.z;t.mesh.rotation.y=t.rot;
        });
        // Bullets
        for(let i=this.bullets.length-1;i>=0;i--){
            const b=this.bullets[i];b.mesh.position.x+=b.vx;b.mesh.position.z+=b.vz;b.life--;
            if(b.life<=0||Math.abs(b.mesh.position.x)>this.arenaSize||Math.abs(b.mesh.position.z)>this.arenaSize){
                this.scene.remove(b.mesh);this.bullets.splice(i,1);continue;}
            // Hit tanks
            this.tanks.forEach(t=>{
                if(t.index===b.owner||!t.alive)return;
                if(Math.abs(b.mesh.position.x-t.x)<.8&&Math.abs(b.mesh.position.z-t.z)<1){
                    t.hp--;this.scene.remove(b.mesh);this.bullets.splice(i,1);
                    if(t.hp<=0){t.alive=false;t.mesh.visible=false;t.respawnTimer=120;
                        this.scores[b.owner]=(this.scores[b.owner]||0)+1;}
                }
            });
        }
        // Winner check
        if(this.gameTimer<=0&&!this.winner){
            let maxS=0,wIdx=0;
            Object.entries(this.scores).forEach(([k,v])=>{if(v>maxS){maxS=v;wIdx=parseInt(k);}});
            this.winner=this.players.find(p=>p.index===wIdx)||this.players[0];
        }
        this.renderer.render(this.scene,this.camera);this.renderHUD();
    }
    renderHUD(){
        const c=this.ctx,w=this.overlay.width,h=this.overlay.height;c.clearRect(0,0,w,h);
        c.fillStyle='rgba(0,0,0,.4)';c.fillRect(10,60,180,15+this.tanks.length*22);
        c.font='bold 12px Inter';c.textAlign='left';
        this.tanks.forEach((t,i)=>{
            c.fillStyle=t.alive?t.color:t.color+'44';
            c.fillText(`${t.name}: ${this.scores[t.index]||0} kill${t.alive?'':' (dead)'}`,20,78+i*22);
        });
        c.fillStyle='#fff';c.font='16px Orbitron';c.textAlign='center';
        c.fillText(Math.ceil(this.gameTimer/60)+'s',w/2,80);
        if(this.winner){
            c.fillStyle='rgba(0,0,0,.6)';c.fillRect(0,0,w,h);
            c.fillStyle=this.winner.color;c.font='bold 48px Orbitron';c.textAlign='center';
            c.fillText(this.winner.name,w/2,h/2-20);
            c.fillStyle='#ffaa00';c.font='24px Orbitron';c.fillText('KAZANDI!',w/2,h/2+30);
        }
    }
}
window.TankBattleGame3D=TankBattleGame3D;
