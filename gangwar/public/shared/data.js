// Gemeinsame Spieldaten für Server und Client (ES-Modul, keine Abhängigkeiten).

export const GAME_NAME = 'REVIER';

export const GANGS = [
  { id: 'vipern', name: 'Nordkai Vipern', tag: 'NKV', color: '#3ee08a' },
  { id: 'kraehen', name: 'Schwarze Krähen', tag: 'SKR', color: '#b06cff' },
  { id: 'kartell', name: 'Südhafen Kartell', tag: 'SHK', color: '#ff9f2e' },
  { id: 'wolfe', name: 'Eisenwölfe', tag: 'EWF', color: '#4aa8ff' },
];

// dmg = Schaden pro Treffer, head = Kopfschuss-Faktor, rpm = Feuerrate,
// spread/adsSpread = Streuung (Radiant), recoil = Rückstoß pro Schuss (Radiant)
export const WEAPONS = {
  kobra: { id: 'kobra', name: 'Kobra 9', cls: 'Pistole', slot: 'secondary', dmg: 24, head: 1.9, rpm: 420, auto: false, mag: 15, reload: 1.3, spread: 0.014, adsSpread: 0.003, recoil: 0.022, range: 55, pellets: 1, zoom: 1.2, move: 1.0, price: 0, desc: 'Zuverlässige 9-mm-Dienstpistole. Schnell gezogen, präzise auf kurze Distanz.' },
  loewe: { id: 'loewe', name: 'Löwe .50', cls: 'Schwere Pistole', slot: 'secondary', dmg: 52, head: 2.0, rpm: 150, auto: false, mag: 7, reload: 1.7, spread: 0.016, adsSpread: 0.002, recoil: 0.06, range: 70, pellets: 1, zoom: 1.25, move: 0.97, price: 2400, desc: 'Handkanone mit brutalem Rückstoß. Zwei Treffer reichen meistens.' },
  wespe: { id: 'wespe', name: 'Wespe MP', cls: 'Maschinenpistole', slot: 'primary', dmg: 19, head: 1.6, rpm: 860, auto: true, mag: 32, reload: 1.9, spread: 0.022, adsSpread: 0.009, recoil: 0.013, range: 45, pellets: 1, zoom: 1.25, move: 1.0, price: 0, desc: 'Kompakt und rasend schnell. Dominiert Gassen und Innenhöfe.' },
  falke: { id: 'falke', name: 'Falke AR', cls: 'Sturmgewehr', slot: 'primary', dmg: 27, head: 1.7, rpm: 660, auto: true, mag: 30, reload: 2.2, spread: 0.018, adsSpread: 0.004, recoil: 0.017, range: 90, pellets: 1, zoom: 1.45, move: 0.95, price: 0, desc: 'Ausgewogenes Sturmgewehr. Stark auf jede Distanz.' },
  wolf: { id: 'wolf', name: 'Wolf 762', cls: 'Sturmgewehr', slot: 'primary', dmg: 36, head: 1.7, rpm: 520, auto: true, mag: 30, reload: 2.5, spread: 0.022, adsSpread: 0.006, recoil: 0.028, range: 95, pellets: 1, zoom: 1.4, move: 0.93, price: 3200, desc: 'Schweres Kaliber, harter Rückstoß. Belohnt kontrollierte Feuerstöße.' },
  baer: { id: 'baer', name: 'Bär 12', cls: 'Schrotflinte', slot: 'primary', dmg: 13, head: 1.3, rpm: 78, auto: false, mag: 6, reload: 2.8, spread: 0.075, adsSpread: 0.055, recoil: 0.07, range: 26, pellets: 9, zoom: 1.15, move: 0.94, price: 2800, desc: 'Pump-Action mit neun Schrotkugeln. Auf zwei Meter gewinnt niemand dagegen.' },
  adler: { id: 'adler', name: 'Adler .308', cls: 'Scharfschützengewehr', slot: 'primary', dmg: 96, head: 2.2, rpm: 46, auto: false, mag: 5, reload: 3.0, spread: 0.05, adsSpread: 0.0004, recoil: 0.085, range: 220, pellets: 1, zoom: 4.2, move: 0.88, scope: true, price: 4500, desc: 'Repetiergewehr mit Zielfernrohr. Ein Kopfschuss beendet jede Diskussion.' },
};
export const WEAPON_LIST = Object.keys(WEAPONS);

