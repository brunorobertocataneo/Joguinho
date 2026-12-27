(()=>{'use strict';
const $=s=>document.querySelector(s);
const view=$('#game'),out=view.getContext('2d');
const CW=1200,CH=720,TAU=Math.PI*2;
// O mundo é desenhado num buffer de meia resolução e ampliado sem suavização: tudo vira pixel art de verdade.
const buf=document.createElement('canvas');buf.width=CW/2;buf.height=CH/2;
const ctx=buf.getContext('2d');
const C={night:'#1b1442',plum:'#3a1f5c',magenta:'#c2407a',peach:'#ff9e6b',gold:'#ffd23f',goldDk:'#c98a12',paper:'#fff1d6',ink:'#22132e',leaf:'#4cb35a',pink:'#ffd6e7',sky:'#7fd3ff',orange:'#ff8a4c'};
const calm=matchMedia('(prefers-reduced-motion: reduce)').matches;
let touchUsed=matchMedia('(pointer: coarse)').matches;
let vw=0,vh=0,dpr=1,scale=1,ox=0,oy=0;
let now=0,last=0,mode='map',selected=0,game=null,particles=[],labels=[],popups=[];
let shake=0,flash=0,flashColor='#fff',freeze=0,wipe=0,toastUntil=0,modalKind='';

const images={};
for(const w of ['pirate','alchemy','ninja'])for(const k of ['hero','enemy','bg','tiles']){const img=new Image();img.src='assets/'+k+'_'+w+'.png';images[k+'_'+w]=img}
const ready=im=>im&&im.complete&&im.naturalWidth;
if(document.fonts)['16px "Press Start 2P"','24px VT323'].forEach(f=>document.fonts.load(f).catch(()=>{}));

const SAVE='universos_v3_progress';
let progress={completed:[false,false,false],best:[0,0,0],stars:[0,0,0],unlocked:0,ending:false};
try {
  const saved = JSON.parse(localStorage.getItem(SAVE));
  if (Array.isArray(saved?.completed)) {
    progress.completed = progress.completed.map((_, i) => saved.completed[i] === true);
    progress.best = progress.best.map((_, i) => {
      const score = saved.best?.[i];
      return Number.isFinite(score) && score >= 0 ? score : 0;
    });
    progress.stars = progress.stars.map((_, i) => {
      const stars = saved.stars?.[i];
      return Number.isInteger(stars) && stars >= 0 && stars <= 3 ? stars : 0;
    });
    if (Number.isInteger(saved.unlocked)) {
      progress.unlocked = Math.min(2, Math.max(0, saved.unlocked));
    }
    progress.ending = saved.ending === true;
  }
} catch (e) {}
function save(){try{localStorage.setItem(SAVE,JSON.stringify(progress))}catch(e){}}

const worlds=[
 {title:'Mar dos Piratas',subtitle:'ONE PIECE',theme:'pirate',icon:'⚓',description:'Um porto tropical tomado por piratas rivais. Pule entre as docas, derrote a tripulação, junte moedas e embarque no navio!',controls:'←/→ andar · ESPAÇO pular · J atacar · cair em cima também vale'},
 {title:'Círculo da Alquimia',subtitle:'FULLMETAL ALCHEMIST',theme:'alchemy',icon:'△',description:'Os quatro símbolos acendem e tocam uma nota. Memorize a ordem e repita para completar cinco transmutações.',controls:'Clique nos símbolos ou use 1 · 2 · 3 · 4'},
 {title:'Vila dos Ninjas',subtitle:'NARUTO',theme:'ninja',icon:'✦',description:'Uma arena na floresta. Derrote 12 ninjas, desvie das shurikens com a esquiva e mantenha o combo para pontuar mais.',controls:'WASD/setas mover · J atacar · ESPAÇO esquivar'}
];
const heldKeys = new Set();
const keys={left:false,right:false,up:false,down:false,jump:false,attack:false},pressed={jump:false,attack:false};

function resize(){vw=innerWidth;vh=innerHeight;dpr=Math.min(devicePixelRatio||1,2);view.width=Math.floor(vw*dpr);view.height=Math.floor(vh*dpr);scale=Math.min(vw/CW,vh/CH);ox=(vw-CW*scale)/2;oy=(vh-CH*scale)/2}
addEventListener('resize',resize);resize();

/* ---------- desenho ---------- */
function rng(i,j=0){const n=Math.sin(i*127.1+j*311.7)*43758.5453;return n-Math.floor(n)}
const lerp=(a,b,v)=>a+(b-a)*v,clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function r(x,y,w,h,c){ctx.fillStyle=c;ctx.fillRect(x,y,w,h)}
function ellipse(x,y,rx,ry,c){ctx.fillStyle=c;ctx.beginPath();ctx.ellipse(x,y,Math.abs(rx),Math.abs(ry),0,0,TAU);ctx.fill()}
function line(x,y,xx,yy,c,w=2){ctx.strokeStyle=c;ctx.lineWidth=w;ctx.lineCap='square';ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(xx,yy);ctx.stroke()}
function poly(pts,c){ctx.fillStyle=c;ctx.beginPath();pts.forEach((p,i)=>i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]));ctx.closePath();ctx.fill()}
function ring(x,y,rad,c,w=4,dash=null,rot=0){ctx.save();ctx.translate(x,y);ctx.rotate(rot);ctx.strokeStyle=c;ctx.lineWidth=w;if(dash)ctx.setLineDash(dash);ctx.beginPath();ctx.arc(0,0,rad,0,TAU);ctx.stroke();ctx.restore()}
function glow(x,y,rad,c){const g=ctx.createRadialGradient(x,y,0,x,y,rad);g.addColorStop(0,c);g.addColorStop(1,'#ffffff00');ellipse(x,y,rad,rad,g)}
function bands(y,h,cols){const s=h/cols.length;cols.forEach((c,i)=>r(0,Math.floor(y+i*s),CW,Math.ceil(s)+1,c))}
function speckle(x,y,w,h,n,cols){for(let i=0;i<n;i++)r(Math.floor((x+rng(i,x)*w)/4)*4,Math.floor((y+rng(i,y+1)*h)/4)*4,4,4,cols[i%cols.length])}
function star(x,y,size=12,c='#fff2ad',phase=0){const pts=[];for(let i=0;i<8;i++){const a=i*Math.PI/4-Math.PI/2+phase,rad=i%2?size*.38:size;pts.push([x+Math.cos(a)*rad,y+Math.sin(a)*rad])}poly(pts,c)}
// o mesmo coração 7x6 do site
const HEART=['.XX.XX.','XXXXXXX','XXXXXXX','.XXXXX.','..XXX..','...X...'];
function pixelHeart(x,y,s,c){s=Math.max(1,Math.round(s));x=Math.round(x);y=Math.round(y);HEART.forEach((row,j)=>[...row].forEach((ch,i)=>{if(ch==='X')r(x+(i-3.5)*s,y+(j-3)*s,s,s,c)}))}
// moldura pixelada igual à classe .px do site
function panel(x,y,w,h,fill=C.paper,hi='#fff',lo='#e8c99a'){r(x,y-4,w,h+8,C.ink);r(x-4,y,w+8,h,C.ink);r(x,y,w,h,fill);r(x,y,w,4,hi);r(x,y,4,h,hi);r(x,y+h-4,w,4,lo);r(x+w-4,y,4,h,lo)}
function pixelCloud(x,y,s=1,c=C.pink){r(x,y,96*s,24*s,c);r(x+24*s,y-24*s,48*s,24*s,c);r(x+72*s,y,24*s,24*s,c)}
// textos vão para o canvas final em alta resolução, com sombra dura
const plain=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'');
function text(s,x,y,size=16,col=C.paper,align='center',font='px',shadow=true){if(font==='px')s=plain(s);labels.push({s,x,y,size,col,align,font,shadow})}
function drawLabels(){out.setTransform(dpr*scale,0,0,dpr*scale,dpr*ox,dpr*oy);out.textBaseline='middle';
 for(const l of labels){out.textAlign=l.align;out.font=l.size+'px '+(l.font==='px'?'"Press Start 2P"':'VT323')+',monospace';const d=Math.max(2,Math.round(l.size/8));
  if(l.shadow){out.fillStyle=C.ink;out.fillText(l.s,l.x+d,l.y+d)}out.fillStyle=l.col;out.fillText(l.s,l.x,l.y)}labels=[]}
