// Bounded canvas celebrations: sparks, fireworks, and milestone confetti.
export function createEffects(canvas) {
  const ctx = canvas.getContext('2d', { alpha: true });
  let w = 0, h = 0, dpr = 1, raf = 0, last = 0;
  let particles = [];
  let cleared = true;
  let quiet = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  reduced.addEventListener?.('change', () => { if (reduced.matches) setQuiet(true); });

  function resize() {
    const r = canvas.getBoundingClientRect();
    w = r.width;
    h = r.height;
    dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(w * dpr));
    canvas.height = Math.max(1, Math.round(h * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cleared = false;
    clearCanvas();
  }
  new ResizeObserver(resize).observe(canvas);
  resize();

  function clearCanvas() {
    if (cleared) return;
    ctx.clearRect(0, 0, w, h);
    cleared = true;
  }

  function setQuiet(on) {
    quiet = Boolean(on) || reduced.matches;
    if (quiet) stop();
  }

  function stop() {
    cancelAnimationFrame(raf);
    raf = 0;
    particles = [];
    clearCanvas();
  }

  function spawn(count, color, origin, speed, life, size) {
    if (quiet || document.hidden) return;
    const rect = canvas.getBoundingClientRect();
    const x = origin.x - rect.left;
    const y = origin.y - rect.top;
    const room = Math.max(0, 72 - particles.length);
    const n = Math.min(count, room);
    for (let i = 0; i < n; i++) {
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
    if (!raf && particles.length) {
      last = performance.now();
      raf = requestAnimationFrame(tick);
    }
  }

  function sparks(origin) {
    spawn(6, '#e0b15a', origin, 70, 0.45, 3.2);
  }

  function fireworks(origin) {
    spawn(18, '#e0b15a', origin, 140, 0.85, 3.4);
    spawn(8, '#f4efe6', origin, 90, 0.7, 2.4);
  }

  function burst(origin, color = '#e0b15a') {
    spawn(14, color, origin, 120, 0.55, 3.6);
    spawn(6, '#fffdf8', origin, 70, 0.4, 2.2);
  }

  function celebrate(kind = 'start') {
    const rect = canvas.getBoundingClientRect();
    const colors = ['#2f8a57', '#2f6fbf', '#d07a22', '#7a4fb0', '#e0b15a'];
    const shots = kind === 'record' ? 6 : kind === 'start' ? 3 : 4;
    for (let i = 0; i < shots; i++) {
      const origin = {
        x: rect.left + w * (0.18 + (i % 3) * 0.32),
        y: rect.top + h * (0.22 + (i % 2) * 0.16)
      };
      spawn(kind === 'record' ? 16 : 12, colors[i % colors.length], origin, kind === 'record' ? 190 : 150, kind === 'record' ? 1.25 : 0.9, 3.8);
    }
  }

  function pairLine(a, b, color = '#2f8a57') {
    if (quiet || document.hidden || !a || !b) return;
    const rect = canvas.getBoundingClientRect();
    particles.push({
      line: true,
      x: a.x - rect.left,
      y: a.y - rect.top,
      x2: b.x - rect.left,
      y2: b.y - rect.top,
      age: 0,
      life: 0.42,
      color
    });
    if (!raf) {
      last = performance.now();
      raf = requestAnimationFrame(tick);
    }
  }

  function confetti() {
    celebrate('record');
  }

  function tick(now) {
    if (document.hidden || quiet) {
      stop();
      return;
    }
    const dt = Math.min(0.035, (now - last) / 1000);
    last = now;
    ctx.clearRect(0, 0, w, h);
    cleared = false;
    for (const p of particles) {
      p.age += dt;
      if (p.age >= p.life) continue;
      if (p.line) {
        const t = p.age / p.life;
        ctx.globalAlpha = 1 - t;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 3.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.quadraticCurveTo((p.x + p.x2) / 2, Math.min(p.y, p.y2) - 18, p.x2, p.y2);
        ctx.stroke();
        continue;
      }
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
    if (particles.length) raf = requestAnimationFrame(tick);
    else {
      raf = 0;
      clearCanvas();
    }
  }

  return {
    sparks,
    fireworks,
    burst,
    celebrate,
    pairLine,
    confetti,
    setQuiet,
    get quiet() { return quiet; },
    pause() { stop(); },
    clear() { stop(); }
  };
}
