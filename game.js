"use strict";

const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];
const SAVE_KEY = "voidRunnerSaveV1";

// ADD NEW CONTRACTS HERE. mission selects one of the fictional challenge templates below.
const CONTRACTS = [
  {id:"dead-drop",type:"Data Retrieval",title:"Dead Drop Echo",client:"Morrow Collective",difficulty:"easy",reward:320,xp:45,time:105,risk:12,level:1,mission:"search",desc:"Recover a misplaced courier packet from an abandoned relay."},
  {id:"paper-key",type:"Password Cracking",title:"The Paper Key",client:"Cipher Café",difficulty:"easy",reward:410,xp:55,time:95,risk:18,level:1,mission:"password",desc:"Open a fictional employee training vault before its key rotates."},
  {id:"ghost-fragment",type:"File Recovery",title:"Ghost Fragment",client:"Nightingale",difficulty:"medium",reward:680,xp:85,time:90,risk:30,level:2,mission:"decrypt",desc:"Reconstruct corrupted research files in a simulated cold archive."},
  {id:"glass-house",type:"Security Testing",title:"Glass House",client:"Vanta Systems",difficulty:"medium",reward:920,xp:110,time:85,risk:38,level:3,mission:"bypass",desc:"Audit a movie-prop security grid and document its weak nodes."},
  {id:"blue-orchid",type:"System Infiltration",title:"Blue Orchid",client:"Unknown // 7",difficulty:"hard",reward:1450,xp:170,time:78,risk:56,level:4,mission:"sequence",desc:"Navigate a hostile sandbox to reach its dormant control core."},
  {id:"black-sun",type:"Elite Contract",title:"Black Sun Protocol",client:"[REDACTED]",difficulty:"hard",reward:2600,xp:280,time:70,risk:78,level:6,mission:"elite",desc:"A high-risk cinematic operation. The smallest mistake leaves a signal."}
];

// ADD NEW UPGRADES HERE. Effects are applied by their effect key in reward/mission calculations.
const UPGRADES = [
  {id:"cpu",name:"Neural CPU",icon:"⌁",max:5,base:400,effect:"time",step:8,benefit:"+8 sec mission time / level",desc:"Overclocked parallel cores process objectives faster.",color:"#35c9ff"},
  {id:"ram",name:"Ghost RAM",icon:"▥",max:5,base:350,effect:"mistake",step:2,benefit:"−2% mistake trace / level",desc:"Volatile memory leaves fewer detectable artifacts.",color:"#52ffa8"},
  {id:"software",name:"ICE Breaker",icon:"◇",max:4,base:550,effect:"hint",step:1,benefit:"Reveals stronger mission hints",desc:"Predictive software highlights likely solutions.",color:"#aa72ff"},
  {id:"decrypt",name:"Quantum Decoder",icon:"⌬",max:4,base:700,effect:"decrypt",step:1,benefit:"Reduces decryption steps",desc:"A fictional decoder built for cinematic ciphers.",color:"#35c9ff"},
  {id:"cloak",name:"Trace Cloak",icon:"◉",max:5,base:600,effect:"trace",step:4,benefit:"−4% starting trace / level",desc:"Spoofs your signature across imaginary relay nodes.",color:"#52ffa8"},
  {id:"broker",name:"Broker Network",icon:"✦",max:4,base:800,effect:"reward",step:8,benefit:"+8% contract rewards / level",desc:"Better contacts negotiate a cleaner cut.",color:"#ffc857"}
];

// ADD NEW ACHIEVEMENTS HERE. The check function receives the current save state.
const ACHIEVEMENTS = [
  {id:"first",name:"Hello, Grid",icon:"⌁",desc:"Complete your first contract.",check:s=>s.stats.completed>=1},
  {id:"clean",name:"Clean Exit",icon:"○",desc:"Finish a mission with trace below 20%.",check:s=>s.stats.cleanExits>=1},
  {id:"rich",name:"Credible Threat",icon:"$",desc:"Earn $5,000 total.",check:s=>s.stats.earned>=5000},
  {id:"streak",name:"Unbroken Signal",icon:"↗",desc:"Build a 3-contract success streak.",check:s=>s.stats.bestStreak>=3},
  {id:"level5",name:"Deep Access",icon:"V",desc:"Reach operator level 5.",check:s=>s.level>=5},
  {id:"elite",name:"Void Runner",icon:"◆",desc:"Complete an elite contract.",check:s=>s.stats.elite>=1}
];