function popup(x,y,s,col=C.gold){popups.push({x,y,s,col,t:1})}
function drawPopups(cam=0,dt=0){for(let i=popups.length-1;i>=0;i--){const p=popups[i];p.t-=dt*1.2;p.y-=45*dt;if(p.t<=0){popups.splice(i,1);continue}if(p.t>.25||Math.floor(now*20)%2)text(p.s,p.x-cam,p.y,14,p.col)}}
function burst(x,y,c,n=14,force=220){if(calm)n=Math.ceil(n/3);for(let i=0;i<n;i++){const a=Math.random()*TAU,v=(.3+Math.random())*force;particles.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v-80,t:.5+Math.random()*.5,s:Math.random()<.5?4:8,c})}}
function stepParticles(dt){for(let i=particles.length-1;i>=0;i--){const p=particles[i];p.t-=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=500*dt;if(p.t<=0)particles.splice(i,1)}}
function drawParticles(cam=0){for(const p of particles)r(Math.round((p.x-cam)/4)*4,Math.round(p.y/4)*4,p.s,p.s,p.c)}
function kick(power=6,col=null){if(calm)return;shake=Math.max(shake,power);if(col){flash=.35;flashColor=col}}

/* ---------- som: efeitos e trilha chiptune feitos com Web Audio ---------- */
let sfxOn=true,musicOn=true,ac=null,noiseBuf=null;
try{const a=JSON.parse(localStorage.getItem('universos_v3_audio'));if(a){sfxOn=a.sfx!==false;musicOn=a.music!==false}}catch(e){}
function audio(){if(!ac){try{ac=new(window.AudioContext||window.webkitAudioContext)()}catch(e){return null}}if(ac.state==='suspended')ac.resume();return ac}
function osc(f,t,d,type,vol,slide=0){const o=ac.createOscillator(),g=ac.createGain();o.type=type;o.frequency.setValueAtTime(f,t);if(slide)o.frequency.exponentialRampToValueAtTime(Math.max(30,f+slide),t+d);g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(g).connect(ac.destination);o.start(t);o.stop(t+d+.02)}
function beep(f,d=.1,type='square',vol=.035,slide=0,delay=0){if(!sfxOn||!audio())return;osc(f,ac.currentTime+delay,d,type,vol,slide)}
function crunch(d=.12,vol=.08){if(!sfxOn||!audio())return;if(!noiseBuf){noiseBuf=ac.createBuffer(1,ac.sampleRate*.3,ac.sampleRate);const ch=noiseBuf.getChannelData(0);for(let i=0;i<ch.length;i++)ch[i]=Math.random()*2-1}
 const s=ac.createBufferSource(),g=ac.createGain();s.buffer=noiseBuf;g.gain.setValueAtTime(vol,ac.currentTime);g.gain.exponentialRampToValueAtTime(.0001,ac.currentTime+d);s.connect(g).connect(ac.destination);s.start();s.stop(ac.currentTime+d)}
