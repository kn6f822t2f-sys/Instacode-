// Prozedural gebaute 3D-Modelle: Waffen und Figuren. Keine externen Dateien nötig.
import * as THREE from '/vendor/three/three.module.js';
import { charById } from '/shared/data.js';

const matCache = new Map();
export function mat(color, rough = 0.6, metal = 0, extra) {
  const key = color + '|' + rough + '|' + metal + '|' + (extra ? JSON.stringify(extra) : '');
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra }));
  return matCache.get(key);
}
const M = {
  steel: () => mat('#5d626d', 0.34, 0.55),
  dark: () => mat('#383c45', 0.42, 0.35),
  poly: () => mat('#30343c', 0.62, 0.05),
  polyTan: () => mat('#6b5a44', 0.85, 0.05),
  silver: () => mat('#c3c8d1', 0.26, 0.7),
  wood: () => mat('#6a3f22', 0.62, 0.05),
  woodDark: () => mat('#4a2a16', 0.6, 0.05),
  brass: () => mat('#b08a3a', 0.35, 0.9),
  glass: () => mat('#0b1a2a', 0.08, 0.9),
  dot: () => mat('#ff2a2a', 0.4, 0, { emissive: '#ff2a2a', emissiveIntensity: 3 }),
};

function box(g, w, hh, d, m, x = 0, y = 0, z = 0, rx = 0, rz = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, hh, d), m);
  mesh.position.set(x, y, z); mesh.rotation.x = rx; mesh.rotation.z = rz;
  mesh.castShadow = true; g.add(mesh); return mesh;
}
// Zylinder entlang der Z-Achse (Laufrichtung)
function cyl(g, r, len, m, x = 0, y = 0, z = 0, seg = 14, r2) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r2 ?? r, r, len, seg), m);
  mesh.rotation.x = Math.PI / 2; mesh.position.set(x, y, z); mesh.castShadow = true; g.add(mesh); return mesh;
}
function rail(g, len, x, y, z, m) {
  box(g, 0.022, 0.008, len, m, x, y, z);
  const n = Math.floor(len / 0.012);
  for (let i = 0; i < n; i += 2) box(g, 0.026, 0.006, 0.006, m, x, y + 0.006, z - len / 2 + 0.006 + i * 0.012);
}
function redDot(g, y, z) {
  box(g, 0.034, 0.012, 0.06, M.dark(), 0, y, z);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.017, 0.0035, 8, 20), M.dark());
  ring.position.set(0, y + 0.028, z - 0.02); g.add(ring);
  const ring2 = ring.clone(); ring2.position.z = z + 0.02; g.add(ring2);
  box(g, 0.04, 0.006, 0.05, M.dark(), 0, y + 0.047, z);
  box(g, 0.004, 0.004, 0.004, M.dot(), 0, y + 0.028, z - 0.02);
}

