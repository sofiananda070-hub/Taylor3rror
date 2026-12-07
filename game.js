(()=>{'use strict';
const $=s=>document.querySelector(s),R=Math.random,PI2=Math.PI*2,clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const cv=$('#c'),ctx=cv.getContext('2d'),ov=$('#ov');
const W=640,H=400,VARS=['shield','speed','rate','pattern','hp'];
const CMD={SET:{cost:15,tr:6},FREEZE:{cost:25,tr:8},OVERFLOW:{cost:40,tr:14}};
const BOSSES=[
 {name:'ANTIVIRUS.EXE',color:'#4aa8ff',hp:260,speed:70,rate:1.6,pats:['aim','ring','sweep'],trait:'scan'},
 {name:'ERRO_FATAL',color:'#ff3d9a',hp:340,speed:90,rate:2.1,pats:['spiral','rain','ring'],trait:'shuffle'},
 {name:'REI_CORROMPIDO',color:'#ffd24a',hp:440,speed:105,rate:2.0,pats:['lead','ring','spiral','dash'],trait:'adapt'}
];
let sc=1,ox=0,oy=0,dpr=Math.min(window.devicePixelRatio||1,2),t=0,S=null,paused=true,sel='shield',lastCmd='',order=VARS.slice(),save=0;
let jx=0,jy=0,joy=null;const keys={};
try{save=+localStorage.getItem('t3_unlock')||0}catch(e){}

/* ---------- canvas / entrada ---------- */
function resize(){const r=cv.getBoundingClientRect();cv.width=Math.max(2,r.width*dpr);cv.height=Math.max(2,r.height*dpr);
 sc=Math.min(cv.width/W,cv.height/H);ox=(cv.width-W*sc)/2;oy=(cv.height-H*sc)/2;}
addEventListener('resize',resize);
addEventListener('keydown',e=>{keys[e.key]=1});addEventListener('keyup',e=>{delete keys[e.key]});
const toW=e=>{const r=cv.getBoundingClientRect();return[((e.clientX-r.left)*dpr-ox)/sc,((e.clientY-r.top)*dpr-oy)/sc]};
cv.addEventListener('pointerdown',e=>{if(joy)return;const[x,y]=toW(e);joy={id:e.pointerId,x,y,kx:x,ky:y};cv.setPointerCapture(e.pointerId)});
cv.addEventListener('pointermove',e=>{if(!joy||e.pointerId!==joy.id)return;const[x,y]=toW(e);let dx=x-joy.x,dy=y-joy.y;
 const d=Math.hypot(dx,dy),m=45;if(d>m){dx*=m/d;dy*=m/d}joy.kx=joy.x+dx;joy.ky=joy.y+dy;jx=dx/m;jy=dy/m});
const joyUp=e=>{if(joy&&e.pointerId===joy.id){joy=null;jx=jy=0}};
cv.addEventListener('pointerup',joyUp);cv.addEventListener('pointercancel',joyUp);

/* ---------- áudio ---------- */
let AC;function sfx(f=200,d=.1,type='square',v=.04,sl=0){try{AC=AC||new(window.AudioContext||window.webkitAudioContext)();
 const o=AC.createOscillator(),g=AC.createGain(),n=AC.currentTime;o.type=type;o.frequency.setValueAtTime(f,n);
 o.frequency.exponentialRampToValueAtTime(Math.max(30,f+sl),n+d);g.gain.setValueAtTime(v,n);g.gain.exponentialRampToValueAtTime(.0001,n+d);
 o.connect(g);g.connect(AC.destination);o.start();o.stop(n+d)}catch(e){}}

/* ---------- estado ---------- */
const phase=b=>b.hp>b.maxhp*.66?1:b.hp>b.maxhp*.33?2:3;
const shOn=b=>b.shield&&b.hack.shield<=0;
function logm(m,c){if(!S)return;S.log.push([m,c||'']);if(S.log.length>4)S.log.shift();
 $('#log').innerHTML=S.log.map(l=>`<div class="${l[1]}">${l[0]}</div>`).join('')}
function start(i){const d=BOSSES[i],z={shield:0,speed:0,rate:0,pattern:0,hp:0};
 S={i,t:0,cpu:100,trace:0,shake:0,flash:0,over:0,overT:0,shown:0,log:[],bl:[],pt:[],
  p:{x:110,y:H/2,hp:5,inv:0,vx:0,vy:0},
  b:Object.assign({},d,{x:W-120,y:H/2,r:30,maxhp:d.hp,shield:true,shT:5,pat:d.pats[0],patT:4,fireT:1.5,tx:W-120,ty:H/2,
   mvT:0,stun:0,hack:Object.assign({},z),frz:Object.assign({},z),lock:0,dash:null,shuf:7,ang:0,ph:1})};
 order=VARS.slice();sel='shield';lastCmd='';paused=false;ov.classList.remove('on');
 logm('> conectado a '+d.name,'good');logm('> leia as variáveis. shield=false abre o hp','');renderPanel()}

/* ---------- comandos de hack ---------- */
function addTrace(n){S.trace+=n;if(S.trace>=100)firewall()}
function firewall(){const s=S,b=s.b;b.hp=Math.min(b.maxhp,b.hp+b.maxhp*.1);
 for(const k of VARS){b.hack[k]=0;b.frz[k]=0}b.lock=3;b.shield=true;b.stun=0;s.trace=45;s.flash=.6;s.shake=.6;
 logm('!!! FIREWALL: variáveis restauradas','bad');sfx(60,.5,'sawtooth',.08,-20)}
function dmg(f){const b=S.b;b.hp-=b.maxhp*f;burst(b.x,b.y,b.color,10);S.shake=Math.max(S.shake,.25);sfx(220,.15,'square',.06,-120);
 if(b.hp<=0){b.hp=0;endGame(1)}}
function cmd(name){if(!S||paused||S.over)return;const s=S,b=s.b,c=CMD[name],k=sel;
 if(s.cpu<c.cost){logm('! CPU insuficiente','warn');sfx(90,.1);return}
 if(b.trait==='scan'&&lastCmd===name){logm('! ANTIVIRUS bloqueou '+name+' repetido','bad');addTrace(15);lastCmd='';sfx(70,.2,'sawtooth',.06);renderPanel();return}
 s.cpu-=c.cost;lastCmd=name;let ok=true;
 if(name==='SET'){
  if(k==='hp'){if(shOn(b)){logm('! ACCESS DENIED: shield ativo','bad');addTrace(10);ok=false}else{dmg(.09);logm('> SET hp: dano!','good')}}
  else{b.hack[k]=k==='pattern'?2.5:5;logm('> SET '+k+' ok','good');sfx(520,.1,'square',.05,200)}
 }else if(name==='FREEZE'){b.frz[k]=5;logm('> FREEZE '+k+' (5s)','good');sfx(700,.12,'triangle',.05,-300)}
 else{
  if(k==='hp'||b.hack[k]<=0){logm('! OVERFLOW falhou: '+k+' nao esta corrompida','bad');addTrace(20);ok=false}
  else{b.stun=3;b.dash=null;b.hack.shield=Math.max(b.hack.shield,3.5);b.hack[k]=0;logm('> OVERFLOW! boss travou 3s','good');
   s.flash=.25;sfx(120,.4,'sawtooth',.07,300);if(!s.over)dmg(.05)}
 }
 if(ok&&!s.over)addTrace(c.tr);renderPanel()}

/* ---------- IA dos bosses ---------- */
function bul(x,y,a,v){S.bl.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,r:5,c:S.b.color})}
function choosePat(){const b=S.b,p=S.p;let L=b.pats.filter(x=>x!==b.pat);
 if(b.trait==='adapt'){const mv=Math.hypot(p.vx,p.vy)>10,pref=mv?['lead','dash']:['ring','spiral'],F=L.filter(x=>pref.includes(x));if(F.length)L=F}
 if(!L.length)L=b.pats;b.pat=L[(R()*L.length)|0]}