const DEFAULT_STATE = {
  alias:"ghost_01",money:750,xp:0,level:1,reputation:10,globalTrace:0,
  upgrades:{cpu:0,ram:0,software:0,decrypt:0,cloak:0,broker:0},
  achievements:[],history:[],daily:{date:"",progress:0,claimed:false},
  stats:{completed:0,failed:0,earned:0,streak:0,bestStreak:0,cleanExits:0,elite:0},
  sound:true
};

let state = loadState();
let activeMission = null;
let timerHandle = null;
let audioCtx = null;
let tutorialIndex = -1;
let tutorialPractice = false;

function loadState(){
  try {
    const parsed = JSON.parse(localStorage.getItem(SAVE_KEY));
    return parsed ? {...structuredClone(DEFAULT_STATE),...parsed,upgrades:{...DEFAULT_STATE.upgrades,...parsed.upgrades},stats:{...DEFAULT_STATE.stats,...parsed.stats}} : structuredClone(DEFAULT_STATE);
  } catch { return structuredClone(DEFAULT_STATE); }
}
function save(){ localStorage.setItem(SAVE_KEY,JSON.stringify(state)); }
function xpNeeded(level=state.level){ return 100 + (level-1)*75; }
function upgradeLevel(id){ return state.upgrades[id]||0; }
function today(){ return new Date().toISOString().slice(0,10); }
function syncDaily(){ if(state.daily.date!==today()) state.daily={date:today(),progress:0,claimed:false}; }
function formatMoney(n){ return Math.round(n).toLocaleString(); }

function sound(kind="click"){
  if(!state.sound) return;
  try{
    audioCtx ||= new (window.AudioContext||window.webkitAudioContext)();
    const o=audioCtx.createOscillator(),g=audioCtx.createGain();
    const map={click:[220,.035],type:[520,.018],good:[740,.16],bad:[90,.25],buy:[420,.12]};
    const [freq,dur]=map[kind]||map.click;o.frequency.value=freq;o.type=kind==="bad"?"sawtooth":"square";
    g.gain.setValueAtTime(.025,audioCtx.currentTime);g.gain.exponentialRampToValueAtTime(.001,audioCtx.currentTime+dur);
    o.connect(g).connect(audioCtx.destination);o.start();o.stop(audioCtx.currentTime+dur);
  }catch{}
}
function toast(msg){ const el=$("#toast");el.textContent=msg;el.classList.add("show");setTimeout(()=>el.classList.remove("show"),2500); }

function updateUI(){
  syncDaily();
  $("#level").textContent=state.level;$("#alias").textContent=state.alias;$("#welcomeAlias").textContent=state.alias;
  $("#money").textContent=formatMoney(state.money);$("#shopMoney").textContent=formatMoney(state.money);
  $("#reputation").textContent=state.reputation;$("#xp").textContent=state.xp;$("#xpNext").textContent=xpNeeded();
  $("#xpBar").style.width=`${Math.min(100,state.xp/xpNeeded()*100)}%`;
  $("#globalTrace").textContent=Math.round(state.globalTrace);$("#globalTraceRing").style.strokeDashoffset=314-(314*Math.min(100,state.globalTrace)/100);
  $("#traceStatus").textContent=state.globalTrace<25?"CLEAN":state.globalTrace<60?"WATCHED":"EXPOSED";
  $("#statCompleted").textContent=state.stats.completed;
  const total=state.stats.completed+state.stats.failed;$("#statRate").textContent=total?`${Math.round(state.stats.completed/total*100)}%`:"—";
  $("#statEarned").textContent=formatMoney(state.stats.earned);$("#statStreak").textContent=state.stats.bestStreak;
  $("#dailyProgress").textContent=`${Math.min(2,state.daily.progress)} / 2`;$("#dailyBar").style.width=`${Math.min(100,state.daily.progress/2*100)}%`;
  renderRecommended();renderContracts();renderUpgrades();renderAchievements();renderHistory();save();
}