// Laufmündung zeigt nach -Z. Ursprung = Griffoberkante/Abzug.
const BUILDERS = {
  kobra(g) {
    const slide = box(g, 0.03, 0.034, 0.2, M.steel(), 0, 0.034, -0.045);
    for (let i = 0; i < 6; i++) box(g, 0.032, 0.026, 0.004, M.dark(), 0, 0.036, 0.022 + i * 0.008);
    box(g, 0.028, 0.022, 0.16, M.poly(), 0, 0.007, -0.03);
    box(g, 0.02, 0.012, 0.05, M.poly(), 0, -0.004, -0.1);
    box(g, 0.029, 0.115, 0.048, M.poly(), 0, -0.058, 0.03, 0.22);
    box(g, 0.031, 0.012, 0.05, M.dark(), 0, -0.118, 0.043, 0.22).userData.mag = true;
    box(g, 0.006, 0.006, 0.05, M.poly(), 0, -0.026, -0.03); box(g, 0.006, 0.03, 0.006, M.poly(), 0, -0.014, -0.055);
    box(g, 0.005, 0.02, 0.008, M.steel(), 0, -0.012, -0.022, -0.3);
    cyl(g, 0.007, 0.02, M.dark(), 0, 0.034, -0.152);
    box(g, 0.004, 0.008, 0.006, M.dark(), 0, 0.055, -0.135); box(g, 0.016, 0.008, 0.006, M.dark(), 0, 0.055, 0.045);
    g.userData = { muzzle: new THREE.Vector3(0, 0.034, -0.165), sightY: 0.062, len: 0.2, hold: [0.02, -0.03, -0.1], slide };
  },
  loewe(g) {
    const slide = box(g, 0.036, 0.042, 0.25, M.silver(), 0, 0.04, -0.07);
    for (let i = 0; i < 5; i++) box(g, 0.038, 0.03, 0.005, mat('#8b9099', 0.4, 0.9), 0, 0.042, 0.02 + i * 0.01);
    box(g, 0.03, 0.02, 0.1, M.silver(), 0, 0.068, -0.14);
    box(g, 0.032, 0.026, 0.18, M.silver(), 0, 0.008, -0.03);
    box(g, 0.034, 0.13, 0.055, M.poly(), 0, -0.065, 0.035, 0.2);
    box(g, 0.03, 0.1, 0.05, M.woodDark(), 0.004, -0.06, 0.035, 0.2);
    box(g, 0.036, 0.012, 0.058, M.silver(), 0, -0.132, 0.05, 0.2).userData.mag = true;
    box(g, 0.006, 0.006, 0.055, M.silver(), 0, -0.03, -0.035); box(g, 0.006, 0.034, 0.006, M.silver(), 0, -0.016, -0.062);
    cyl(g, 0.009, 0.03, M.dark(), 0, 0.04, -0.205);
    box(g, 0.005, 0.01, 0.008, M.dark(), 0, 0.084, -0.18); box(g, 0.018, 0.01, 0.008, M.dark(), 0, 0.066, 0.05);
    g.userData = { muzzle: new THREE.Vector3(0, 0.04, -0.225), sightY: 0.09, len: 0.27, hold: [0.02, -0.03, -0.12], slide };
  },
  wespe(g) {
    box(g, 0.046, 0.062, 0.3, M.dark(), 0, 0.03, -0.08);
    box(g, 0.042, 0.03, 0.12, M.poly(), 0, -0.006, 0.0);
    cyl(g, 0.019, 0.16, M.poly(), 0, 0.03, -0.3, 10);
    cyl(g, 0.011, 0.05, M.steel(), 0, 0.03, -0.4);
    for (let i = 0; i < 4; i++) box(g, 0.05, 0.01, 0.012, M.steel(), 0, 0.03, -0.25 - i * 0.03);
    box(g, 0.032, 0.11, 0.045, M.poly(), 0, -0.07, 0.035, 0.2);
    const mag = box(g, 0.026, 0.2, 0.038, M.steel(), 0, -0.12, -0.075, 0.06); mag.userData.mag = true;
    box(g, 0.03, 0.09, 0.03, M.poly(), 0, -0.05, -0.22, -0.1);
    box(g, 0.006, 0.006, 0.06, M.poly(), 0, -0.03, -0.035);
    box(g, 0.008, 0.008, 0.2, M.steel(), 0.022, 0.03, 0.17); box(g, 0.008, 0.008, 0.2, M.steel(), -0.022, 0.03, 0.17);
    box(g, 0.056, 0.07, 0.016, M.poly(), 0, 0.015, 0.275);
    rail(g, 0.24, 0, 0.065, -0.08, M.dark());
    redDot(g, 0.078, -0.04);
    box(g, 0.012, 0.012, 0.03, M.steel(), -0.03, 0.045, -0.15);
    g.userData = { muzzle: new THREE.Vector3(0, 0.03, -0.43), sightY: 0.106, len: 0.6, hold: [0, -0.05, -0.22] };
  },
  falke(g) {
    box(g, 0.05, 0.05, 0.22, M.dark(), 0, 0.04, -0.04);
    box(g, 0.046, 0.045, 0.19, M.poly(), 0, -0.004, -0.01);
    box(g, 0.01, 0.022, 0.07, M.steel(), 0.027, 0.042, -0.04);
    const hg = box(g, 0.052, 0.054, 0.3, M.poly(), 0, 0.04, -0.3);
    for (let i = 0; i < 6; i++) { box(g, 0.056, 0.012, 0.03, M.dark(), 0, 0.04, -0.18 - i * 0.045); }
    rail(g, 0.5, 0, 0.07, -0.19, M.dark());
    cyl(g, 0.0095, 0.22, M.steel(), 0, 0.04, -0.55);
    cyl(g, 0.014, 0.05, M.dark(), 0, 0.04, -0.66, 8);
    box(g, 0.012, 0.04, 0.012, M.dark(), 0, 0.068, -0.5);
    const mag = new THREE.Group(); mag.userData.mag = true; g.add(mag);
    box(mag, 0.026, 0.1, 0.06, M.steel(), 0, -0.075, -0.075, 0.12);
    box(mag, 0.026, 0.09, 0.06, M.steel(), 0, -0.155, -0.092, 0.3);
    box(g, 0.034, 0.11, 0.045, M.poly(), 0, -0.075, 0.055, 0.3);
    box(g, 0.006, 0.006, 0.06, M.poly(), 0, -0.032, 0.0);
    cyl(g, 0.016, 0.2, M.dark(), 0, 0.04, 0.17);
    box(g, 0.044, 0.11, 0.17, M.poly(), 0, 0.012, 0.28);
    box(g, 0.05, 0.13, 0.02, mat('#101113', 0.95, 0), 0, 0.012, 0.37);
    box(g, 0.02, 0.015, 0.04, M.steel(), 0, 0.066, 0.07);
    redDot(g, 0.082, -0.03);
    box(g, 0.03, 0.1, 0.035, M.poly(), 0, -0.04, -0.36, -0.12);
    g.userData = { muzzle: new THREE.Vector3(0, 0.04, -0.69), sightY: 0.11, len: 1.0, hold: [0, -0.02, -0.34], hg };
  },
  wolf(g) {
    box(g, 0.046, 0.06, 0.26, M.steel(), 0, 0.03, -0.05);
    box(g, 0.042, 0.02, 0.24, M.dark(), 0, 0.068, -0.05);
    box(g, 0.05, 0.05, 0.22, M.wood(), 0, 0.02, -0.3);
    box(g, 0.04, 0.03, 0.2, M.wood(), 0, 0.066, -0.3);
    cyl(g, 0.009, 0.3, M.steel(), 0, 0.03, -0.55);
    cyl(g, 0.008, 0.18, M.steel(), 0, 0.066, -0.47);
    box(g, 0.02, 0.05, 0.02, M.steel(), 0, 0.055, -0.57);
    box(g, 0.012, 0.045, 0.012, M.steel(), 0, 0.07, -0.66); box(g, 0.03, 0.01, 0.012, M.steel(), 0, 0.09, -0.66);
    cyl(g, 0.013, 0.04, M.dark(), 0, 0.03, -0.71, 8);
    const mag = new THREE.Group(); mag.userData.mag = true; g.add(mag);
    box(mag, 0.028, 0.09, 0.065, M.steel(), 0, -0.04, -0.1, 0.15);
    box(mag, 0.028, 0.09, 0.065, M.steel(), 0, -0.115, -0.122, 0.4);
    box(mag, 0.028, 0.08, 0.065, M.steel(), 0, -0.18, -0.165, 0.68);
    box(g, 0.032, 0.11, 0.042, M.woodDark(), 0, -0.065, 0.06, 0.32);
    box(g, 0.006, 0.006, 0.06, M.steel(), 0, -0.03, 0.005);
    box(g, 0.042, 0.075, 0.3, M.wood(), 0, 0.0, 0.25, -0.12);
    box(g, 0.046, 0.12, 0.02, M.steel(), 0, -0.02, 0.4, -0.12);
    box(g, 0.03, 0.02, 0.05, M.steel(), 0, 0.082, -0.02);
    box(g, 0.012, 0.012, 0.03, M.steel(), 0.03, 0.045, -0.02);
    g.userData = { muzzle: new THREE.Vector3(0, 0.03, -0.73), sightY: 0.1, len: 1.05, hold: [0, -0.03, -0.32] };
  },
  baer(g) {
    box(g, 0.05, 0.07, 0.24, M.dark(), 0, 0.025, -0.02);
    cyl(g, 0.013, 0.56, M.steel(), 0, 0.045, -0.42);
    cyl(g, 0.013, 0.44, M.dark(), 0, 0.013, -0.36);
    const pump = box(g, 0.05, 0.045, 0.16, M.poly(), 0, 0.013, -0.34);
    for (let i = 0; i < 6; i++) box(g, 0.054, 0.035, 0.008, mat('#111215', 0.9, 0), 0, 0.013, -0.4 + i * 0.024);
    box(g, 0.034, 0.1, 0.045, M.poly(), 0, -0.06, 0.1, 0.45);
    box(g, 0.044, 0.09, 0.28, M.poly(), 0, -0.005, 0.26, -0.14);
    box(g, 0.05, 0.13, 0.022, mat('#101113', 0.95, 0), 0, -0.03, 0.4, -0.14);
    box(g, 0.006, 0.006, 0.06, M.steel(), 0, -0.022, 0.035);
    box(g, 0.006, 0.014, 0.008, M.brass(), 0, 0.064, -0.68);
    box(g, 0.01, 0.02, 0.06, M.steel(), 0.027, 0.03, -0.03);
    g.userData = { muzzle: new THREE.Vector3(0, 0.045, -0.71), sightY: 0.075, len: 1.1, hold: [0, -0.02, -0.34], pump };
  },
  adler(g) {
    box(g, 0.05, 0.055, 0.3, M.dark(), 0, 0.03, -0.05);
    cyl(g, 0.012, 0.62, M.steel(), 0, 0.035, -0.5, 14, 0.0095);
    cyl(g, 0.017, 0.07, M.dark(), 0, 0.035, -0.84, 8);
    box(g, 0.052, 0.05, 0.34, M.polyTan(), 0, 0.0, -0.3);
    box(g, 0.05, 0.085, 0.36, M.polyTan(), 0, -0.012, 0.27, -0.08);
    box(g, 0.04, 0.03, 0.14, M.polyTan(), 0, 0.05, 0.26);
    box(g, 0.054, 0.13, 0.022, mat('#101113', 0.95, 0), 0, -0.03, 0.455, -0.08);
    box(g, 0.034, 0.1, 0.045, M.polyTan(), 0, -0.065, 0.09, 0.35);
    box(g, 0.03, 0.07, 0.07, M.steel(), 0, -0.05, -0.06).userData.mag = true;
    const bolt = new THREE.Group(); g.add(bolt);
    cyl(bolt, 0.006, 0.05, M.silver(), 0.045, 0.03, 0.06).rotation.set(0, 0, Math.PI / 2.6);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.012, 10, 8), M.dark()); knob.position.set(0.068, 0.018, 0.06); bolt.add(knob);
    // Zielfernrohr
    cyl(g, 0.02, 0.26, M.dark(), 0, 0.1, -0.06, 16);
    cyl(g, 0.03, 0.08, M.dark(), 0, 0.1, -0.22, 16, 0.02);
    cyl(g, 0.026, 0.06, M.dark(), 0, 0.1, 0.09, 16);
    cyl(g, 0.027, 0.004, M.glass(), 0, 0.1, -0.262, 16);
    cyl(g, 0.022, 0.004, M.glass(), 0, 0.1, 0.122, 16);
    box(g, 0.02, 0.03, 0.02, M.dark(), 0, 0.072, -0.12); box(g, 0.02, 0.03, 0.02, M.dark(), 0, 0.072, 0.0);
    cyl(g, 0.01, 0.02, M.dark(), 0, 0.128, -0.06).rotation.set(0, 0, 0);
    box(g, 0.006, 0.006, 0.06, M.steel(), 0, -0.03, 0.03);
    // Zweibein, eingeklappt
    cyl(g, 0.005, 0.22, M.steel(), 0.02, -0.035, -0.36); cyl(g, 0.005, 0.22, M.steel(), -0.02, -0.035, -0.36);
    g.userData = { muzzle: new THREE.Vector3(0, 0.035, -0.88), sightY: 0.1, len: 1.3, hold: [0, -0.02, -0.34], bolt };
  },
};