// Figuren: rein kosmetisch, gleiche Trefferzonen.
export const CHARACTERS = [
  { id: 'milo', name: 'Milo', role: 'Straßenläufer', skin: '#c98d66', top: '#23262d', pants: '#3a4352', shoes: '#e8e8e8', accent: '#d7ff3e', head: 'cap', price: 0, bio: 'Kennt jede Abkürzung im Hafenviertel.' },
  { id: 'aylin', name: 'Aylin', role: 'Scharfschützin', skin: '#b97a56', top: '#4b2e39', pants: '#1c1d22', shoes: '#2a2a2a', accent: '#ff4d6d', head: 'ponytail', price: 0, bio: 'Ruhige Hand, kurzer Geduldsfaden.' },
  { id: 'bruno', name: 'Bruno', role: 'Türsteher', skin: '#8a5a3c', top: '#5b3a1e', pants: '#22252b', shoes: '#3b2a1c', accent: '#ff9f2e', head: 'bald', price: 0, bio: 'Geht durch Türen. Auch geschlossene.' },
  { id: 'kira', name: 'Kira', role: 'Hackerin', skin: '#e2b594', top: '#1d3b3a', pants: '#15171b', shoes: '#f2f2f2', accent: '#3ee0d0', head: 'hood', price: 1800, bio: 'Hat die Überwachungskameras längst abgeschaltet.' },
  { id: 'dante', name: 'Dante', role: 'Schmuggler', skin: '#6b4630', top: '#e9e4d8', pants: '#3d2f26', shoes: '#111111', accent: '#ffd23e', head: 'beanie', price: 2200, bio: 'Liefert alles. Pünktlich. Ohne Fragen.' },
  { id: 'vera', name: 'Vera', role: 'Vollstreckerin', skin: '#d8a482', top: '#7a1f24', pants: '#1a1a1e', shoes: '#1a1a1a', accent: '#ff3b3b', head: 'bandana', price: 2600, bio: 'Wenn sie klopft, ist es schon zu spät.' },
  { id: 'kasim', name: 'Kasim', role: 'Taktiker', skin: '#a9714d', top: '#3e4a34', pants: '#2b3125', shoes: '#2e2a24', accent: '#9bd14a', head: 'helmet', price: 3400, bio: 'Plant drei Züge voraus. Mindestens.' },
  { id: 'nyx', name: 'Nyx', role: 'Phantom', skin: '#2a2a2e', top: '#0f1013', pants: '#0f1013', shoes: '#0a0a0a', accent: '#b06cff', head: 'mask', price: 5000, bio: 'Niemand hat das Gesicht je gesehen.' },
];
export const charById = (id) => CHARACTERS.find((c) => c.id === id) || CHARACTERS[0];

export const MODES = {
  gangwar: { id: 'gangwar', name: 'Gangwar', teams: 2, size: 10, target: 100, time: 480, desc: 'Zwei Gangs kämpfen um drei Reviere. Halten bringt Punkte, Kills auch.' },
  tdm: { id: 'tdm', name: 'Team-Deathmatch', teams: 2, size: 10, target: 40, time: 420, desc: 'Fünf gegen fünf. Das Team mit 40 Kills gewinnt.' },
  ffa: { id: 'ffa', name: 'Jeder gegen jeden', teams: 0, size: 8, target: 20, time: 360, desc: 'Keine Verbündeten. Wer zuerst 20 Kills hat, gewinnt.' },
};

export const PLAYER = { radius: 0.4, height: 1.8, crouchHeight: 1.25, eye: 1.62, crouchEye: 1.05, hp: 100, armor: 50 };
export const RESPAWN_TIME = 4;

export function levelFromXp(xp) { return Math.floor(Math.sqrt(Math.max(0, xp) / 400)) + 1; }
export function xpForLevel(level) { return (level - 1) * (level - 1) * 400; }

