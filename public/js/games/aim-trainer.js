// Aim Trainer 3D - Shoot targets with joystick + fire
class AimTrainerGame3D {
    constructor(mount,overlay,players,socket){
        this.mount=mount;this.overlay=overlay;this.ctx=overlay.getContext('2d');
        this.players=players;this.socket=socket;this.running=false;
        this.scene=new THREE.Scene();this.camera=new THREE.PerspectiveCamera(50,innerWidth/innerHeight,.1,100);
        this.renderer=new THREE.WebGLRenderer({antialias:true});
        this.renderer.setSize(innerWidth,innerHeight);this.renderer.setPixelRatio(Math.min(devicePixelRatio,2));
        this.targets=[];this.cursors=[];this.scores={};
        this.gameTimer=1800;this.spawnTimer=0;this.winner=null;
        this.players.forEach(p=>this.scores[p.index]=0);
    }
    start(){
        this.mount.appendChild(this.renderer.domElement);this.running=true;
        this.scene.background=new THREE.Color(0x0a0a2a);
        this.scene.add(new THREE.AmbientLight(0x666688,.7));
        const l=new THREE.DirectionalLight(0xffffff,.8);l.position.set(5,10,5);this.scene.add(l);
        // Back wall
        const wall=new THREE.Mesh(new THREE.PlaneGeometry(20,12),
            new THREE.MeshStandardMaterial({color:0x111122}));
        wall.position.z=-5;this.scene.add(wall);
        // Frame
        const frameMat=new THREE.MeshStandardMaterial({color:0x333344});
        [[-10,0,-5,.2,12,.2],[10,0,-5,.2,12,.2],[0,6,-5,20,.2,.2],[0,-6,-5,20,.2,.2]].forEach(([x,y,z,w,h,d])=>{
            const f=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),frameMat);f.position.set(x,y,z);this.scene.add(f);
        });
        // Crosshairs for each player
        this.players.forEach((p,i)=>{
            const g=new THREE.Group();
            const ring=new THREE.Mesh(new THREE.TorusGeometry(.3,.03,8,16),
                new THREE.MeshBasicMaterial({color:new THREE.Color(p.color)}));
            g.add(ring);
            // Cross lines
            const lm=new THREE.MeshBasicMaterial({color:new THREE.Color(p.color)});
            [[0,0,0,.02,.6,.02],[0,0,0,.6,.02,.02]].forEach(([x,y,z,w,h,d])=>{
                g.add(new THREE.Mesh(new THREE.BoxGeometry(w,h,d),lm));});
            g.position.set((i-(this.players.length-1)/2)*2,0,-4.5);
            this.scene.add(g);
            this.cursors.push({mesh:g,x:0,y:0,joyX:0,joyY:0,color:p.color,name:p.name,index:p.index});
        });
        this.camera.position.set(0,0,8);this.camera.lookAt(0,0,-5);
        this.spawnTarget();this.spawnTarget();this.spawnTarget();
        this.animate();
    }
    stop(){this.running=false;this.renderer.dispose();}
    resize(){this.camera.aspect=innerWidth/innerHeight;this.camera.updateProjectionMatrix();this.renderer.setSize(innerWidth,innerHeight);}
    spawnTarget(){
        const size=.3+Math.random()*.5;
        const mesh=new THREE.Mesh(new THREE.SphereGeometry(size,12,12),
            new THREE.MeshStandardMaterial({color:0xff4444,emissive:0xff2222,emissiveIntensity:.3}));
        const x=(Math.random()-.5)*16;const y=(Math.random()-.5)*8;
        mesh.position.set(x,y,-5);this.scene.add(mesh);
        // Glow ring
        const ring=new THREE.Mesh(new THREE.TorusGeometry(size+.1,.03,8,16),
            new THREE.MeshBasicMaterial({color:0xff6666}));
        ring.position.copy(mesh.position);this.scene.add(ring);
        this.targets.push({mesh,ring,size,life:300+Math.random()*200,points:Math.round((1-size+.3)*100)});
    }
    handleInput(d){
        const cur=this.cursors.find(c=>c.index===d.playerIndex);if(!cur)return;
        if(d.input==='joystick'){cur.joyX=d.x;cur.joyY=d.y;}
        if(d.input==='a'&&d.action==='press')this.shoot(cur);
        if(d.action==='press'){
            if(d.input==='up')cur.joyY=-1;if(d.input==='down')cur.joyY=1;
            if(d.input==='left')cur.joyX=-1;if(d.input==='right')cur.joyX=1;
        }
        if(d.action==='release'){
            if(d.input==='up'||d.input==='down')cur.joyY=0;
            if(d.input==='left'||d.input==='right')cur.joyX=0;
        }
    }
    shoot(cur){
        // Check hit
        let bestDist=Infinity,bestIdx=-1;
        this.targets.forEach((t,i)=>{
            const dx=t.mesh.position.x-cur.mesh.position.x;
            const dy=t.mesh.position.y-cur.mesh.position.y;
            const dist=Math.sqrt(dx*dx+dy*dy);
            if(dist<t.size+.3&&dist<bestDist){bestDist=dist;bestIdx=i;}
        });
        if(bestIdx>=0){
            const t=this.targets[bestIdx];
            this.scores[cur.index]=(this.scores[cur.index]||0)+t.points;
            this.scene.remove(t.mesh);this.scene.remove(t.ring);
            this.targets.splice(bestIdx,1);
            this.spawnTarget();
            // Flash cursor
            cur.mesh.children[0].material.color.setHex(0xffffff);
            setTimeout(()=>cur.mesh.children[0].material.color.set(cur.color),100);
        }
    }
    animate(){
        if(!this.running)return;requestAnimationFrame(()=>this.animate());
        this.gameTimer--;
        // Move cursors
        this.cursors.forEach(cur=>{
            cur.x+=cur.joyX*.15;cur.y-=cur.joyY*.15;
            cur.x=Math.max(-9,Math.min(9,cur.x));
            cur.y=Math.max(-5,Math.min(5,cur.y));
            cur.mesh.position.x=cur.x;cur.mesh.position.y=cur.y;
            cur.mesh.children[0].rotation.z+=.02;
        });
        // Targets
        const t=Date.now()/1000;
        for(let i=this.targets.length-1;i>=0;i--){
            const tgt=this.targets[i];tgt.life--;
            tgt.mesh.position.y+=Math.sin(t*2+i)*.003;
            tgt.ring.rotation.z+=.02;
            tgt.ring.position.copy(tgt.mesh.position);
            if(tgt.life<=0){this.scene.remove(tgt.mesh);this.scene.remove(tgt.ring);
                this.targets.splice(i,1);this.spawnTarget();}
        }
        // Spawn more
        this.spawnTimer--;
        if(this.spawnTimer<=0&&this.targets.length<5){this.spawnTarget();this.spawnTimer=60;}
        // Winner
        if(this.gameTimer<=0&&!this.winner){
            let maxS=0,w=null;
            Object.entries(this.scores).forEach(([k,v])=>{if(v>maxS){maxS=v;w=parseInt(k);}});
            this.winner=this.players.find(p=>p.index===w)||this.players[0];
        }
        this.renderer.render(this.scene,this.camera);this.renderHUD();
    }
    renderHUD(){
        const c=this.ctx,w=this.overlay.width,h=this.overlay.height;c.clearRect(0,0,w,h);
        c.fillStyle='#fff';c.font='bold 16px Orbitron';c.textAlign='center';
        c.fillText(Math.ceil(this.gameTimer/60)+'s',w/2,80);
        c.fillStyle='rgba(0,0,0,.4)';c.fillRect(10,60,180,this.players.length*22+15);
        this.players.forEach((p,i)=>{
            c.fillStyle=p.color;c.font='bold 12px Inter';c.textAlign='left';
            c.fillText(`${p.name}: ${this.scores[p.index]||0}`,20,78+i*22);
        });
        if(this.winner){
            c.fillStyle='rgba(0,0,0,.6)';c.fillRect(0,0,w,h);
            c.fillStyle=this.winner.color;c.font='bold 48px Orbitron';c.textAlign='center';
            c.fillText(this.winner.name,w/2,h/2-20);
            c.fillStyle='#ffaa00';c.font='24px Orbitron';c.fillText('KAZANDI!',w/2,h/2+30);
        }
    }
}
window.AimTrainerGame3D=AimTrainerGame3D;