export function buildWeapon(id) {
  const g = new THREE.Group();
  (BUILDERS[id] || BUILDERS.falke)(g);
  g.userData.id = id;
  g.userData.magParts = [];
  g.traverse((o) => { if (o.userData.mag) g.userData.magParts.push(o); });
  return g;
}

// ---------- Figuren ----------
function capsule(parent, r, len, m, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 5, 12), m);
  mesh.position.set(x, y, z); mesh.castShadow = true; parent.add(mesh); return mesh;
}
function sphere(parent, r, m, x, y, z, sx = 1, sy = 1, sz = 1) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 14), m);
  mesh.position.set(x, y, z); mesh.scale.set(sx, sy, sz); mesh.castShadow = true; parent.add(mesh); return mesh;
}
function headgear(head, c) {
  const acc = mat(c.accent, 0.75), hair = mat('#1b1512', 0.9), top = mat(c.top, 0.85);
  const dome = (m, r = 0.118, sy = 1) => { const d = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), m); d.position.y = 0.02; d.scale.y = sy; d.castShadow = true; head.add(d); return d; };
  switch (c.head) {
    case 'cap': dome(acc, 0.119, 0.95); box(head, 0.16, 0.012, 0.11, acc, 0, 0.03, -0.14, 0.12); break;
    case 'ponytail': dome(hair, 0.12, 1.02); sphere(head, 0.05, hair, 0, 0.02, 0.13, 1, 1.2, 1); capsule(head, 0.03, 0.14, hair, 0, -0.08, 0.16).rotation.x = -0.35; box(head, 0.03, 0.03, 0.03, acc, 0, 0.04, 0.13); break;
    case 'bald': sphere(head, 0.09, hair, 0, -0.075, -0.035, 1.05, 0.7, 0.95); break;
    case 'hood': { const hd = sphere(head, 0.15, top, 0, 0.005, 0.03, 1, 1.05, 1.02); hd.material = top; dome(hair, 0.116, 0.9).position.z = -0.012; break; }
    case 'beanie': dome(acc, 0.122, 1.12); cyl(head, 0.123, 0.04, mat('#22252b', 0.9), 0, 0.03, 0, 18).rotation.x = 0; break;
    case 'bandana': dome(hair, 0.119, 0.98); box(head, 0.2, 0.09, 0.14, acc, 0, -0.06, -0.045); break;
    case 'helmet': dome(mat('#4c5a3c', 0.7), 0.132, 1.0).position.y = 0.01; box(head, 0.2, 0.05, 0.05, mat('#15181c', 0.3, 0.3, { emissive: c.accent, emissiveIntensity: 0.25 }), 0, 0.045, -0.1); break;
    case 'mask': sphere(head, 0.119, mat('#101114', 0.6), 0, 0, 0, 1, 1.12, 1.02); box(head, 0.05, 0.014, 0.02, mat(c.accent, 0.4, 0, { emissive: c.accent, emissiveIntensity: 2.2 }), 0.045, 0.012, -0.108); box(head, 0.05, 0.014, 0.02, mat(c.accent, 0.4, 0, { emissive: c.accent, emissiveIntensity: 2.2 }), -0.045, 0.012, -0.108); break;
  }
}

