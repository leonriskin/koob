import test from 'node:test';
import assert from 'node:assert/strict';
import {KoobGame,answer,findSolution,valueCap,unlockedFaces,CENTER,CONFIG} from '../src/game.js';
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
test('mistakes end run at 3; no loss on waiting, streak reset and local best model preserved',()=>{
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
