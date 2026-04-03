// Color Match 3D - Fast reaction color matching game
class ColorMatchGame3D {
    constructor(mount,overlay,players,socket){
        this.mount=mount;this.overlay=overlay;this.ctx=overlay.getContext('2d');
        this.players=players;this.socket=socket;this.running=false;
        this.scene=new THREE.Scene();this.camera=new THREE.PerspectiveCamera(50,innerWidth/innerHeight,.1,100);
        this.renderer=new THREE.WebGLRenderer({antialias:true});
        this.renderer.setSize(innerWidth,innerHeight);this.renderer.setPixelRatio(Math.min(devicePixelRatio,2));
        this.colors=[{name:'KIRMIZI',hex:'#ff4444',three:0xff4444},{name:'MAVI',hex:'#4488ff',three:0x4488ff},
            {name:'SARI',hex:'#ffaa00',three:0xffaa00},{name:'YESIL',hex:'#44cc44',three:0x44cc44}];
        this.scores={};this.round=0;this.maxRounds=15;this.phase='waiting';
        this.phaseTimer=0;this.currentColor=0;this.answers={};
        this.cubes=[];this.targetCube=null;this.winner=null;
        this.players.forEach(p=>this.scores[p.index]=0);
    }
    start(){
        this.mount.appendChild(this.renderer.domElement);this.running=true;
        this.scene.background=new THREE.Color(0x0a0a1a);
        this.scene.add(new THREE.AmbientLight(0x666666,.6));
        const l=new THREE.DirectionalLight(0xffffff,1);l.position.set(5,10,5);this.scene.add(l);
        // 4 colored cubes
        this.colors.forEach((col,i)=>{
            const geo=new THREE.BoxGeometry(2,2,2);
            const mat=new THREE.MeshStandardMaterial({color:col.three,emissive:col.three,emissiveIntensity:.1});
            const cube=new THREE.Mesh(geo,mat);
            const angle=(i/4)*Math.PI*2-Math.PI/4;
            cube.position.set(Math.cos(angle)*4,1,Math.sin(angle)*4);
            this.scene.add(cube);this.cubes.push(cube);
        });
        // Center target
        this.targetCube=new THREE.Mesh(new THREE.SphereGeometry(1.2,16,16),
            new THREE.MeshStandardMaterial({color:0xffffff,emissive:0xffffff,emissiveIntensity:.2}));
        this.targetCube.position.y=3;this.scene.add(this.targetCube);
        // Floor
        const floor=new THREE.Mesh(new THREE.CylinderGeometry(7,7,.2,32),
            new THREE.MeshStandardMaterial({color:0x1a1a2a}));this.scene.add(floor);
        this.camera.position.set(0,8,8);this.camera.lookAt(0,1,0);
        this.nextRound();this.animate();
    }
    stop(){this.running=false;this.renderer.dispose();}
    resize(){this.camera.aspect=innerWidth/innerHeight;this.camera.updateProjectionMatrix();this.renderer.setSize(innerWidth,innerHeight);}
    nextRound(){
        this.round++;
        if(this.round>this.maxRounds){
            let maxS=0,w=null;
            Object.entries(this.scores).forEach(([k,v])=>{if(v>maxS){maxS=v;w=parseInt(k);}});
            this.winner=this.players.find(p=>p.index===w)||this.players[0];return;
        }
        this.currentColor=Math.floor(Math.random()*4);
        this.answers={};this.phase='show';this.phaseTimer=60;
        this.targetCube.material.color.setHex(this.colors[this.currentColor].three);
        this.targetCube.material.emissive.setHex(this.colors[this.currentColor].three);
    }
    handleInput(d){
        if(this.phase!=='answer')return;
        if(this.answers[d.playerIndex]!==undefined)return;
        const map={'quiz-a':0,'quiz-b':1,'quiz-c':2,'quiz-d':3};
        const ans=map[d.input];if(ans===undefined)return;
        this.answers[d.playerIndex]=ans;
        if(ans===this.currentColor)this.scores[d.playerIndex]=(this.scores[d.playerIndex]||0)+100;
        else this.scores[d.playerIndex]=Math.max(0,(this.scores[d.playerIndex]||0)-50);
        if(Object.keys(this.answers).length>=this.players.length){this.phase='result';this.phaseTimer=90;}
    }
    animate(){
        if(!this.running)return;requestAnimationFrame(()=>this.animate());
        const t=Date.now()/1000;
        this.phaseTimer--;
        if(this.phase==='show'&&this.phaseTimer<=0){this.phase='answer';this.phaseTimer=300;}
        if(this.phase==='answer'&&this.phaseTimer<=0){this.phase='result';this.phaseTimer=90;}
        if(this.phase==='result'&&this.phaseTimer<=0)this.nextRound();
        // Animate cubes
        this.cubes.forEach((c,i)=>{
            c.rotation.y=t*.5+i;
            c.position.y=1+Math.sin(t*2+i)*.3;
            const active=this.phase==='answer';
            c.material.emissiveIntensity=active?.3+Math.sin(t*4+i)*.1:.05;
            if(this.phase==='result')c.material.emissiveIntensity=i===this.currentColor?.8:.02;
        });
        // Target pulse
        this.targetCube.scale.setScalar(1+Math.sin(t*3)*.1);
        this.renderer.render(this.scene,this.camera);this.renderHUD();
    }
    renderHUD(){
        const c=this.ctx,w=this.overlay.width,h=this.overlay.height;c.clearRect(0,0,w,h);
        if(this.winner){
            c.fillStyle='rgba(0,0,0,.7)';c.fillRect(0,0,w,h);
            c.fillStyle=this.winner.color;c.font='bold 48px Orbitron';c.textAlign='center';
            c.fillText(this.winner.name,w/2,h/2-20);
            c.fillStyle='#ffaa00';c.font='24px Orbitron';c.fillText('KAZANDI!',w/2,h/2+30);return;
        }
        // Round
        c.fillStyle='rgba(0,0,0,.4)';c.fillRect(w/2-100,10,200,35);
        c.fillStyle='#fff';c.font='bold 16px Orbitron';c.textAlign='center';
        c.fillText(`Round ${this.round}/${this.maxRounds}`,w/2,35);
        // Color name
        if(this.phase==='answer'){
            c.fillStyle=this.colors[this.currentColor].hex;c.font='bold 36px Orbitron';
            c.fillText(this.colors[this.currentColor].name,w/2,h/2-50);
            c.fillStyle='#888';c.font='14px Inter';
            c.fillText('Bu rengi sec! A=Kirmizi B=Mavi C=Sari D=Yesil',w/2,h/2-20);
            c.fillStyle='#fff';c.font='bold 24px Orbitron';
            c.fillText(Math.ceil(this.phaseTimer/60),w/2,h-80);
        }
        if(this.phase==='result'){
            c.fillStyle=this.colors[this.currentColor].hex;c.font='bold 24px Orbitron';c.textAlign='center';
            c.fillText('Dogru: '+this.colors[this.currentColor].name,w/2,h/2-30);
        }
        // Scores
        c.fillStyle='rgba(0,0,0,.4)';c.fillRect(w-170,60,160,this.players.length*22+10);
        this.players.forEach((p,i)=>{
            c.fillStyle=p.color;c.font='11px Orbitron';c.textAlign='left';
            c.fillText(`${p.name}: ${this.scores[p.index]||0}`,w-160,78+i*22);
        });
    }
}
window.ColorMatchGame3D=ColorMatchGame3D;