// Figur mit Füßen bei y = 0, Blick nach -Z. teamColor färbt Armbinde und Weste.
export function buildCharacter(charId, { teamColor = null, weapon = 'falke' } = {}) {
  const c = charById(charId);
  const skin = mat(c.skin, 0.7), top = mat(c.top, 0.85), pants = mat(c.pants, 0.9), shoes = mat(c.shoes, 0.7);
  const team = mat(teamColor || c.accent, 0.6, 0, { emissive: teamColor || c.accent, emissiveIntensity: teamColor ? 0.55 : 0.2 });
  const vest = mat('#191b20', 0.8, 0.1), glove = mat('#111214', 0.8);
  const root = new THREE.Group();
  const body = new THREE.Group(); root.add(body); // wird beim Ducken abgesenkt
  const hips = new THREE.Group(); hips.position.y = 0.93; body.add(hips);
  capsule(hips, 0.14, 0.12, pants, 0, 0.02, 0).rotation.z = Math.PI / 2;
  box(hips, 0.34, 0.045, 0.2, mat('#0e0f11', 0.6, 0.2), 0, 0.1, 0);

  const mkLeg = (side) => {
    const hip = new THREE.Group(); hip.position.set(0.1 * side, -0.02, 0); hips.add(hip);
    capsule(hip, 0.085, 0.3, pants, 0, -0.21, 0);
    const knee = new THREE.Group(); knee.position.y = -0.44; hip.add(knee);
    capsule(knee, 0.068, 0.32, pants, 0, -0.2, 0);
    box(knee, 0.1, 0.07, 0.24, shoes, 0, -0.44, -0.04);
    box(knee, 0.102, 0.025, 0.245, mat('#0c0c0d', 0.9), 0, -0.475, -0.04);
    return { hip, knee };
  };
  const legL = mkLeg(-1), legR = mkLeg(1);

  const torso = new THREE.Group(); torso.position.y = 0.12; hips.add(torso);
  capsule(torso, 0.155, 0.26, top, 0, 0.22, 0).scale.set(1.15, 1, 0.82);
  capsule(torso, 0.165, 0.14, vest, 0, 0.26, 0).scale.set(1.16, 1, 0.86);
  box(torso, 0.3, 0.045, 0.3, team, 0, 0.37, 0);
  const pouch = mat('#23262c', 0.85); box(torso, 0.09, 0.09, 0.05, pouch, -0.1, 0.17, -0.145); box(torso, 0.09, 0.09, 0.05, pouch, 0.0, 0.17, -0.15); box(torso, 0.09, 0.09, 0.05, pouch, 0.1, 0.17, -0.145);
  capsule(torso, 0.05, 0.04, skin, 0, 0.5, 0);

  const aim = new THREE.Group(); aim.position.y = 0.42; torso.add(aim); // Kopf, Arme und Waffe nicken gemeinsam
  const head = new THREE.Group(); head.position.y = 0.2; aim.add(head);
  sphere(head, 0.112, skin, 0, 0, 0, 0.95, 1.12, 1);
  if (c.head !== 'mask') { box(head, 0.022, 0.012, 0.01, mat('#111', 0.4), 0.042, 0.01, -0.107); box(head, 0.022, 0.012, 0.01, mat('#111', 0.4), -0.042, 0.01, -0.107); box(head, 0.02, 0.03, 0.03, skin, 0, -0.015, -0.112); }
  headgear(head, c);

  const mkArm = (side, up, fore) => {
    const sh = new THREE.Group(); sh.position.set(0.2 * side, 0.03, 0); aim.add(sh);
    sphere(sh, 0.07, top, 0, 0, 0);
    capsule(sh, 0.055, 0.2, top, 0, -0.15, 0);
    box(sh, 0.125, 0.045, 0.125, team, 0, -0.13, 0);
    const el = new THREE.Group(); el.position.y = -0.3; sh.add(el);
    capsule(el, 0.047, 0.2, c.head === 'bald' || c.head === 'cap' ? skin : top, 0, -0.14, 0);
    sphere(el, 0.05, glove, 0, -0.29, 0, 1, 1.15, 1);
    sh.rotation.set(...up); el.rotation.set(...fore);
    return { sh, el };
  };
  const armR = mkArm(1, [0.2, 0, -0.12], [1.75, 0, -0.5]);
  const armL = mkArm(-1, [1.2, 0, 0.5], [0.12, 0, 0]);

  const gun = buildWeapon(weapon);
  const gunMount = new THREE.Group(); gunMount.position.set(0.09, -0.15, -0.3); aim.add(gunMount);
  gunMount.add(gun);

  // Unsichtbare Trefferzonen
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const hit = (geo, y, zone) => { const m = new THREE.Mesh(geo, hitMat); m.position.y = y; m.userData.zone = zone; root.add(m); return m; };
  const hits = [
    hit(new THREE.SphereGeometry(0.17, 8, 6), 1.66, 'head'),
    hit(new THREE.BoxGeometry(0.52, 0.66, 0.34), 1.2, 'body'),
    hit(new THREE.BoxGeometry(0.44, 0.88, 0.32), 0.44, 'legs'),
  ];
  root.userData = { c, body, hips, torso, aim, head, legL, legR, armL, armR, gunMount, gun, hits, phase: Math.random() * 6, crouchT: 0, weaponId: weapon };
  return root;
}

