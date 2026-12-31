import test from 'node:test';
import assert from 'node:assert/strict';
import {KoobGame,answer,findSolution,valueCap,unlockedFaces,CENTER,CONFIG,OVERLOAD_SECONDS} from '../src/game.js';
function rng(seed){return()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};}
function solve(g){const pair=findSolution(g.face,g.correct);assert.ok(pair,'every active face has a solution');assert.equal(g.choose(pair[0]).type,'select');return g.choose(pair[1]);}
test('exact arithmetic and order matter',()=>{
  assert.equal(answer('add',7,9),16);assert.equal(answer('subtract',9,7),2);assert.equal(answer('subtract',7,9),-2);
  assert.equal(answer('multiply',4,4),16);assert.equal(answer('divide',12,3),4);assert.ok(Number.isNaN(answer('divide',3,12)));assert.ok(Number.isNaN(answer('divide',7,2)));
});
test('four boards of 25 positions; center only target; same tile deselects',()=>{
  const g=new KoobGame({rng:rng(1)});
  assert.equal(g.faces.length,4);for(const f of g.faces){assert.equal(f.tiles.length,25);assert.equal(f.tiles[CENTER],null);assert.equal(f.tiles.filter(Boolean).length,24);}
  assert.equal(g.face.target,16);assert.equal(g.choose(CENTER).type,'blocked');assert.equal(g.choose(0).type,'select');assert.equal(g.choose(0).type,'deselect');
});
test('freeze for exactly three additional correct answers; blocked clicks are harmless',()=>{
  const g=new KoobGame({rng:()=>.1});const old=g.face,pair=findSolution(old,0);
  solve(g);assert.equal(old.tiles[pair[0]].lockUntil,4);
  assert.equal(g.choose(pair[0]).type,'blocked');assert.equal(g.mistakes,0);
  for(let i=0;i<2;i++){solve(g);assert.ok(old.tiles[pair[0]].lockUntil>g.correct);}
  solve(g);assert.equal(old.tiles[pair[0]].lockUntil,0);
});
test('mistakes end run at 3; streak reset and local best model preserved',()=>{
  const g=new KoobGame({rng:rng(5),best:100});
  solve(g);assert.equal(g.streak,1);
  for(let k=0;k<3;k++){
    let bad;for(let i=0;i<25;i++)for(let j=0;j<25;j++){const a=g.face.tiles[i],b=g.face.tiles[j];if(i!==j&&a&&b&&!a.lockUntil&&!b.lockUntil&&answer(g.face.op,a.value,b.value)!==g.face.target)bad=[i,j];}
    assert.ok(bad);g.choose(bad[0]);assert.equal(g.choose(bad[1]).type,'wrong');assert.equal(g.streak,0);assert.equal(g.over,k===2);
  }
  assert.equal(g.choose(0).type,'blocked');g.reset();assert.equal(g.mistakes,0);assert.equal(g.score,0);assert.equal(g.best,100);assert.equal(g.availableFaces,2);
});
test('seeded endless runs: rotation, continued solvability, valid values and milestones',()=>{
  let total=0;
  for(let seed=1;seed<=200;seed++){
    const g=new KoobGame({rng:rng(seed)});const seen=new Set([0]);let milestones=[];
    for(let i=1;i<=220;i++){
      const face=g.face,cap=face.cap,pair=findSolution(face,g.correct);assert.ok(pair);
      assert.ok(pair.every(n=>face.tiles[n].lockUntil<=g.correct));assert.equal(answer(face.op,face.tiles[pair[0]].value,face.tiles[pair[1]].value),face.target);
      for(const t of face.tiles.filter(Boolean))assert.ok(t.value>=1&&t.value<=cap);
      const old=g.faceIndex;const e=solve(g);assert.equal(e.type,'correct');assert.equal(g.correct,i);assert.equal(g.cap,valueCap(i));assert.equal(g.availableFaces,unlockedFaces(i));
      if(e.turn){assert.equal(e.turn.from,old);assert.notEqual(e.turn.to,old);assert.ok(e.turn.to<g.availableFaces);seen.add(e.turn.to);assert.ok(g.remaining>=CONFIG.roundMin&&g.remaining<=CONFIG.roundMax);}
      if(e.milestone)milestones.push(e.milestone);
      total++;
    }
    assert.equal(seen.size,4);assert.deepEqual(milestones,[10,20,30,40,50,60,70,80,90,100,110,120,130,140,150,160,170,180,190,200,210,220]);assert.equal(g.cap,24);assert.equal(g.best,g.score);
  }
  console.log(total+' correct answers simulated across 200 seeded runs');
});

