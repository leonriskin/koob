import {KoobGame,OPERATIONS,CENTER,MAX_MISTAKES,OVERLOAD_SECONDS} from './game.js?v=0.3.2';
import {createSpace,createEffects} from './effects.js?v=0.3.2';

const $=id=>document.getElementById(id);
const bestKey='koob.personalBest.v1';
function readBest(){try{return Number(localStorage.getItem(bestKey))||0;}catch{return 0;}}
function saveBest(){try{localStorage.setItem(bestKey,String(game.best));}catch{}}
const game=new KoobGame({best:readBest()});
const cube=$('cube'),stage=$('stage'),rules=$('rules'),end=$('end');
const effect=createEffects($('effects'));createSpace($('space'));
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const captions=['Find two numbers that add to the target.','First number minus second equals the target.','Multiply two numbers. Target changes after each correct answer.','Divide first by second. Target changes after each correct answer.'];
const panels=[...cube.querySelectorAll('[data-face]')];
let displayed=0,angle=0,busy=false,epoch=0,timers=[];
let lastFocus=null;
function later(fn,ms){const e=epoch;const timer=setTimeout(()=>{timers=timers.filter(t=>t!==timer);if(e===epoch)fn();},ms);timers.push(timer);}
function stopTimers(){epoch++;timers.forEach(clearTimeout);timers=[];}
function createPanels(){
  for(const [f,panel] of panels.entries()){
    panel.setAttribute('aria-label',OPERATIONS[f].title+' face');
    for(let i=0;i<25;i++){
      if(i===CENTER){const t=document.createElement('div');t.className='target';t.dataset.index=i;panel.append(t);continue;}
      const b=document.createElement('button');b.type='button';b.className='tile';b.dataset.index=i;
      const num=document.createElement('span');num.className='num';const lock=document.createElement('span');lock.className='lock-count';
      const bonus=document.createElement('span');bonus.className='bonus-mark';bonus.textContent='×2';
      const hint=document.createElement('span');hint.className='hint-mark';
      const state=document.createElement('span');state.className='reactor-tile-status';
      b.append(num,lock,bonus,hint,state);b.addEventListener('click',()=>{if(!busy&&f===displayed&&f===game.faceIndex)choose(i);});panel.append(b);
    }
  }
}
function feedback(expression,message,kind=''){
  $('expression').textContent=expression;$('feedback').textContent=message;$('readout').className='readout'+(kind?' '+kind:'');
}
function selectedReadout(){
  if(game.selected===null){feedback('?',game.hinted?'Follow hint: tap 1 then 2':game.overload?'Use the overheating number':'Select two tiles');return;}
  const value=game.face.tiles[game.selected].value;feedback(value+' '+OPERATIONS[game.faceIndex].sign+' ? = '+game.face.target,game.hinted?'Tap hint 2':game.overload?'Pair must include hot tile':'Choose another tile');
}
function renderFaces(){
  for(const [f,panel] of panels.entries()){
    const data=game.faces[f];const isActive=f===displayed;
    panel.classList.toggle('is-active',isActive);
    panel.setAttribute('aria-hidden',String(!isActive));
    for(const child of panel.children){
      const i=Number(child.dataset.index);
      if(i===CENTER){child.textContent=data.target;child.setAttribute('aria-label','Target '+data.target);continue;}
      const tile=data.tiles[i],lock=Math.max(0,tile.lockUntil-game.correct),selected=f===game.faceIndex&&game.selected===i;
      child.querySelector('.num').textContent=tile.value;child.querySelector('.lock-count').textContent=lock?'❄ '+lock:'';
      const hot=f===game.faceIndex&&game.overload?.index===i;
      const hintIndex=f===game.faceIndex&&game.hinted?game.hinted.indexOf(i):-1;
      child.classList.toggle('burned',tile.burned);
      child.classList.toggle('overheating',hot);
      child.querySelector('.reactor-tile-status').textContent=tile.burned?'OFFLINE':hot?'HOT':'';
      child.classList.toggle('locked',lock>0);child.classList.toggle('selected',selected);
      child.classList.toggle('bonus',Boolean(tile.bonus&&!lock&&!tile.burned));
      child.classList.toggle('hinted',hintIndex>=0);
      child.querySelector('.hint-mark').textContent=hintIndex>=0?String(hintIndex+1):'';
      child.disabled=!isActive||busy||lock>0||tile.burned||game.over;
      child.tabIndex=isActive&&!child.disabled?0:-1;child.setAttribute('aria-pressed',String(selected));
      child.setAttribute('aria-label',tile.value+(tile.burned?' burned out; solve a neighboring pair to restore':lock?' frozen for '+lock+' more correct moves':(hot?' overheating; must be used':'')+(tile.bonus?' bonus double points':'')+(hintIndex>=0?' hint step '+(hintIndex+1):'')+(selected?' selected':'')));
    }
  }
}
function renderHUD(){
  const fmt=n=>String(n).padStart(4,'0');
  $('score').textContent=fmt(game.score);$('best').textContent=fmt(game.best);$('streak').textContent=game.streak;
  $('multiplier').textContent='×'+Math.min(5,1+Math.floor(game.streak/10));
  [...$('lives').children].forEach((e,i)=>e.classList.toggle('lost',i>=MAX_MISTAKES-game.mistakes));
  $('hint-count').textContent=game.hints;
  $('hint').disabled=busy||game.over||game.hints===0||Boolean(game.hinted);
  $('hint').setAttribute('aria-label','Hint: '+game.hints+' free hints remaining');
  $('lives').setAttribute('aria-label',(MAX_MISTAKES-game.mistakes)+' mistakes remaining');
}
function renderOperation(){
  const o=OPERATIONS[displayed];
  document.documentElement.style.setProperty('--accent',o.color);
  $('operation-sign').textContent=o.sign;$('operation-title').textContent=o.title;$('operation-caption').textContent=captions[displayed];
  $('phase-label').textContent='Next rotation · '+game.remaining;
  const dots=$('phase-dots');dots.replaceChildren();
  // A visible count never imposes a timer. Filled segments are remaining answers.
  for(let i=0;i<game.remaining;i++){const e=document.createElement('i');e.className='done';dots.append(e);}
  const map=$('face-map');map.replaceChildren();
  OPERATIONS.forEach((op,i)=>{const e=document.createElement('span');e.className='face-chip'+(i===displayed?' active':'')+(i>=game.availableFaces?' locked':'');e.style.setProperty('--chip',op.color);const b=document.createElement('b');b.textContent=op.sign;const full=document.createElement('span');full.className='face-full';full.textContent=op.title;const short=document.createElement('span');short.className='face-short';short.textContent=['Add','Sub','Mult','Div'][i];short.setAttribute('aria-hidden','true');e.append(b,full,short);e.setAttribute('aria-label',op.title+(i>=game.availableFaces?' locked':i===displayed?' active':' unlocked'));map.append(e);});
}
function renderReactor(){
  const warning=$('reactor-status');
  const hot=!busy&&!game.over&&game.overload;
  const burnt=game.faces[displayed].tiles.filter(t=>t?.burned).length;
  warning.classList.toggle('warning',Boolean(hot));
  warning.classList.toggle('damaged',!hot&&burnt>0);
  const status=hot?'OVERLOAD · USE THE ORANGE TILE':burnt?burnt+' OFFLINE · solve beside to restore':'REACTOR STABLE';
  if($('reactor-message').textContent!==status)$('reactor-message').textContent=status;
  const time=hot?Math.ceil(hot.remaining)+'s':'';
  if($('reactor-time').textContent!==time)$('reactor-time').textContent=time;
  warning.style.setProperty('--heat-fill',hot?(hot.remaining/OVERLOAD_SECONDS*100)+'%':'0%');
}
function render(){renderHUD();renderFaces();renderOperation();renderReactor();}
function midpoint(el){const r=el.getBoundingClientRect();return{x:r.left+r.width/2,y:r.top+r.height/2};}
function pulse(el,cls){el.classList.remove(cls);void el.offsetWidth;el.classList.add(cls);later(()=>el.classList.remove(cls),650);}
function flashStreak(streak){
  const el=$('celebration');el.querySelector('span').textContent='CORRECT IN A ROW';el.querySelector('strong').textContent=streak+' STREAK';el.classList.remove('show');void el.offsetWidth;el.classList.add('show');
  later(()=>el.classList.remove('show'),1500);
}
function choose(index){
  const f=displayed,panel=panels[f];const event=game.choose(index);
  if(event.type==='blocked')return;
  if(event.type==='select'||event.type==='deselect'){renderFaces();renderHUD();selectedReadout();return;}
  if(event.type==='correct')lastIdle=performance.now();
  const els=event.indices.map(i=>panel.children[i]);const pts=els.map(midpoint),{a,b,result,op,target}=event.expression,sign=OPERATIONS[f].sign;
  const expr=a+' '+sign+' '+b+' = '+(Number.isFinite(result)?result:'—');
  if(event.type==='need-hot'){
    render();feedback(expr,'Correct arithmetic · use the HOT tile','warning');return;
  }
  if(event.type==='wrong'){
    render();els.forEach(el=>pulse(el,'wrong'));feedback(expr,'Target '+target+' · '+(MAX_MISTAKES-game.mistakes)+' left','error');
    if(event.over){busy=true;renderFaces();renderHUD();later(showEnd,520);}return;
  }
  // Render frozen values first; reward travels out from the actual tapped positions.
  saveBest();renderHUD();renderFaces();renderReactor();
  els.forEach(el=>pulse(el,'hit'));pulse(panel.children[CENTER],'pulse');
  event.changes.forEach(i=>pulse(panel.children[i],'refresh'));
  feedback(expr,'+'+event.points+' points'+(event.bonus?' · ×2 bonus':'')+(event.cooled?' · reactor cooled':'')+(event.recovered.length?' · '+event.recovered.length+' restored':'')+(event.newTarget!==null&&!event.turn?' · new target '+event.newTarget:''),'correct');
  effect.reward(pts,midpoint(panel.children[CENTER]),event.bonus?'#ffd06d':OPERATIONS[f].color,event.points,event.bonus);
  if(event.milestone){flashStreak(event.milestone);effect.burst([midpoint(panel.children[CENTER])],'#9cf5ff',true);}
  if(event.over&&!event.turn){busy=true;renderFaces();renderHUD();later(showEnd,520);return;}
  if(event.turn){busy=true;renderFaces();renderHUD();$('phase-label').textContent='Face complete';
    $('phase-dots').replaceChildren();later(()=>turn(event.turn),reduced.matches?120:310);}
  else renderOperation();
}
function turn(move){
  // Preserve the physical cube orientation across cyclic and skipped faces.
  const difference=((move.to-move.from+6)%4)-2;angle-=difference*90;
  cube.style.transform='rotateY('+angle+'deg)';
  later(()=>{
    displayed=move.to;busy=false;lastIdle=performance.now();render();if(game.over){showEnd();return;}feedback('?',move.newOperation?'New operation unlocked!':'Select two tiles'); 
  },reduced.matches?160:800);
}
function showEnd(){
  $('end-score').textContent=game.score;$('end-correct').textContent=game.correct;$('end-streak').textContent=game.longest;
  $('end-note').textContent=game.endReason==='reactor'?'Reactor shutdown: no available equation remains.':game.score>0&&game.score===game.best?'Personal best! Ready for another orbit?':'Three mistakes. Every new run is a fresh start.';
  end.showModal();
}
function reset(){
  stopTimers();effect.clear();$('celebration').classList.remove('show');
  for(const el of cube.querySelectorAll('.hit,.wrong,.refresh,.pulse'))el.classList.remove('hit','wrong','refresh','pulse');
  if(end.open)end.close();if(rules.open)rules.close();
  game.reset();lastIdle=performance.now();displayed=0;angle=0;busy=false;cube.classList.add('no-transition');cube.style.transform='rotateY(0deg)';void cube.offsetWidth;cube.classList.remove('no-transition');render();selectedReadout();
}
let lastIdle=performance.now();
setInterval(()=>{
  const now=performance.now(),dt=(now-lastIdle)/1000;lastIdle=now;
  const event=game.advanceIdle(dt,{paused:busy||rules.open||end.open||document.hidden});
  if(event?.type==='overload'){
    render();event.indices.forEach(i=>pulse(panels[displayed].children[i],'refresh'));
    const tile=panels[displayed].children[event.index];effect.burst([midpoint(tile)],'#ff7844');
    feedback('?','Overload! Use the orange tile in your next pair','warning');
  }else if(event?.type==='burnout'){
    render();effect.burst([midpoint(panels[displayed].children[event.index])],'#ff7448');
    feedback('?',event.over?'Reactor shutdown':'Tile offline · solve beside it to restore','warning');
    if(event.over){busy=true;renderFaces();renderHUD();later(showEnd,520);}
  }else if(event?.type==='reactor-end'){
    render();showEnd();
  }else if(game.overload)renderReactor();
},200);
document.addEventListener('visibilitychange',()=>{lastIdle=performance.now();});
$('hint').addEventListener('click',()=>{
  if(busy||rules.open||end.open)return;
  const event=game.hint();if(event.type!=='hint')return;
  render();selectedReadout();
});
$('restart').addEventListener('click',reset);$('again').addEventListener('click',reset);
$('help').addEventListener('click',()=>{lastFocus=document.activeElement;rules.showModal();});
$('close-rules').addEventListener('click',()=>rules.close());rules.addEventListener('close',()=>lastFocus?.focus());
end.addEventListener('cancel',e=>e.preventDefault());
addEventListener('keydown',e=>{if(e.key==='Escape'&&!rules.open&&!end.open&&!busy){game.cancel();renderFaces();renderHUD();selectedReadout();}});
createPanels();render();selectedReadout();