function firePat(){const b=S.b,p=S.p,ph=phase(b),a=Math.atan2(p.y-b.y,p.x-b.x);sfx(130,.07,'sawtooth',.025,-40);
 switch(b.pat){
 case'aim':{const n=ph>1?3:1;for(let i=0;i<n;i++)bul(b.x,b.y,a+(i-(n-1)/2)*.28,170+ph*10);return 1}
 case'ring':{const n=10+ph*2;b.ang+=.3;for(let i=0;i<n;i++)bul(b.x,b.y,b.ang+i*PI2/n,105+ph*8);return 2.4}
 case'sweep':{b.ang+=.12;bul(b.x,b.y,Math.PI+Math.sin(b.ang*2.2),150);if(ph>1)bul(b.x,b.y,Math.PI+Math.sin(b.ang*2.2+2),150);return .45}
 case'spiral':{b.ang+=.55;bul(b.x,b.y,b.ang,120);if(ph>2)bul(b.x,b.y,b.ang+Math.PI,120);return .42}
 case'rain':{for(let i=0;i<2;i++)bul(40+R()*(W-80),-6,Math.PI/2,130+ph*10);return .8}
 case'lead':{const d=Math.hypot(p.x-b.x,p.y-b.y),tt=d/230;bul(b.x,b.y,Math.atan2(p.y+p.vy*tt-b.y,p.x+p.vx*tt-b.x),230);return 1.1}
 case'dash':{b.dash={s:0,t:.8,a:a};return 2.6}
 }return 1}
