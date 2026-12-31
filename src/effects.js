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
  const ctx=canvas.getContext('2d');let w=0,h=0,dpr=1,raf=0,last=0,particles=[],rings=[];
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
  function tick(now){
    const dt=Math.min(.035,(now-last)/1000);last=now;ctx.clearRect(0,0,w,h);ctx.save();
    ctx.globalCompositeOperation='lighter';
    for(const r of rings){r.age+=dt;let t=r.age/r.life;if(t>=1)continue;ctx.globalAlpha=(1-t)*.6;ctx.strokeStyle=r.color;ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(r.x,r.y,6+(1-(1-t)**2)*r.max,0,Math.PI*2);ctx.stroke();}
    for(const p of particles){p.age+=dt;if(p.age>=p.life)continue;p.x+=p.vx*dt;p.y+=p.vy*dt;p.vx*=Math.pow(.2,dt);p.vy*=Math.pow(.2,dt);ctx.globalAlpha=(1-p.age/p.life)**1.6;ctx.fillStyle=p.color;ctx.fillRect(p.x,p.y,p.size,p.size);}
    ctx.restore();particles=particles.filter(p=>p.age<p.life);rings=rings.filter(r=>r.age<r.life);
    raf=particles.length||rings.length?requestAnimationFrame(tick):0;
  }
  return {burst,clear(){cancelAnimationFrame(raf);raf=0;particles=[];rings=[];ctx.clearRect(0,0,w,h);}};
}
