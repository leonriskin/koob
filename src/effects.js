// Bounded canvas celebrations: sparks, fireworks, and milestone confetti.
export function createEffects(canvas) {
  const ctx = canvas.getContext('2d');
  let w = 0, h = 0, dpr = 1, raf = 0, last = 0;
  let particles = [];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  function resize() {
    const r = canvas.getBoundingClientRect();
    w = r.width;
    h = r.height;
    dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(w * dpr));
    canvas.height = Math.max(1, Math.round(h * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  new ResizeObserver(resize).observe(canvas);
  resize();

  function spawn(count, color, origin, speed, life, size) {
    const rect = canvas.getBoundingClientRect();
    const x = origin.x - rect.left;
    const y = origin.y - rect.top;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.35 + Math.random());
      particles.push({
        x, y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s - speed * 0.25,
        age: 0,
        life: life * (0.7 + Math.random() * 0.5),
        size: size * (0.6 + Math.random()),
        color,
        spin: (Math.random() - 0.5) * 8
      });
    }
    particles = particles.slice(-160);
    if (!raf) {
      last = performance.now();
      raf = requestAnimationFrame(tick);
    }
  }

  function sparks(origin) {
    if (reduced.matches) return;
    spawn(7, '#e0b15a', origin, 70, 0.45, 3.2);
  }

  function fireworks(origin) {
    if (reduced.matches) return;
    spawn(28, '#e0b15a', origin, 140, 0.85, 3.4);
    spawn(10, '#f4efe6', origin, 90, 0.7, 2.4);
  }

  function confetti() {
    if (reduced.matches) return;
    const colors = ['#2f8a57', '#2f6fbf', '#d07a22', '#7a4fb0', '#e0b15a'];
    for (let burst = 0; burst < 3; burst++) {
      const origin = { x: canvas.getBoundingClientRect().left + w * (0.25 + burst * 0.25), y: canvas.getBoundingClientRect().top + h * 0.28 };
      spawn(24, colors[burst % colors.length], origin, 160, 1.35, 4);
    }
  }

  function tick(now) {
    const dt = Math.min(0.035, (now - last) / 1000);
    last = now;
    ctx.clearRect(0, 0, w, h);
    for (const p of particles) {
      p.age += dt;
      if (p.age >= p.life) continue;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 90 * dt;
      p.vx *= Math.pow(0.18, dt);
      ctx.globalAlpha = (1 - p.age / p.life) ** 1.4;
      ctx.fillStyle = p.color;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.spin * p.age);
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.7);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    particles = particles.filter(p => p.age < p.life);
    raf = particles.length ? requestAnimationFrame(tick) : 0;
  }

  return {
    sparks,
    fireworks,
    confetti,
    clear() {
      cancelAnimationFrame(raf);
      raf = 0;
      particles = [];
      ctx.clearRect(0, 0, w, h);
    }
  };
}