function showView(id){
  if(activeMission && id!=="mission" && !confirm("Abort the active operation? Progress will be lost.")) return;
  if(activeMission&&id!=="mission") abortMission(false);
  $$(".view").forEach(v=>v.classList.toggle("active",v.id===id));
  $$("#nav button").forEach(b=>b.classList.toggle("active",b.dataset.view===id));
  window.scrollTo({top:0,behavior:"smooth"});sound();
}

const TUTORIAL_STEPS = [
  {view:"dashboard",glyph:"V//R",kicker:"WELCOME, OPERATOR",title:"Your first night on the grid.",text:"VOID//RUNNER is a fictional movie-style hacking game. Accept jobs, solve command puzzles, earn credits and XP, then upgrade your rig. Nothing here performs real hacking."},
  {view:"dashboard",target:".player-strip",glyph:"01",kicker:"YOUR OPERATOR",title:"Level up and unlock the grid.",text:"Your level and XP live here. Successful contracts award XP, and each new level unlocks tougher clients and bigger rewards."},
  {view:"dashboard",target:".economy",glyph:"$",kicker:"CREDITS & REPUTATION",title:"Protect your name.",text:"Credits buy upgrades. Reputation measures reliability. Failed missions cost reputation and raise your global trace."},
  {view:"dashboard",target:".threat-panel",glyph:"◉",kicker:"GLOBAL TRACE",title:"Keep the heat low.",text:"This tracks long-term surveillance. During missions, mistakes raise trace. Reach 100% and the contract fails."},
  {view:"dashboard",target:"[data-view='contracts'].primary",glyph:"→",kicker:"THE CORE LOOP",title:"Start with a contract.",text:"Browse Contracts opens the job board. Pick a mission, finish its objectives, collect rewards, then spend them on upgrades."},
  {view:"contracts",target:"#contractFilters",glyph:"◈",kicker:"CONTRACT BOARD",title:"Filter jobs by risk.",text:"Use All, Low Risk, Standard, and High Risk to filter jobs. Cards show reward, XP, trace risk, and required level."},
  {view:"contracts",target:".contract-card:not(.locked) .primary",glyph:"✓",kicker:"ACCEPT A JOB",title:"Review, then accept.",text:"Accept starts the timer immediately. Next launches a penalty-free practice operation so you can learn the terminal."},
  {practice:true,target:".terminal-output",glyph:">_",kicker:"FAKE TERMINAL",title:"Read the objective feed.",text:"The terminal prints story information, results, and your next objective. This practice job cannot change your stats, money, reputation, or trace."},
  {practice:true,target:".terminal-input-row",glyph:"⌨",kicker:"TYPE COMMANDS",title:"Enter a command here.",text:"Type a command and press Enter. Use help for available commands, status for time and trace, or hint when stuck."},
  {practice:true,target:".command-card",glyph:"▸",kicker:"QUICK COMMANDS",title:"Buttons can help too.",text:"Quick Commands explain the current action. Clicking one inserts a useful command. Better software reveals stronger hints."},
  {practice:true,target:".mission-trace",glyph:"!",kicker:"TRACE METER",title:"Mistakes have consequences.",text:"Incorrect commands and hints increase trace. RAM and Trace Cloak upgrades reduce detection."},
  {practice:true,target:"#abortBtn",glyph:"←",kicker:"MISSION CONTROLS",title:"Abort if you need to.",text:"Abort leaves an operation. The timer shows your remaining window. This practice job closes safely when the tutorial ends."},
  {view:"shop",target:"#upgradeGrid",glyph:"⬡",kicker:"BLACK MARKET",title:"Turn rewards into power.",text:"Buy CPU, RAM, software, decryption, trace, and reward upgrades. Every upgrade has multiple levels."},
  {view:"achievements",target:"#achievementGrid",glyph:"◇",kicker:"YOUR RECORD",title:"Build your legend.",text:"Achievements unlock automatically. Mission Log stores wins and losses. Daily Protocol pays a bonus for completing two contracts."},
  {view:"dashboard",target:"#nav",glyph:"⌂",kicker:"NAVIGATION",title:"Every screen is one tap away.",text:"Dashboard is your overview. Contracts finds jobs. Black Market holds upgrades. Achievements and Mission Log track progress. Sound toggles effects; Replay Tutorial restarts this guide."},
  {view:"dashboard",glyph:"✓",kicker:"TUTORIAL COMPLETE",title:"You're ready, ghost.",text:"Accept Contract → Complete Mission → Earn Credits + XP → Buy Upgrades → Unlock harder contracts. Start with Dead Drop Echo and type help if needed."}
];

