// Three.js cube for Koob. Renders only when something changes.
import {
  ACESFilmicToneMapping,
  CanvasTexture,
  BufferAttribute,
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  PCFSoftShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Raycaster,
  Scene,
  ShadowMaterial,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const FACE_COLOR = ['#2f8a57', '#2f6fbf', '#d07a22', '#7a4fb0'];
const TILE_COLOR = ['#f4fff6', '#f3f8ff', '#fff8f1', '#faf6ff'];
const INK = ['#145c34', '#164a86', '#8a4b10', '#4e2d7a'];
const GREY = '#c5c0b8';
const GREY_INK = '#6f6a63';
const SPECIAL = { time: '⏱', freeze: '❄', star: '★', burst: '✹' };

const FACE_ROT = [
  [0, 0, 0],
  [0, Math.PI / 2, 0],
  [0, Math.PI, 0],
  [0, -Math.PI / 2, 0]
];

function paintCube(geometry) {
  const normal = geometry.attributes.normal;
  const colors = new Float32Array(normal.count * 3);
  const palette = {
    pz: new Color('#3cb56e'),
    nz: new Color('#e08a32'),
    px: new Color('#3d84d6'),
    nx: new Color('#8d62c4'),
    py: new Color('#f7f1e6'),
    ny: new Color('#e7dccb')
  };
  for (let i = 0; i < normal.count; i++) {
    const x = normal.getX(i);
    const y = normal.getY(i);
    const z = normal.getZ(i);
    const ax = Math.abs(x);
    const ay = Math.abs(y);
    const az = Math.abs(z);
    let color = palette.py;
    if (az >= ax && az >= ay) color = z >= 0 ? palette.pz : palette.nz;
    else if (ax >= ay) color = x >= 0 ? palette.px : palette.nx;
    else color = y >= 0 ? palette.py : palette.ny;
    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
  }
  geometry.setAttribute('color', new BufferAttribute(colors, 3));
}

function lowEnd() {
  const cores = navigator.hardwareConcurrency || 8;
  const mem = navigator.deviceMemory;
  return cores <= 2 || (typeof mem === 'number' && mem <= 2);
}

function easeOutCubic(t) {
  return 1 - (1 - t) ** 3;
}

function easeOutBack(t) {
  const c = 1.70158;
  return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2;
}

function easeInOut(t) {
  return t < 0.5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2;
}

function introYaw(t) {
  if (t < 0.84) return -Math.PI * 2 * 1.022 * easeOutCubic(t / 0.84);
  const u = easeOutCubic((t - 0.84) / 0.16);
  return -Math.PI * 2 * 1.022 + Math.PI * 2 * 0.022 * u;
}

export function createCubeView(canvas, options = {}) {
  const reduced = Boolean(options.reduced);
  const quiet = lowEnd();
  let renderer;
  try {
    renderer = new WebGLRenderer({
      canvas,
      antialias: !quiet,
      alpha: true,
      powerPreference: quiet ? 'low-power' : 'high-performance'
    });
  } catch {
    return null;
  }
  if (!renderer.getContext()) return null;

  const pixelCap = quiet ? 1.5 : 2;
  renderer.setPixelRatio(Math.min(pixelCap, window.devicePixelRatio || 1));
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  renderer.shadowMap.enabled = !quiet && !reduced;
  renderer.shadowMap.type = PCFSoftShadowMap;
  renderer.setClearColor(0x000000, 0);

  const scene = new Scene();
  const camera = new PerspectiveCamera(32, 1, 0.1, 40);
  camera.position.set(0, 0.18, 4.15);
  camera.lookAt(0, 0, 0);

  const hemi = new HemisphereLight(0xfff6ea, 0x8d9aab, 1.05);
  const key = new DirectionalLight(0xfff4e5, 1.35);
  key.position.set(2.4, 3.6, 3.2);
  key.castShadow = renderer.shadowMap.enabled;
  key.shadow.mapSize.set(quiet ? 512 : 1024, quiet ? 512 : 1024);
  key.shadow.camera.near = 0.5;
  key.shadow.camera.far = 12;
  key.shadow.camera.left = -2.2;
  key.shadow.camera.right = 2.2;
  key.shadow.camera.top = 2.2;
  key.shadow.camera.bottom = -2.2;
  key.shadow.bias = -0.0008;
  key.shadow.radius = 3;
  const fill = new DirectionalLight(0xd7e4ff, 0.38);
  fill.position.set(-2.6, 1.2, 1.4);
  scene.add(hemi, key, fill);

  const pmrem = new PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = env;
  pmrem.dispose();

  const root = new Group();
  root.rotation.x = -0.08;
  scene.add(root);

  const cubeGeo = new RoundedBoxGeometry(1.72, 1.72, 1.72, quiet ? 3 : 5, 0.10);
  paintCube(cubeGeo);
  const cubeMat = new MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.4,
    metalness: 0.03,
    envMapIntensity: 0.32
  });
  const body = new Mesh(cubeGeo, cubeMat);
  body.castShadow = renderer.shadowMap.enabled;
  body.receiveShadow = true;
  root.add(body);

  const tileGeo = new RoundedBoxGeometry(1, 1, 0.16, 2, 0.18);
  const labelGeo = new PlaneGeometry(1, 1);

  const faces = [];
  for (let f = 0; f < 4; f++) {
    const group = new Group();
    group.rotation.set(FACE_ROT[f][0], FACE_ROT[f][1], FACE_ROT[f][2]);
    root.add(group);
    faces.push({ group, tiles: [], size: 0 });
  }

  const ground = new Mesh(
    new PlaneGeometry(8, 8),
    new ShadowMaterial({ opacity: 0.12 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -1.18;
  ground.receiveShadow = true;
  scene.add(ground);

  const blob = new Mesh(
    new PlaneGeometry(2.4, 1.1),
    new MeshStandardMaterial({
      color: 0x8a7a64,
      transparent: true,
      opacity: 0.10,
      roughness: 1,
      depthWrite: false
    })
  );
  blob.rotation.x = -Math.PI / 2;
  blob.position.y = -1.16;
  scene.add(blob);

  const raycaster = new Raycaster();
  const pointer = new Vector2();
  const textures = new Map();
  let boardSize = 5;
  let tilesVisible = false;
  let introHide = true;
  let revealAll = false;
  let shownFace = 0;
  let yaw = 0;
  let raf = 0;
  let running = false;
  let lost = false;
  let firstFrame = null;
  let introClock = 0;
  let lastAnimFrame = 0;
  let disposed = false;
  let anim = null;
  let onPick = options.onPick || (() => {});
  let viewW = 1;
  let viewH = 1;
  let cubePx = 280;

  function textureFor(keyName, draw) {
    const hit = textures.get(keyName);
    if (hit) return hit;
    const size = 256;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    draw(ctx, size);
    const tex = new CanvasTexture(c);
    tex.colorSpace = SRGBColorSpace;
    tex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    tex.needsUpdate = true;
    textures.set(keyName, tex);
    return tex;
  }

  function labelTexture(face, text, ink, sub) {
    const keyName = face + '|' + text + '|' + ink + '|' + (sub || '');
    return textureFor(keyName, (ctx, size) => {
      ctx.clearRect(0, 0, size, size);
      ctx.fillStyle = ink;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const big = String(text).length > 2 ? 92 : 118;
      ctx.font = '700 ' + big + 'px "Avenir Next", "Segoe UI", sans-serif';
      ctx.fillText(String(text), size / 2, sub ? size * 0.46 : size * 0.52);
      if (sub) {
        ctx.font = '700 54px "Avenir Next", "Segoe UI", sans-serif';
        ctx.fillText(sub, size / 2, size * 0.78);
      }
    });
  }

  function makeTile(faceIndex) {
    const mat = new MeshStandardMaterial({
      color: new Color(TILE_COLOR[faceIndex]),
      roughness: 0.34,
      metalness: 0.03,
      envMapIntensity: 0.22
    });
    const mesh = new Mesh(tileGeo, mat);
    mesh.castShadow = renderer.shadowMap.enabled;
    const label = new Mesh(labelGeo, new MeshStandardMaterial({
      map: labelTexture(faceIndex, '', INK[faceIndex]),
      transparent: true,
      roughness: 0.6,
      metalness: 0,
      depthWrite: false
    }));
    label.position.z = 0.09;
    label.raycast = () => {};
    mesh.add(label);
    mesh.userData = {
      face: faceIndex,
      index: 0,
      press: 0,
      pressTarget: 0,
      pressVel: 0,
      pop: 1,
      popDelay: 0,
      shake: 0,
      label
    };
    return mesh;
  }

  function layoutFace(faceIndex, size) {
    const face = faces[faceIndex];
    if (face.size === size && face.tiles.length === size * size) return;
    for (const tile of face.tiles) face.group.remove(tile);
    face.tiles = [];
    face.size = size;
    const span = 1.42;
    const gap = size >= 7 ? 0.028 : 0.04;
    const cell = (span - gap * (size - 1)) / size;
    const origin = -span / 2 + cell / 2;
    for (let i = 0; i < size * size; i++) {
      const tile = makeTile(faceIndex);
      const col = i % size;
      const row = Math.floor(i / size);
      tile.position.set(origin + col * (cell + gap), -(origin + row * (cell + gap)), 0.898);
      tile.scale.set(cell, cell, 0.18);
      tile.userData.index = i;
      tile.userData.cell = cell;
      tile.userData.baseX = tile.position.x;
      face.group.add(tile);
      face.tiles.push(tile);
    }
  }

  function setLabel(tile, faceIndex, text, ink, sub) {
    const map = labelTexture(faceIndex, text, ink, sub);
    if (tile.userData.label.material.map !== map) {
      tile.userData.label.material.map = map;
      tile.userData.label.material.needsUpdate = true;
    }
  }

  function sync(game, displayed, coachPair, veiledSpecial) {
    boardSize = game.boardSize;
    shownFace = displayed;
    const center = game.center;
    for (let f = 0; f < 4; f++) {
      layoutFace(f, boardSize);
      const data = game.faces[f];
      for (const tile of faces[f].tiles) {
        const i = tile.userData.index;
        const isCenter = i === center;
        const record = data.tiles[i];
        const absent = !isCenter && !record;
        tile.visible = !absent && (revealAll || f === shownFace);
        if (absent) continue;
        const locked = Boolean(record && record.lockUntil > game.correct);
        const selected = f === game.faceIndex && game.selected === i;
        const hinted = f === game.faceIndex && game.hinted === i;
        const coached = Boolean(coachPair && f === displayed && coachPair.includes(i));
        const showSpecial = Boolean(record && record.special && !locked && record.special !== veiledSpecial);
        let color = TILE_COLOR[f];
        let ink = INK[f];
        let text = '';
        let sub = '';
        if (isCenter) {
          color = '#fffdf8';
          text = String(data.target);
          sub = ['+', '−', '×', '÷'][f];
        } else if (locked) {
          color = GREY;
          ink = GREY_INK;
          text = String(record.value);
          sub = String(Math.max(0, record.lockUntil - game.correct));
        } else {
          text = String(record.value);
          if (showSpecial) sub = SPECIAL[record.special] || '';
          if (coached) color = '#ffe08a';
        }
        tile.material.color.set(color);
        tile.material.emissive.set(selected || hinted || coached ? FACE_COLOR[f] : '#000000');
        tile.userData.coached = coached;
        tile.material.emissiveIntensity = coached ? 0.85 : selected ? 0.55 : hinted ? 0.32 : 0;
        tile.userData.text = text;
        setLabel(tile, f, text, ink, sub);
        tile.userData.locked = locked;
        tile.userData.center = isCenter;
        const shown = tilesVisible && !introHide;
        const pop = shown ? tile.userData.pop : 0;
        const press = tile.userData.press;
        const cell = tile.userData.cell;
        tile.scale.set(cell * Math.max(0.001, pop), cell * Math.max(0.001, pop), 0.18);
        tile.position.z = 0.898 - press * 0.03;
        tile.userData.label.visible = shown && pop > 0.55;
      }
    }
    requestDraw();
  }

  function requestDraw() {
    if (disposed || lost || document.hidden) return;
    if (!raf) raf = requestAnimationFrame(frame);
    if (!drawTimer) {
      drawTimer = setTimeout(() => {
        drawTimer = 0;
        if (!raf) return;
        cancelAnimationFrame(raf);
        raf = 0;
        frame(performance.now());
      }, 32);
    }
  }

  let drawTimer = 0;
  function frame(now) {
    raf = 0;
    if (drawTimer) {
      clearTimeout(drawTimer);
      drawTimer = 0;
    }
    if (disposed || lost || document.hidden) return;
    let moving = false;
    if (anim) moving = anim(now) || moving;
    for (const face of faces) {
      for (const tile of face.tiles) {
        const u = tile.userData;
        const dt = 1 / 60;
        const force = (u.pressTarget - u.press) * 180 - u.pressVel * 16;
        u.pressVel += force * dt;
        u.press += u.pressVel * dt;
        if (Math.abs(u.pressTarget - u.press) > 0.002 || Math.abs(u.pressVel) > 0.01) moving = true;
        else {
          u.press = u.pressTarget;
          u.pressVel = 0;
        }
        if (u.shake > 0) {
          u.shake = Math.max(0, u.shake - dt);
          moving = true;
        }
        if (tilesVisible && !introHide && u.pop < 1) {
          const local = Math.max(0, (now - u.popStart) / 280);
          u.pop = local <= 0 ? 0.6 : Math.min(1, 0.6 + 0.4 * easeOutBack(Math.min(1, local)));
          if (u.pop < 1) moving = true;
          else u.pop = 1;
        }
        if (u.coached) {
          tile.material.emissiveIntensity = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(now / 160));
          const pulse = 1 + 0.06 * (0.5 + 0.5 * Math.sin(now / 160));
          const pop = introHide || !tilesVisible ? 0 : u.pop;
          tile.scale.set(u.cell * Math.max(0.001, pop) * pulse, u.cell * Math.max(0.001, pop) * pulse, 0.18);
          moving = true;
        }
        if (tile.visible) {
          const wobble = u.shake > 0 ? Math.sin(u.shake * 40) * 0.03 : 0;
          const pop = introHide || !tilesVisible ? 0 : u.pop;
          tile.scale.set(u.cell * Math.max(0.001, pop), u.cell * Math.max(0.001, pop), 0.18);
          tile.position.x = tile.userData.baseX + wobble;
          tile.position.z = 0.898 - u.press * 0.03;
          u.label.visible = !introHide && tilesVisible && u.pop > 0.55;
        }
      }
    }
    root.rotation.y = yaw;
    renderer.render(scene, camera);
    if (anim && !introClock) {
      introClock = performance.now();
      lastAnimFrame = introClock;
    }
    if (firstFrame) {
      const ready = firstFrame;
      firstFrame = null;
      ready();
    }
    if (moving || anim) requestDraw();
  }

  function resize(nextCubePx) {
    cubePx = nextCubePx;
    const stage = canvas.parentElement;
    viewW = Math.max(1, stage.clientWidth);
    viewH = Math.max(1, stage.clientHeight);
    renderer.setSize(viewW, viewH, false);
    camera.aspect = viewW / viewH;
    const fov = camera.fov * Math.PI / 180;
    const face = 1.70;
    const dist = (face * viewH) / (cubePx * 2 * Math.tan(fov / 2));
    camera.position.set(0, 0.22, dist + 0.9);
    camera.lookAt(0, 0.02, 0);
    camera.updateProjectionMatrix();
    requestDraw();
  }

  function playIntro(done, onSpinEnd) {
    if (reduced) {
      introHide = false;
      tilesVisible = true;
      yaw = 0;
      for (const face of faces) for (const tile of face.tiles) tile.userData.pop = 1;
      requestDraw();
      onSpinEnd?.();
      done();
      return;
    }
    introHide = true;
    tilesVisible = false;
    introClock = performance.now();
    lastAnimFrame = introClock;
    const duration = 920;
    anim = () => {
      const nowMs = performance.now();
      if (lastAnimFrame && nowMs - lastAnimFrame > 500) introClock += nowMs - lastAnimFrame;
      lastAnimFrame = nowMs;
      const t = Math.min(1, (nowMs - introClock) / duration);
      yaw = introYaw(t);
      if (t < 1) return true;
      yaw = 0;
      anim = null;
      introHide = false;
      tilesVisible = true;
      const popStart = performance.now();
      for (const face of faces) {
        for (const tile of face.tiles) {
          tile.userData.pop = 0.6;
          tile.userData.popStart = popStart + tile.userData.index * 25;
        }
      }
      const wait = 280 + boardSize * boardSize * 25;
      onSpinEnd?.();
      setTimeout(done, wait);
      return true;
    };
    requestDraw();
  }

  function rotateTo(nextYaw, duration, done) {
    const from = yaw;
    let start = 0;
    const ms = reduced ? Math.min(duration, 160) : duration;
    revealAll = true;
    for (let f = 0; f < 4; f++) {
      for (const tile of faces[f].tiles) {
        if (tile.userData.text) tile.visible = true;
      }
    }
    anim = () => {
      const nowMs = performance.now();
      if (!start) {
        start = nowMs;
        lastAnimFrame = nowMs;
        return true;
      }
      if (nowMs - lastAnimFrame > 500) start += nowMs - lastAnimFrame;
      lastAnimFrame = nowMs;
      const t = Math.min(1, (nowMs - start) / ms);
      const eased = reduced ? t : easeInOut(t);
      const overshoot = reduced ? 0 : Math.sin(t * Math.PI) * -0.045;
      yaw = from + (nextYaw - from) * eased + overshoot;
      camera.position.z += 0;
      if (t < 1) return true;
      yaw = nextYaw;
      anim = null;
      revealAll = false;
      done();
      return false;
    };
    requestDraw();
  }

  function press(face, index, down) {
    const tile = faces[face]?.tiles[index];
    if (!tile) return;
    tile.userData.pressTarget = down ? 1 : 0;
    requestDraw();
  }

  function shake(face, indices) {
    for (const i of indices) {
      const tile = faces[face]?.tiles[i];
      if (tile) tile.userData.shake = 0.24;
    }
    requestDraw();
  }

  function popTiles(face, indices) {
    const start = performance.now();
    for (const i of indices) {
      const tile = faces[face]?.tiles[i];
      if (!tile) continue;
      tile.userData.pop = 0.72;
      tile.userData.popStart = start;
    }
    requestDraw();
  }

  function project(face, index) {
    const tile = faces[face]?.tiles[index];
    if (!tile || !tile.visible) return null;
    const world = new Vector3();
    tile.getWorldPosition(world);
    world.project(camera);
    const rect = canvas.getBoundingClientRect();
    const x = rect.left + (world.x * 0.5 + 0.5) * rect.width;
    const y = rect.top + (-world.y * 0.5 + 0.5) * rect.height;
    const cell = tile.userData.cell || 0.2;
    const px = Math.max(44, cell * cubePx * 0.92);
    return { x, y, w: px, h: px, left: x - px / 2, top: y - px / 2 };
  }

  function pick(clientX, clientY, displayed) {
    const rect = canvas.getBoundingClientRect();
    pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(faces[displayed].tiles.filter(t => t.visible), false);
    if (hits.length) return hits[0].object.userData.index;
    let best = -1;
    let bestDist = 28;
    for (const tile of faces[displayed].tiles) {
      if (!tile.visible || tile.userData.center) continue;
      const box = project(displayed, tile.userData.index);
      if (!box) continue;
      const dx = clientX - box.x;
      const dy = clientY - box.y;
      const dist = Math.hypot(dx, dy);
      const reach = Math.max(22, box.w * 0.62);
      if (dist < reach && dist < bestDist) {
        bestDist = dist;
        best = tile.userData.index;
      }
    }
    return best;
  }

  function snapshot(displayed) {
    const face = faces[displayed];
    const tile = face?.tiles.find(t => t.visible && !t.userData.center && t.userData.label.visible);
    const goal = face?.tiles.find(t => t.userData.center);
    const box = tile ? project(displayed, tile.userData.index) : null;
    return {
      tileText: tile ? tile.userData.label.material.map?.image && readLabel(tile) : '',
      goal: goal ? readLabel(goal) : '',
      tileVisible: Boolean(box && box.w >= 24),
      tileW: box ? Math.round(box.w) : 0,
      tileH: box ? Math.round(box.h) : 0,
      selected: face ? face.tiles.filter(t => t.material.emissiveIntensity > 0.2).length : 0,
      coached: face ? face.tiles.filter(t => t.material.emissiveIntensity > 0.15).length : 0
    };
  }

  function readLabel(tile) {
    return tile.userData.text || '';
  }

  function rememberText(game, displayed) {
    for (let f = 0; f < 4; f++) {
      const data = game.faces[f];
      for (const tile of faces[f].tiles) {
        const i = tile.userData.index;
        if (i === game.center) tile.userData.text = String(data.target);
        else tile.userData.text = data.tiles[i] ? String(data.tiles[i].value) : '';
      }
    }
    void displayed;
  }

  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    lost = true;
    options.onContextLost?.();
  });
  canvas.addEventListener('webglcontextrestored', () => {
    lost = false;
    renderer.setPixelRatio(Math.min(pixelCap, window.devicePixelRatio || 1));
    options.onContextRestored?.();
    requestDraw();
  });

  let downIndex = -1;
  canvas.addEventListener('pointerdown', event => {
    if (event.button && event.button !== 0) return;
    const index = canvas.dataset.face ? pick(event.clientX, event.clientY, Number(canvas.dataset.face)) : -1;
    downIndex = index;
    if (index >= 0) press(Number(canvas.dataset.face), index, true);
  });
  canvas.addEventListener('pointerup', event => {
    const face = Number(canvas.dataset.face || 0);
    if (downIndex >= 0) press(face, downIndex, false);
    const index = pick(event.clientX, event.clientY, face);
    if (index >= 0 && index === downIndex) onPick(index);
    downIndex = -1;
  });
  canvas.addEventListener('pointercancel', () => {
    const face = Number(canvas.dataset.face || 0);
    if (downIndex >= 0) press(face, downIndex, false);
    downIndex = -1;
  });

  return {
    canvas,
    sync(game, displayed, coachPair, veiledSpecial) {
      rememberText(game, displayed);
      canvas.dataset.face = String(displayed);
      sync(game, displayed, coachPair, veiledSpecial);
    },
    resize,
    playIntro,
    rotateTo,
    setYaw(next) {
      yaw = next;
      requestDraw();
    },
    shake,
    popTiles,
    tileRect: project,
    snapshot,
    hasVisibleTiles(displayed) {
      const snap = snapshot(displayed);
      return Boolean(snap.tileText && snap.goal && snap.tileVisible && tilesVisible && !introHide);
    },
    hideTiles() {
      tilesVisible = false;
      introHide = true;
      requestDraw();
    },
    showTiles() {
      tilesVisible = true;
      introHide = false;
      requestDraw();
    },
    onFirstFrame(fn) {
      firstFrame = fn;
      requestDraw();
    },
    prepare() {
      if (disposed || lost) return;
      renderer.compile(scene, camera);
      renderer.render(scene, camera);
      if (firstFrame) {
        const ready = firstFrame;
        firstFrame = null;
        ready();
      }
    },
    pause() {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      if (drawTimer) clearTimeout(drawTimer);
      drawTimer = 0;
    },
    resume() {
      requestDraw();
    },
    get busy() {
      return Boolean(anim);
    },
    dispose() {
      disposed = true;
      if (raf) cancelAnimationFrame(raf);
      renderer.dispose();
    }
  };
}