// ---------------- Karte „Hafenviertel“ ----------------
// Boxen: x/z = Mittelpunkt, w = Breite (X), d = Tiefe (Z), h = Höhe, y = Unterkante.
function buildMap() {
  const half = [
    { k: 'building', x: -38, z: -38, w: 20, d: 20, h: 14, v: 0 },
    { k: 'building', x: -8, z: -44, w: 22, d: 10, h: 10, v: 1 },
    { k: 'building', x: -44, z: 30, w: 10, d: 22, h: 12, v: 2 },
    { k: 'building', x: -22, z: -14, w: 10, d: 12, h: 8, v: 3 },
    { k: 'building', x: -14, z: 40, w: 12, d: 8, h: 6, v: 4 },
    // Revier A
    { k: 'container', x: -33, z: 14, w: 2.5, d: 6.1, h: 2.6, v: 0 },
    { k: 'container', x: -26, z: 22, w: 6.1, d: 2.5, h: 2.6, v: 1 },
    { k: 'barrier', x: -20, z: 12, w: 0.6, d: 3.2, h: 1.05 },
    { k: 'crate', x: -24, z: 8.5, w: 1.4, d: 1.4, h: 1.4 },
    { k: 'crate', x: -29, z: 19.5, w: 1.2, d: 1.2, h: 1.2 },
    // Mitte
    { k: 'barrier', x: -6, z: 3.5, w: 3.2, d: 0.6, h: 1.05 },
    { k: 'container', x: -9.5, z: -6, w: 6.1, d: 2.5, h: 2.6, v: 2 },
    { k: 'container', x: -9.5, z: -6, w: 6.1, d: 2.5, h: 2.6, y: 2.6, v: 3 },
    { k: 'car', x: -4.5, z: 9.5, w: 4.4, d: 1.9, h: 1.45, v: 0 },
    { k: 'crate', x: 3.2, z: 5.2, w: 1.4, d: 1.4, h: 1.4 },
    // Straßen
    { k: 'car', x: -30.5, z: -23, w: 4.4, d: 1.9, h: 1.45, v: 1 },
    { k: 'car', x: -12, z: 24, w: 1.9, d: 4.4, h: 1.45, v: 2 },
    { k: 'container', x: -14, z: -28, w: 6.1, d: 2.5, h: 2.6, v: 4 },
    { k: 'container', x: -40, z: 4, w: 2.5, d: 6.1, h: 2.6, v: 5 },
    { k: 'container', x: -40, z: 4, w: 2.5, d: 6.1, h: 2.6, y: 2.6, v: 0 },
    { k: 'container', x: -2, z: -24, w: 2.5, d: 6.1, h: 2.6, v: 1 },
    { k: 'barrier', x: -16, z: -1, w: 0.6, d: 3.2, h: 1.05 },
    { k: 'barrier', x: -34, z: -8, w: 3.2, d: 0.6, h: 1.05 },
    { k: 'crate', x: -18, z: 31, w: 1.4, d: 1.4, h: 1.4 },
    { k: 'crate', x: -8, z: -33, w: 1.4, d: 1.4, h: 1.4 },
    { k: 'dumpster', x: -27, z: -27.2, w: 2.2, d: 1.3, h: 1.35 },
    { k: 'dumpster', x: -37.6, z: 24, w: 1.3, d: 2.2, h: 1.35 },
    // Deckung am Spawn
    { k: 'cover', x: -47, z: 0, w: 0.6, d: 10, h: 2.4 },
    { k: 'cover', x: -50, z: -13, w: 6, d: 0.6, h: 2.4 },
  ];
  const boxes = [];
  for (const b of half) {
    boxes.push({ y: 0, v: 0, ...b });
    boxes.push({ y: 0, v: 0, ...b, x: -b.x, z: -b.z, v: ((b.v || 0) + 3) % 6 });
  }
  boxes.push({ k: 'kiosk', x: 0, z: 0, w: 3.4, d: 3.4, h: 3.2, y: 0, v: 0 });
  const S = 60, T = 1;
  boxes.push({ k: 'wall', x: 0, z: -S - T / 2, w: S * 2 + 2, d: T, h: 6, y: 0, v: 0 });
  boxes.push({ k: 'wall', x: 0, z: S + T / 2, w: S * 2 + 2, d: T, h: 6, y: 0, v: 0 });
  boxes.push({ k: 'wall', x: -S - T / 2, z: 0, w: T, d: S * 2 + 2, h: 6, y: 0, v: 0 });
  boxes.push({ k: 'wall', x: S + T / 2, z: 0, w: T, d: S * 2 + 2, h: 6, y: 0, v: 0 });
  for (const b of boxes) {
    b.minX = b.x - b.w / 2; b.maxX = b.x + b.w / 2;
    b.minZ = b.z - b.d / 2; b.maxZ = b.z + b.d / 2;
    b.minY = b.y; b.maxY = b.y + b.h;
  }
  const spawns = { 0: [], 1: [], ffa: [] };
  for (let i = 0; i < 6; i++) {
    const z = -7.5 + i * 3;
    spawns[0].push({ x: -54, z, yaw: -Math.PI / 2 });
    spawns[1].push({ x: 54, z: -z, yaw: Math.PI / 2 });
  }
  const ffa = [[-54, 0], [54, 0], [-25, -32], [25, 32], [-52, 50], [52, -50], [-30, 2], [30, -2], [0, -33], [0, 33], [-20, 52], [20, -52], [14, -18], [-14, 18], [40, 14], [-40, -14]];
  for (const [x, z] of ffa) spawns.ffa.push({ x, z, yaw: Math.atan2(-x, -z) });
  return {
    id: 'hafen', name: 'Hafenviertel', size: S,
    boxes, spawns,
    zones: [
      { id: 'A', name: 'Containerhof', x: -26, z: 14, r: 7.5 },
      { id: 'B', name: 'Kiosk-Platz', x: 0, z: 0, r: 8.5 },
      { id: 'C', name: 'Werkstatt', x: 26, z: -14, r: 7.5 },
    ],
    lamps: [[-20, -4], [20, 4], [-6, 20], [6, -20], [-36, 12], [36, -12], [-30, -26], [30, 26], [0, -34], [0, 34], [-50, -20], [50, 20], [-18, 34], [18, -34]],
  };
}
export const MAP = buildMap();