export function setCharacterWeapon(root, weaponId) {
  const u = root.userData;
  if (u.weaponId === weaponId) return;
  u.gunMount.remove(u.gun);
  u.gun = buildWeapon(weaponId); u.gunMount.add(u.gun); u.weaponId = weaponId;
}

// Laufzyklus, Ducken und Zielen. speed in m/s.
export function animateCharacter(root, dt, { speed = 0, crouch = false, pitch = 0 } = {}) {
  const u = root.userData;
  const k = Math.min(1, speed / 5);
  u.phase += dt * (4 + speed * 1.5) * (k > 0.05 ? 1 : 0);
  u.crouchT += ((crouch ? 1 : 0) - u.crouchT) * Math.min(1, dt * 12);
  const cr = u.crouchT, s = Math.sin(u.phase), co = Math.cos(u.phase);
  const swing = 0.75 * k;
  u.legL.hip.rotation.x = s * swing - cr * 1.15;
  u.legR.hip.rotation.x = -s * swing - cr * 0.55;
  u.legL.knee.rotation.x = Math.max(0, -co) * 1.1 * k + cr * 1.75;
  u.legR.knee.rotation.x = Math.max(0, co) * 1.1 * k + cr * 1.7;
  u.body.position.y = Math.abs(co) * 0.035 * k - cr * 0.42;
  u.torso.rotation.x = -0.06 * k - cr * 0.22;
  u.torso.rotation.y = s * 0.07 * k;
  u.aim.rotation.x = pitch * 0.85 + cr * 0.2 + (k > 0.05 ? 0 : Math.sin(performance.now() / 900 + u.phase) * 0.012);
  u.hits[0].position.y = 1.66 - cr * 0.45;
  u.hits[1].position.y = 1.2 - cr * 0.42; u.hits[1].scale.y = 1 - cr * 0.15;
  u.hits[2].scale.y = 1 - cr * 0.4; u.hits[2].position.y = 0.44 - cr * 0.16;
}

