// SPACE FLAPPY — complete game
// Put index.html, style.css, script.js, skull.svg and shark.svg in the same folder.
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const $ = id => document.getElementById(id);
const screens = ["main-menu","shop-screen","pause-screen","result-screen"];
const showScreen = id => screens.forEach(s => $(s).classList.toggle("hidden", s !== id));

const skins = [
  {id:"classic", name:"Cosmic Gold", cost:0, file:null, color:"#ffd84a"},
  {id:"skull", name:"Pixel Skull", cost:12, file:"skull.svg"},
  {id:"shark", name:"Space Shark", cost:20, file:"shark.svg"}
];
let coins = Number(localStorage.getItem("spaceFlappyCoins") || 0);
let unlocked = JSON.parse(localStorage.getItem("spaceFlappyUnlocked") || '["classic"]');
let equipped = localStorage.getItem("spaceFlappyEquipped") || "classic";
let muted = localStorage.getItem("spaceFlappyMuted") === "1";
if (!unlocked.includes("classic")) unlocked.push("classic");
if (!skins.some(s => s.id === equipped) || !unlocked.includes(equipped)) equipped = "classic";
let skinImages = {};
for (const s of skins) if (s.file) { const im = new Image(); im.src = s.file; skinImages[s.id] = im; }

const AudioCtx = window.AudioContext || window.webkitAudioContext;
let audioCtx = null;
let noiseBuffer = null;

function ensureAudio() {
  if (!AudioCtx) return null;
  if (!audioCtx) audioCtx = new AudioCtx();
  if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
  return audioCtx;
}

