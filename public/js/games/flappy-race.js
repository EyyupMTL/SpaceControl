// Flappy Race 3D - Multiplayer flappy bird race
class FlappyRaceGame3D {
    constructor(mount,overlay,players,socket){
        this.mount=mount;this.overlay=overlay;this.ctx=overlay.getContext('2d');
        this.players=players;this.socket=socket;this.running=false;
        this.scene=new THREE.Scene();this.camera=new THREE.PerspectiveCamera(50,innerWidth/innerHeight,.1,300);
        this.renderer=new THREE.WebGLRenderer({antialias:true});
        this.renderer.setSize(innerWidth,innerHeight);this.renderer.setPixelRatio(Math.min(devicePixelRatio,2));
        this.birds=[];this.pipes=[];this.scrollSpeed=.08;this.pipeGap=4;
        this.scores={};this.gameTimer=1800;this.winner=null;
    }
    start(){
        this.mount.appendChild(this.renderer.domElement);this.running=true;
        this.scene.background=new THREE.Color(0x1a2a3a);
        this.scene.fog=new THREE.Fog(0x1a2a3a,30,80);
        this.scene.add(new THREE.AmbientLight(0x88aacc,.7));
        const sun=new THREE.DirectionalLight(0xffffff,.8);sun.position.set(5,15,10);this.scene.add(sun);
        // Ground
        const ground=new THREE.Mesh(new THREE.PlaneGeometry(200,30),new THREE.MeshStandardMaterial({color:0x2a4a2a}));
        ground.rotation.x=-Math.PI/2;ground.position.y=-6;this.scene.add(ground);
        // Generate pipes
        for(let x=15;x<150;x+=8){
            const gapY=-2+Math.random()*4;
            const topH=10+gapY-this.pipeGap/2;const botH=10-gapY-this.pipeGap/2;
            const pipeMat=new THREE.MeshStandardMaterial({color:0x44aa44});
            if(topH>0){const top=new THREE.Mesh(new THREE.BoxGeometry(1.5,topH,1.5),pipeMat);
                top.position.set(x,6-topH/2+gapY+this.pipeGap/2,0);this.scene.add(top);
                this.pipes.push({mesh:top,x,gapY,type:'top'});}
            if(botH>0){const bot=new THREE.Mesh(new THREE.BoxGeometry(1.5,botH,1.5),pipeMat);
                bot.position.set(x,-6+botH/2+gapY-this.pipeGap/2,0);this.scene.add(bot);
                this.pipes.push({mesh:bot,x,gapY,type:'bot'});}
        }
        // Birds
        this.players.forEach((p,i)=>{
            const g=new THREE.Group();
            const body=new THREE.Mesh(new THREE.SphereGeometry(.4,12,12),
                new THREE.MeshStandardMaterial({color:new THREE.Color(p.color)}));
            g.add(body);
            const wing=new THREE.Mesh(new THREE.BoxGeometry(.8,.05,.4),
                new THREE.MeshStandardMaterial({color:new THREE.Color(p.color).multiplyScalar(.7)}));
            wing.position.y=.1;g.add(wing);
            const eye=new THREE.Mesh(new THREE.SphereGeometry(.1,8,8),new THREE.MeshBasicMaterial({color:0xffffff}));
            eye.position.set(.3,.1,.15);g.add(eye);
            const pupil=new THREE.Mesh(new THREE.SphereGeometry(.05,6,6),new THREE.MeshBasicMaterial({color:0}));
            pupil.position.set(.38,.1,.18);g.add(pupil);
            g.position.set(0,i*1.5-this.players.length*.75,(i-(this.players.length-1)/2)*.8);
            this.scene.add(g);
            this.scores[p.index]=0;
            this.birds.push({mesh:g,wing,y:i*1.5-this.players.length*.75,vy:0,x:0,
                color:p.color,name:p.name,index:p.index,alive:true,score:0,
                z:(i-(this.players.length-1)/2)*.8});
        });
        this.camera.position.set(-3,2,10);this.camera.lookAt(5,0,0);
        this.animate();
    }
    stop(){this.running=false;this.renderer.dispose();}
    resize(){this.camera.aspect=innerWidth/innerHeight;this.camera.updateProjectionMatrix();this.renderer.setSize(innerWidth,innerHeight);}
    handleInput(d){
        if(d.action!=='press'||d.input!=='a')return;
        const b=this.birds.find(b=>b.index===d.playerIndex);
        if(b&&b.alive)b.vy=.15;
    }
    animate(){
        if(!this.running)return;requestAnimationFrame(()=>this.animate());
        this.gameTimer--;
        const t=Date.now()/1000;
        this.birds.forEach(b=>{
            if(!b.alive)return;
            b.vy-=.005;b.y+=b.vy;b.x+=this.scrollSpeed;
            b.y=Math.max(-5.5,Math.min(5.5,b.y));
            b.mesh.position.x=b.x;b.mesh.position.y=b.y;
            b.mesh.rotation.z=b.vy*2;
            b.wing.rotation.z=Math.sin(t*10+b.index)*0.3;
            // Pipe collision
            this.pipes.forEach(p=>{
                if(Math.abs(b.x-p.x)<.8){
                    const pm=p.mesh;
                    if(b.y<pm.position.y+pm.geometry.parameters.height/2&&
                       b.y>pm.position.y-pm.geometry.parameters.height/2){
                        b.alive=false;b.mesh.visible=false;
                    }
                }
            });
            // Score - passed pipes
            b.score=Math.floor(b.x/8);
            this.scores[b.index]=b.score;
        });
        // Camera follows average
        let avgX=0,n=0;this.birds.forEach(b=>{if(b.alive){avgX+=b.x;n++;}});
        if(n>0){const tx=avgX/n;this.camera.position.x+=(tx-3-this.camera.position.x)*.05;
            this.camera.lookAt(tx+5,0,0);}
        // Winner
        if((this.gameTimer<=0||this.birds.filter(b=>b.alive).length<=1)&&!this.winner){
            let maxS=0,w=null;this.birds.forEach(b=>{if(b.score>maxS){maxS=b.score;w=b;}});
            this.winner=w||this.birds[0];
        }
        this.renderer.render(this.scene,this.camera);this.renderHUD();
    }
    renderHUD(){
        const c=this.ctx,w=this.overlay.width,h=this.overlay.height;c.clearRect(0,0,w,h);
        c.fillStyle='rgba(0,0,0,.4)';c.fillRect(10,60,180,15+this.birds.length*22);
        this.birds.forEach((b,i)=>{
            c.fillStyle=b.alive?b.color:b.color+'44';c.font='bold 12px Inter';c.textAlign='left';
            c.fillText(`${b.name}: ${b.score}`,20,78+i*22);
        });
        if(this.winner){
            c.fillStyle='rgba(0,0,0,.6)';c.fillRect(0,0,w,h);
            c.fillStyle=this.winner.color;c.font='bold 48px Orbitron';c.textAlign='center';
            c.fillText(this.winner.name,w/2,h/2-20);
            c.fillStyle='#ffaa00';c.font='24px Orbitron';c.fillText('KAZANDI!',w/2,h/2+30);
        }
    }
}
window.FlappyRaceGame3D=FlappyRaceGame3D;