function startTutorial(){
  if(activeMission) abortMission(false);
  tutorialIndex=0;
  $("#tutorialOverlay").classList.add("open");
  $("#tutorialOverlay").setAttribute("aria-hidden","false");
  renderTutorialStep();
}
function renderTutorialStep(){
  $$(".tutorial-highlight").forEach(el=>el.classList.remove("tutorial-highlight"));
  const step=TUTORIAL_STEPS[tutorialIndex];
  if(step.practice){
    if(!activeMission){startMission("dead-drop");tutorialPractice=true}
    else{$$(".view").forEach(v=>v.classList.toggle("active",v.id==="mission"))}
  } else if(step.view){
    if(tutorialPractice&&activeMission){clearInterval(timerHandle);activeMission=null;tutorialPractice=false}
    $$(".view").forEach(v=>v.classList.toggle("active",v.id===step.view));
    $$("#nav button").forEach(b=>b.classList.toggle("active",b.dataset.view===step.view));
    if(step.view==="contracts")renderContracts();
  }
  $("#tutorialStep").textContent=`${tutorialIndex+1} / ${TUTORIAL_STEPS.length}`;
  $("#tutorialProgress").style.width=`${(tutorialIndex+1)/TUTORIAL_STEPS.length*100}%`;
  $("#tutorialGlyph").textContent=step.glyph;$("#tutorialKicker").textContent=step.kicker;
  $("#tutorialTitle").textContent=step.title;$("#tutorialText").textContent=step.text;
  $("#tutorialBack").style.visibility=tutorialIndex?"visible":"hidden";
  $("#tutorialNext").innerHTML=tutorialIndex===TUTORIAL_STEPS.length-1?'START PLAYING <span>→</span>':'NEXT <span>→</span>';
  requestAnimationFrame(()=>positionTutorial(step));
}
function positionTutorial(step){
  const overlay=$("#tutorialOverlay"),card=$("#tutorialCard"),target=step.target?$(step.target):null;
  if(!target){overlay.classList.add("centered");return}
  overlay.classList.remove("centered");target.classList.add("tutorial-highlight");target.scrollIntoView({behavior:"smooth",block:"center"});
  const r=target.getBoundingClientRect(),cw=Math.min(390,innerWidth-28),ch=card.offsetHeight||300,gap=18;
  let left=r.right+gap,top=Math.max(14,Math.min(innerHeight-ch-14,r.top));
  if(left+cw>innerWidth-14)left=Math.max(14,r.left-cw-gap);
  if(innerWidth<=600){left=14;top=innerHeight-ch-75}
  card.style.left=`${left}px`;card.style.top=`${top}px`;card.style.transform="none";
}
function finishTutorial(){
  $$(".tutorial-highlight").forEach(el=>el.classList.remove("tutorial-highlight"));
  $("#tutorialOverlay").classList.remove("open","centered");$("#tutorialOverlay").setAttribute("aria-hidden","true");
  if(tutorialPractice&&activeMission){clearInterval(timerHandle);activeMission=null;tutorialPractice=false}
  state.tutorialComplete=true;save();updateUI();showView("dashboard");toast("TUTORIAL COMPLETE // WELCOME TO THE GRID");
}