function dashAI(dt){const b=S.b,d=b.dash;
 if(d.s===0){d.t-=dt;b.x+=R()*2-1;if(d.t<=0){d.s=1;d.t=.5;d.a=Math.atan2(S.p.y-b.y,S.p.x-b.x);sfx(80,.3,'sawtooth',.06,200)}}
 else{b.x=clamp(b.x+Math.cos(d.a)*420*dt,30,W-30);b.y=clamp(b.y+Math.sin(d.a)*420*dt,30,H-30);d.t-=dt;if(d.t<=0)b.dash=null}}

/* ---------- partículas / fim ---------- */
function burst(x,y,c,n){for(let i=0;i<n;i++){const a=R()*PI2,v=40+R()*160;S.pt.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,l:.5+R()*.5,c})}}
function stepPt(dt){const a=S.pt;for(let i=a.length-1;i>=0;i--){const q=a[i];q.x+=q.vx*dt;q.y+=q.vy*dt;q.l-=dt;if(q.l<=0)a.splice(i,1)}}
function endGame(w){if(S.over)return;S.over=w?1:-1;S.overT=1.5;S.bl=[];
 if(w){burst(S.b.x,S.b.y,S.b.color,70);S.flash=.5;sfx(300,.8,'sawtooth',.08,-250)}else{burst(S.p.x,S.p.y,'#ff3df2',50);sfx(200,.8,'square',.08,-170)}}
function hurt(){const p=S.p;p.hp--;p.inv=1.3;S.shake=.45;S.flash=.15;burst(p.x,p.y,'#ff3df2',14);sfx(160,.2,'sawtooth',.07,-90);if(p.hp<=0)endGame(0)}

