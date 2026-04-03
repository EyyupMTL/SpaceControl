// Bomberman 3D - Classic bomb game
class BombermanGame3D {
    constructor(mount,overlay,players,socket){
        this.mount=mount;this.overlay=overlay;this.ctx=overlay.getContext('2d');
        this.players=players;this.socket=socket;this.running=false;
        this.scene=new THREE.Scene();this.camera=new THREE.PerspectiveCamera(55,innerWidth/innerHeight,.1,100);
        this.renderer=new THREE.WebGLRenderer({antialias:true});
        this.renderer.setSize(innerWidth,innerHeight);this.renderer.setPixelRatio(Math.min(devicePixelRatio,2));
        this.gridW=13;this.gridH=11;this.grid=[];this.chars=[];this.bombs=[];
        this.explosions=[];this.particles=[];this.winner=null;
    }
    start(){
        this.mount.appendChild(this.renderer.domElement);this.running=true;
        this.scene.background=new THREE.Color(0x1a1a0a);
        this.scene.add(new THREE.AmbientLight(0x888866,.7));
        const l=new THREE.DirectionalLight(0xffffff,.8);l.position.set(5,15,5);this.scene.add(l);
        // Floor
        const floor=new THREE.Mesh(new THREE.PlaneGeometry(this.gridW,this.gridH),
            new THREE.MeshStandardMaterial({color:0x336633}));
        floor.rotation.x=-Math.PI/2;this.scene.add(floor);
        // Build grid
        const wallMat=new THREE.MeshStandardMaterial({color:0x555555});
        const breakMat=new THREE.MeshStandardMaterial({color:0x886644});
        for(let x=0;x<this.gridW;x++){
            this.grid[x]=[];
            for(let z=0;z<this.gridH;z++){
                const wx=x-Math.floor(this.gridW/2),wz=z-Math.floor(this.gridH/2);
                if(x%2===0&&z%2===0){
                    // Solid wall
                    const w=new THREE.Mesh(new THREE.BoxGeometry(.9,.9,.9),wallMat);
                    w.position.set(wx,.45,wz);this.scene.add(w);this.grid[x][z]='wall';
                } else if(Math.random()<.5&&!this.isSpawnZone(x,z)){
                    const b=new THREE.Mesh(new THREE.BoxGeometry(.85,.7,.85),breakMat);
                    b.position.set(wx,.35,wz);this.scene.add(b);this.grid[x][z]={type:'break',mesh:b};
                } else { this.grid[x][z]=null; }
            }
        }
        // Chars
        const spawns=[[1,1],[this.gridW-2,1],[1,this.gridH-2],[this.gridW-2,this.gridH-2]];
        this.players.forEach((p,i)=>{
            const sp=spawns[i]||spawns[0];
            // Clear spawn zone
            for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++){
                const gx=sp[0]+dx,gz=sp[1]+dz;
                if(gx>=0&&gx<this.gridW&&gz>=0&&gz<this.gridH&&this.grid[gx][gz]&&this.grid[gx][gz].type==='break'){
                    this.scene.remove(this.grid[gx][gz].mesh);this.grid[gx][gz]=null;}}
            const g=new THREE.Group();
            const body=new THREE.Mesh(new THREE.CapsuleGeometry(.25,.4,4,8),
                new THREE.MeshStandardMaterial({color:new THREE.Color(p.color)}));
            body.position.y=.5;g.add(body);
            const head=new THREE.Mesh(new THREE.SphereGeometry(.2,8,8),
                new THREE.MeshStandardMaterial({color:new THREE.Color(p.color),emissive:new THREE.Color(p.color),emissiveIntensity:.2}));
            head.position.y=.95;g.add(head);
            const wx=sp[0]-Math.floor(this.gridW/2),wz=sp[1]-Math.floor(this.gridH/2);
            g.position.set(wx,0,wz);this.scene.add(g);
            this.chars.push({mesh:g,gx:sp[0],gz:sp[1],x:wx,z:wz,color:p.color,name:p.name,
                index:p.index,alive:true,bombPower:2,maxBombs:1,activeBombs:0,
                moving:{up:false,down:false,left:false,right:false}});
        });
        this.camera.position.set(0,12,8);this.camera.lookAt(0,0,0);
        this.animate();
    }
    stop(){this.running=false;this.renderer.dispose();}
    resize(){this.camera.aspect=innerWidth/innerHeight;this.camera.updateProjectionMatrix();this.renderer.setSize(innerWidth,innerHeight);}
    isSpawnZone(x,z){
        const corners=[[1,1],[this.gridW-2,1],[1,this.gridH-2],[this.gridW-2,this.gridH-2]];
        return corners.some(([cx,cz])=>Math.abs(x-cx)<=1&&Math.abs(z-cz)<=1);
    }
    handleInput(d){
        const ch=this.chars.find(c=>c.index===d.playerIndex);if(!ch||!ch.alive)return;
        if(d.action==='press'){
            if(d.input==='up')ch.moving.up=true;if(d.input==='down')ch.moving.down=true;
            if(d.input==='left')ch.moving.left=true;if(d.input==='right')ch.moving.right=true;
            if(d.input==='a'&&ch.activeBombs<ch.maxBombs)this.placeBomb(ch);
        }
        if(d.action==='release'){
            if(d.input==='up')ch.moving.up=false;if(d.input==='down')ch.moving.down=false;
            if(d.input==='left')ch.moving.left=false;if(d.input==='right')ch.moving.right=false;
        }
    }
    placeBomb(ch){
        const gx=Math.round(ch.x+Math.floor(this.gridW/2)),gz=Math.round(ch.z+Math.floor(this.gridH/2));
        if(this.bombs.find(b=>b.gx===gx&&b.gz===gz))return;
        const wx=gx-Math.floor(this.gridW/2),wz=gz-Math.floor(this.gridH/2);
        const mesh=new THREE.Mesh(new THREE.SphereGeometry(.35,12,12),
            new THREE.MeshStandardMaterial({color:0x222222}));
        mesh.position.set(wx,.35,wz);this.scene.add(mesh);
        ch.activeBombs++;
        this.bombs.push({mesh,gx,gz,timer:120,power:ch.bombPower,owner:ch});
    }
    explode(bomb){
        bomb.owner.activeBombs--;this.scene.remove(bomb.mesh);
        const dirs=[[1,0],[-1,0],[0,1],[0,-1],[0,0]];
        const hx=Math.floor(this.gridW/2),hz=Math.floor(this.gridH/2);
        dirs.forEach(([dx,dz])=>{
            for(let i=0;i<=bomb.power;i++){
                const gx=bomb.gx+dx*i,gz=bomb.gz+dz*i;
                if(gx<0||gx>=this.gridW||gz<0||gz>=this.gridH)break;
                if(this.grid[gx][gz]==='wall')break;
                const wx=gx-hx,wz=gz-hz;
                // Explosion visual
                const exp=new THREE.Mesh(new THREE.SphereGeometry(.4,8,8),
                    new THREE.MeshBasicMaterial({color:0xff6600,transparent:true}));
                exp.position.set(wx,.5,wz);this.scene.add(exp);
                this.explosions.push({mesh:exp,timer:20});
                // Break blocks
                if(this.grid[gx][gz]&&this.grid[gx][gz].type==='break'){
                    this.scene.remove(this.grid[gx][gz].mesh);this.grid[gx][gz]=null;break;}
                // Kill chars
                this.chars.forEach(ch=>{
                    if(!ch.alive)return;
                    const cgx=Math.round(ch.x+hx),cgz=Math.round(ch.z+hz);
                    if(cgx===gx&&cgz===gz){ch.alive=false;ch.mesh.visible=false;}
                });
            }
        });
    }
    animate(){
        if(!this.running)return;requestAnimationFrame(()=>this.animate());
        const hx=Math.floor(this.gridW/2),hz=Math.floor(this.gridH/2);
        const spd=.06;
        // Move chars
        this.chars.forEach(ch=>{
            if(!ch.alive)return;
            let dx=0,dz=0;
            if(ch.moving.up)dz-=spd;if(ch.moving.down)dz+=spd;
            if(ch.moving.left)dx-=spd;if(ch.moving.right)dx+=spd;
            const nx=ch.x+dx,nz=ch.z+dz;
            const ngx=Math.round(nx+hx),ngz=Math.round(nz+hz);
            if(ngx>=0&&ngx<this.gridW&&ngz>=0&&ngz<this.gridH){
                const cell=this.grid[ngx][ngz];
                if(!cell||cell==='bomb_pass'){ch.x=nx;ch.z=nz;}
            }
            ch.mesh.position.x=ch.x;ch.mesh.position.z=ch.z;
        });
        // Bombs
        for(let i=this.bombs.length-1;i>=0;i--){
            const b=this.bombs[i];b.timer--;
            b.mesh.scale.setScalar(1+Math.sin(Date.now()/100)*.15);
            b.mesh.material.emissive=new THREE.Color(b.timer<30?0xff0000:0x442200);
            b.mesh.material.emissiveIntensity=b.timer<30?.5:.2;
            if(b.timer<=0){this.explode(b);this.bombs.splice(i,1);}
        }
        // Explosions
        for(let i=this.explosions.length-1;i>=0;i--){
            const e=this.explosions[i];e.timer--;
            e.mesh.material.opacity=e.timer/20;
            e.mesh.scale.setScalar(1+(20-e.timer)*.05);
            if(e.timer<=0){this.scene.remove(e.mesh);this.explosions.splice(i,1);}
        }
        // Winner
        const alive=this.chars.filter(c=>c.alive);
        if(alive.length<=1&&this.chars.length>1&&!this.winner){
            this.winner=alive[0]||this.chars[0];
        }
        this.renderer.render(this.scene,this.camera);this.renderHUD();
    }
    renderHUD(){
        const c=this.ctx,w=this.overlay.width,h=this.overlay.height;c.clearRect(0,0,w,h);
        this.chars.forEach((ch,i)=>{
            c.fillStyle=ch.alive?ch.color:ch.color+'44';c.font='bold 12px Inter';c.textAlign='left';
            c.fillText(`${ch.alive?'':'💀 '}${ch.name}`,20,78+i*22);
        });
        if(this.winner){
            c.fillStyle='rgba(0,0,0,.6)';c.fillRect(0,0,w,h);
            c.fillStyle=this.winner.color;c.font='bold 48px Orbitron';c.textAlign='center';
            c.fillText(this.winner.name,w/2,h/2-20);
            c.fillStyle='#ffaa00';c.font='24px Orbitron';c.fillText('KAZANDI!',w/2,h/2+30);
        }
    }
}
window.BombermanGame3D=BombermanGame3D;