function difficultyColor(d){ return d==="easy"?"#52ffa8":d==="medium"?"#ffc857":"#ff466a"; }
function renderRecommended(){
  const c=CONTRACTS.filter(x=>x.level<=state.level).sort((a,b)=>b.reward-a.reward)[0];
  $("#recommendedContract").innerHTML=`<div class="recommended"><div><h3>${c.title}</h3><p>${c.client} // ${c.type}</p><div class="tags"><span class="tag">${c.difficulty.toUpperCase()}</span><span class="tag risk">TRACE ${c.risk}%</span><span class="tag">${c.time} SEC</span></div></div><div class="reward">$${formatMoney(c.reward)}<small>+${c.xp} XP</small></div></div><button class="primary" data-accept="${c.id}">ACCEPT CONTRACT</button>`;
}
function renderContracts(filter="all"){
  const list=filter==="all"?CONTRACTS:CONTRACTS.filter(c=>c.difficulty===filter);
  $("#contractGrid").innerHTML=list.map(c=>{
    const locked=state.level<c.level,bonus=1+upgradeLevel("broker")*.08;
    return `<article class="panel contract-card ${locked?"locked":""}" style="--accent:${difficultyColor(c.difficulty)}"><div class="contract-top"><span class="contract-type">${c.type.toUpperCase()}</span><span class="difficulty">${c.difficulty.toUpperCase()}</span></div><h3>${c.title}</h3><p>${c.desc}</p><div class="tags"><span class="tag">${c.client}</span></div><div class="contract-metrics"><div><small>REWARD</small><b>$${formatMoney(c.reward*bonus)}</b></div><div><small>XP</small><b>+${c.xp}</b></div><div><small>TRACE</small><b>${c.risk}%</b></div></div><div class="contract-actions"><span class="level-req">LEVEL ${c.level} REQ.</span><button class="primary" data-accept="${c.id}" ${locked?"disabled":""}>${locked?"LOCKED":"ACCEPT"}</button></div></article>`;
  }).join("");
}
function renderUpgrades(){
  $("#upgradeGrid").innerHTML=UPGRADES.map(u=>{
    const lvl=upgradeLevel(u.id),max=lvl>=u.max,cost=Math.round(u.base*Math.pow(1.65,lvl));
    return `<article class="panel upgrade-card ${max?"maxed":""}" style="--accent:${u.color}"><div class="upgrade-icon">${u.icon}</div><span class="upgrade-level">MK ${lvl} / ${u.max}</span><h3>${u.name}</h3><p>${u.desc}</p><div class="upgrade-benefit">${u.benefit}</div><button class="primary" data-buy="${u.id}" ${max||state.money<cost?"disabled":""}>${max?"MAXIMUM":`BUY // $${formatMoney(cost)}`}</button></article>`;
  }).join("");
}
function renderAchievements(){
  checkAchievements(false);
  $("#achievementGrid").innerHTML=ACHIEVEMENTS.map(a=>{const unlocked=state.achievements.includes(a.id);return `<article class="panel achievement-card ${unlocked?"unlocked":""}"><div class="achievement-icon">${unlocked?a.icon:"?"}</div><div><h3>${a.name}</h3><p>${a.desc}</p><small>${unlocked?"UNLOCKED":"LOCKED"}</small></div></article>`}).join("");
}
function renderHistory(){
  $("#historyList").innerHTML=state.history.length?state.history.map(h=>`<div class="history-row"><small>${h.date}</small><b>${h.title}</b><span class="${h.success?"success":"failed"}">${h.success?"SUCCESS":"FAILED"}</span><span>${h.success?`+$${formatMoney(h.reward)}`:"REP LOST"}</span></div>`).join(""):`<div class="empty">NO OPERATIONS RECORDED // THE GRID IS WAITING</div>`;
}

// ADD NEW MISSION CHALLENGES HERE. Each template is a harmless command puzzle, never a real exploit.
const MISSION_TEMPLATES = {
  search:{objectives:["Scan the relay","Locate the hidden packet","Extract the packet"],steps:[{cmd:"scan",out:"Three fictional relay nodes discovered.",hint:"Start with scan"},{cmd:"search relay-3",out:"Hidden packet located: courier.echo",hint:"Search relay-3"},{cmd:"extract courier.echo",out:"Packet safely extracted.",hint:"Extract courier.echo"}]},
  password:{objectives:["Inspect the training vault","Analyze the passphrase clues","Submit the key"],steps:[{cmd:"inspect",out:"Clues: color of the grid + number of moons (7).",hint:"Inspect the vault"},{cmd:"analyze",out:"Candidate key synthesized: neon7",hint:"Analyze the clues"},{cmd:"unlock neon7",out:"Training vault unlocked.",hint:"Unlock with neon7"}]},
  decrypt:{objectives:["Index corrupted fragments","Rebuild the file","Decrypt the archive"],steps:[{cmd:"index",out:"Fragments 1–4 indexed. Fragment order: 3,1,4,2.",hint:"Index fragments"},{cmd:"rebuild 3142",out:"Archive integrity restored to 100%.",hint:"Rebuild in order 3142"},{cmd:"decrypt",out:"Research archive decrypted.",hint:"Decrypt the archive"}]},
  bypass:{objectives:["Map the test grid","Route around the red node","Complete the audit"],steps:[{cmd:"map",out:"Safe route projection: blue > violet > green.",hint:"Map the grid"},{cmd:"route blue violet green",out:"Test signal routed around security node.",hint:"Route blue violet green"},{cmd:"audit",out:"Audit report generated and sealed.",hint:"Complete the audit"}]},
  sequence:{objectives:["Probe the sandbox","Synchronize signal gates","Access the core"],steps:[{cmd:"probe",out:"Gate pulse: 2-5-1. Synchronization required.",hint:"Probe the sandbox"},{cmd:"sync 251",out:"Signal gates synchronized.",hint:"Sync sequence 251"},{cmd:"access core",out:"Dormant control core reached.",hint:"Access core"}]},
  elite:{objectives:["Mask the entry signal","Decode Black Sun","Exfiltrate before the sweep"],steps:[{cmd:"mask",out:"Signature scattered across nine phantom relays.",hint:"Mask your signal"},{cmd:"decode eclipse",out:"BLACK SUN cipher collapsed.",hint:"Decode eclipse"},{cmd:"exfil",out:"Payload secured. Phantom relays burned.",hint:"Exfil immediately"}]}
};