test('two free ordered hints per run without spending points or mistakes',()=>{
  const g=new KoobGame({rng:rng(18)});
  for(let i=0;i<2;i++){
    const before={score:g.score,streak:g.streak,correct:g.correct,mistakes:g.mistakes};
    const h=g.hint();assert.equal(h.type,'hint');assert.equal(g.hints,1-i);
    assert.deepEqual({score:g.score,streak:g.streak,correct:g.correct,mistakes:g.mistakes},before);
    assert.equal(g.hint().type,'blocked');
    const [a,b]=h.indices;assert.equal(answer(g.face.op,g.face.tiles[a].value,g.face.tiles[b].value),g.face.target);
    assert.equal(g.choose(a).type,'select');assert.equal(g.choose(b).type,'correct');assert.equal(g.hinted,null);
  }
  assert.equal(g.hint().type,'blocked');g.reset();assert.equal(g.hints,2);
  // Ordered subtraction/division pair, not just two arbitrary matching values.
  for(const f of [1,3]){g.faceIndex=f;g.hinted=null;g.hints=1;const h=g.hint();const [a,b]=h.indices;assert.equal(answer(g.face.op,g.face.tiles[a].value,g.face.tiles[b].value),g.face.target);}
});
test('bonus tiles double once, are consumed on a correct pair, and replenish',()=>{
  const g=new KoobGame({rng:rng(56)});
  assert.equal(g.face.tiles.filter(t=>t?.bonus).length,3);
  const pair=findSolution(g.face,g.correct,{bonus:true,nontrivial:true});assert.ok(pair);
  const face=g.face;
  // Both bonus tiles still award 2x, never 4x.
  pair.forEach(i=>face.tiles[i].bonus=true);
  g.choose(pair[0]);const e=g.choose(pair[1]);assert.equal(e.type,'correct');assert.equal(e.bonus,true);assert.equal(e.points,20);assert.equal(g.score,20);
  assert.ok(pair.every(i=>!face.tiles[i].bonus&&face.tiles[i].lockUntil===4));
  assert.equal(face.tiles.filter(t=>t?.bonus).length,3);
  assert.ok(findSolution(face,g.correct,{bonus:true,nontrivial:true}));
});
test('20-second overload shuffles without changing frozen tiles, target, score or lives',()=>{
  const g=new KoobGame({rng:rng(99)});
  solve(g);
  const f=g.face;const locked=f.tiles.map((t,i)=>t?.lockUntil>g.correct?[i,{...t}]:null).filter(Boolean);
  const values=()=>f.tiles.filter(t=>t&&t.lockUntil<=g.correct).map(t=>t.value+':'+t.bonus).sort();
  const initial=values(),score=g.score,correct=g.correct,streak=g.streak,target=f.target;
  const free=f.tiles.findIndex(t=>t&&t.lockUntil<=g.correct);
  g.choose(free);assert.equal(g.advanceIdle(19.9),null);assert.equal(g.advanceIdle(100,{paused:true}),null);
  assert.equal(g.advanceIdle(.11).type,'overload');assert.equal(g.selected,null);
  assert.deepEqual(values(),initial);for(const [i,t] of locked)assert.deepEqual(f.tiles[i],t);
  assert.equal(f.target,target);assert.equal(g.score,score);assert.equal(g.correct,correct);assert.equal(g.streak,streak);assert.equal(g.mistakes,0);
  const hot=g.overload.index;
  const pair=findSolution(f,g.correct,{required:hot});assert.ok(pair);
  assert.equal(g.reshuffle().type,'blocked');
  g.choose(pair[0]);assert.equal(g.choose(pair[1]).cooled,true);
  assert.equal(g.overload,null);assert.equal(g.idleElapsed,0);
  assert.equal(g.advanceIdle(19),null);solve(g);assert.equal(g.advanceIdle(2),null);
});