/* ---------- atualização ---------- */
function update(dt){const s=S,p=s.p,b=s.b;stepPt(dt);
 s.shake=Math.max(0,s.shake-dt*1.5);s.flash=Math.max(0,s.flash-dt);
 if(s.over){s.overT-=dt;if(s.overT<=0&&!s.shown){s.shown=1;result(s.over>0)}return}
 s.t+=dt;
 let mx=jx+(keys.ArrowRight||keys.d?1:0)-(keys.ArrowLeft||keys.a?1:0),my=jy+(keys.ArrowDown||keys.s?1:0)-(keys.ArrowUp||keys.w?1:0);
 const l=Math.hypot(mx,my);if(l>1){mx/=l;my/=l}
 p.vx=mx*150;p.vy=my*150;p.x=clamp(p.x+p.vx*dt,10,W-10);p.y=clamp(p.y+p.vy*dt,10,H-10);p.inv=Math.max(0,p.inv-dt);
 const ph=phase(b);if(ph!==b.ph){b.ph=ph;s.flash=.35;s.shake=.4;logm('! fase '+ph+': variaveis mutando','warn');sfx(90,.4,'sawtooth',.07,200)}
 s.cpu=Math.min(100,s.cpu+(b.trait==='adapt'&&ph===3?4:10)*dt);s.trace=Math.max(0,s.trace-2*dt);
 for(const k of VARS){if(b.frz[k]>0)b.frz[k]-=dt;else if(b.hack[k]>0)b.hack[k]-=dt}
 if(b.lock>0){b.lock-=dt;b.shield=true;b.shT=3}
 else if(b.frz.shield<=0){b.shT-=dt;if(b.shT<=0){b.shield=!b.shield;b.shT=b.shield?5+ph*.5:2.2-ph*.4;if(!b.shield)logm('! shield = false','warn')}}
 if(b.trait==='shuffle'){b.shuf-=dt;if(b.shuf<=0){b.shuf=7;order=order.slice().sort(()=>R()-.5);b.x=W*.5+R()*W*.42;b.y=40+R()*(H-80);
  logm('! SHUFFLE: ordem das variaveis mudou','warn');s.flash=.2;sfx(300,.2,'square',.05,-200)}}
 b.stun=Math.max(0,b.stun-dt);
 if(b.stun<=0&&b.hack.pattern<=0){
  if(b.dash)dashAI(dt);
  else{const spd=b.speed*(b.hack.speed>0?.4:1)*(1+.2*(ph-1));
   b.mvT-=dt;if(b.mvT<=0){b.mvT=1.2+R()*1.3;b.tx=W*.5+R()*W*.42;b.ty=40+R()*(H-80);if(b.trait==='adapt'&&R()<.6)b.ty=p.y}
   const dx=b.tx-b.x,dy=b.ty-b.y,d=Math.hypot(dx,dy)||1;if(d>4){b.x+=dx/d*spd*dt;b.y+=dy/d*spd*dt}
   if(b.frz.pattern<=0){b.patT-=dt;if(b.patT<=0){b.patT=3.5+R()*1.5;choosePat()}}
   b.fireT-=dt;if(b.fireT<=0)b.fireT=firePat()/(b.rate*(b.hack.rate>0?.4:1)*(1+.15*(ph-1)))}
 }else b.dash=null;
 for(let i=s.bl.length-1;i>=0;i--){const q=s.bl[i];q.x+=q.vx*dt;q.y+=q.vy*dt;
  if(q.x<-30||q.x>W+30||q.y<-30||q.y>H+30){s.bl.splice(i,1);continue}
  if(p.inv<=0&&Math.hypot(q.x-p.x,q.y-p.y)<q.r+4){s.bl.splice(i,1);hurt();if(s.over)return}}
 if(p.inv<=0&&Math.hypot(b.x-p.x,b.y-p.y)<b.r+5)hurt()}

/* ---------- desenho ---------- */
const blocks=Array.from({length:22},()=>nb()),texts=['ERROR','ERROR','I\'M... GOING... MAD...','HAHAHA...','ERROR','3RROR'].map(s=>({s,x:R()*W,y:30+R()*(H-60)}));
function nb(){return{x:R()*W,y:R()*H,w:20+R()*80,h:6+R()*30,a:.04+R()*.14,c:R()<.5?'176,38,255':'255,61,242'}}
function drawBG(){ctx.save();ctx.beginPath();ctx.rect(0,0,W,H);ctx.clip();
 const g=ctx.createRadialGradient(W/2,H/2,40,W/2,H/2,W*.7);g.addColorStop(0,'#1c0036');g.addColorStop(1,'#05000a');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
 ctx.strokeStyle='rgba(176,38,255,.16)';ctx.lineWidth=1;ctx.beginPath();const o=(t*20)%40;
 for(let x=-o;x<W;x+=40){ctx.moveTo(x,0);ctx.lineTo(x,H)}for(let y=0;y<H;y+=40){ctx.moveTo(0,y);ctx.lineTo(W,y)}ctx.stroke();
 for(let i=0;i<blocks.length;i++){const b=blocks[i];if(R()<.02)blocks[i]=nb();ctx.fillStyle=`rgba(${b.c},${b.a})`;ctx.fillRect(b.x,b.y,b.w,b.h)}
 ctx.font='11px monospace';ctx.fillStyle='rgba(200,120,255,.13)';for(const x of texts){if(R()<.01){x.x=R()*W;x.y=30+R()*(H-60)}ctx.fillText(x.s,x.x,x.y)}
 ctx.restore();ctx.strokeStyle='#b026ff';ctx.lineWidth=2;ctx.strokeRect(1,1,W-2,H-2)}