function startMission(id){
  const contract=CONTRACTS.find(c=>c.id===id);if(!contract||state.level<contract.level)return;
  const template=MISSION_TEMPLATES[contract.mission];
  activeMission={contract,template,step:0,trace:Math.max(0,state.globalTrace*.15-upgradeLevel("cloak")*4),remaining:contract.time+upgradeLevel("cpu")*8};
  showView("mission");$("#missionTitle").textContent=contract.title;$("#terminalOutput").innerHTML="";
  renderMissionSide();typeLines([`Initializing VOID//RUNNER secure sandbox...`,`Contract loaded: ${contract.title}`,`Client: ${contract.client}`,`This is a fictional simulation. Type "help" for commands.`,`OBJECTIVE: ${template.objectives[0]}`]);
  clearInterval(timerHandle);timerHandle=setInterval(tickMission,1000);$("#terminalInput").focus();
}
function typeLines(lines,index=0){
  if(!activeMission||index>=lines.length)return;
  setTimeout(()=>{printLine(lines[index],index===lines.length-1?"info":"sys");sound("type");typeLines(lines,index+1)},index===0?100:260);
}
function printLine(text,cls=""){const p=document.createElement("p");p.className=cls;p.textContent=text;$("#terminalOutput").appendChild(p);$("#terminalOutput").scrollTop=$("#terminalOutput").scrollHeight;}
function renderMissionSide(){
  const m=activeMission;if(!m)return;
  $("#objectiveCount").textContent=`${m.step}/${m.template.objectives.length}`;
  $("#objectiveList").innerHTML=m.template.objectives.map((o,i)=>`<div class="objective ${i<m.step?"done":""}"><i>${i<m.step?"✓":i+1}</i><span>${o}</span></div>`).join("");
  $("#missionTraceText").textContent=`${Math.round(m.trace)}%`;$("#missionTraceBar").style.width=`${m.trace}%`;
  $("#traceHint").textContent=m.trace<30?"Connection is masked.":m.trace<70?"Counter-signal detected. Stay sharp.":"TRACE CRITICAL. One wrong move could expose you.";
  const hints=m.template.steps.slice(m.step).map(s=>s.hint);$("#commandButtons").innerHTML=[`help`,...(upgradeLevel("software")?hints.slice(0,2):[hints[0]])].map((h,i)=>`<button data-command="${i?"hint":"help"}">${i?"▸ "+h:"? show available commands"}</button>`).join("");
}
function tickMission(){
  if(!activeMission)return;activeMission.remaining--;
  const min=Math.floor(activeMission.remaining/60),sec=activeMission.remaining%60;
  $("#timer").textContent=`${String(min).padStart(2,"0")}:${String(sec).padStart(2,"0")}`;
  $("#timer").classList.toggle("danger",activeMission.remaining<=15);
  if(activeMission.remaining<=0)failMission("TIME WINDOW CLOSED");
}
function handleCommand(raw){
  if(!activeMission)return;const cmd=raw.trim().toLowerCase();if(!cmd)return;
  printLine(`root@void:~$ ${cmd}`,"prompt");sound("type");
  if(cmd==="help"){printLine(`Available: help, status, hint, clear, ${activeMission.template.steps[activeMission.step].cmd.split(" ")[0]}`,"info");return}
  if(cmd==="status"){printLine(`Time ${activeMission.remaining}s // Trace ${Math.round(activeMission.trace)}% // Objective ${activeMission.step+1}`,"sys");return}
  if(cmd==="clear"){$("#terminalOutput").innerHTML="";return}
  if(cmd==="hint"){printLine(`HINT: ${activeMission.template.steps[activeMission.step].hint}`,"info");activeMission.trace=Math.min(100,activeMission.trace+Math.max(1,4-upgradeLevel("software")));renderMissionSide();return}
  const expected=activeMission.template.steps[activeMission.step];
  if(cmd===expected.cmd){
    printLine(`[OK] ${expected.out}`,"good");sound("good");activeMission.step++;renderMissionSide();
    if(activeMission.step>=activeMission.template.steps.length)setTimeout(completeMission,500);
    else printLine(`NEXT OBJECTIVE: ${activeMission.template.objectives[activeMission.step]}`,"info");
  }else{
    const penalty=Math.max(4,12-upgradeLevel("ram")*2);activeMission.trace=Math.min(100,activeMission.trace+penalty);
    printLine(`[DENIED] Invalid sequence. Trace increased +${penalty}%.`,"bad");sound("bad");renderMissionSide();
    if(activeMission.trace>=100)failMission("TRACE REACHED 100%");
  }
}
function completeMission(){
  if(!activeMission)return;clearInterval(timerHandle);const {contract,trace}=activeMission;
  if(tutorialPractice){activeMission=null;tutorialPractice=false;toast("PRACTICE COMPLETE // NO STATS CHANGED");return}
  const reward=Math.round(contract.reward*(1+upgradeLevel("broker")*.08));state.money+=reward;state.xp+=contract.xp;
  state.reputation=Math.min(100,state.reputation+Math.ceil(contract.risk/15));state.globalTrace=Math.max(0,state.globalTrace-8);
  state.stats.completed++;state.stats.earned+=reward;state.stats.streak++;state.stats.bestStreak=Math.max(state.stats.bestStreak,state.stats.streak);
  if(trace<20)state.stats.cleanExits++;if(contract.type==="Elite Contract")state.stats.elite++;
  state.daily.progress++;if(state.daily.progress>=2&&!state.daily.claimed){state.daily.claimed=true;state.money+=300;toast("DAILY PROTOCOL COMPLETE // +$300")}
  state.history.unshift({date:new Date().toLocaleDateString(),title:contract.title,success:true,reward});state.history=state.history.slice(0,30);
  const oldLevel=state.level;while(state.xp>=xpNeeded()){state.xp-=xpNeeded();state.level++}
  checkAchievements(true);activeMission=null;save();sound("good");
  showModal(true,"Clean extraction.",`Contract completed with ${Math.round(trace)}% trace.${state.level>oldLevel?` Operator level ${state.level} unlocked.`:""}`,`+$${formatMoney(reward)}`,`+${contract.xp} XP`);
}
function failMission(reason){
  if(!activeMission)return;clearInterval(timerHandle);
  if(tutorialPractice){activeMission=null;tutorialPractice=false;toast("PRACTICE RESET // NO PENALTY");return}
  const c=activeMission.contract;state.reputation=Math.max(0,state.reputation-5);state.globalTrace=Math.min(100,state.globalTrace+12);state.stats.failed++;state.stats.streak=0;
  state.history.unshift({date:new Date().toLocaleDateString(),title:c.title,success:false,reward:0});state.history=state.history.slice(0,30);activeMission=null;save();sound("bad");
  showModal(false,"Signal compromised.",`${reason}. Reputation dropped and global trace increased.`,"−5 REP","+12% TRACE");
}
function abortMission(confirmFirst=true){if(!activeMission)return;if(confirmFirst&&!confirm("Abort this operation?"))return;clearInterval(timerHandle);activeMission=null;showView("contracts");}
function showModal(success,title,text,...rewards){$("#modalIcon").textContent=success?"✓":"×";$("#modalIcon").style.borderColor=$("#modalIcon").style.color=success?"var(--green)":"var(--danger)";$("#modalKicker").textContent=success?"CONTRACT COMPLETE":"OPERATION FAILED";$("#modalTitle").textContent=title;$("#modalText").textContent=text;$("#modalRewards").innerHTML=rewards.map(r=>`<span>${r}</span>`).join("");$("#modal").classList.add("open");$("#modal").setAttribute("aria-hidden","false");}
function buyUpgrade(id){const u=UPGRADES.find(x=>x.id===id),lvl=upgradeLevel(id);if(!u||lvl>=u.max)return;const cost=Math.round(u.base*Math.pow(1.65,lvl));if(state.money<cost)return;state.money-=cost;state.upgrades[id]++;sound("buy");toast(`${u.name.toUpperCase()} UPGRADED // MK ${state.upgrades[id]}`);updateUI();}
function checkAchievements(notify){
  ACHIEVEMENTS.forEach(a=>{if(!state.achievements.includes(a.id)&&a.check(state)){state.achievements.push(a.id);if(notify)toast(`ACHIEVEMENT UNLOCKED // ${a.name}`)}});
}