const sfx={
 jump:()=>beep(280,.16,'square',.03,420),
 swing:()=>{crunch(.06,.05);beep(700,.07,'square',.02,-300)},
 hit:()=>{crunch(.1,.09);beep(220,.1,'square',.04,-120)},
 kill:()=>{beep(520,.08);beep(780,.08,'square',.035,0,.07);beep(1040,.12,'square',.03,0,.14)},
 coin:()=>{beep(988,.06,'square',.03);beep(1319,.16,'square',.03,0,.06)},
 hurt:()=>{crunch(.18,.1);beep(200,.3,'sawtooth',.04,-150)},
 dash:()=>{crunch(.15,.05);beep(500,.12,'triangle',.05,-300)},
 select:()=>beep(660,.06,'square',.025),
 error:()=>{beep(150,.25,'square',.04);beep(140,.25,'square',.03,0,.12)},
 heart:()=>{[523,659,784,1047].forEach((f,i)=>beep(f,.1,'square',.03,0,i*.06))},
 win:()=>{[523,659,784,1047,784,1047,1319].forEach((f,i)=>beep(f,.16,'square',.035,0,i*.11))},
 lose:()=>{[392,330,262,196].forEach((f,i)=>beep(f,.25,'triangle',.06,0,i*.2))}
};
const NOTE={C:0,D:2,E:4,F:5,G:7,A:9,B:11};
const hz=n=>{const m=/^([A-G])(#?)(\d)$/.exec(n);return m?440*2**((12*(+m[3]+1)+NOTE[m[1]]+(m[2]?1:0)-69)/12):0};
const tune=s=>s.split(' ').map(hz);
// melodias originais, compostas para este jogo
const songs={
 map:{bpm:92,lead:tune('F5 - A5 - G5 F5 E5 - D5 - F5 - C5 - - - A4 - C5 - D5 - F5 - E5 D5 C5 - D5 - - -'),bass:tune('F3 - C4 - F3 - C4 - D3 - A3 - D3 - A3 - A#2 - F3 - A#2 - F3 - C3 - G3 - C3 - G3 -')},
 pirate:{bpm:140,lead:tune('C5 E5 G5 - E5 G5 C6 - B5 G5 E5 - D5 F5 A5 - G5 - E5 - C5 - D5 E5 F5 - D5 - B4 - C5 -'),bass:tune('C3 - G3 - C3 - G3 - A2 - E3 - A2 - E3 - F2 - C3 - F2 - C3 - G2 - D3 - G2 - B2 -')},
 alchemy:{bpm:84,lead:tune('A4 - - C5 E5 - - D5 C5 - B4 - G#4 - - - A4 - - E5 A5 - - G5 F5 - E5 - D5 - - -'),bass:tune('A2 - - - A2 - - - E2 - - - E2 - - - F2 - - - F2 - - - E2 - - - E2 - G#2 -')},
 ninja:{bpm:150,lead:tune('D5 - F5 G5 A5 - G5 F5 D5 - C5 - D5 - - - A5 - C6 A5 G5 - F5 G5 A5 - D5 - F5 - E5 -'),bass:tune('D3 D3 - D3 A2 - D3 - C3 C3 - C3 G2 - C3 - A#2 A#2 - A#2 F2 - A#2 - A2 A2 - A2 E2 - A2 -')}
};
let song=null,step=0,nextNote=0;
function playSong(name){song=songs[name];step=0;nextNote=0}
setInterval(()=>{if(!musicOn||!song||!ac||ac.state!=='running'||document.hidden)return;const spb=30/song.bpm;
 if(nextNote<ac.currentTime)nextNote=ac.currentTime+.05;
 while(nextNote<ac.currentTime+.25){const l=song.lead[step%song.lead.length],b=song.bass[step%song.bass.length];if(l)osc(l,nextNote,spb*.9,'square',.014);if(b)osc(b,nextNote,spb*1.6,'triangle',.05);nextNote+=spb;step++}},60);
function saveAudio(){try{localStorage.setItem('universos_v3_audio',JSON.stringify({sfx:sfxOn,music:musicOn}))}catch(e){}$('#music').classList.toggle('off',!musicOn);$('#audio').classList.toggle('off',!sfxOn)}

/* ---------- interface DOM ---------- */
function toast(msg){$('#toast').textContent=msg;$('#toast').classList.add('show');toastUntil=now+2.6}
function showModal({kind='',eyebrow='♥ NOSSOS UNIVERSOS ♥',art='♥',title,description,button='CONTINUAR',action,secondary=null}){
 modalKind=kind;$('#modaleyebrow').textContent=plain(eyebrow);$('#modalillustration').textContent=art;$('#modaltitle').textContent=title;$('#modaldescription').innerHTML=description;
 $('#modalprimary').textContent=plain(button);$('#modalprimary').onclick=()=>{audio();hideModal();action?.()};
 $('#modalsecondary').classList.toggle('hidden',!secondary);if(secondary){$('#modalsecondary').textContent=plain(secondary.label);$('#modalsecondary').onclick=()=>{hideModal();secondary.action?.()}}
 clearControls();$('#modal').classList.remove('hidden');setTimeout(()=>$('#modalprimary').focus(),30)}
function hideModal(){$('#modal').classList.add('hidden');modalKind='';view.focus?.()}
const modalOpen=()=>!$('#modal').classList.contains('hidden');
let hudKey='',lastHp=0;
function hud(goal,score,hp,max){const key=goal+'|'+score+'|'+hp+'|'+max;if(key===hudKey)return;hudKey=key;
 $('#chapter').textContent='FASE '+(selected+1);$('#goal').textContent=goal;$('#score').textContent=String(score).padStart(6,'0');
 let h='';for(let i=0;i<max;i++)h+='<svg class="heart'+(i<hp?'':' off')+(i===hp&&hp<lastHp?' lost':'')+'" aria-hidden="true"><use href="#ph"/></svg>';$('#hearts').innerHTML=h;lastHp=hp}
function ui(){const playing=mode!=='map';
 for(const id of ['#scenehud','#controlhint','#back','#pause'])$(id).classList.toggle('hidden',!playing);
 $('#mapfooter').classList.toggle('hidden',playing);
 $('#touch').classList.toggle('hidden',!playing||!touchUsed);$('#touch').classList.toggle('no-dpad',mode==='alchemy');
 $('#mapfooter').lastChild.textContent=touchUsed?' Toque numa ilha para jogar':' ←/→ escolher · ENTER jogar · ou clique numa ilha';$('#progress').textContent=progress.completed.filter(Boolean).length+'/3'}

/* ---------- fluxo do jogo ---------- */
function start(i){selected=i;particles=[];popups=[];hudKey='';mode=worlds[i].theme;
 ({pirate:startPirate,alchemy:startAlchemy,ninja:startNinja})[mode]();game.ready=1.5;wipe=1;playSong(mode);ui()}
function backMap(){mode='map';game=null;particles=[];popups=[];pressed.jump=pressed.attack=false;clearControls();wipe=1;playSong('map');ui()}
function pause(){if(mode==='map'||modalOpen()||!game)return;sfx.select();showModal({kind:'pause',eyebrow:'— PAUSA —',art:'II',title:'Jogo pausado',description:'Respire, tome uma água e volte quando quiser. <b>P</b> ou <b>ESC</b> continua.',button:'CONTINUAR',action:()=>{},secondary:{label:'SAIR PARA O MAPA',action:backMap}})}
function complete(score,stars){const n=selected,first=!progress.completed[n],record=score>progress.best[n];
 progress.completed[n]=true;progress.best[n]=Math.max(score,progress.best[n]);progress.stars[n]=Math.max(stars,progress.stars[n]||0);progress.unlocked=Math.min(2,Math.max(progress.unlocked,n+1));save();
 sfx.win();burst(600,300,C.gold,60,420);burst(600,300,C.magenta,30,320);game.over=true;
 const all=progress.completed.every(Boolean)&&!progress.ending;
 setTimeout(()=>{showModal({kind:'win',eyebrow:'★ FASE '+(n+1)+' CONCLUÍDA ★',art:['⚓','△','✦'][n],title:['Navio conquistado!','Transmutação completa!','Vila protegida!'][n],
  description:'<span class="stars">'+'★'.repeat(stars)+'☆'.repeat(3-stars)+'</span>Pontuação: <b>'+score+'</b> · Recorde: <b>'+progress.best[n]+'</b>'+(record?'<br><span class="record">NOVO RECORDE!</span>':'')+(first&&n<2?'<br>Uma nova ilha apareceu no mapa!':''),
  button:all?'VER O FINAL ♥':n<2&&first?'PRÓXIMA ILHA':'VOLTAR AO MAPA',action:()=>{backMap();if(all)ending();else if(n<2&&first){selected=n+1;selectIsland(n+1)}},secondary:{label:'JOGAR DE NOVO',action:()=>start(n)}})},1100)}
function ending(){progress.ending=true;save();sfx.heart();
 showModal({kind:'end',eyebrow:'♥ FIM DE JOGO? NUNCA ♥',art:'♥',title:'Zeramos juntos!',description:'Três universos, três aventuras e uma certeza: em qualquer mundo, eu escolheria você.<br><b>O último segredo está no site.</b>',button:'ABRIR O FINAL ♥',action:()=>{location.href='../index.html#final'},secondary:{label:'FICAR NO ARQUIPÉLAGO',action:()=>{}}})}
function failure(){const score=game?.score||0,i=selected;game.over=true;sfx.lose();
 setTimeout(()=>showModal({kind:'lose',eyebrow:'— GAME OVER —',art:'♡',title:'Continue?',description:'Você fez <b>'+score+' pontos</b>. Toda grande aventura tem uns tropeços: respira e tenta de novo!',button:'CONTINUAR',action:()=>start(i),secondary:{label:'VOLTAR AO MAPA',action:backMap}}),700)}

/* ---------- mapa do arquipélago ---------- */
const nodes=[{x:230,y:440},{x:600,y:410},{x:970,y:440}];
function palm(x,y,s=1){ctx.save();ctx.translate(x,y);ctx.scale(s,s);line(0,0,4,-56,'#7a4a2b',10);line(2,-30,4,-56,'#a86a3a',4);for(let i=0;i<6;i++){const a=i*TAU/6;poly([[4,-56],[4+Math.cos(a)*34,-56+Math.sin(a)*20],[4+Math.cos(a)*56,-50+Math.sin(a)*26],[4+Math.cos(a)*26,-54+Math.sin(a)*4]],i%2?'#2f7d3e':C.leaf)}r(-2,-62,12,10,'#7a4a2b');ctx.restore()}
function pine(x,y,s=1,col='#3a9447',tip='#5fd36a'){ctx.save();ctx.translate(x,y);ctx.scale(s,s);r(-5,-30,10,34,'#6e3a1a');poly([[-34,-14],[0,-90],[34,-14]],'#2a6b38');poly([[-28,-40],[0,-110],[28,-40]],col);poly([[-20,-66],[0,-124],[20,-66]],tip);ctx.restore()}
function house(x,y,s=1,roof='#c2407a'){ctx.save();ctx.translate(x,y);ctx.scale(s,s);r(-26,-34,52,48,'#e8c99a');r(-26,-34,52,6,'#fff1d6');r(-18,-20,12,12,'#7fd3ff');r(8,-20,12,12,C.gold);poly([[-38,-32],[0,-68],[38,-32]],roof);r(-5,-2,12,16,'#6e3a1a');ctx.restore()}
function ship(x,y,s=1,flag=C.ink){ctx.save();ctx.translate(x,y);ctx.scale(s,s);poly([[-64,6],[60,6],[46,30],[-44,30]],'#6e3a1a');r(-50,6,100,8,'#a0582a');r(-4,-92,8,100,'#6e3a1a');poly([[6,-88],[8,0],[54,-6]],C.paper);poly([[-10,-80],[-10,-4],[-44,-10]],'#ffd6e7');const w=Math.sin(now*6)*4;poly([[0,-92],[30,-86+w],[0,-78]],flag);ctx.restore()}
function island(i,x,y,unlocked,active){const bob=Math.round(Math.sin(now*1.2+i)*3/2)*2;ctx.save();ctx.translate(x,y+bob);
 ellipse(0,58,170,40,'#ffffff22');ellipse(0,48,160,52,C.goldDk);ellipse(0,32,166,56,'#ffd27a');
 const grass=['#4cb35a','#9b3b52','#3a9447'][i],top=['#5fd36a','#c2405a','#5fd36a'][i];ellipse(0,22,150,48,grass);ellipse(0,12,140,42,top);
 speckle(-110,-20,220,50,26,i===1?['#ff8a4c88','#5a1c1c66']:['#2f7d3e88','#c6f59a88']);
 if(i===0){palm(-104,4,.8);palm(116,22,.5);ship(0,-20,.72);}
 if(i===1){house(-58,8,.8,'#5a1c1c');house(64,18,.55,'#5a1c1c');ring(0,-6,44,C.orange,4,[8,6],now*.6);ring(0,-6,30,C.gold,4,[4,6],-now);glow(0,-6,60,'#ff8a4c55')}
 if(i===2){pine(-116,4,.55,'#db7b96','#ffb1c9');pine(112,8,.5,'#db7b96','#ffb1c9');for(let j=-1;j<=1;j++)house(j*48,4,j===0?.8:.55,'#c2407a');for(let k=0;k<10;k++)r(Math.round((rng(k,1)-.5)*260),Math.round((rng(k,2)-.5)*40-6),4,4,C.pink)}
 if(!unlocked){ctx.globalAlpha=.55;ellipse(0,22,172,64,C.night);ctx.globalAlpha=1}
 ctx.restore();
 // placa com o nome
 const ly=y+112;panel(x-122,ly,244,62,unlocked?C.paper:'#bdb0c8');
 text(worlds[i].title,x,ly+20,25,unlocked?C.plum:'#5c4a66','center','vt',false);
 text(!unlocked?'BLOQUEADA':progress.completed[i]?'★'.repeat(progress.stars[i]||1)+'☆'.repeat(3-(progress.stars[i]||1)):'NOVA!',x,ly+44,10,!unlocked?'#5c4a66':progress.completed[i]?C.goldDk:C.magenta,'center','px',false);
 // emblema numerado acima
 const by=y-118+Math.round(Math.sin(now*2+i)*2)*2;panel(x-22,by-22,44,44,unlocked?C.gold:'#5c4a66',unlocked?'#fff3b0':'#7d6a88',unlocked?C.goldDk:'#3d2f4a');
 if(unlocked)text(progress.completed[i]?'✓':String(i+1),x+2,by+2,16,C.ink,'center','px',false);else{r(x-8,by-4,16,14,C.ink);ring(x,by-6,6,C.ink,4)}
 if(active&&Math.floor(now*3)%2===0)poly([[x-14,by-46],[x+14,by-46],[x,by-30]],C.gold)}
function drawMap(){
 bands(0,380,['#1b1442','#22174a','#2a1950','#3a1f5c','#5e2768','#8a2f72','#b5437a','#e0607a','#f47f74','#ff9e6b']);
 for(let i=0;i<60;i++){const x=rng(i,3)*CW,y=rng(i,4)*230;if((Math.floor(now*2+i))%5)r(Math.floor(x/4)*4,Math.floor(y/4)*4,4,4,i%7?'#fff':'#ffd1ea')}
 // sol listrado como o do site
 ctx.save();ctx.beginPath();ctx.arc(600,350,120,0,TAU);ctx.clip();for(let y=230;y<350;y+=18){r(470,y,260,14,'#ffe58a');r(470,y+14,260,4,'#ffb35c')}ctx.restore();glow(600,330,260,'#ffb35c33');
 for(let i=0;i<4;i++){const x=((i*380+now*(10+i*3))%1600)-200;pixelCloud(x,70+i*48+(i%2)*20,.9-i*.1,i%2?'#ffd6e7':'#ffb1c9')}
 bands(350,370,['#5e2768','#4a2466','#3a2270','#2e2a78','#26307e','#1f2c6e','#1b2460','#1b1e52']);
 for(let i=0;i<9;i++){const w=(220-i*20)+Math.sin(now*3+i)*16;r(600-w/2,356+i*14,w,4,i%2?'#ffb35c':'#ffe58a')}
 for(let j=0;j<40;j++){const x=((j*151+now*(14+j%3*6))%1400)-100,y=380+(j*53)%330;r(Math.floor(x/4)*4,Math.floor(y/4)*4,16+(j%3)*12,4,'#ffffff33')}
 ship(((now*18)%1500)-150,370,.32,C.magenta);ship(1300-((now*12+600)%1500),384,.26);
 for(let k=0;k<2;k++){const a=nodes[k],b=nodes[k+1],lit=progress.completed[k];for(let j=0;j<12;j++){const q=(j+.5)/12,x=lerp(a.x+150,b.x-150,q),y=lerp(a.y+40,b.y+40,q)-30*Math.sin(q*Math.PI);r(Math.round(x/4)*4,Math.round(y/4)*4,8,8,lit?C.gold:'#ffffff55')}}
 nodes.forEach((n,i)=>island(i,n.x,n.y,i<=progress.unlocked,i===selected));
 text('O ARQUIPÉLAGO',600,118,26,C.gold);text('DAS AVENTURAS',600,158,26,C.gold);
 text('três ilhas · três histórias · um grande final',600,196,26,C.pink,'center','vt')}
function selectIsland(i){if(i>progress.unlocked){sfx.error();toast('🔒 Termine a ilha anterior para liberar esta!');return}selected=i;sfx.select();const w=worlds[i];
 showModal({kind:'island',eyebrow:'FASE '+(i+1)+' DE 3 · '+w.subtitle,art:w.icon,title:w.title,description:w.description+'<br><span class="keys">'+w.controls+'</span>'+(progress.best[i]?'<br>Recorde: <b>'+progress.best[i]+'</b>':''),button:'JOGAR ▶',action:()=>start(i),secondary:{label:'VOLTAR',action:()=>{}}})}

/* ---------- peças compartilhadas pelas fases ---------- */
function drawActor(x,y,type,f=0,s=1,sy=1){const im=images['hero_'+type];ctx.save();ctx.translate(Math.round(x),Math.round(y));ellipse(0,0,26*s,7,'#22132e66');ctx.scale(s,s*sy);
 if(ready(im))ctx.drawImage(im,(Math.floor(f)%4)*96,0,96,144,-32,-96,64,96);else{r(-16,-80,32,80,C.peach)}ctx.restore()}
function enemySprite(x,y,type,f=0,s=1,hit=0){const im=images['enemy_'+type];ctx.save();ctx.translate(Math.round(x),Math.round(y));ellipse(0,0,24*s,7,'#22132e66');ctx.scale(s,s);
 if(hit>0)ctx.filter='brightness(3)';if(ready(im))ctx.drawImage(im,(Math.floor(f)%4)*96,0,96,96,-32,-62,64,64);else r(-20,-40,40,40,C.magenta);ctx.restore()}
function background(kind){const im=images['bg_'+kind];if(ready(im))ctx.drawImage(im,0,0,CW,CH);else bands(0,CH,['#7fd3ff','#4a9fd8','#2f7fc1'])}
function countdown(){if(!game||game.ready<=0||game.over)return;ctx.globalAlpha=.35;r(0,0,CW,CH,C.ink);ctx.globalAlpha=1;
 const go=game.ready<.55;text(go?'VAI!':'PRONTO?',600,330,go?56:40,go?C.gold:C.paper);if(!go)text(worlds[selected].controls,600,400,26,C.pink,'center','vt')}

/* ---------- fase 1: plataforma pirata ---------- */
const LEVEL_W=3160,GOAL_X=2960,PIRATES_NEEDED=5;
function startPirate(){
 const platforms=[[-40,600,620,200],[680,600,520,200],[1290,600,430,200],[1810,600,560,200],[2460,600,740,200],
  [520,470,150,24],[1180,450,150,24],[1690,440,140,24],[2050,470,160,24],[2330,430,150,24],[2700,470,160,24]].map(([x,y,w,h])=>({x,y,w,h}));
 const enemies=[420,860,1060,1450,1620,2000,2250,2600,2840].map((x,i)=>{const seg=platforms.find(p=>p.h>100&&x>p.x&&x<p.x+p.w);return{x,y:600,min:Math.max(seg.x+30,x-100),max:Math.min(seg.x+seg.w-30,x+100),dir:i%2?1:-1,hp:2,hit:0,kb:0,dead:false}});
 const coins=[[250,540],[330,540],[595,410],[760,540],[1255,390],[1380,540],[1460,540],[1760,380],[2130,410],[2405,370],[2560,540],[2780,410]].map(([x,y])=>({x,y,taken:false}));
 game={kind:'pirate',x:100,y:600,vx:0,vy:0,ground:true,wasGround:true,dir:1,cam:0,coyote:0,buffer:0,land:0,safeX:100,platforms,enemies,coins,
  hearts:[{x:2405,y:300,taken:false}],score:0,kills:0,hp:5,max:5,attack:0,inv:0,frame:0,cooldown:0};
 $('#controlhint').innerHTML='<b>←/→</b> andar · <b>ESPAÇO</b> pular · <b>J</b> atacar<br>Derrote '+PIRATES_NEEDED+' piratas e chegue ao navio';
 hud('Piratas 0/'+PIRATES_NEEDED,0,5,5)}
function hurt(s,from){s.hp--;s.inv=1.3;s.vy=-420;s.x+=Math.sign(s.x-from||1)*40;burst(s.x,s.y-50,'#ff6b7a',14);sfx.hurt();kick(10,'#ff2244');if(s.hp<=0)failure()}
function updatePirate(dt){const s=game,dx=Number(keys.right)-Number(keys.left);
 s.vx=lerp(s.vx,dx*300,Math.min(1,dt*14));if(dx)s.dir=dx;s.frame+=Math.abs(s.vx)*dt*.03;
 s.coyote=s.ground?.1:s.coyote-dt;s.buffer=pressed.jump?.12:s.buffer-dt;pressed.jump=false;
 if(s.buffer>0&&s.coyote>0){s.vy=-760;s.buffer=s.coyote=0;s.ground=false;sfx.jump();burst(s.x,s.y,'#e8c99a',6,90)}
 s.vy=Math.min(s.vy+(s.vy<0&&!keys.jump?4200:1900)*dt,1100);// soltar o botão encurta o pulo
 const prevY=s.y;s.x=clamp(s.x+s.vx*dt,20,LEVEL_W-20);s.y+=s.vy*dt;s.wasGround=s.ground;s.ground=false;
 if(s.vy>=0)for(const p of s.platforms)if(s.x+14>p.x&&s.x-14<p.x+p.w&&prevY<=p.y+2&&s.y>=p.y){s.y=p.y;s.vy=0;s.ground=true;if(p.h>100)s.safeX=clamp(s.x,p.x+40,p.x+p.w-40)}
 if(s.ground&&!s.wasGround){s.land=.12;burst(s.x,s.y,'#e8c99a',5,70)}s.land=Math.max(0,s.land-dt);
 if(s.y>820){s.x=s.safeX;s.y=520;s.vy=0;toast('Splash! Cuidado com o mar 🌊');hurt(s,s.x);if(game.over)return}
 s.cooldown=Math.max(0,s.cooldown-dt);s.attack=Math.max(0,s.attack-dt);s.inv=Math.max(0,s.inv-dt);
 const damage=(e,points)=>{e.hp--;e.hit=.14;e.kb=Math.sign(e.x-s.x||s.dir)*380;freeze=.05;kick(5);
  if(e.hp<=0){e.dead=true;s.kills++;s.score+=120;burst(e.x,e.y-30,C.gold,22);burst(e.x,e.y-30,'#fff',8);sfx.kill();popup(e.x,e.y-80,'+120');if(s.kills===PIRATES_NEEDED)toast('⚓ Tripulação derrotada! Corra para o navio!')}
  else{s.score+=points;sfx.hit();popup(e.x,e.y-80,'+'+points,C.paper)}};
 if(pressed.attack&&s.cooldown<=0){s.attack=.2;s.cooldown=.3;sfx.swing();
  for(const e of s.enemies){const ahead=(e.x-s.x)*s.dir;if(!e.dead&&ahead>-24&&ahead<104&&Math.abs(e.y-s.y)<80)damage(e,15)}}
 pressed.attack=false;
 for(const e of s.enemies){if(e.dead)continue;e.hit=Math.max(0,e.hit-dt);
  if(Math.abs(e.kb)>10){e.x+=e.kb*dt;e.kb*=1-Math.min(1,dt*9)}
  else{const close=Math.abs(s.x-e.x)<240&&Math.abs(s.y-e.y)<60;// pirata atento corre até você
   e.dir=close?Math.sign(s.x-e.x)||1:e.dir;e.x+=e.dir*(close?95:55)*dt;if(!close&&(e.x<e.min||e.x>e.max))e.dir*=-1}
  e.x=clamp(e.x,e.min,e.max);
  if(Math.abs(e.x-s.x)<36&&s.y<=e.y+4&&s.y>e.y-70){
   if(s.vy>150&&s.y<e.y-30){s.vy=-560;damage(e,25);burst(s.x,s.y,'#fff',6)}// pisão
   else if(s.inv<=0){hurt(s,e.x);if(game.over)return}}}
 for(const c of s.coins)if(!c.taken&&Math.hypot(c.x-s.x,c.y-(s.y-48))<46){c.taken=true;s.score+=40;burst(c.x,c.y,C.gold,10,140);sfx.coin();popup(c.x,c.y-20,'+40')}
 for(const h of s.hearts)if(!h.taken&&Math.hypot(h.x-s.x,h.y-(s.y-48))<46){h.taken=true;s.hp=Math.min(s.max,s.hp+1);sfx.heart();popup(h.x,h.y-20,'+♥',C.magenta);burst(h.x,h.y,C.magenta,14)}
 s.cam=lerp(s.cam,clamp(s.x-460,0,LEVEL_W-CW),Math.min(1,dt*6));
 hud('Piratas '+Math.min(s.kills,PIRATES_NEEDED)+'/'+PIRATES_NEEDED,s.score,s.hp,s.max);
 if(s.x>GOAL_X){if(s.kills>=PIRATES_NEEDED){s.x=GOAL_X;complete(s.score+300+s.hp*100,s.hp>=4?3:s.hp>=2?2:1)}else if(!s.warned){s.warned=true;sfx.error();toast('Derrote '+(PIRATES_NEEDED-s.kills)+' pirata(s) antes de embarcar!')}}else if(s.x<GOAL_X-80)s.warned=false}
function drawPlatform(p,cam){const x=Math.round(p.x-cam);if(x+p.w<-60||x>CW+60)return;const im=images.tiles_pirate;
 r(x-4,p.y-4,p.w+8,p.h+8,C.ink);
 if(ready(im)){ctx.save();ctx.beginPath();ctx.rect(x,p.y,p.w,p.h);ctx.clip();for(let xx=0;xx<p.w;xx+=64)for(let yy=0;yy<p.h;yy+=64)ctx.drawImage(im,(yy?1+(xx/64)%2:0)*96,0,96,96,x+xx,p.y+yy,64,64);ctx.restore()}
 else r(x,p.y,p.w,p.h,'#a0582a');r(x,p.y,p.w,4,'#5fd36a')}
function drawPirate(dt){const s=game,cam=s.cam;background('pirate');
 for(let i=0;i<12;i++){const x=((i*300-cam*.45)%1800+1800)%1800-200;palm(x,604,.5+(i%3)*.12)}
 // mar animado nos buracos entre as docas
 r(0,610,CW,110,'#2f7fc1');for(let i=0;i<30;i++){const x=((i*90-cam*.9+now*30)%1300+1300)%1300-60;r(Math.round(x/4)*4,624+(i%4)*22,32,4,'#7fd3ff')}
 for(const p of s.platforms)drawPlatform(p,cam);
 // navio de chegada
 const gx=GOAL_X+110-cam;glow(gx,470,150,'#ffd23f44');ship(gx,560,1.3,C.magenta);panel(GOAL_X-60-cam,500,96,40,C.gold,'#fff3b0',C.goldDk);text('NAVIO',GOAL_X-12-cam,521,10,C.ink,'center','px',false);
 for(const c of s.coins){if(c.taken)continue;const x=c.x-cam,y=c.y+Math.round(Math.sin(now*4+c.x)*3)*2,w=Math.max(4,Math.abs(Math.cos(now*4+c.x))*14);ellipse(x,y,w+3,17,C.goldDk);ellipse(x,y,w,14,C.gold);if(w>8)r(x-2,y-8,4,16,'#fff3b0')}
 for(const h of s.hearts)if(!h.taken)pixelHeart(h.x-cam,h.y+Math.round(Math.sin(now*3)*3)*2,5,C.magenta);
 for(const e of s.enemies){if(e.dead)continue;enemySprite(e.x-cam,e.y,'pirate',now*6,1,e.hit);for(let j=0;j<e.hp;j++)pixelHeart(e.x-cam-8+j*16,e.y-74,2,'#ff6b7a')}
 if(s.inv<=0||Math.floor(now*12)%2===0)drawActor(s.x-cam,s.y,'pirate',s.ground?(Math.abs(s.vx)>20?s.frame:0):1,1,s.land>0?.88:1);
 if(s.attack>0){const a=s.x-cam+s.dir*30,y=s.y-46,t=1-s.attack/.2;ctx.save();ctx.translate(a,y);ctx.scale(s.dir,1);ctx.strokeStyle=C.gold;ctx.lineWidth=12;ctx.beginPath();ctx.arc(0,0,48,-1.3+t*.4,1.1+t*.4);ctx.stroke();ctx.strokeStyle='#fff';ctx.lineWidth=6;ctx.beginPath();ctx.arc(0,0,48,-1.1+t*.4,.9+t*.4);ctx.stroke();ctx.restore()}
 drawParticles(cam);drawPopups(cam,dt);
 // barra de progresso até o navio
 r(400,690,400,8,C.ink);r(400,690,400*clamp(s.x/GOAL_X,0,1),8,C.gold);pixelHeart(400+400*clamp(s.x/GOAL_X,0,1),686,2,C.magenta)}

/* ---------- fase 2: ritual de memória ---------- */
const SPOTS=[[344,300],[856,300],[344,540],[856,540]],GLYPH_COL=[C.orange,C.sky,C.gold,C.magenta],GLYPH_HZ=[392,494,587,784];
function glyph(i,x,y,sz,col){const L=(a,b,c,d)=>line(x+a*sz,y+b*sz,x+c*sz,y+d*sz,col,sz*.22);
 if(i===0){L(0,-.8,-.75,.55);L(-.75,.55,.75,.55);L(.75,.55,0,-.8)}// fogo
 if(i===1){L(0,.8,-.75,-.55);L(-.75,-.55,.75,-.55);L(.75,-.55,0,.8)}// água
 if(i===2){ring(x,y,sz*.7,col,sz*.22);r(x-sz*.12,y-sz*.12,sz*.24,sz*.24,col)}// sol
 if(i===3)pixelHeart(x,y+sz*.1,sz*.24,col)}// amor
function startAlchemy(){game={kind:'alchemy',round:0,sequence:[],input:0,score:0,phase:'ready',timer:0,display:-1,tries:3,lit:[0,0,0,0],shown:-1};
 $('#controlhint').innerHTML='Veja, escute e repita<br><b>Clique</b> ou use <b>1 2 3 4</b>';
 hud('Ritual 0/5',0,3,3)}
function nextRound(){const s=game;s.round++;s.input=0;s.sequence.push(Math.floor(Math.random()*4));s.phase='watch';s.timer=-.4;s.display=-1;s.shown=-1}
function choice(i){const s=game;if(mode!=='alchemy'||!s||s.phase!=='input'||modalOpen())return;s.lit[i]=.3;beep(GLYPH_HZ[i],.25,'square',.04);burst(SPOTS[i][0],SPOTS[i][1],GLYPH_COL[i],10);
 if(s.sequence[s.input]!==i){s.tries--;sfx.error();kick(10,'#ff2244');s.phase='penalty';s.timer=0;s.display=-1;
  if(s.tries<=0){hud('Ritual '+s.round+'/5',s.score,0,3);failure();return}toast('Ops! Símbolo errado. Veja de novo...');return}
 s.score+=65;s.input++;popup(SPOTS[i][0],SPOTS[i][1]-110,'+65');
 if(s.input>=s.sequence.length){s.phase='winround';s.timer=0;s.score+=150;burst(600,420,C.gold,30,300);sfx.coin();popup(600,330,'+150');if(s.round===5)complete(s.score+400+s.tries*100,s.tries)}}
function updateAlchemy(dt){const s=game;s.timer+=dt;s.lit=s.lit.map(v=>Math.max(0,v-dt));
 if(s.phase==='ready')nextRound();
 if(s.phase==='watch'){const gap=Math.max(.42,1.05-s.round*.12),k=Math.floor(s.timer/gap);
  if(s.timer<0)s.display=-1;else if(k>=s.sequence.length){s.phase='input';s.display=-1;s.timer=0}
  else{s.display=(s.timer%gap<gap*.65)?s.sequence[k]:-1;if(s.display>=0&&s.shown!==k){s.shown=k;beep(GLYPH_HZ[s.display],gap*.6,'square',.035)}}}
 if(s.phase==='winround'&&s.timer>1.1&&s.round<5)nextRound();
 if(s.phase==='penalty'&&s.timer>1.1){s.phase='watch';s.timer=-.3;s.input=0;s.shown=-1}
 hud('Ritual '+Math.max(1,s.round)+'/5',s.score,s.tries,3)}
function drawAlchemy(dt){const s=game;background('alchemy');ctx.globalAlpha=.6;r(0,0,CW,CH,C.plum);ctx.globalAlpha=1;
 bands(470,250,['#5a1c1c','#4a1820','#3a141f','#2a0e14']);speckle(0,470,CW,250,140,['#ff8a4c33','#00000033']);
 glow(600,420,380,'#ff8a4c40');
 ring(600,420,262,C.orange,6,[18,10],now*.15);ring(600,420,236,C.gold,4,[6,10],-now*.25);ring(600,420,150,'#ff8a4c88',4,[10,8],now*.3);
 for(let k=0;k<6;k++){const a=k*TAU/6+now*.15;line(600+Math.cos(a)*150,420+Math.sin(a)*150,600+Math.cos(a+TAU/3)*150,420+Math.sin(a+TAU/3)*150,'#ff8a4c55',4)}
 SPOTS.forEach(([x,y],i)=>{const on=s.display===i||s.lit[i]>0,col=GLYPH_COL[i];if(on){glow(x,y,150,col+'aa')}
  ellipse(x,y+10,90,90,C.ink);ellipse(x,y,90,90,on?'#fff3b0':'#e8c99a');ellipse(x,y,78,78,C.ink);ellipse(x,y,70,70,on?col:'#3a1f5c');
  glyph(i,x,y+(on?-4:0),42,on?C.paper:col);text(String(i+1),x,y+108,14,on?C.gold:C.paper);if(on)star(x+66,y-64,10,C.paper,now*3)});
 panel(486,372,228,96,'#22132e',C.plum,'#120a26');
 const msg={ready:'PREPARE-SE',watch:'OBSERVE',input:'SUA VEZ!',penalty:'ERROU...',winround:'PERFEITO!'}[s.phase];
 text(msg,600,402,16,s.phase==='input'?C.gold:s.phase==='penalty'?'#ff6b7a':C.paper);
 text('ritual '+Math.max(1,s.round)+'/5 · '+s.input+'/'+s.sequence.length,600,440,24,C.pink,'center','vt');
 drawParticles();drawPopups(0,dt)}
function alchemyClick(x,y){for(let i=0;i<4;i++)if(Math.hypot(x-SPOTS[i][0],y-SPOTS[i][1])<100){choice(i);return}}

/* ---------- fase 3: arena ninja ---------- */
const ARENA={x0:120,x1:1080,y0:250,y1:650},NINJA_GOAL=12;
function startNinja(){game={kind:'ninja',x:600,y:470,hp:5,max:5,score:0,kills:0,inv:0,attack:0,dash:0,attackCooldown:0,dashCooldown:0,dir:1,spawn:.6,spawned:0,frame:0,enemies:[],shurikens:[],trail:[],combo:0,comboT:0};
 $('#controlhint').innerHTML='<b>WASD/setas</b> mover · <b>J</b> atacar · <b>ESPAÇO</b> esquiva<br>Ninjas cinza lançam shurikens: esquive ou corte!';
 hud('Ninjas 0/'+NINJA_GOAL,0,5,5)}
function updateNinja(dt){const s=game;s.spawn-=dt;s.inv=Math.max(0,s.inv-dt);s.attack=Math.max(0,s.attack-dt);s.attackCooldown=Math.max(0,s.attackCooldown-dt);s.dash=Math.max(0,s.dash-dt);s.dashCooldown=Math.max(0,s.dashCooldown-dt);s.comboT-=dt;if(s.comboT<=0)s.combo=0;
 let dx=Number(keys.right)-Number(keys.left),dy=Number(keys.down)-Number(keys.up);const l=Math.hypot(dx,dy)||1;dx/=l;dy/=l;if(dx)s.dir=dx>0?1:-1;
 if(pressed.jump&&s.dashCooldown===0){s.dash=.2;s.dashCooldown=.9;s.inv=Math.max(s.inv,.3);sfx.dash();if(!dx&&!dy)dx=s.dir;s.dashDir=[dx,dy]}pressed.jump=false;
 if(s.dash>0){[dx,dy]=s.dashDir;s.trail.push({x:s.x,y:s.y,t:.25})}
 const sp=s.dash>0?760:270;s.x=clamp(s.x+dx*sp*dt,ARENA.x0,ARENA.x1);s.y=clamp(s.y+dy*sp*dt,ARENA.y0,ARENA.y1);s.frame+=(Math.abs(dx)+Math.abs(dy))*dt*8;
 s.trail.forEach(t=>t.t-=dt);s.trail=s.trail.filter(t=>t.t>0);
 const alive=s.enemies.length,cap=3+Math.floor(s.kills/4);
 if(s.spawn<=0&&alive<cap&&s.kills+alive<NINJA_GOAL+3){const a=Math.random()*TAU,n=s.spawned++;
  s.enemies.push({x:clamp(s.x+Math.cos(a)*330,ARENA.x0,ARENA.x1),y:clamp(s.y+Math.sin(a)*260,ARENA.y0,ARENA.y1),kind:n>1&&n%3===2?'thrower':'chaser',hp:n%4===3?2:1,speed:80+Math.random()*30+s.kills*3,hit:0,kbx:0,kby:0,warn:.8,cool:1.2});
  s.spawn=Math.max(.6,1.3-s.kills*.05)}
 if(pressed.attack&&s.attackCooldown<=0){s.attack=.18;s.attackCooldown=.26;sfx.swing();
  for(const e of s.enemies){if(e.warn>0)continue;const d=Math.hypot(e.x-s.x,e.y-s.y);if(d<100){e.hp--;e.hit=.14;const a=Math.atan2(e.y-s.y,e.x-s.x);e.kbx=Math.cos(a)*420;e.kby=Math.sin(a)*420;freeze=.04;kick(4);
   if(e.hp<=0){e.dead=true;s.kills++;s.combo++;s.comboT=2.2;const pts=100*Math.min(s.combo,5);s.score+=pts;burst(e.x,e.y-30,'#ffb1c9',20);burst(e.x,e.y-30,'#fff',8);sfx.kill();popup(e.x,e.y-80,s.combo>1?'x'+s.combo+' +'+pts:'+'+pts)}else sfx.hit()}}
  for(const k of s.shurikens)if(Math.hypot(k.x-s.x,k.y-(s.y-40))<100){k.dead=true;s.score+=10;popup(k.x,k.y-20,'DEFESA',C.sky);burst(k.x,k.y,'#c9c2d6',6)}}
 pressed.attack=false;
 const hit=(from)=>{s.hp--;s.inv=1.4;s.combo=0;burst(s.x,s.y-40,'#ff6b7a',14);sfx.hurt();kick(10,'#ff2244');s.x=clamp(s.x+Math.sign(s.x-from.x||1)*40,ARENA.x0,ARENA.x1);if(s.hp<=0)failure()};
 for(const e of s.enemies){if(e.warn>0){e.warn-=dt;continue}e.hit=Math.max(0,e.hit-dt);
  if(Math.abs(e.kbx)+Math.abs(e.kby)>20){e.x+=e.kbx*dt;e.y+=e.kby*dt;const f=1-Math.min(1,dt*9);e.kbx*=f;e.kby*=f}
  else{const a=Math.atan2(s.y-e.y,s.x-e.x),d=Math.hypot(s.x-e.x,s.y-e.y);
   if(e.kind==='thrower'&&d<300){e.x+=Math.cos(a+Math.PI/2)*40*dt;e.y+=Math.sin(a+Math.PI/2)*40*dt;e.cool-=dt;
    if(e.cool<=0){e.cool=2;s.shurikens.push({x:e.x,y:e.y-40,vx:Math.cos(a)*330,vy:Math.sin(a)*330});beep(900,.08,'square',.02,-400)}}
   else{e.x+=Math.cos(a)*e.speed*dt;e.y+=Math.sin(a)*e.speed*dt}}
  e.x=clamp(e.x,ARENA.x0,ARENA.x1);e.y=clamp(e.y,ARENA.y0,ARENA.y1);
  if(!game.over&&s.inv<=0&&Math.hypot(e.x-s.x,e.y-s.y)<40)hit(e)}
 for(const k of s.shurikens){k.x+=k.vx*dt;k.y+=k.vy*dt;if(k.x<60||k.x>1140||k.y<180||k.y>700)k.dead=true;
  else if(!game.over&&s.inv<=0&&Math.hypot(k.x-s.x,k.y-(s.y-40))<28){k.dead=true;hit(k)}}
 s.enemies=s.enemies.filter(e=>!e.dead);s.shurikens=s.shurikens.filter(k=>!k.dead);
 hud('Ninjas '+s.kills+'/'+NINJA_GOAL,s.score,s.hp,s.max);
 if(!game.over&&s.kills>=NINJA_GOAL)complete(s.score+450+s.hp*100,s.hp>=4?3:s.hp>=2?2:1)}
function drawNinja(dt){const s=game;background('ninja');ctx.globalAlpha=.25;r(0,0,CW,CH,'#ff9e6b');ctx.globalAlpha=1;
 r(ARENA.x0-60,ARENA.y0-70,ARENA.x1-ARENA.x0+120,ARENA.y1-ARENA.y0+120,C.ink);
 r(ARENA.x0-56,ARENA.y0-66,ARENA.x1-ARENA.x0+112,ARENA.y1-ARENA.y0+112,'#2a6b38');
 r(ARENA.x0-44,ARENA.y0-54,ARENA.x1-ARENA.x0+88,ARENA.y1-ARENA.y0+88,C.leaf);
 // grama xadrez de 16-bit
 for(let x=ARENA.x0-44;x<ARENA.x1+44;x+=48)for(let y=ARENA.y0-54;y<ARENA.y1+34;y+=48)if(((x+y)/48)%2===0)r(x,y,48,Math.min(48,ARENA.y1+34-y),'#5fbf62');
 speckle(ARENA.x0-40,ARENA.y0-50,ARENA.x1-ARENA.x0+80,ARENA.y1-ARENA.y0+80,90,['#3a9447','#c6f59a','#ffb1c9']);
 ring(600,450,170,'#fff1d655',8);ring(600,450,120,'#fff1d633',4,[10,10],now*.2);
 for(let i=0;i<4;i++){pine(160+i*290,ARENA.y0-40,.6,'#db7b96','#ffb1c9')}
 for(let i=0;i<18;i++){const x=((i*97+now*40)%1300)-50,y=((i*61+now*70)%700);ctx.save();ctx.translate(x,y);ctx.rotate(now*2+i);r(-6,-3,12,6,i%2?'#ffb1c9':C.pink);ctx.restore()}
 for(const e of s.enemies)if(e.warn>0){const k=e.warn/.8;ring(e.x,e.y-10,30+k*30,'#ff6b7a',4,[8,6],now*4);if(Math.floor(now*8)%2)text('!',e.x,e.y-70,20,'#ff6b7a')}
 const actors=s.enemies.filter(e=>e.warn<=0).map(e=>({y:e.y,draw:()=>{enemySprite(e.x,e.y,'ninja',now*7,e.hp>1?1.25:1,e.hit);if(e.kind==='thrower'){r(e.x-14,e.y-70,28,6,'#c9c2d6')}}}));
 actors.push({y:s.y,draw:()=>{for(const t of s.trail){ctx.globalAlpha=t.t*2;drawActor(t.x,t.y,'ninja',s.frame,1);ctx.globalAlpha=1}
  if(s.inv<=0||s.dash>0||Math.floor(now*12)%2===0)drawActor(s.x,s.y,'ninja',s.frame,1)}});
 actors.sort((a,b)=>a.y-b.y).forEach(a=>a.draw());
 for(const k of s.shurikens){ctx.save();ctx.translate(k.x,k.y);ctx.rotate(now*20);star(0,0,13,'#c9c2d6');r(-3,-3,6,6,C.ink);ctx.restore()}
 if(s.attack>0){const t=1-s.attack/.18;ctx.save();ctx.translate(s.x,s.y-40);ctx.rotate(t*TAU*.8*s.dir);ctx.strokeStyle='#fff';ctx.lineWidth=10;ctx.beginPath();ctx.arc(0,0,72,0,2.2);ctx.stroke();ctx.strokeStyle=C.gold;ctx.lineWidth=5;ctx.beginPath();ctx.arc(0,0,86,.3,1.9);ctx.stroke();ctx.restore()}
 if(s.dashCooldown>0){r(s.x-20,s.y+12,40,6,C.ink);r(s.x-20,s.y+12,40*(1-s.dashCooldown/.9),6,C.sky)}
 if(s.combo>1)text('COMBO x'+s.combo,1070,ARENA.y1+48,14,C.gold,'right');
 drawParticles();drawPopups(0,dt)}

/* ---------- entrada ---------- */
function clickCanvas(x,y){if(modalOpen())return;
 if(mode==='map'){nodes.forEach((n,i)=>{if(Math.hypot(x-n.x,(y-n.y)*1.5)<170||(Math.abs(x-n.x)<126&&y>n.y+100&&y<n.y+180)||(Math.abs(x-n.x)<30&&Math.abs(y-(n.y-118))<30))selectIsland(i)})}
 else if(mode==='alchemy')alchemyClick(x,y)}
const toWorld=e=>({x:(e.clientX-ox)/scale,y:(e.clientY-oy)/scale});
view.addEventListener('pointerdown',e=>{audio();if(e.pointerType==='touch'&&!touchUsed){touchUsed=true;ui()}const p=toWorld(e);clickCanvas(p.x,p.y)});
view.addEventListener('pointermove',e=>{if(mode!=='map')return view.style.cursor='';const p=toWorld(e);view.style.cursor=nodes.some(n=>Math.hypot(p.x-n.x,(p.y-n.y)*1.5)<170)?'pointer':''});
function clearControls() {
  heldKeys.clear();
  Object.keys(keys).forEach(key => { keys[key] = false; });
}
const bindings={ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',ArrowUp:'up',KeyW:'up',ArrowDown:'down',KeyS:'down',Space:'jump',KeyZ:'jump',KeyJ:'attack',KeyK:'attack',KeyX:'attack'};
addEventListener('keydown',e=>{
 if (modalOpen()) {
  if ((e.code === 'Escape' || e.code === 'KeyP') && modalKind === 'pause') {
    e.preventDefault();
    hideModal();
  } else if (e.code === 'Tab') {
    const first = $('#modalprimary');
    const secondary = $('#modalsecondary');
    const last = secondary.classList.contains('hidden') ? first : secondary;
    const active = document.activeElement;
    if ((active !== first && active !== last) || active === (e.shiftKey ? first : last)) {
      e.preventDefault();
      (e.shiftKey ? last : first).focus();
    }
  }
  return;
 }
 // Preserve a ativação nativa dos botões e links em foco.
 if((e.code==='Enter'||e.code==='Space')&&e.target.closest('button:not([data-key]), a[href]'))return;
 if(mode==='map'){const k=bindings[e.code];
  if(k==='left'||k==='right'){e.preventDefault();selected=clamp(selected+(k==='left'?-1:1),0,2);sfx.select()}
  if(e.code==='Enter'||k==='jump'||k==='attack'){e.preventDefault();selectIsland(selected)}return}
 if(e.code==='Escape'||e.code==='KeyP'){e.preventDefault();pause();return}
 if(bindings[e.code]){e.preventDefault();const k=bindings[e.code];heldKeys.add(e.code);keys[k]=true;if(!e.repeat&&(k==='jump'||k==='attack'))pressed[k]=true}
 if(mode==='alchemy'&&/^Digit[1-4]$|^Numpad[1-4]$/.test(e.code))choice(Number(e.code.slice(-1))-1)});
addEventListener('keyup', event => {
  if (!heldKeys.delete(event.code)) return;
  const control = bindings[event.code];
  keys[control] = [...heldKeys].some(code => bindings[code] === control);
});
addEventListener('blur',()=>{clearControls();pause()});
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
document.querySelectorAll('[data-key]').forEach(b=>{const key=b.dataset.key,up=()=>{keys[key]=false;b.classList.remove('on')};
 b.addEventListener('pointerdown',e=>{e.preventDefault();audio();keys[key]=true;b.classList.add('on');if(key==='jump'||key==='attack')pressed[key]=true;b.setPointerCapture(e.pointerId)});
 b.addEventListener('pointerup',up);b.addEventListener('pointercancel',up);b.addEventListener('lostpointercapture',up);b.addEventListener('contextmenu',e=>e.preventDefault())});
$('#back').onclick=backMap;$('#pause').onclick=pause;
$('#music').onclick=()=>{musicOn=!musicOn;audio();nextNote=0;saveAudio();toast(musicOn?'♫ Música ligada':'Música desligada')};
$('#audio').onclick=()=>{sfxOn=!sfxOn;saveAudio();sfx.select();toast(sfxOn?'♪ Efeitos ligados':'Efeitos desligados')};
$('#help').onclick=()=>{const p=mode!=='map';showModal({kind:p?'pause':'',eyebrow:'— MANUAL DO JOGADOR —',art:'?',title:'Como jogar',description:worlds.map((w,i)=>'<b>'+(i+1)+'. '+w.title+'</b><br>'+w.controls).join('<br>')+'<br><b>P/ESC</b> pausa · no celular, use os botões na tela.',button:'ENTENDI',action:()=>{}})};
saveAudio();

/* ---------- laço principal ---------- */
function frame(ts){const dt=Math.min(.04,(ts-last)/1000||0);last=ts;now+=dt;
 ctx.setTransform(.5,0,0,.5,0,0);ctx.imageSmoothingEnabled=false;ctx.filter='none';ctx.globalAlpha=1;
 if(!modalOpen()&&game&&!game.over){if(game.ready>0)game.ready-=dt;else if(freeze>0)freeze-=dt;else({pirate:updatePirate,alchemy:updateAlchemy,ninja:updateNinja})[mode](dt)}
 stepParticles(dt);
 if(mode==='map')drawMap();else if(game)({pirate:drawPirate,alchemy:drawAlchemy,ninja:drawNinja})[mode](dt);
 countdown();
 if(flash>0){ctx.globalAlpha=flash*.6;r(0,0,CW,CH,flashColor);ctx.globalAlpha=1;flash-=dt}
 if(wipe>0){for(let k=0;k<12;k++){const h=60*clamp(wipe*1.6-k*.05,0,1);r(0,k*60,CW,h,C.ink)}wipe-=dt*2.2}
 out.setTransform(dpr,0,0,dpr,0,0);out.clearRect(0,0,vw,vh);out.imageSmoothingEnabled=false;
 const sx=shake>0?(Math.random()-.5)*shake*scale:0,sy=shake>0?(Math.random()-.5)*shake*scale:0;shake=Math.max(0,shake-dt*40);
 out.drawImage(buf,ox+sx,oy+sy,CW*scale,CH*scale);drawLabels();
 if(toastUntil<now)$('#toast').classList.remove('show');requestAnimationFrame(frame)}
ui();playSong('map');requestAnimationFrame(frame);
showModal({eyebrow:'♥ UMA JORNADA POR TRÊS UNIVERSOS ♥',art:'♥',title:'Nossos Universos',description:'Um arquipélago mágico com três aventuras: combate pirata, um ritual de alquimia e uma arena ninja. Vença cada ilha para liberar a próxima e destravar o final.<br><b>PLAYER 2, bora jogar?</b>',button:'START ▶',action:()=>toast('Escolha a primeira ilha ✦')});
window.__gameDebug={start,backMap,complete,choice,get:()=>({mode,score:game?.score,kills:game?.kills,phase:game?.phase,hp:game?.hp,tries:game?.tries,sequence:game?.sequence,unlocked:progress.unlocked}),set:o=>Object.assign(game,o)};
})();
