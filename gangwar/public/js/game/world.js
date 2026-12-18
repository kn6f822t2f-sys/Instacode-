// Spielwelt „Hafenviertel“: Gebäude, Container, Autos, Laternen, Himmel – alles prozedural.
import * as THREE from '/vendor/three/three.module.js';
import { MAP } from '/shared/data.js';
import { mat } from '/js/models.js';

function canvasTex(w, hh, draw, repeat) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = hh;
  draw(cv.getContext('2d'), w, hh);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}
function noise(g, w, hh, n, a, light = 255) {
  for (let i = 0; i < n; i++) { const v = Math.random() * light | 0; g.fillStyle = `rgba(${v},${v},${v},${Math.random() * a})`; const s = Math.random() * 2.5 + 0.5; g.fillRect(Math.random() * w, Math.random() * hh, s, s); }
}
const rnd = (a, b) => a + Math.random() * (b - a);

function textures() {
  const T = {};
  T.asphalt = canvasTex(512, 512, (g, w, hh) => {
    g.fillStyle = '#34363b'; g.fillRect(0, 0, w, hh); noise(g, w, hh, 26000, 0.22);
    g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 1.2;
    for (let i = 0; i < 9; i++) { g.beginPath(); let x = rnd(0, w), y = rnd(0, hh); g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += rnd(-40, 40); y += rnd(-40, 40); g.lineTo(x, y); } g.stroke(); }
    for (let i = 0; i < 5; i++) { const r = g.createRadialGradient(rnd(0, w), rnd(0, hh), 2, rnd(0, w), rnd(0, hh), rnd(40, 90)); r.addColorStop(0, 'rgba(0,0,0,.25)'); r.addColorStop(1, 'transparent'); g.fillStyle = r; g.fillRect(0, 0, w, hh); }
  }, [26, 26]);
  T.concrete = canvasTex(256, 256, (g, w, hh) => { g.fillStyle = '#8b8d90'; g.fillRect(0, 0, w, hh); noise(g, w, hh, 9000, 0.18); g.fillStyle = 'rgba(0,0,0,.12)'; for (let i = 0; i < 6; i++) g.fillRect(rnd(0, w), 0, rnd(2, 10), hh); }, [1, 1]);
  T.brick = canvasTex(256, 256, (g, w, hh) => {
    g.fillStyle = '#4b3a34'; g.fillRect(0, 0, w, hh);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 8; x++) { const s = 90 + Math.random() * 50; g.fillStyle = `rgb(${s + 40},${s * 0.55},${s * 0.42})`; g.fillRect(x * 32 + (y % 2 ? 16 : 0) + 1, y * 16 + 1, 30, 14); g.fillRect(x * 32 + (y % 2 ? 16 : 0) + 1 - 256, y * 16 + 1, 30, 14); }
    noise(g, w, hh, 5000, 0.15);
  }, [1, 1]);
  const WALLS = [['#6b4a3e', '#3a2a24'], ['#7c7f86', '#4a4d54'], ['#a39780', '#6d6455'], ['#3f4a5e', '#262d3b'], ['#8a5a44', '#4c3226'], ['#5c6660', '#353c38']];
  T.facade = WALLS.map(([wall, trim]) => {
    const lit = [];
    const map = canvasTex(512, 512, (g, w, hh) => {
      g.fillStyle = wall; g.fillRect(0, 0, w, hh); noise(g, w, hh, 14000, 0.12);
      for (let r = 0; r < 4; r++) {
        g.fillStyle = trim; g.fillRect(0, r * 128, w, 7);
        for (let c = 0; c < 4; c++) {
          const x = c * 128 + 28, y = r * 128 + 30, on = Math.random() < 0.34;
          g.fillStyle = trim; g.fillRect(x - 5, y - 5, 82, 78);
          g.fillStyle = on ? ['#ffd58a', '#ffe9b8', '#bfe0ff', '#ffb86b'][Math.random() * 4 | 0] : '#10161f'; g.fillRect(x, y, 72, 68);
          if (!on) { const gr = g.createLinearGradient(x, y, x + 72, y + 68); gr.addColorStop(0, 'rgba(120,150,200,.22)'); gr.addColorStop(0.5, 'rgba(120,150,200,0)'); g.fillStyle = gr; g.fillRect(x, y, 72, 68); }
          else if (Math.random() < 0.5) { g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x, y, 72, rnd(14, 40)); }
          g.fillStyle = trim; g.fillRect(x + 34, y, 4, 68); g.fillRect(x, y + 32, 72, 3);
          if (on) lit.push([x, y]);
        }
      }
    }, [1, 1]);
    const emis = canvasTex(512, 512, (g, w, hh) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, hh); g.fillStyle = '#ffdca0'; for (const [x, y] of lit) g.fillRect(x, y, 72, 68); g.fillStyle = '#000'; for (const [x, y] of lit) { g.fillRect(x + 34, y, 4, 68); g.fillRect(x, y + 32, 72, 3); } }, [1, 1]);
    return { map, emis };
  });
  T.container = canvasTex(128, 128, (g, w, hh) => { for (let x = 0; x < w; x += 16) { const gr = g.createLinearGradient(x, 0, x + 16, 0); gr.addColorStop(0, '#fff'); gr.addColorStop(0.45, '#d5d5d5'); gr.addColorStop(0.5, '#8d8d8d'); gr.addColorStop(1, '#f4f4f4'); g.fillStyle = gr; g.fillRect(x, 0, 16, hh); } noise(g, w, hh, 1800, 0.25, 90); g.fillStyle = 'rgba(60,30,10,.25)'; for (let i = 0; i < 14; i++) g.fillRect(rnd(0, w), rnd(0, hh), rnd(2, 8), rnd(6, 30)); }, [5, 1]);
  T.wood = canvasTex(128, 128, (g, w, hh) => { g.fillStyle = '#8a643c'; g.fillRect(0, 0, w, hh); for (let y = 0; y < hh; y += 26) { g.fillStyle = `rgba(0,0,0,${rnd(0.05, 0.2)})`; g.fillRect(0, y, w, 24); g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(0, y + 24, w, 2); } g.strokeStyle = '#5c3f22'; g.lineWidth = 12; g.strokeRect(6, 6, w - 12, hh - 12); g.beginPath(); g.moveTo(8, 8); g.lineTo(w - 8, hh - 8); g.stroke(); noise(g, w, hh, 1500, 0.15, 80); }, [1, 1]);
  T.glow = canvasTex(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,.45)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
  return T;
}

