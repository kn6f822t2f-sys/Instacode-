// Kleine 3D-Bühne für Waffen und Figuren (Startseite, Arsenal, Anmeldung).
import * as THREE from '/vendor/three/three.module.js';
import { buildWeapon, buildCharacter, animateCharacter, makeEnvironment } from '/js/models.js';
import { CHARACTERS } from '/shared/data.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

export function createStage(canvas, { fov = 32, drag = true, accent = '#d7ff3e' } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(fov, 1, 0.05, 100);
  scene.environment = makeEnvironment(renderer); scene.environmentIntensity = 1.5;
  scene.add(new THREE.HemisphereLight('#aab8d8', '#1a1410', 1.1));
  const key = new THREE.DirectionalLight('#fff1dd', 3.2); key.position.set(3, 5, 4); key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024); key.shadow.camera.left = -4; key.shadow.camera.right = 4; key.shadow.camera.top = 4; key.shadow.camera.bottom = -4; key.shadow.bias = -0.0004; key.shadow.normalBias = 0.03;
  scene.add(key);
  const rim = new THREE.DirectionalLight(accent, 2.4); rim.position.set(-4, 2, -4); scene.add(rim);
  const fill = new THREE.PointLight('#4aa8ff', 6, 12); fill.position.set(-2.5, 1, 2.5); scene.add(fill);
  const pivot = new THREE.Group(); scene.add(pivot);
  const stage = { renderer, scene, camera, pivot, spin: 0.35, tick: null, running: false, yaw: 0, tilt: 0 };

  function resize() {
    const w = canvas.clientWidth, hh = canvas.clientHeight;
    if (!w || !hh) return;
    renderer.setSize(w, hh, false); camera.aspect = w / hh; camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(canvas); resize();

  let dragging = false, lx = 0, ly = 0, idle = 0;
  if (drag) {
    canvas.addEventListener('pointerdown', (e) => { dragging = true; lx = e.clientX; ly = e.clientY; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', (e) => { if (!dragging) return; stage.yaw += (e.clientX - lx) * 0.01; stage.tilt = Math.max(-0.5, Math.min(0.5, stage.tilt + (e.clientY - ly) * 0.005)); lx = e.clientX; ly = e.clientY; idle = 2; });
    canvas.addEventListener('pointerup', () => { dragging = false; });
  }
  let last = performance.now(), visible = true;
  new IntersectionObserver((es) => { visible = es[0].isIntersecting; if (visible && !stage.running) loop(); }).observe(canvas);
  function loop() {
    if (!visible || document.hidden) { stage.running = false; return; }
    stage.running = true;
    const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now;
    idle = Math.max(0, idle - dt);
    if (!dragging && idle <= 0 && !reduced) stage.yaw += dt * stage.spin;
    pivot.rotation.y = stage.yaw; pivot.rotation.x = stage.tilt;
    stage.tick?.(dt, now / 1000);
    renderer.render(scene, camera);
    if (!reduced || dragging || idle > 0) requestAnimationFrame(loop); else { stage.running = false; setTimeout(() => { last = performance.now(); loop(); }, 400); }
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !stage.running) { last = performance.now(); loop(); } });
  loop();

  stage.clear = () => { while (pivot.children.length) pivot.remove(pivot.children[0]); };
  stage.showWeapon = (id) => {
    stage.clear();
    const g = buildWeapon(id);
    const boxB = new THREE.Box3().setFromObject(g), c = boxB.getCenter(new THREE.Vector3()), size = boxB.getSize(new THREE.Vector3());
    g.position.sub(c); g.rotation.y = 0;
    const holder = new THREE.Group(); holder.add(g); holder.rotation.y = Math.PI / 2; pivot.add(holder);
    const dist = Math.max(size.z, size.y * 2.4) * 1.5 + 0.12;
    camera.position.set(0, size.y * 0.3, dist); camera.lookAt(0, 0, 0);
    stage.spin = 0.45; stage.tick = (dt, t) => { holder.position.y = Math.sin(t * 1.3) * 0.012; };
    if (!stage.touched) { stage.yaw = -0.5; stage.tilt = 0.12; }
  };
  stage.showCharacter = (id, weapon = 'falke') => {
    stage.clear();
    const ch = buildCharacter(id, { weapon });
    ch.rotation.y = Math.PI; ch.position.y = -0.95; pivot.add(ch);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.8, 0.05, 40), new THREE.MeshStandardMaterial({ color: '#15181e', roughness: 0.5, metalness: 0.4 }));
    disc.position.y = -0.975; disc.receiveShadow = true; pivot.add(disc);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.012, 8, 60), new THREE.MeshBasicMaterial({ color: ch.userData.c.accent }));
    ring.rotation.x = Math.PI / 2; ring.position.y = -0.95; pivot.add(ring);
    camera.position.set(0, 0.2, 4.9); camera.lookAt(0, 0, 0);
    stage.spin = 0.4; stage.tick = (dt) => animateCharacter(ch, dt, { speed: 0 });
    if (!stage.touched) { stage.yaw = 0.5; stage.tilt = 0; }
  };
  // Aufstellung mehrerer Figuren als Kulisse
  stage.showLineup = (ids = CHARACTERS.map((c) => c.id), offsetX = 0) => {
    stage.clear();
    scene.fog = new THREE.Fog('#0a0b0e', 6, 16);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ color: '#0d0f13', roughness: 0.35, metalness: 0.6 }));
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
    const weapons = ['falke', 'adler', 'baer', 'wespe', 'wolf', 'loewe', 'falke', 'wespe'];
    const chars = ids.map((id, i) => {
      const ch = buildCharacter(id, { weapon: weapons[i % weapons.length] });
      const col = i - (ids.length - 1) / 2;
      ch.position.set(col * 0.95 + offsetX, 0, -Math.abs(col) * 0.55 - (i % 2) * 0.5);
      ch.rotation.y = Math.PI - col * 0.08;
      pivot.add(ch); return ch;
    });
    for (let i = 0; i < 5; i++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 5 + i, 0.06), new THREE.MeshBasicMaterial({ color: i % 2 ? '#4aa8ff' : accent }));
      bar.position.set(-5 + i * 2.6 + offsetX, 2.5, -6 - (i % 3)); pivot.add(bar);
    }
    const base = new THREE.Vector3(offsetX - 0.4, 1.35, 5.4);
    camera.position.copy(base); camera.lookAt(offsetX, 1.05, 0);
    let mx = 0, my = 0;
    addEventListener('pointermove', (e) => { mx = e.clientX / innerWidth - 0.5; my = e.clientY / innerHeight - 0.5; });
    stage.spin = 0;
    stage.tick = (dt, t) => {
      chars.forEach((ch) => animateCharacter(ch, dt, { speed: 0 }));
      camera.position.x += (base.x + mx * 0.9 + Math.sin(t * 0.25) * 0.25 - camera.position.x) * 0.04;
      camera.position.y += (base.y - my * 0.35 - camera.position.y) * 0.04;
      camera.lookAt(offsetX, 1.05, 0);
    };
  };
  return stage;
}
