// Koob: pure arithmetic and progression. No DOM, clock, or rendering dependency.
export const OPERATIONS = [
  { id: 'add', sign: '+', title: 'Addition', color: '#55e5ff' },
  { id: 'subtract', sign: '−', title: 'Subtraction', color: '#ffb576' },
  { id: 'multiply', sign: '×', title: 'Multiplication', color: '#a5a0ff' },
  { id: 'divide', sign: '÷', title: 'Division', color: '#77e6b5' }
];
export const CENTER = 12;
export const LOCK_MOVES = 3;
export const MAX_MISTAKES = 3;
export const FREE_HINTS = 2;
export const BONUS_TILES = 3;
export const IDLE_SHUFFLE_SECONDS = 20;
export const OVERLOAD_SECONDS = 10;
export const CONFIG = Object.freeze({ firstCap:16, maxCap:24, capStep:10, multiplyAt:20, divideAt:45, roundMin:4, roundMax:7 });
const int = (rng, lo, hi) => lo + Math.floor(rng() * (hi - lo + 1));
const pick = (rng, list) => list[int(rng, 0, list.length - 1)];
export function valueCap(correct) { return Math.min(CONFIG.maxCap, CONFIG.firstCap + Math.floor(correct / CONFIG.capStep)); }
export function unlockedFaces(correct) { return correct >= CONFIG.divideAt ? 4 : correct >= CONFIG.multiplyAt ? 3 : 2; }
export function answer(op, a, b) {
  switch (op) {
    case 'add': return a + b;
    case 'subtract': return a - b;
    case 'multiply': return a * b;
    case 'divide': return b !== 0 && a % b === 0 ? a / b : NaN;
    default: return NaN;
  }
}
export function pairsFor(op, target, cap) {
  const result = [];
  for (let a = 1; a <= cap; a++) for (let b = 1; b <= cap; b++) {
    if (answer(op, a, b) === target) result.push([a, b]);
  }
  return result;
}
function dynamicTarget(op){return op==='multiply'||op==='divide';}
function targetFor(op, cap, rng, previous=null) {
  if (op === 'add') return cap;
  if (op === 'subtract') return int(rng, 3, Math.min(10, cap - 4));
  if (op === 'multiply') {
    const candidates = [6,8,9,10,12,14,15,16,18,20,21,24].filter(n => n <= cap);
    return pick(rng, candidates.filter(n=>n!==previous));
  }
  const candidates=Array.from({length:Math.min(6,Math.floor(cap/3))-1},(_,i)=>i+2);
  return pick(rng,candidates.filter(n=>n!==previous));
}
function randomValue(face, rng) {
  const max = face.cap;
  return int(rng, 1, max);
}
function usable(tile, move) { return tile && !tile.burned && tile.lockUntil <= move; }
export function findSolution(face, move, { nontrivial = false, bonus = false, required = null } = {}) {
  for (let i=0; i<25; i++) {
    const a=face.tiles[i]; if (!usable(a,move)) continue;
    for (let j=0;j<25;j++) {
      const b=face.tiles[j]; if(i===j || !usable(b,move)) continue;
      if(required!==null&&i!==required&&j!==required)continue;
      if (nontrivial && (face.op==='multiply' && (a.value===1||b.value===1) || face.op==='divide' && b.value===1)) continue;
      if(bonus && !a.bonus && !b.bonus) continue;
      if(answer(face.op,a.value,b.value)===face.target) return [i,j];
    }
  }
  return null;
}
function shuffle(list,rng) { for(let i=list.length-1;i>0;i--){const j=int(rng,0,i);[list[i],list[j]]=[list[j],list[i]];}return list; }
function plantPair(face, move, rng, indices) {
  const free=indices ?? face.tiles.flatMap((t,i)=>usable(t,move)?[i]:[]);
  if(free.length<2) throw new Error('Not enough unlocked tiles');
  const pair=pick(rng,pairsFor(face.op,face.target,face.cap));
  const [i,j]=shuffle([...free],rng);
  face.tiles[i].value=pair[0]; face.tiles[j].value=pair[1]; return [i,j];
}
// Multiplication and division must offer genuine different equations, not
// just the same factors in reverse order. Reserve a separate pair of usable
// sockets for the identity equation (n×1 or n÷1) and at least one nontrivial
// equation. When there is space, also seed a third distinct equation.
// Existing matching numbers are reused, so only missing values change.
function ensureDynamicPairs(face,move,rng){
  const free=face.tiles.flatMap((t,i)=>usable(t,move)?[i]:[]);
  if(free.length<2)return [];
  const identity=face.op==='multiply'?[1,face.target]:[face.target,1];
  const choices=pairsFor(face.op,face.target,face.cap).filter(([a,b])=>
    face.op==='multiply'?a>1&&b>1&&a<=b:b>1);
  const reserved=new Set(),changed=[];
  const pool=()=>free.filter(i=>!reserved.has(i));
  function place([a,b]){
    const available=pool();
    if(available.length<2)return;
    const matchingA=available.find(i=>face.tiles[i].value===a);
    const matchingB=available.find(i=>i!==matchingA&&face.tiles[i].value===b);
    // Preserve an existing matching operand when choosing the other socket.
    const i=matchingA??pick(rng,available.filter(i=>i!==matchingB));
    const j=matchingB??pick(rng,available.filter(j=>j!==i));
    reserved.add(i);reserved.add(j);
    for(const [k,v] of [[i,a],[j,b]])if(face.tiles[k].value!==v){face.tiles[k].value=v;changed.push(k);}
  }
  function existingCount([a,b]){
    const available=pool();
    const i=available.find(i=>face.tiles[i].value===a);
    return Number(i!==undefined)+Number(available.some(j=>j!==i&&face.tiles[j].value===b));
  }
  function takeNontrivial(){
    if(!choices.length)return;
    const rank=Math.max(...choices.map(existingCount));
    const option=pick(rng,choices.filter(pair=>existingCount(pair)===rank));
    choices.splice(choices.indexOf(option),1);place(option);
  }
  // Four slots are enough for identity + a different equation in all cases.
  // With only two/three available sockets, preserve a nontrivial solution.
  if(free.length>=4)place(identity);
  takeNontrivial();
  if(reserved.size===0)place(identity);
  if(pool().length>=2)takeNontrivial();
  return changed;
}
// Keep three bonus tiles among the active numbers, with at least one usable bonus pair.
function ensureBonuses(face, move, rng) {
  const free=face.tiles.flatMap((t,i)=>usable(t,move)?[i]:[]);
  for(const tile of face.tiles) if(tile&&!usable(tile,move)) tile.bonus=false;
  const marked=free.filter(i=>face.tiles[i].bonus);
  const empty=shuffle(free.filter(i=>!face.tiles[i].bonus),rng);
  while(marked.length>BONUS_TILES) face.tiles[marked.pop()].bonus=false;
  while(marked.length<BONUS_TILES&&empty.length) {
    const i=empty.pop();face.tiles[i].bonus=true;marked.push(i);
  }
  if(marked.length&&!findSolution(face,move,{nontrivial:true,bonus:true})){
    const pair=findSolution(face,move,{nontrivial:true});
    if(pair){face.tiles[marked.pop()].bonus=false;face.tiles[pick(rng,pair)].bonus=true;}
  }
}
function makeFace(op, cap, rng) {
  const face={op,cap,target:targetFor(op,cap,rng),tiles:Array.from({length:25},(_,i)=>i===CENTER?null:{value:1,lockUntil:0,bonus:false,burned:false})};
  for(const tile of face.tiles) if(tile) tile.value=randomValue(face,rng);
  // Seed several distinct-position solutions while keeping distractors.
  const slots=shuffle(face.tiles.flatMap((t,i)=>t?[i]:[]),rng);
  if(dynamicTarget(op))ensureDynamicPairs(face,0,rng);
  else for(let i=0;i<10;i+=2) plantPair(face,0,rng,slots.slice(i,i+2));
  ensureBonuses(face,0,rng);
  return face;
}
function roundLength(rng, face, correct) {
  // Subtraction's first rotation is five correct answers; later intervals vary.
  if(face===1 && correct<=7) return 5;
  return int(rng,CONFIG.roundMin,CONFIG.roundMax);
}
export class KoobGame {
  constructor({rng=Math.random,best=0}={}) { this.rng=rng; this.best=Number.isFinite(best)?Math.max(0,Math.floor(best)):0; this.reset(); }
  reset() {
    this.correct=0;this.mistakes=0;this.score=0;this.streak=0;this.longest=0;
    this.lastAvailable=2;this.faceIndex=0;this.round=1;this.remaining=roundLength(this.rng,0,0);this.selected=null;this.over=false;this.hints=FREE_HINTS;this.hinted=null;this.idleElapsed=0;this.overload=null;this.endReason=null;
    this.faces=OPERATIONS.map(({id})=>makeFace(id,CONFIG.firstCap,this.rng));
  }
  get face(){return this.faces[this.faceIndex];}
  get cap(){return valueCap(this.correct);}
  get availableFaces(){return unlockedFaces(this.correct);}
  choose(index) {
    if(this.over||!Number.isInteger(index)||index<0||index>24||!usable(this.face.tiles[index],this.correct))return {type:'blocked'};
    if(this.selected===index){this.selected=null;return {type:'deselect'};}
    if(this.selected===null){if(this.hinted&&this.hinted[0]!==index)this.hinted=null;this.selected=index;return {type:'select',index};}
    const first=this.selected,second=index,face=this.face,a=face.tiles[first].value,b=face.tiles[second].value;
    this.selected=null;this.hinted=null;const result=answer(face.op,a,b),expression={a,b,op:face.op,target:face.target,result};
    if(result!==face.target){
      this.mistakes++;this.streak=0;this.over=this.mistakes>=MAX_MISTAKES;if(this.over)this.endReason='mistakes';
      return {type:'wrong',indices:[first,second],expression,over:this.over};
    }
    // While the reactor warns, the next scored answer MUST use that tile.
    // A mathematically valid unrelated pair is not a mistake, but it cannot
    // consume a partner, reset the clock, or rotate away from the warning.
    if(this.overload&&first!==this.overload.index&&second!==this.overload.index)
      return {type:'need-hot',indices:[first,second],expression};
    const cooled=Boolean(this.overload);
    this.overload=null;this.idleElapsed=0;
    this.correct++;this.streak++;this.longest=Math.max(this.longest,this.streak);this.remaining--;
    const tier=Math.floor(this.streak/10);
    const bonus=face.tiles[first].bonus||face.tiles[second].bonus;
    const points=10*Math.min(5,1+tier)*(bonus?2:1);this.score+=points;this.best=Math.max(this.best,this.score);
    // Newly consumed tiles stay locked through the NEXT THREE successful moves.
    // Global correct-answer index allows frozen tiles to thaw even on another face.
    for(const i of [first,second]){face.tiles[i].lockUntil=this.correct+LOCK_MOVES;face.tiles[i].bonus=false;}
    const changes=[];
    for(let f=0;f<4;f++) for(let i=0;i<25;i++){
      const tile=this.faces[f].tiles[i];
      if(tile&&tile.lockUntil>0&&tile.lockUntil<=this.correct){
        tile.lockUntil=0;tile.value=randomValue(this.faces[f],this.rng);
        if(f===this.faceIndex)changes.push(i);
      }
    }
    // Any orthogonally adjacent burnt tile is restored by a correct pair.
    const recovered=[];
    for(let i=0;i<25;i++){
      const tile=face.tiles[i];if(!tile?.burned)continue;
      if([first,second].some(j=>Math.abs(Math.floor(i/5)-Math.floor(j/5))+Math.abs(i%5-j%5)===1)){
        tile.burned=false;tile.value=randomValue(face,this.rng);tile.lockUntil=0;recovered.push(i);
      }
    }
    let repair=[];
    const free=face.tiles.flatMap((t,i)=>usable(t,this.correct)?[i]:[]);
    if(dynamicTarget(face.op)){
      face.target=targetFor(face.op,face.cap,this.rng,expression.target);
      repair=ensureDynamicPairs(face,this.correct,this.rng);
    }else if(!findSolution(face,this.correct,{nontrivial:true})&&free.length>=2) repair=plantPair(face,this.correct,this.rng,free);
    ensureBonuses(face,this.correct,this.rng);
    const event={type:'correct',indices:[first,second],expression,points,bonus,cooled,recovered,newTarget:face.target!==expression.target?face.target:null,milestone:this.streak%10===0?this.streak:0,changes:[...new Set([...changes,...repair,...recovered])],turn:null};
    if(this.remaining===0)event.turn=this.rotate();
    else if(!findSolution(face,this.correct))this.failReactor();
    event.over=this.over;
    return event;
  }
  rotate(){
    const previous=this.faceIndex;const count=this.availableFaces;
    // First newly unlocked face immediately appears at the next natural turn.
    const unlockedNew=count>(this.lastAvailable??2);
    let next;
    if(unlockedNew)next=count-1;
    else next=(previous+1)%count;
    this.lastAvailable=count;
    this.faceIndex=next;this.round++;this.remaining=roundLength(this.rng,next,this.correct);
    const face=this.face;
    // Refresh the cap between visits. For increasing cap, update the board
    // and guarantee solutions while preserving any still-locked tiles.
    if(face.cap!==this.cap){
      face.cap=this.cap;face.target=targetFor(face.op,face.cap,this.rng,dynamicTarget(face.op)?face.target:null);
      const free=face.tiles.flatMap((t,i)=>usable(t,this.correct)?[i]:[]);
      for(const i of free)face.tiles[i].value=randomValue(face,this.rng);
      const slots=shuffle(free,this.rng);
      if(!dynamicTarget(face.op))for(let i=0;i+1<Math.min(10,slots.length);i+=2)plantPair(face,this.correct,this.rng,slots.slice(i,i+2));
    }
    if(dynamicTarget(face.op))ensureDynamicPairs(face,this.correct,this.rng);
    else if(!findSolution(face,this.correct,{nontrivial:true})){
      const free=face.tiles.flatMap((t,i)=>usable(t,this.correct)?[i]:[]);
      if(free.length>=2)plantPair(face,this.correct,this.rng,free);
    }
    if(!findSolution(face,this.correct))this.failReactor();
    ensureBonuses(face,this.correct,this.rng);
    return {from:previous,to:next,newOperation:unlockedNew};
  }
  hint(){
    if(this.over||this.hints<=0||this.hinted)return {type:'blocked'};
    // Prefer a bonus-scoring, nontrivial solution; preserve the required operand order.
    const required=this.overload?.index??null;
    const pair=findSolution(this.face,this.correct,{nontrivial:true,bonus:true,required})||findSolution(this.face,this.correct,{nontrivial:true,required})||findSolution(this.face,this.correct,{required});
    if(!pair)return {type:'blocked'};
    this.hints--;this.selected=null;this.hinted=pair;
    return {type:'hint',indices:[...pair],remaining:this.hints};
  }
  reshuffle(){
    if(this.over||this.overload)return {type:'blocked'};
    const face=this.face,free=face.tiles.flatMap((t,i)=>usable(t,this.correct)?[i]:[]);
    const original=free.map(i=>({value:face.tiles[i].value,bonus:face.tiles[i].bonus}));
    const next=shuffle([...original],this.rng);
    // Even a deterministic/randomly identical shuffle should move distinct values.
    if(next.every((item,i)=>item.value===original[i].value)){
      const j=next.findIndex(item=>item.value!==next[0]?.value);
      if(j>0)[next[0],next[j]]=[next[j],next[0]];
    }
    free.forEach((i,k)=>Object.assign(face.tiles[i],next[k]));
    this.selected=null;this.hinted=null;this.idleElapsed=0;
    return {type:'shuffle',indices:free};
  }
  failReactor(){this.over=true;this.endReason='reactor';this.selected=null;this.hinted=null;this.overload=null;}
  startOverload(){
    // Warning selection happens AFTER the existing idle shuffle. Draw only
    // from numbers which actually participate in an ordered legal equation.
    const shuffleEvent=this.reshuffle();
    if(shuffleEvent.type==='blocked')return null;
    const face=this.face;
    const candidates=face.tiles.flatMap((t,i)=>usable(t,this.correct)&&findSolution(face,this.correct,{nontrivial:true,required:i})?[i]:[]);
    const fallback=findSolution(face,this.correct);
    if(!candidates.length&&!fallback){this.failReactor();return {type:'reactor-end'};}
    const index=pick(this.rng,candidates.length?candidates:fallback);
    this.overload={index,remaining:OVERLOAD_SECONDS};
    return {type:'overload',index,indices:shuffleEvent.indices};
  }
  burnOut(){
    const index=this.overload.index,tile=this.face.tiles[index];
    tile.burned=true;tile.bonus=false;tile.lockUntil=0;
    this.overload=null;this.selected=null;this.hinted=null;this.idleElapsed=0;
    if(!findSolution(this.face,this.correct))this.failReactor();
    else ensureBonuses(this.face,this.correct,this.rng);
    return {type:'burnout',index,over:this.over};
  }
  advanceIdle(seconds,{paused=false}={}){
    if(this.over||paused||!Number.isFinite(seconds)||seconds<=0)return null;
    if(this.overload){
      this.overload.remaining=Math.max(0,this.overload.remaining-seconds);
      return this.overload.remaining<=0?this.burnOut():null;
    }
    this.idleElapsed+=seconds;
    return this.idleElapsed>=IDLE_SHUFFLE_SECONDS?this.startOverload():null;
  }
  cancel(){this.selected=null;this.hinted=null;}
}