function sign(text, color, w = 4, hh = 1) {
  const t = canvasTex(512, 128, (g) => {
    g.clearRect(0, 0, 512, 128);
    g.font = '700 92px "Barlow Condensed", "Arial Narrow", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.shadowColor = color; g.shadowBlur = 26; g.fillStyle = color; g.fillText(text, 256, 68); g.shadowBlur = 8; g.fillStyle = '#fff'; g.globalAlpha = 0.75; g.fillText(text, 256, 68);
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, hh), new THREE.MeshBasicMaterial({ map: t, transparent: true, toneMapped: false, depthWrite: false }));
  return m;
}

export async function buildWorld(scene, quality) {
  const hi = quality !== 'low';
  try { await document.fonts.load('700 64px "Barlow Condensed"'); } catch { /* Ersatzschrift */ }
  const T = textures();
  const world = { zones: [], lampLights: [], blink: [], signs: [] };
  const statics = new THREE.Group(); scene.add(statics);
  const add = (geo, m, x, y, z, opts = {}) => {
    const mesh = new THREE.Mesh(geo, m); mesh.position.set(x, y, z);
    if (opts.ry) mesh.rotation.y = opts.ry;
    mesh.castShadow = opts.cast !== false; mesh.receiveShadow = opts.recv !== false;
    statics.add(mesh); return mesh;
  };
  const B = (w, hh, d) => new THREE.BoxGeometry(w, hh, d);

  // Himmel: Abenddämmerung
  const skyTex = canvasTex(16, 512, (g, w, hh) => { const gr = g.createLinearGradient(0, 0, 0, hh); gr.addColorStop(0, '#0c1230'); gr.addColorStop(0.3, '#2a2a5c'); gr.addColorStop(0.44, '#8a4a6a'); gr.addColorStop(0.5, '#ff9a5c'); gr.addColorStop(0.53, '#ffcf8a'); gr.addColorStop(0.56, '#4a3a4a'); gr.addColorStop(1, '#201a22'); g.fillStyle = gr; g.fillRect(0, 0, w, hh); });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(600, 24, 16), new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, toneMapped: false }));
  scene.add(sky);
  const starGeo = new THREE.BufferGeometry(), sp = [];
  for (let i = 0; i < 500; i++) { const a = Math.random() * Math.PI * 2, e = rnd(0.25, 1.4); sp.push(Math.cos(a) * Math.cos(e) * 560, Math.sin(e) * 560, Math.sin(a) * Math.cos(e) * 560); }
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: '#cfd8ff', size: 1.6, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.7 })));
  scene.fog = new THREE.Fog('#5a4050', 35, 210);

  scene.add(new THREE.HemisphereLight('#8f9fd8', '#3a2c26', 1.25));
  const sun = new THREE.DirectionalLight('#ffb37a', 2.7); sun.position.set(-70, 42, 38); sun.target.position.set(0, 0, 0); scene.add(sun, sun.target);
  if (hi) {
    sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096);
    const c = sun.shadow.camera; c.left = -80; c.right = 80; c.top = 80; c.bottom = -80; c.near = 1; c.far = 220; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.06;
  }
  const fillL = new THREE.DirectionalLight('#6a7ad8', 0.7); fillL.position.set(50, 30, -40); scene.add(fillL);

  // Boden
  const ground = add(new THREE.PlaneGeometry(260, 260), new THREE.MeshStandardMaterial({ map: T.asphalt, roughness: 0.92, metalness: 0.02 }), 0, 0, 0, { cast: false });
  ground.rotation.x = -Math.PI / 2;
  const paint = new THREE.MeshBasicMaterial({ color: '#d8d8cf', transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const yellow = new THREE.MeshBasicMaterial({ color: '#e0b93a', transparent: true, opacity: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const flat = (w, d, m, x, z, ry = 0) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, d), m); p.rotation.x = -Math.PI / 2; p.rotation.z = ry; p.position.set(x, 0.015, z); statics.add(p); return p; };
  for (let x = -44; x <= 44; x += 6) if (Math.abs(x) > 6) { flat(2.6, 0.16, paint, x, 6.6); flat(2.6, 0.16, paint, x, -6.6); }
  for (let z = -52; z <= 52; z += 6) if (Math.abs(z) > 12) flat(0.16, 2.6, paint, 12.5, z), flat(0.16, 2.6, paint, -12.5, z);
  for (const s of [-1, 1]) { for (let i = 0; i < 7; i++) flat(0.5, 3.4, paint, s * 49, -7.5 + i * 2.5); flat(0.2, 22, yellow, s * 57.5, 0); flat(6, 0.2, yellow, s * 54.5, 11); flat(6, 0.2, yellow, s * 54.5, -11); }
  for (let i = 0; i < 5; i++) { flat(0.14, 4.6, paint, -36 + i * 2.6, -22.5); flat(0.14, 4.6, paint, 36 - i * 2.6, 22.5); }

  // Objekte
  const concrete = new THREE.MeshStandardMaterial({ map: T.concrete, roughness: 0.9 });
  const brick = (rx, ry) => { const t = T.brick.clone(); t.repeat.set(rx, ry); t.needsUpdate = true; return new THREE.MeshStandardMaterial({ map: t, roughness: 0.88 }); };
  const CONT = ['#b8442f', '#2f6fb8', '#3a8f5c', '#c9a227', '#8b9199', '#a8552b'];
  const CARS = ['#b02a2a', '#1f2a44', '#d8d8d8', '#2e6b4a', '#c98a1e', '#2a2a2e'];
  const NEON = [['KIOSK', '#d7ff3e'], ['BAR 24', '#ff4d9d'], ['WERKSTATT', '#4aa8ff'], ['DÖNER', '#ff9f2e'], ['HOTEL', '#b06cff'], ['TATTOO', '#3ee0d0'], ['LAGER 7', '#ff4d5a'], ['SPÄTI', '#3ee08a']];
  let neonI = 1;
  const roofM = mat('#22242a', 0.9);

  for (const b of MAP.boxes) {
    const cy = b.y + b.h / 2;
    switch (b.k) {
      case 'building': {
        const f = T.facade[b.v % T.facade.length];
        const side = (len) => { const m = f.map.clone(), e = f.emis.clone(); for (const t of [m, e]) { t.repeat.set(Math.max(1, Math.round(len / 13)), Math.max(0.5, b.h / 12.8)); t.needsUpdate = true; } return new THREE.MeshStandardMaterial({ map: m, emissiveMap: e, emissive: '#ffffff', emissiveIntensity: 1.5, roughness: 0.86 }); };
        const mx = side(b.d), mz = side(b.w);
        add(B(b.w, b.h, b.d), [mx, mx, roofM, roofM, mz, mz], b.x, cy, b.z);
        // Sockel mit Schaufenstern, Dachkante, Aufbauten
        add(B(b.w + 0.24, 0.5, b.d + 0.24), mat('#1b1c20', 0.8), b.x, 0.25, b.z, { cast: false });
        add(B(b.w + 0.5, 0.35, b.d + 0.5), mat('#2b2d33', 0.85), b.x, b.h + 0.17, b.z);
        add(B(b.w + 2.4, 0.06, b.d + 2.4), mat('#5a5c61', 0.95), b.x, 0.03, b.z, { cast: false });
        add(B(2.2, 1.1, 1.6), mat('#7d838c', 0.5, 0.6), b.x + b.w * 0.2, b.h + 0.9, b.z - b.d * 0.15);
        add(B(1.2, 0.8, 1.2), mat('#6a7078', 0.5, 0.6), b.x - b.w * 0.25, b.h + 0.75, b.z + b.d * 0.2);
        const ant = add(new THREE.CylinderGeometry(0.05, 0.07, 4.5, 6), mat('#30333a', 0.6, 0.6), b.x - b.w * 0.3, b.h + 2.6, b.z - b.d * 0.3);
        const bl = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: '#ff2a2a', blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); bl.scale.set(1.6, 1.6, 1); bl.position.set(ant.position.x, b.h + 4.9, ant.position.z); scene.add(bl); world.blink.push(bl);
        // Leuchtreklame auf der Seite zur Kartenmitte
        const [txt, col] = NEON[neonI++ % NEON.length];
        const s = sign(txt, col, Math.min(6, b.w * 0.5), 1.4);
        const toX = Math.abs(b.x) > Math.abs(b.z);
        if (toX) { s.position.set(b.x - Math.sign(b.x) * (b.w / 2 + 0.08), 4.2, b.z); s.rotation.y = -Math.sign(b.x) * Math.PI / 2; }
        else { s.position.set(b.x, 4.2, b.z - Math.sign(b.z) * (b.d / 2 + 0.08)); s.rotation.y = b.z > 0 ? Math.PI : 0; }
        scene.add(s); world.signs.push(s);
        const pl = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: col, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.5 })); pl.scale.set(9, 5, 1); pl.position.copy(s.position); scene.add(pl);
        // Tür
        const door = mat('#15171b', 0.5, 0.4);
        if (toX) add(B(0.12, 2.3, 1.3), door, b.x - Math.sign(b.x) * (b.w / 2 + 0.03), 1.15, b.z + 2.4); else add(B(1.3, 2.3, 0.12), door, b.x + 2.4, 1.15, b.z - Math.sign(b.z) * (b.d / 2 + 0.03));
        break;
      }
      case 'container': {
        const long = b.w > b.d, col = CONT[b.v % CONT.length];
        const rib = T.container.clone(); rib.needsUpdate = true;
        const ms = new THREE.MeshStandardMaterial({ map: rib, color: col, roughness: 0.55, metalness: 0.35 });
        const me = new THREE.MeshStandardMaterial({ color: col, roughness: 0.6, metalness: 0.3 });
        add(B(b.w, b.h, b.d), long ? [me, me, me, me, ms, ms] : [ms, ms, me, me, me, me], b.x, cy, b.z);
        const frame = mat('#2a2c30', 0.6, 0.5);
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(B(0.12, b.h + 0.02, 0.12), frame, b.x + sx * (b.w / 2 - 0.05), cy, b.z + sz * (b.d / 2 - 0.05));
        for (const s of [-1, 1]) { // Türstangen an den Stirnseiten
          for (const o of [-0.5, 0.5]) { if (long) add(B(0.05, b.h * 0.86, 0.05), frame, b.x + s * (b.w / 2 + 0.03), cy, b.z + o); else add(B(0.05, b.h * 0.86, 0.05), frame, b.x + o, cy, b.z + s * (b.d / 2 + 0.03)); }
        }
        break;
      }
      case 'car': {
        const long = b.w > b.d, g = new THREE.Group(); g.position.set(b.x, 0, b.z); if (!long) g.rotation.y = Math.PI / 2; statics.add(g);
        const L = Math.max(b.w, b.d), W = Math.min(b.w, b.d), body = mat(CARS[b.v % CARS.length], 0.32, 0.55), dark = mat('#101114', 0.6, 0.2), glass = mat('#0c1722', 0.08, 0.8);
        const p = (geo, m, x, y, z) => { const me = new THREE.Mesh(geo, m); me.position.set(x, y, z); me.castShadow = true; me.receiveShadow = true; g.add(me); return me; };
        p(B(L, 0.55, W), body, 0, 0.58, 0); p(B(L * 0.98, 0.14, W * 1.02), dark, 0, 0.3, 0);
        p(B(L * 0.5, 0.52, W * 0.9), body, -L * 0.04, 1.1, 0); p(B(L * 0.52, 0.4, W * 0.92), glass, -L * 0.04, 1.08, 0);
        p(B(L * 0.46, 0.06, W * 0.86), body, -L * 0.04, 1.38, 0);
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const wh = p(new THREE.CylinderGeometry(0.34, 0.34, 0.24, 14), dark, sx * L * 0.31, 0.34, sz * (W / 2 - 0.08)); wh.rotation.x = Math.PI / 2; const rim = p(new THREE.CylinderGeometry(0.19, 0.19, 0.26, 10), mat('#9aa0a8', 0.3, 0.8), sx * L * 0.31, 0.34, sz * (W / 2 - 0.08)); rim.rotation.x = Math.PI / 2; }
        for (const sz of [-1, 1]) { p(B(0.06, 0.14, 0.34), mat('#fff6d8', 0.3, 0, { emissive: '#fff0c0', emissiveIntensity: 1.6 }), L / 2, 0.66, sz * W * 0.32); p(B(0.06, 0.12, 0.34), mat('#ff2a2a', 0.4, 0, { emissive: '#ff1a1a', emissiveIntensity: 1.8 }), -L / 2, 0.68, sz * W * 0.32); }
        break;
      }
      case 'barrier': {
        const long = b.w > b.d;
        add(B(b.w, b.h * 0.45, b.d), concrete, b.x, b.h * 0.225, b.z);
        add(B(long ? b.w : b.w * 0.5, b.h * 0.55, long ? b.d * 0.5 : b.d), concrete, b.x, b.h * 0.725, b.z);
        add(B(long ? b.w * 0.96 : b.w * 0.52, 0.12, long ? b.d * 0.52 : b.d * 0.96), mat('#e0b93a', 0.7), b.x, b.h * 0.8, b.z, { cast: false });
        break;
      }
      case 'crate': add(B(b.w, b.h, b.d), new THREE.MeshStandardMaterial({ map: T.wood, roughness: 0.8 }), b.x, cy, b.z, { ry: 0 }); break;
      case 'dumpster': add(B(b.w, b.h * 0.86, b.d), mat('#2d5a3f', 0.6, 0.3), b.x, b.h * 0.43, b.z); add(B(b.w + 0.08, 0.1, b.d + 0.08), mat('#1c3a28', 0.6, 0.3), b.x, b.h * 0.92, b.z); break;
      case 'cover': { const m = brick(Math.max(b.w, b.d) / 2, b.h / 2); add(B(b.w, b.h, b.d), m, b.x, cy, b.z); add(B(b.w + 0.1, 0.1, b.d + 0.1), concrete, b.x, b.h + 0.05, b.z); break; }
      case 'kiosk': {
        add(B(b.w, b.h, b.d), mat('#2a2f3a', 0.6, 0.2), b.x, cy, b.z);
        add(B(b.w + 1.4, 0.16, b.d + 1.4), mat('#16181d', 0.6, 0.3), b.x, b.h + 0.08, b.z);
        add(B(b.w + 0.06, 0.18, b.d + 0.06), mat('#d7ff3e', 0.4, 0, { emissive: '#d7ff3e', emissiveIntensity: 2.2 }), b.x, b.h - 0.35, b.z, { cast: false });
        add(B(b.w + 0.04, 1.1, b.d + 0.04), mat('#fff3c4', 0.4, 0, { emissive: '#ffe9a8', emissiveIntensity: 0.9 }), b.x, 1.55, b.z, { cast: false });
        for (let i = 0; i < 4; i++) { const s = sign('KIOSK', '#d7ff3e', 2.6, 0.65); const a = i * Math.PI / 2; s.position.set(b.x + Math.sin(a) * (b.w / 2 + 0.72), b.h + 0.55, b.z + Math.cos(a) * (b.d / 2 + 0.72)); s.rotation.y = a; scene.add(s); }
        if (hi) { const l = new THREE.PointLight('#e8ff9a', 26, 20, 1.8); l.position.set(b.x, b.h + 1.6, b.z); scene.add(l); }
        break;
      }
      case 'wall': { const m = brick(Math.max(b.w, b.d) / 3, 2); add(B(b.w, b.h, b.d), m, b.x, cy, b.z); add(B(b.w + 0.2, 0.25, b.d + 0.2), concrete, b.x, b.h + 0.12, b.z); break; }
    }
  }

  // Schriftzüge der Gangs an den Mauern
  const tag = (text, color, x, y, z, ry, w = 5) => { const s = sign(text, color, w, w / 4); s.material.opacity = 0.85; s.position.set(x, y, z); s.rotation.y = ry; scene.add(s); };
  tag('NORDKAI', '#3ee08a', -59.4, 2.6, -22, Math.PI / 2, 7); tag('KEIN DURCHGANG', '#ff4d5a', 59.4, 2.6, 22, -Math.PI / 2, 8);
  tag('REVIER', '#d7ff3e', -46.65, 1.3, 0, Math.PI / 2, 4.4); tag('REVIER', '#d7ff3e', 46.65, 1.3, 0, -Math.PI / 2, 4.4);
  tag('HAFEN 9', '#4aa8ff', 20, 2.8, -59.4, 0, 7); tag('SÜDKAI', '#ff9f2e', -20, 2.8, 59.4, Math.PI, 7);

  // Laternen
  const pole = mat('#2a2d33', 0.5, 0.7), lampM = mat('#fff1cc', 0.3, 0, { emissive: '#ffd89a', emissiveIntensity: 3 });
  const poolM = new THREE.MeshBasicMaterial({ map: T.glow, color: '#ffb866', transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false });
  MAP.lamps.forEach(([x, z], i) => {
    add(new THREE.CylinderGeometry(0.07, 0.1, 6, 8), pole, x, 3, z);
    add(B(1.3, 0.08, 0.1), pole, x + 0.6, 6, z); add(B(0.5, 0.1, 0.24), lampM, x + 1.1, 5.92, z, { cast: false });
    const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: '#ffc27a', blending: THREE.AdditiveBlending, depthWrite: false })); gl.scale.set(3.4, 3.4, 1); gl.position.set(x + 1.1, 5.85, z); scene.add(gl);
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(15, 15), poolM); pool.rotation.x = -Math.PI / 2; pool.position.set(x + 1.1, 0.03, z); scene.add(pool);
    if (hi && i < 8) { const l = new THREE.PointLight('#ffb866', 40, 22, 1.8); l.position.set(x + 1.1, 5.6, z); scene.add(l); }
  });

  // Reviere
  for (const z of MAP.zones) {
    const ringM = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false, toneMapped: false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(z.r - 0.22, z.r, 64), ringM); ring.rotation.x = -Math.PI / 2; ring.position.set(z.x, 0.04, z.z); scene.add(ring);
    const fillM = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.07, depthWrite: false });
    const fill = new THREE.Mesh(new THREE.CircleGeometry(z.r - 0.22, 48), fillM); fill.rotation.x = -Math.PI / 2; fill.position.set(z.x, 0.035, z.z); scene.add(fill);
    const wallM = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.1, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(z.r, z.r, 1.4, 48, 1, true), wallM); wall.position.set(z.x, 0.7, z.z); scene.add(wall);
    const cv = document.createElement('canvas'); cv.width = cv.height = 128;
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, depthWrite: false, fog: false, toneMapped: false })); label.position.set(z.x, 7.5, z.z); label.scale.set(2.6, 2.6, 1); label.renderOrder = 10; scene.add(label);
    const zone = { ringM, fillM, wallM, label, cv, tex, color: '' };
    zone.set = (color) => {
      if (zone.color === color) return; zone.color = color;
      ringM.color.set(color); fillM.color.set(color); wallM.color.set(color);
      const g = cv.getContext('2d'); g.clearRect(0, 0, 128, 128);
      g.fillStyle = 'rgba(10,11,14,.8)'; g.beginPath(); g.roundRect(14, 14, 100, 100, 22); g.fill(); g.lineWidth = 7; g.strokeStyle = color; g.stroke();
      g.fillStyle = color; g.font = '700 78px "Barlow Condensed", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(z.id, 64, 70);
      tex.needsUpdate = true;
    };
    zone.set('#e8eaee');
    world.zones.push(zone);
  }

  // Kulisse: Skyline und Hafenkräne hinter der Mauer
  const far = T.facade[3];
  for (let i = 0; i < 46; i++) {
    const a = (i / 46) * Math.PI * 2 + rnd(-0.05, 0.05), r = rnd(84, 150), w = rnd(10, 26), hh = rnd(14, 52);
    const m = far.map.clone(), e = far.emis.clone(); for (const t of [m, e]) { t.repeat.set(Math.round(w / 9), hh / 11); t.needsUpdate = true; }
    const mm = new THREE.MeshStandardMaterial({ map: m, emissiveMap: e, emissive: '#ffffff', emissiveIntensity: 1.6, roughness: 0.9, color: '#8a8f9c' });
    add(B(w, hh, w), mm, Math.cos(a) * r, hh / 2, Math.sin(a) * r, { cast: false, recv: false, ry: rnd(0, 1) });
  }
  const craneM = mat('#c9772a', 0.6, 0.4);
  for (const [x, z, ry] of [[-78, -30, 0.3], [82, 44, 2.2], [30, -84, 1.2]]) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g);
    const p = (geo, px, py, pz) => { const me = new THREE.Mesh(geo, craneM); me.position.set(px, py, pz); g.add(me); };
    p(B(1.4, 38, 1.4), -5, 19, -5); p(B(1.4, 38, 1.4), 5, 19, -5); p(B(1.4, 38, 1.4), -5, 19, 5); p(B(1.4, 38, 1.4), 5, 19, 5);
    p(B(12, 1.6, 12), 0, 38, 0); p(B(60, 2.2, 3), 14, 41, 0); p(B(3, 12, 3), 0, 45, 0);
    const bl = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: '#ff2a2a', blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); bl.scale.set(5, 5, 1); bl.position.set(x, 52, z); scene.add(bl); world.blink.push(bl);
  }

  statics.traverse((o) => { o.matrixAutoUpdate = false; o.updateMatrix(); });
  world.glow = T.glow;
  world.update = (t) => {
    const on = Math.sin(t * 2.2) > 0.2 ? 1 : 0.15;
    for (const b of world.blink) b.material.opacity = on;
    for (let i = 0; i < world.signs.length; i++) world.signs[i].material.opacity = (i === 2 && Math.sin(t * 31) > 0.86 && Math.sin(t * 3) > 0.5) ? 0.3 : 1;
  };
  return world;
}