function poly(x,y,r,n,rot){ctx.beginPath();for(let i=0;i<n;i++){const a=rot+i*PI2/n;ctx[i?'lineTo':'moveTo'](x+Math.cos(a)*r,y+Math.sin(a)*r)}ctx.closePath()}
function drawTaylor(p){ctx.save();ctx.translate(p.x,p.y);if(p.inv>0&&((p.inv*20)|0)%2)ctx.globalAlpha=.35;
 ctx.strokeStyle='#d070ff';ctx.lineWidth=1.5;ctx.beginPath();ctx.ellipse(0,-15,14,4.5,0,0,PI2);ctx.stroke();
 ctx.fillStyle='#e9a8ff';ctx.beginPath();ctx.moveTo(-5,-17);ctx.lineTo(-5,-23);ctx.lineTo(-2.5,-20);ctx.lineTo(0,-25);ctx.lineTo(2.5,-20);ctx.lineTo(5,-23);ctx.lineTo(5,-17);ctx.closePath();ctx.fill();
 ctx.fillStyle='#0b0014';ctx.strokeStyle='#b026ff';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(-9,10);ctx.lineTo(-7,-8);ctx.quadraticCurveTo(0,-16,7,-8);ctx.lineTo(9,10);ctx.closePath();ctx.fill();ctx.stroke();
 ctx.fillStyle='#ff3df2';ctx.fillRect(-5,-4,3,2);ctx.fillRect(2,-4,3,2);
 ctx.fillStyle='#9b3cf0';for(let i=0;i<5;i++){const a=t*2.2+i*PI2/5;ctx.save();ctx.translate(Math.cos(a)*17,Math.sin(a)*10+2);ctx.rotate(a);ctx.fillRect(-2.5,-1.2,5,2.4);ctx.restore()}
 ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(0,0,2,0,PI2);ctx.fill();ctx.restore()}
function drawBoss(b){ctx.save();const hk=VARS.some(k=>b.hack[k]>0);ctx.translate(b.x+((b.stun>0||hk)?(R()-.5)*3:0),b.y);
 if(b.dash&&b.dash.s===0){const a=Math.atan2(S.p.y-b.y,S.p.x-b.x);ctx.strokeStyle='rgba(255,60,90,.6)';ctx.setLineDash([8,6]);ctx.lineWidth=2;
  ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(Math.cos(a)*700,Math.sin(a)*700);ctx.stroke();ctx.setLineDash([])}
 ctx.globalCompositeOperation='lighter';ctx.lineWidth=2;
 for(const[dx,col]of[[-2,'rgba(255,0,100,.5)'],[2,'rgba(0,200,255,.5)']]){ctx.strokeStyle=col;poly(dx,0,b.r,6,t*.5);ctx.stroke()}
 ctx.globalCompositeOperation='source-over';ctx.fillStyle='#0d0018';ctx.strokeStyle=b.color;ctx.lineWidth=3;poly(0,0,b.r,6,t*.5);ctx.fill();ctx.stroke();
 ctx.lineWidth=1.5;poly(0,0,b.r*.6,4,-t);ctx.stroke();ctx.fillStyle=b.color;ctx.beginPath();ctx.arc(0,0,6+Math.sin(t*4)*1.5,0,PI2);ctx.fill();
 if(shOn(b)){ctx.strokeStyle='rgba(120,200,255,.85)';ctx.lineWidth=2;ctx.setLineDash([6,4]);ctx.beginPath();ctx.arc(0,0,b.r+10,t,t+PI2);ctx.stroke();ctx.setLineDash([])}
 if(VARS.some(k=>b.frz[k]>0)){ctx.strokeStyle='rgba(180,255,255,.85)';ctx.lineWidth=1.5;const e=b.r+14;ctx.strokeRect(-e,-e,e*2,e*2)}
 ctx.restore()}