document.addEventListener("click",e=>{
  const view=e.target.closest("[data-view]");if(view)showView(view.dataset.view);
  const accept=e.target.closest("[data-accept]");if(accept&&!accept.disabled)startMission(accept.dataset.accept);
  const buy=e.target.closest("[data-buy]");if(buy&&!buy.disabled)buyUpgrade(buy.dataset.buy);
  const command=e.target.closest("[data-command]");if(command){$("#terminalInput").value=command.dataset.command;$("#terminalForm").requestSubmit()}
});
$("#contractFilters").addEventListener("click",e=>{const b=e.target.closest("[data-filter]");if(!b)return;$$("button",$("#contractFilters")).forEach(x=>x.classList.toggle("active",x===b));renderContracts(b.dataset.filter)});
$("#terminalForm").addEventListener("submit",e=>{e.preventDefault();handleCommand($("#terminalInput").value);$("#terminalInput").value=""});
$("#abortBtn").addEventListener("click",()=>abortMission(true));
$("#modalButton").addEventListener("click",()=>{$("#modal").classList.remove("open");updateUI();showView("contracts")});
$("#soundToggle").addEventListener("click",()=>{state.sound=!state.sound;$("#soundToggle span").textContent=state.sound?"SOUND ON":"SOUND OFF";save();if(state.sound)sound()});