// Arme für die Ich-Perspektive
export function buildViewArms(charId) {
  const c = charById(charId);
  const sleeve = mat(c.top, 0.85), glove = mat('#121316', 0.75), skin = mat(c.skin, 0.7);
  const g = new THREE.Group();
  const arm = (x, y, z, rx, ry, rz, len) => {
    const a = new THREE.Group(); a.position.set(x, y, z); a.rotation.set(rx, ry, rz); g.add(a);
    capsule(a, 0.042, len, sleeve, 0, -len / 2 - 0.05, 0);
    capsule(a, 0.036, 0.03, skin, 0, -0.02, 0);
    sphere(a, 0.046, glove, 0, 0.03, 0, 1, 1.2, 1.05);
    return a;
  };
  g.userData.right = arm(0.0, -0.06, 0.035, -1.15, 0, -0.25, 0.34);
  g.userData.left = arm(0, 0, 0, -1.25, 0, 0.75, 0.36);
  return g;
}

// Einfache Umgebung für Spiegelungen auf Metall (ohne Bilddatei)
export function makeEnvironment(renderer, top = '#93a7cc', mid = '#4a5364', bottom = '#191512', glow = '#ffd9a8') {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 256;
  const g = cv.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, top); grad.addColorStop(0.5, mid); grad.addColorStop(0.52, bottom); grad.addColorStop(1, '#050505');
  g.fillStyle = grad; g.fillRect(0, 0, 512, 256);
  for (const [x, y, w, hh, a] of [[60, 40, 90, 50, 0.95], [300, 20, 140, 36, 0.8], [430, 70, 50, 60, 0.6]]) {
    const r = g.createRadialGradient(x + w / 2, y + hh / 2, 2, x + w / 2, y + hh / 2, w);
    r.addColorStop(0, glow); r.addColorStop(1, 'transparent');
    g.globalAlpha = a; g.fillStyle = r; g.fillRect(x - w, y - hh, w * 3, hh * 3);
  }
  const tex = new THREE.CanvasTexture(cv); tex.mapping = THREE.EquirectangularReflectionMapping; tex.colorSpace = THREE.SRGBColorSpace;
  const pm = new THREE.PMREMGenerator(renderer);
  const env = pm.fromEquirectangular(tex).texture;
  tex.dispose(); pm.dispose();
  return env;
}