function hud(){const b=S.b,bw=240,x=(W-bw)/2;ctx.fillStyle='#2a0a3d';ctx.fillRect(x,10,bw,7);ctx.fillStyle=b.color;ctx.fillRect(x,10,bw*clamp(b.hp/b.maxhp,0,1),7);
 ctx.fillStyle='#e9c9ff';ctx.font='10px monospace';ctx.textAlign='center';ctx.fillText(b.name,W/2,29);ctx.textAlign='left';
 for(let i=0;i<5;i++){ctx.fillStyle=i<S.p.hp?'#ff3df2':'#3a1050';ctx.fillRect(14+i*16,12,11,11)}}
function drawJoy(){if(!joy)return;ctx.strokeStyle='rgba(255,61,242,.5)';ctx.lineWidth=2;ctx.beginPath();ctx.arc(joy.x,joy.y,45,0,PI2);ctx.stroke();
 ctx.fillStyle='rgba(176,38,255,.55)';ctx.beginPath();ctx.arc(joy.kx,joy.ky,16,0,PI2);ctx.fill()}
function glitchFX(g){ctx.setTransform(1,0,0,1,0,0);const n=Math.floor(g*5+(R()<.03?2:0));
 for(let i=0;i<n;i++){const h=(8+R()*40)*dpr,y=R()*(cv.height-h),dx=(R()-.5)*60*g*dpr;ctx.drawImage(cv,0,y,cv.width,h,dx,y,cv.width,h)}}
function draw(){ctx.setTransform(1,0,0,1,0,0);ctx.fillStyle='#05000a';ctx.fillRect(0,0,cv.width,cv.height);ctx.setTransform(sc,0,0,sc,ox,oy);
 const s=S;if(s&&s.shake>0)ctx.translate((R()-.5)*s.shake*16,(R()-.5)*s.shake*16);
 drawBG();
 if(s){const b=s.b;if(s.over!==1)drawBoss(b);if(s.over!==-1)drawTaylor(s.p);
  ctx.globalCompositeOperation='lighter';for(const q of s.bl){ctx.fillStyle=q.c;ctx.globalAlpha=.28;ctx.beginPath();ctx.arc(q.x,q.y,q.r*2.2,0,PI2);ctx.fill();
   ctx.globalAlpha=1;ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(q.x,q.y,q.r*.55,0,PI2);ctx.fill()}
  for(const q of s.pt){ctx.globalAlpha=clamp(q.l,0,1);ctx.fillStyle=q.c;ctx.fillRect(q.x-1.5,q.y-1.5,3,3)}
  ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';hud();drawJoy();
  if(s.flash>0){ctx.fillStyle=`rgba(255,120,255,${clamp(s.flash,0,.5)})`;ctx.fillRect(0,0,W,H)}
  glitchFX(.12+s.trace/100*.9+s.shake)}
 ctx.setTransform(1,0,0,1,0,0)}