// Strahl gegen alle Boxen: liefert Distanz zum ersten Treffer (oder maxDist).
export function rayBoxes(ox, oy, oz, dx, dy, dz, maxDist) {
  let best = maxDist, hitBox = null;
  const boxes = MAP.boxes;
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    let tmin = 0, tmax = best;
    if (Math.abs(dx) < 1e-9) { if (ox < b.minX || ox > b.maxX) continue; } else {
      let t1 = (b.minX - ox) / dx, t2 = (b.maxX - ox) / dx; if (t1 > t2) { const t = t1; t1 = t2; t2 = t; }
      if (t1 > tmin) tmin = t1; if (t2 < tmax) tmax = t2; if (tmin > tmax) continue;
    }
    if (Math.abs(dy) < 1e-9) { if (oy < b.minY || oy > b.maxY) continue; } else {
      let t1 = (b.minY - oy) / dy, t2 = (b.maxY - oy) / dy; if (t1 > t2) { const t = t1; t1 = t2; t2 = t; }
      if (t1 > tmin) tmin = t1; if (t2 < tmax) tmax = t2; if (tmin > tmax) continue;
    }
    if (Math.abs(dz) < 1e-9) { if (oz < b.minZ || oz > b.maxZ) continue; } else {
      let t1 = (b.minZ - oz) / dz, t2 = (b.maxZ - oz) / dz; if (t1 > t2) { const t = t1; t1 = t2; t2 = t; }
      if (t1 > tmin) tmin = t1; if (t2 < tmax) tmax = t2; if (tmin > tmax) continue;
    }
    if (tmin < best) { best = tmin; hitBox = b; }
  }
  return { dist: best, box: hitBox };
}

export function hasLineOfSight(ax, ay, az, bx, by, bz) {
  const dx = bx - ax, dy = by - ay, dz = bz - az;
  const len = Math.hypot(dx, dy, dz);
  if (len < 0.01) return true;
  return rayBoxes(ax, ay, az, dx / len, dy / len, dz / len, len).box === null;
}