function getNoiseBuffer(ac) {
  if (noiseBuffer) return noiseBuffer;
  const len = Math.floor(ac.sampleRate * 0.4);
  noiseBuffer = ac.createBuffer(1, len, ac.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  return noiseBuffer;
}

function playTone(ac, { type = "sine", freq, endFreq, delay = 0, dur = 0.12, gain = 0.14, filterType, filterFreq }) {
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (endFreq && endFreq !== freq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + dur);
  amp.gain.setValueAtTime(0.0001, t0);
  amp.gain.linearRampToValueAtTime(gain, t0 + Math.min(0.012, dur * 0.25));
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  let lastNode = osc;
  if (filterFreq) {
    const flt = ac.createBiquadFilter();
    flt.type = filterType || "lowpass";
    flt.frequency.setValueAtTime(filterFreq, t0);
    osc.connect(flt);
    lastNode = flt;
  }
  lastNode.connect(amp);
  amp.connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function playNoise(ac, { delay = 0, dur = 0.08, gain = 0.08, filterType = "bandpass", filterFreq = 1200, q = 1.2 }) {
  const t0 = ac.currentTime + delay;
  const src = ac.createBufferSource();
  src.buffer = getNoiseBuffer(ac);
  const flt = ac.createBiquadFilter();
  flt.type = filterType;
  flt.frequency.setValueAtTime(filterFreq, t0);
  flt.Q.setValueAtTime(q, t0);
  const amp = ac.createGain();
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(flt);
  flt.connect(amp);
  amp.connect(ac.destination);
  src.start(t0);
  src.stop(t0 + dur + 0.02);
}

function playSequence(ac, notes) {
  notes.forEach(n => playTone(ac, n));
}

const skinSoundProfiles = {
  classic: {
    flap(ac) {
      playTone(ac, { type: "sine", freq: 370, endFreq: 690, dur: 0.11, gain: 0.14 });
      playTone(ac, { type: "triangle", freq: 520, endFreq: 880, delay: 0.02, dur: 0.08, gain: 0.06 });
    },
    score(ac) {
      playSequence(ac, [
        { type: "sine", freq: 587, dur: 0.08, gain: 0.13 },
        { type: "triangle", freq: 880, delay: 0.06, dur: 0.15, gain: 0.13 }
      ]);
    },
    crystal(ac) {
      playSequence(ac, [
        { type: "triangle", freq: 659, dur: 0.09, gain: 0.13 },
        { type: "triangle", freq: 880, delay: 0.06, dur: 0.1, gain: 0.13 },
        { type: "sine", freq: 1319, delay: 0.12, dur: 0.22, gain: 0.15 }
      ]);
    },
    crash(ac) {
      playTone(ac, { type: "sawtooth", freq: 440, endFreq: 95, dur: 0.34, gain: 0.12, filterFreq: 1400 });
      playTone(ac, { type: "sine", freq: 130, endFreq: 42, dur: 0.28, gain: 0.18 });
      playNoise(ac, { dur: 0.18, gain: 0.11, filterType: "lowpass", filterFreq: 900 });
    },
    equip(ac) {
      playSequence(ac, [
        { type: "sine", freq: 523, endFreq: 659, dur: 0.09, gain: 0.12 },
        { type: "triangle", freq: 784, delay: 0.07, dur: 0.14, gain: 0.12 }
      ]);
    }
  },
  skull: {
    flap(ac) {
      // 8-bit pixel hop + crisp bony click
      playSequence(ac, [
        { type: "square", freq: 240, dur: 0.045, gain: 0.08, filterFreq: 1800 },
        { type: "square", freq: 460, delay: 0.035, dur: 0.065, gain: 0.08, filterFreq: 2200 }
      ]);
      playNoise(ac, { dur: 0.035, gain: 0.07, filterType: "highpass", filterFreq: 2400 });
    },
    score(ac) {
      playSequence(ac, [
        { type: "square", freq: 523, dur: 0.055, gain: 0.08, filterFreq: 2200 },
        { type: "square", freq: 1046, delay: 0.055, dur: 0.12, gain: 0.08, filterFreq: 2600 }
      ]);
    },
    crystal(ac) {
      playSequence(ac, [
        { type: "square", freq: 440, dur: 0.06, gain: 0.08, filterFreq: 2200 },
        { type: "square", freq: 554, delay: 0.05, dur: 0.06, gain: 0.08, filterFreq: 2400 },
        { type: "square", freq: 659, delay: 0.1, dur: 0.06, gain: 0.08, filterFreq: 2600 },
        { type: "square", freq: 880, delay: 0.15, dur: 0.18, gain: 0.09, filterFreq: 2800 }
      ]);
    },
    crash(ac) {
      // Retro bone-rattle crumble
      playSequence(ac, [
        { type: "square", freq: 380, dur: 0.06, gain: 0.09, filterFreq: 1600 },
        { type: "square", freq: 260, delay: 0.055, dur: 0.06, gain: 0.09, filterFreq: 1400 },
        { type: "square", freq: 170, delay: 0.11, dur: 0.07, gain: 0.09, filterFreq: 1200 },
        { type: "square", freq: 92, delay: 0.17, dur: 0.18, gain: 0.1, filterFreq: 900 }
      ]);
      playNoise(ac, { delay: 0.03, dur: 0.22, gain: 0.1, filterType: "bandpass", filterFreq: 1600, q: 2 });
    },
    equip(ac) {
      playSequence(ac, [
        { type: "square", freq: 330, dur: 0.06, gain: 0.08, filterFreq: 2000 },
        { type: "square", freq: 440, delay: 0.06, dur: 0.06, gain: 0.08, filterFreq: 2200 },
        { type: "square", freq: 392, delay: 0.12, dur: 0.14, gain: 0.08, filterFreq: 2000 }
      ]);
    }
  },
  shark: {
    flap(ac) {
      // Hydro-thruster sweep + sonar bubble pop
      playTone(ac, { type: "sawtooth", freq: 125, endFreq: 270, dur: 0.12, gain: 0.11, filterFreq: 750 });
      playTone(ac, { type: "sine", freq: 310, endFreq: 560, delay: 0.015, dur: 0.08, gain: 0.1 });
      playNoise(ac, { dur: 0.07, gain: 0.05, filterType: "bandpass", filterFreq: 650, q: 1.5 });
    },
    score(ac) {
      // Deep space-sonar ping
      playTone(ac, { type: "sine", freq: 740, dur: 0.2, gain: 0.14 });
      playTone(ac, { type: "triangle", freq: 1480, delay: 0.01, dur: 0.12, gain: 0.05 });
    },
    crystal(ac) {
      playSequence(ac, [
        { type: "sine", freq: 392, dur: 0.1, gain: 0.13 },
        { type: "triangle", freq: 494, delay: 0.06, dur: 0.1, gain: 0.12 },
        { type: "sine", freq: 587, delay: 0.12, dur: 0.11, gain: 0.13 },
        { type: "sine", freq: 784, delay: 0.18, dur: 0.24, gain: 0.15 }
      ]);
    },
    crash(ac) {
      // Heavy shark chomp + sub-bass drop
      playNoise(ac, { dur: 0.12, gain: 0.16, filterType: "bandpass", filterFreq: 1100, q: 1.4 });
      playTone(ac, { type: "sawtooth", freq: 190, endFreq: 42, dur: 0.34, gain: 0.15, filterFreq: 520 });
      playTone(ac, { type: "sine", freq: 115, endFreq: 36, dur: 0.36, gain: 0.2 });
    },
    equip(ac) {
      playTone(ac, { type: "sawtooth", freq: 140, endFreq: 260, dur: 0.1, gain: 0.09, filterFreq: 700 });
      playTone(ac, { type: "sine", freq: 740, delay: 0.08, dur: 0.18, gain: 0.13 });
    }
  }
};

function playSkinSound(eventName, skinOverride) {
  if (muted) return;
  const ac = ensureAudio();
  if (!ac) return;
  const skin = skinOverride || currentSkin();
  const profile = skinSoundProfiles[skin.sound || skin.id] || skinSoundProfiles.classic;
  const handler = profile[eventName];
  if (handler) handler(ac);
}

function updateSoundButton() {
  const btn = $("sound-btn");
  if (!btn) return;
  btn.textContent = muted ? "🔇" : "🔊";
  btn.classList.toggle("muted", muted);
  btn.setAttribute("aria-pressed", String(muted));
  btn.title = muted ? "Sound off (click to unmute)" : "Sound on (click to mute)";
}
function save(){localStorage.setItem("spaceFlappyCoins",coins);localStorage.setItem("spaceFlappyUnlocked",JSON.stringify(unlocked));localStorage.setItem("spaceFlappyEquipped",equipped)}
function updateWallet(){$("menu-coins").textContent=coins;$("shop-coins").textContent=coins}
function currentSkin(){return skins.find(s=>s.id===equipped)||skins[0]}
function renderShop(){
  updateWallet();
  $("skin-list").innerHTML="";
  skins.forEach(s=>{
    const owned=unlocked.includes(s.id), active=equipped===s.id;
    const card=document.createElement("div");card.className="skin-card";
    const preview=s.file?`<img src="${s.file}" alt="${s.name}">`:`<div style="width:72px;height:72px;display:grid;place-items:center;font-size:43px">🐤</div>`;
    card.innerHTML=`${preview}<strong>${s.name}</strong><small>${s.cost===0?"FREE":s.cost+" coins"}</small><button class="${active?"secondary":"primary"}">${active?"EQUIPPED":owned?"EQUIP":"BUY"}</button>`;
    card.querySelector("button").addEventListener("click",()=>{
      if(owned){equipped=s.id;save();renderShop();playSkinSound("equip",s);return}
      if(coins<s.cost){card.querySelector("small").textContent="Not enough coins yet";return}
      coins-=s.cost;unlocked.push(s.id);equipped=s.id;save();renderShop();playSkinSound("equip",s);
    });
    $("skin-list").appendChild(card);
  });
}
$("sound-btn").onclick=()=>{
  muted=!muted;
  localStorage.setItem("spaceFlappyMuted",muted?"1":"0");
  updateSoundButton();
  $("sound-btn").blur();
  if(!muted)playSkinSound("equip");
};
$("shop-btn").onclick=()=>{renderShop();showScreen("shop-screen")};
$("back-btn").onclick=()=>{updateWallet();showScreen("main-menu")};
$("play-btn").onclick=startGame;
$("again-btn").onclick=startGame;
$("result-menu-btn").onclick=()=>{updateWallet();showScreen("main-menu")};
$("pause-btn").onclick=()=>{if(running){running=false;showScreen("pause-screen")}};
$("resume-btn").onclick=()=>{if(!gameOverFlag){running=true;showScreen(null)}};
$("quit-btn").onclick=()=>{running=false;gameOverFlag=false;showScreen("main-menu");$("game-hud").classList.add("hidden")};

let W=0,H=0,dpr=1;
function resize(){dpr=Math.min(devicePixelRatio||1,2);W=canvas.clientWidth;H=canvas.clientHeight;canvas.width=Math.round(W*dpr);canvas.height=Math.round(H*dpr);ctx.setTransform(dpr,0,0,dpr,0,0)}
addEventListener("resize",resize);resize();

let stars=Array.from({length:110},()=>({x:Math.random(),y:Math.random(),r:Math.random()*1.8+.3,s:Math.random()*.025+.005}));
let bird, gates, crystals, score, runCoins, crystalsGot, distance, world, running=false, gameOverFlag=false, last=0, spawnTimer=0, crystalTimer=0, pausedTime=0;
const groundY=()=>H-55;
function resetRun(){bird={x:Math.max(90,W*.22),y:H*.45,vy:0,r:19,rot:0};gates=[];crystals=[];score=0;runCoins=0;crystalsGot=0;distance=0;world=0;spawnTimer=0;crystalTimer=0;$("score").textContent=0;$("run-coins").textContent=0}
function startGame(){if(!muted)ensureAudio();resetRun();gameOverFlag=false;running=true;showScreen(null);$("game-hud").classList.remove("hidden");last=performance.now()}
function flap(){if(!running||gameOverFlag)return;bird.vy=-390;playSkinSound("flap")}
addEventListener("keydown",e=>{if(e.code==="Space"){e.preventDefault();if($("main-menu").classList.contains("hidden")===false){startGame()}else flap()}});
canvas.addEventListener("pointerdown",()=>flap());

function addGate(){
  const gap=Math.max(142,190-score*1.4), center=H*.48+(Math.random()-.5)*Math.min(150,H*.18);
  const width=78, x=W+40;
  gates.push({x,width,top:center-gap/2,bottom:center+gap/2,passed:false,phase:Math.random()*6.28,base:center});
}
function addCrystal(){const y=H*.25+Math.random()*H*.42;crystals.push({x:W+35,y,r:15,spin:0,alive:true})}
function award(n){coins+=n;runCoins+=n;save();updateWallet();$("run-coins").textContent=runCoins}
function endGame(){
  if(gameOverFlag)return;gameOverFlag=true;running=false;$("game-hud").classList.add("hidden");
  playSkinSound("crash");
  $("distance-result").textContent=Math.floor(distance)+" m";
  $("gates-result").textContent=score;
  $("crystals-result").textContent=crystalsGot;
  $("earned-result").textContent=runCoins;
  $("total-result").textContent=coins;
  $("crystal-note").textContent=crystalsGot?"Great flying — every collected crystal gave you 5 coins!":"Keep an eye out for the glowing crystals next run.";
  showScreen("result-screen");
}
function update(dt){
  const speed=245+Math.min(score,35)*4;
  world+=speed*dt;distance+=speed*dt*.045;
  bird.vy+=1050*dt;bird.y+=bird.vy*dt;bird.rot=Math.max(-.55,Math.min(.9,bird.vy/500));
  spawnTimer+=dt;if(spawnTimer>1.55){spawnTimer=0;addGate()}
  for(const g of gates){
    g.x-=speed*dt;
    // Later gates drift gently to add a little challenge.
    if(score>=10){g.top+=Math.sin(world*.002+g.phase)*13*dt;g.bottom+=Math.sin(world*.002+g.phase)*13*dt}
    if(!g.passed&&g.x+g.width<bird.x){g.passed=true;score++;$("score").textContent=score;playSkinSound("score");if(score%3===0)award(1);if(score%10===0)addCrystal()}
    if(bird.x+bird.r>g.x&&bird.x-bird.r<g.x+g.width&&(bird.y-bird.r<g.top||bird.y+bird.r>g.bottom))endGame();
  }
  gates=gates.filter(g=>g.x+g.width>-20);
  for(const c of crystals){c.x-=speed*dt;c.spin+=dt*3;if(c.alive&&Math.hypot(c.x-bird.x,c.y-bird.y)<c.r+bird.r){c.alive=false;crystalsGot++;award(5);playSkinSound("crystal")}}
  crystals=crystals.filter(c=>c.x>-40&&c.alive);
  if(bird.y-bird.r<0||bird.y+bird.r>groundY())endGame();
}
function drawBackground(dt){
  const grad=ctx.createLinearGradient(0,0,0,H);grad.addColorStop(0,"#080d2b");grad.addColorStop(.65,"#17194a");grad.addColorStop(1,"#090d25");ctx.fillStyle=grad;ctx.fillRect(0,0,W,H);
  // distant nebulae
  for(let i=0;i<5;i++){const x=(i*247-world*.025%(W+250)+W+250)%(W+250)-100;const y=H*(.15+(i%3)*.2);const rg=ctx.createRadialGradient(x,y,2,x,y,110);rg.addColorStop(0,i%2?"#6746a044":"#2b9cb344");rg.addColorStop(1,"#14183a00");ctx.fillStyle=rg;ctx.fillRect(x-110,y-110,220,220)}
  for(const st of stars){st.x-=st.s*dt*60;if(st.x<0)st.x=1;ctx.globalAlpha=.45+.45*Math.sin(world*.003+st.y*50);ctx.fillStyle="#eaf7ff";ctx.beginPath();ctx.arc(st.x*W,st.y*H,st.r,0,Math.PI*2);ctx.fill()}ctx.globalAlpha=1;
  // small planets
  ctx.fillStyle="#ad75d8";ctx.beginPath();ctx.arc(W*.82,H*.19,30,0,Math.PI*2);ctx.fill();ctx.strokeStyle="#e0a7ff88";ctx.lineWidth=5;ctx.beginPath();ctx.ellipse(W*.82,H*.19,46,12,-.3,0,Math.PI*2);ctx.stroke();
  ctx.fillStyle="#3c9bb7";ctx.beginPath();ctx.arc(W*.12,H*.78,20,0,Math.PI*2);ctx.fill();
  ctx.fillStyle="#111b3e";ctx.fillRect(0,groundY(),W,H-groundY());ctx.fillStyle="#49d8e8";ctx.fillRect(0,groundY(),W,3);
  for(let i=0;i<18;i++){const x=(i*73-world*.55%(W+80)+W+80)%(W+80);ctx.fillStyle="#5269a4";ctx.fillRect(x,groundY()+15+(i%3)*8,22,3)}
}
function drawGate(g){
  const x=g.x,w=g.width;
  // space-station gate columns
  for(const [y,h,flip] of [[0,g.top,false],[g.bottom,groundY()-g.bottom,true]]){
    if(h<=0)continue;ctx.fillStyle="#263d78";ctx.fillRect(x,y,w,h);
    ctx.fillStyle="#557bd0";ctx.fillRect(x+8,y,w-16,h);
    ctx.fillStyle="#73f1ff";ctx.fillRect(x+7,flip?y:y+h-5,w-14,5);
    ctx.fillStyle="#121b43";ctx.fillRect(x+15,y+12,w-30,Math.max(0,h-24));
    for(let yy=y+22;yy<y+h-10;yy+=38){ctx.fillStyle="#8defff";ctx.fillRect(x+22,yy,7,7);ctx.fillRect(x+w-29,yy,7,7)}
  }
}
function drawCrystal(c){
  ctx.save();ctx.translate(c.x,c.y);ctx.rotate(c.spin);ctx.shadowColor="#72faff";ctx.shadowBlur=22;
  ctx.fillStyle="#69f5ff";ctx.strokeStyle="#e2ffff";ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(0,-17);ctx.lineTo(12,-5);ctx.lineTo(8,12);ctx.lineTo(0,18);ctx.lineTo(-8,12);ctx.lineTo(-12,-5);ctx.closePath();ctx.fill();ctx.stroke();
  ctx.fillStyle="#ffffffaa";ctx.beginPath();ctx.moveTo(0,-13);ctx.lineTo(5,-4);ctx.lineTo(0,8);ctx.closePath();ctx.fill();ctx.restore();
}
function drawBird(){
  ctx.save();ctx.translate(bird.x,bird.y);ctx.rotate(bird.rot);
  const s=currentSkin();
  if(s.file&&skinImages[s.id]?.complete&&skinImages[s.id].naturalWidth){ctx.imageSmoothingEnabled=false;ctx.drawImage(skinImages[s.id],-27,-27,54,54)}
  else{ctx.fillStyle=s.color||"#ffd84a";ctx.strokeStyle="#5a341c";ctx.lineWidth=3;ctx.beginPath();ctx.ellipse(0,0,23,18,0,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.fillStyle="#fff";ctx.beginPath();ctx.arc(8,-6,6,0,Math.PI*2);ctx.fill();ctx.fillStyle="#111";ctx.beginPath();ctx.arc(10,-6,2.5,0,Math.PI*2);ctx.fill();ctx.fillStyle="#ff8a3d";ctx.beginPath();ctx.moveTo(19,0);ctx.lineTo(34,5);ctx.lineTo(19,9);ctx.closePath();ctx.fill()}
  ctx.restore();
}
function draw(){
  drawBackground(0);
  gates.forEach(drawGate);crystals.forEach(drawCrystal);
  if(bird)drawBird();
  // faint flight guide
  if(!running&&!gameOverFlag&&$("main-menu").classList.contains("hidden")){}
}
function loop(now){
  const dt=Math.min((now-last)/1000||0,.033);last=now;
  if(running)update(dt);
  draw();
  requestAnimationFrame(loop);
}
resetRun();updateWallet();updateSoundButton();renderShop();showScreen("main-menu");requestAnimationFrame(t=>{last=t;loop(t)});