/* ---------- painel (terminal) ---------- */
function renderPanel(){if(!S)return;const b=S.b,ph=phase(b);
 const v={shield:shOn(b),speed:Math.round(b.speed*(b.hack.speed>0?.4:1)*(1+.2*(ph-1))),rate:(b.rate*(b.hack.rate>0?.4:1)*(1+.15*(ph-1))).toFixed(1),
  pattern:b.hack.pattern>0?'null':b.pat,hp:Math.ceil(Math.max(0,b.hp))+'/'+b.maxhp};
 $('#bname').textContent=b.name+'  ['+ph+'/3]';
 $('#vars').innerHTML=order.map(k=>{let tg='';if(b.hack[k]>0)tg+=`<i class="h">HACK ${b.hack[k].toFixed(1)}</i>`;if(b.frz[k]>0)tg+=`<i class="f">FRZ ${b.frz[k].toFixed(1)}</i>`;
  return `<div class="row${k===sel?' sel':''}" data-k="${k}"><b>${k}</b><span class="v ${k==='shield'?(v.shield?'on':'off'):''}">${v[k]}</span>${tg}</div>`}).join('');
 $('#cpu').style.width=S.cpu+'%';$('#trace').style.width=Math.min(100,S.trace)+'%';
 document.querySelectorAll('#cmds button').forEach(x=>x.classList.toggle('dis',S.cpu<CMD[x.dataset.c].cost))}
$('#vars').addEventListener('pointerdown',e=>{const r=e.target.closest('.row');if(r){sel=r.dataset.k;sfx(500,.04);renderPanel()}});
$('#cmds').addEventListener('pointerdown',e=>{const x=e.target.closest('button');if(x)cmd(x.dataset.c)});
$('#menu').addEventListener('pointerdown',()=>stages());

/* ---------- menus ---------- */
function showOv(h){ov.innerHTML=h;ov.classList.add('on');paused=true}
function title(){showOv(`<div class="card title"><img class="art" src="taylor.webp" alt="Taylor 3rror"><div class="txt">
 <h1 class="gl">TAYLOR 3RROR</h1><h2>HACK PROTOCOL v1.0</h2>
 <p>Joystick na arena: arraste para desviar dos projéteis.<br>No terminal, toque numa variável do Boss e use SET, FREEZE ou OVERFLOW.<br>Com shield em false, ataque o hp. Se o TRACE chegar a 100, o firewall restaura o Boss.</p>
 <button data-a="stages">Iniciar</button></div></div>`)}
function stages(){const live=S&&!S.over;
 showOv(`<div class="card"><h1>Escolha o alvo</h1><div class="btns">${BOSSES.map((b,i)=>`<button class="alt${i>save?' lock':''}" data-a="boss" data-i="${i}">${i>save?'🔒 ':''}${b.name}</button>`).join('')}
 ${live?'<button data-a="resume">Continuar</button>':''}</div></div>`)}
function result(w){const i=S.i;if(w){save=Math.max(save,i+1);try{localStorage.setItem('t3_unlock',save)}catch(e){}}
 const last=i>=BOSSES.length-1;
 showOv(w?`<div class="card"><h1>${last?'Sistema dominado':'Acesso concedido'}</h1><p>${S.b.name} foi hackeado.</p>${last?'':`<button data-a="boss" data-i="${i+1}">Próximo Boss</button>`}<button class="alt" data-a="stages">Fases</button></div>`
  :`<div class="card"><h1 class="bad">Conexão perdida</h1><p>Taylor foi corrompido. Observe as variáveis e tente de novo.</p><button data-a="boss" data-i="${i}">Tentar de novo</button><button class="alt" data-a="stages">Fases</button></div>`)}
ov.addEventListener('click',e=>{const x=e.target.closest('[data-a]');if(!x)return;const a=x.dataset.a;
 if(a==='stages')stages();else if(a==='boss'){const i=+x.dataset.i;if(i<=save)start(i)}else if(a==='resume'){ov.classList.remove('on');paused=false}});
window.onBack=()=>{if(ov.classList.contains('on')){if(S&&!S.over){ov.classList.remove('on');paused=false;return'ok'}return'exit'}stages();return'ok'};
document.addEventListener('visibilitychange',()=>{if(document.hidden&&S&&!S.over&&!ov.classList.contains('on'))stages()});

/* ---------- loop ---------- */
let last=0,pt=0;
function loop(ts){requestAnimationFrame(loop);const dt=Math.min(.05,(ts-last)/1000||0);last=ts;t+=dt;
 if(S&&!paused)update(dt);draw();if(S){pt+=dt;if(pt>.1){pt=0;renderPanel()}}}
resize();title();requestAnimationFrame(loop);
})();
