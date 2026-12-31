// Original procedural orbital scene and bounded reward particles.
export function createSpace(canvas) {
  const ctx=canvas.getContext('2d');let w=0,h=0,dpr=1;
  let seed=73493;const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
  const stars=Array.from({length:250},()=>({x:rand(),y:rand(),r:.25+rand()*1.15,a:.18+rand()*.62,p:rand()*Math.PI*2}));
  function resize(){w=innerWidth;h=innerHeight;dpr=Math.min(devicePixelRatio||1,2);canvas.width=w*dpr;canvas.height=h*dpr;ctx.setTransform(dpr,0,0,dpr,0,0);draw();}
  function glow(x,y,r,color){const g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,color);g.addColorStop(1,'transparent');ctx.fillStyle=g;ctx.fillRect(0,0,w,h);}
  function draw(){
    ctx.fillStyle='#060a12';ctx.fillRect(0,0,w,h);
    glow(w*.55,h*.38,Math.max(w,h)*.64,'#183b5a80');glow(w*.12,h*.86,Math.max(w,h)*.42,'#35254e50');glow(w*.88,h*.07,Math.max(w,h)*.37,'#23434a45');
    for(const s of stars){ctx.globalAlpha=s.a;ctx.fillStyle=s.r>.8?'#cbe5ff':'#90abc4';ctx.beginPath();ctx.arc(s.x*w,s.y*h,s.r,0,Math.PI*2);ctx.fill();}
    ctx.globalAlpha=1;
  }
  addEventListener('resize',resize);resize();
}
export function createEffects(canvas) {
  const ctx=canvas.getContext('2d');let w=0,h=0,dpr=1,raf=0,last=0,particles=[],rings=[],rewards=[];
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  function resize(){const r=canvas.getBoundingClientRect();w=r.width;h=r.height;dpr=Math.min(devicePixelRatio||1,2);canvas.width=Math.max(1,Math.round(w*dpr));canvas.height=Math.max(1,Math.round(h*dpr));ctx.setTransform(dpr,0,0,dpr,0,0);}
  new ResizeObserver(resize).observe(canvas);resize();
  function burst(points,color,milestone=false){
    if(reduced.matches)return;
    const rect=canvas.getBoundingClientRect();
    for(const p of points){
      const x=p.x-rect.left,y=p.y-rect.top;
      rings.push({x,y,age:0,life:milestone?.85:.48,color,max:milestone?160:46});
      for(let i=0;i<(milestone?50:15);i++){
        const a=Math.random()*Math.PI*2,s=25+Math.random()*(milestone?155:80);
        particles.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,age:0,life:.4+Math.random()*.55,size:1+Math.random()*2.4,color});
      }
    }
    particles=particles.slice(-210);rings=rings.slice(-10);if(!raf){last=performance.now();raf=requestAnimationFrame(tick);}
  }
  // A successful pair launches two light packets. Their convergence triggers
  // a segmented reactor halo, radial glints and a floating score readout.
  function reward(points,target,color,score,bonus=false){
    if(reduced.matches)return;
    const rect=canvas.getBoundingClientRect(),local=p=>({x:p.x-rect.left,y:p.y-rect.top});
    const center=local(target);
    rewards.push({sources:points.map(local),center,color,score,bonus,age:0,life:1.05,arrived:false});
    rewards=rewards.slice(-4);
    burst(points,color);
  }
  function drawReward(r,dt){
    r.age+=dt;const c=r.center;
    if(r.age<.25){
      const t=Math.min(1,r.age/.25),ease=t*t*(3-2*t);
      for(const from of r.sources){
        const x=from.x+(c.x-from.x)*ease,y=from.y+(c.y-from.y)*ease;
        ctx.globalAlpha=(1-t*.6)*.75;ctx.strokeStyle=r.color;ctx.lineWidth=2;
        ctx.beginPath();ctx.moveTo(from.x,from.y);ctx.lineTo(x,y);ctx.stroke();
        ctx.globalAlpha=.95;ctx.fillStyle='#f3fbff';ctx.shadowColor=r.color;ctx.shadowBlur=12;
        ctx.beginPath();ctx.arc(x,y,3.2,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;
      }
      return;
    }
    const t=Math.min(1,(r.age-.25)/.8), radius=14+(1-(1-t)**2)*45;
    if(!r.arrived){r.arrived=true;const rect=canvas.getBoundingClientRect();burst([{x:c.x+rect.left,y:c.y+rect.top}],r.color);}
    ctx.globalAlpha=(1-t)*.7;ctx.strokeStyle=r.color;ctx.lineWidth=2;
    for(let i=0;i<8;i++){
      const a=(i/8)*Math.PI*2+t*.65;
      ctx.beginPath();ctx.arc(c.x,c.y,radius,a,a+.46);ctx.stroke();
      ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(c.x+Math.cos(a)*(radius+5),c.y+Math.sin(a)*(radius+5));ctx.lineTo(c.x+Math.cos(a)*(radius+11),c.y+Math.sin(a)*(radius+11));ctx.stroke();ctx.lineWidth=2;
    }
    ctx.globalAlpha=Math.sin(Math.PI*Math.min(1,t*1.35))*.95;
    ctx.font='bold '+(r.bonus?22:19)+'px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.shadowColor='#08111e';ctx.shadowBlur=7;ctx.fillStyle=r.bonus?'#ffdf85':'#f6ffff';
    ctx.fillText('+'+r.score+(r.bonus?' ×2':''),c.x,c.y-25-t*39);
    ctx.shadowBlur=0;
  }
  function tick(now){
    const dt=Math.min(.035,(now-last)/1000);last=now;ctx.clearRect(0,0,w,h);ctx.save();
    ctx.globalCompositeOperation='lighter';
    for(const r of rewards)drawReward(r,dt);
    for(const r of rings){r.age+=dt;let t=r.age/r.life;if(t>=1)continue;ctx.globalAlpha=(1-t)*.6;ctx.strokeStyle=r.color;ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(r.x,r.y,6+(1-(1-t)**2)*r.max,0,Math.PI*2);ctx.stroke();}
    for(const p of particles){p.age+=dt;if(p.age>=p.life)continue;p.x+=p.vx*dt;p.y+=p.vy*dt;p.vx*=Math.pow(.2,dt);p.vy*=Math.pow(.2,dt);ctx.globalAlpha=(1-p.age/p.life)**1.6;ctx.fillStyle=p.color;ctx.fillRect(p.x,p.y,p.size,p.size);}
    ctx.restore();particles=particles.filter(p=>p.age<p.life);rings=rings.filter(r=>r.age<r.life);
    rewards=rewards.filter(r=>r.age<r.life);
    raf=particles.length||rings.length||rewards.length?requestAnimationFrame(tick):0;
  }
  return {burst,reward,clear(){cancelAnimationFrame(raf);raf=0;particles=[];rings=[];rewards=[];ctx.clearRect(0,0,w,h);}};
}