function initRain(){
  const canvas=$("#rain"),ctx=canvas.getContext("2d");let cols,drops;
  function size(){canvas.width=innerWidth;canvas.height=innerHeight;cols=Math.floor(innerWidth/18);drops=Array(cols).fill(0).map(()=>Math.random()*-50)}
  function draw(){ctx.fillStyle="#03080d20";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.fillStyle="#3eff9a";ctx.font="12px monospace";drops.forEach((y,i)=>{ctx.fillText(Math.random()>.5?"1":"0",i*18,y*18);drops[i]=y*18>canvas.height&&Math.random()>.98?0:y+.35});requestAnimationFrame(draw)}
  size();addEventListener("resize",size);draw();
}
$("#intelFeed").innerHTML=[["Contract market refreshed","just now"],["New relay available in sector 12","4 min ago"],["Cipher prices are trending upward","18 min ago"]].map(x=>`<div class="feed-item"><i></i><p>${x[0]}<small>${x[1]}</small></p></div>`).join("");
$("#soundToggle span").textContent=state.sound?"SOUND ON":"SOUND OFF";syncDaily();updateUI();initRain();
$("#tutorialReplay").addEventListener("click",startTutorial);
$("#tutorialNext").addEventListener("click",()=>{sound();if(tutorialIndex>=TUTORIAL_STEPS.length-1)finishTutorial();else{tutorialIndex++;renderTutorialStep()}});
$("#tutorialBack").addEventListener("click",()=>{if(tutorialIndex>0){tutorialIndex--;renderTutorialStep()}});
$("#tutorialSkip").addEventListener("click",finishTutorial);
addEventListener("resize",()=>{if(tutorialIndex>=0&&$("#tutorialOverlay").classList.contains("open"))positionTutorial(TUTORIAL_STEPS[tutorialIndex])});
if(!state.tutorialComplete)setTimeout(startTutorial,500);