test('overload always has a legal partner on all operations, including required operand order',()=>{
  let warnings=0;
  for(let seed=1;seed<=150;seed++){
    const g=new KoobGame({rng:rng(seed)});
    for(let step=0;step<80;step++){
      const e=g.advanceIdle(20);assert.equal(e.type,'overload');
      const hot=g.overload.index,pair=findSolution(g.face,g.correct,{required:hot});
      assert.ok(pair&&pair.includes(hot));assert.equal(g.face.tiles[hot].burned,false);
      assert.equal(answer(g.face.op,g.face.tiles[pair[0]].value,g.face.tiles[pair[1]].value),g.face.target);
      const before=g.score;
      // Unrelated valid solutions cannot consume the guaranteed partner.
      let other=null;
      for(let i=0;i<25;i++)for(let j=0;j<25;j++){
        const a=g.face.tiles[i],b=g.face.tiles[j];if(i!==j&&i!==hot&&j!==hot&&a&&b&&!a.burned&&!b.burned&&a.lockUntil<=g.correct&&b.lockUntil<=g.correct&&answer(g.face.op,a.value,b.value)===g.face.target)other=[i,j];
      }
      if(other){g.choose(other[0]);assert.equal(g.choose(other[1]).type,'need-hot');assert.equal(g.score,before);assert.ok(findSolution(g.face,g.correct,{required:hot}));}
      if(g.hints){const h=g.hint();assert.equal(h.type,'hint');assert.ok(h.indices.includes(hot));}
      assert.equal(g.advanceIdle(100,{paused:true}),null);assert.equal(g.overload.remaining,OVERLOAD_SECONDS);
      g.choose(pair[0]);assert.equal(g.choose(pair[1]).cooled,true);assert.equal(g.overload,null);
      assert.ok(!g.over);warnings++;
    }
  }
  console.log(warnings+' guaranteed overload rescues across all operations');
});
test('missed deadline burns only the warning tile; solve adjacent to recover it',()=>{
  const g=new KoobGame({rng:rng(43)});const face=g.face;
  const start=g.advanceIdle(20),hot=start.index;
  assert.equal(g.advanceIdle(9.9),null);assert.equal(g.advanceIdle(.11).type,'burnout');
  assert.equal(face.tiles[hot].burned,true);assert.equal(g.choose(hot).type,'blocked');assert.equal(g.overload,null);
  assert.equal(g.mistakes,0);assert.ok(!g.over);assert.ok(findSolution(face,g.correct));
  // Supply an adjacent legal pair so the recovery rule is deterministic.
  const near=face.tiles.findIndex((t,i)=>t&&!t.burned&&Math.abs(Math.floor(i/5)-Math.floor(hot/5))+Math.abs(i%5-hot%5)===1);
  const other=face.tiles.findIndex((t,i)=>t&&!t.burned&&i!==near);
  face.tiles[near].value=7;face.tiles[other].value=9;g.choose(near);const e=g.choose(other);
  assert.equal(e.type,'correct');assert.ok(e.recovered.includes(hot));assert.equal(face.tiles[hot].burned,false);
});
test('burnout removing the last legal pair shuts down without inventing an escape',()=>{
  const g=new KoobGame({rng:rng(10)}),f=g.face;
  for(let i=0;i<25;i++)if(f.tiles[i]){f.tiles[i].value=16;f.tiles[i].bonus=false;}
  f.tiles[0].value=7;f.tiles[1].value=9;
  const e=g.advanceIdle(20);assert.equal(e.type,'overload');
  assert.ok(findSolution(f,g.correct,{required:e.index}));
  const expired=g.advanceIdle(OVERLOAD_SECONDS);assert.equal(expired.over,true);assert.equal(g.endReason,'reactor');
  g.reset();assert.equal(g.overload,null);assert.equal(g.endReason,null);assert.ok(g.faces.every(face=>face.tiles.every(t=>!t?.burned)));
});
test('wrong attempts and hints cannot delay or escape the reactor warning',()=>{
  const g=new KoobGame({rng:rng(42)});g.advanceIdle(19);
  const f=g.face;let wrong;
  for(let i=0;i<25;i++)for(let j=0;j<25;j++)if(i!==j&&f.tiles[i]&&f.tiles[j]&&answer(f.op,f.tiles[i].value,f.tiles[j].value)!==f.target)wrong=[i,j];
  g.choose(wrong[0]);assert.equal(g.choose(wrong[1]).type,'wrong');assert.equal(g.idleElapsed,19);
  g.hint();assert.equal(g.advanceIdle(1).type,'overload');
  assert.equal(g.hinted,null);g.advanceIdle(4);const h=g.hint();assert.equal(h.type,'hint');assert.equal(g.overload.remaining,6);
  assert.equal(g.advanceIdle(6).type,'burnout');
});
