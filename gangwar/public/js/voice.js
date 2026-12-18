// Sprachchat der Party: direkte WebRTC-Verbindungen zwischen den Browsern,
// der Server vermittelt nur den Verbindungsaufbau.
import { state, send, on, emit, toast } from '/js/common.js';

const ICE = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };
const peers = new Map(); // pid -> { pc, audio, pending:[], analyser }
export const voice = { on: false, muted: false, levels: new Map() };
let stream = null, ctx = null, localAnalyser = null, meter = null;

function analyserFor(s) {
  try {
    ctx ||= new (window.AudioContext || window.webkitAudioContext)();
    const a = ctx.createAnalyser(); a.fftSize = 256;
    ctx.createMediaStreamSource(s).connect(a);
    return a;
  } catch { return null; }
}
function level(a) {
  if (!a) return 0;
  const d = new Uint8Array(a.fftSize); a.getByteTimeDomainData(d);
  let sum = 0; for (const v of d) sum += (v - 128) ** 2;
  return Math.sqrt(sum / d.length) / 128;
}
function closePeer(pid) {
  const p = peers.get(pid); if (!p) return;
  try { p.pc.close(); } catch { /* schon zu */ }
  if (p.audio) { p.audio.srcObject = null; p.audio.remove(); }
  peers.delete(pid); voice.levels.delete(pid);
}
function makePeer(pid) {
  const pc = new RTCPeerConnection(ICE);
  const p = { pc, audio: null, pending: [], analyser: null };
  peers.set(pid, p);
  for (const t of stream.getTracks()) pc.addTrack(t, stream);
  pc.onicecandidate = (e) => { if (e.candidate) send({ t: 'rtc', to: pid, data: { type: 'ice', candidate: e.candidate } }); };
  pc.ontrack = (e) => {
    if (!p.audio) { p.audio = new Audio(); p.audio.autoplay = true; p.audio.style.display = 'none'; document.body.append(p.audio); }
    p.audio.srcObject = e.streams[0];
    p.audio.play().catch(() => {});
    p.analyser = analyserFor(e.streams[0]);
  };
  pc.onconnectionstatechange = () => { if (['failed', 'closed'].includes(pc.connectionState) && peers.get(pid) === p) closePeer(pid); };
  return p;
}
async function offerTo(pid) {
  closePeer(pid);
  const p = makePeer(pid);
  await p.pc.setLocalDescription(await p.pc.createOffer());
  send({ t: 'rtc', to: pid, data: { type: 'offer', sdp: p.pc.localDescription } });
}

on('rtc', async ({ from, data }) => {
  if (!voice.on || !stream) return;
  try {
    if (data.type === 'hello') return await offerTo(from);
    if (data.type === 'offer') {
      const old = peers.get(from);
      if (old && old.pc.signalingState === 'have-local-offer' && state.me.pid < from) return; // mein Angebot gewinnt
      closePeer(from);
      const p = makePeer(from);
      await p.pc.setRemoteDescription(data.sdp);
      await p.pc.setLocalDescription(await p.pc.createAnswer());
      send({ t: 'rtc', to: from, data: { type: 'answer', sdp: p.pc.localDescription } });
      for (const c of p.pending.splice(0)) await p.pc.addIceCandidate(c).catch(() => {});
      return;
    }
    const p = peers.get(from); if (!p) return;
    if (data.type === 'answer') { await p.pc.setRemoteDescription(data.sdp); for (const c of p.pending.splice(0)) await p.pc.addIceCandidate(c).catch(() => {}); }
    if (data.type === 'ice') { if (p.pc.remoteDescription) await p.pc.addIceCandidate(data.candidate).catch(() => {}); else p.pending.push(data.candidate); }
  } catch (e) { console.warn('Sprachchat', e); }
});
on('rtc:leave', ({ pid }) => closePeer(pid));
on('party', ({ party }) => {
  if (!voice.on) return;
  if (!party) return stopVoice();
  for (const pid of [...peers.keys()]) { const m = party.members.find((x) => x.pid === pid); if (!m || !m.voice) closePeer(pid); }
});

let starting = null;
export function startVoice() {
  if (voice.on) return Promise.resolve(true);
  return (starting ||= doStart().finally(() => { starting = null; }));
}
const voiceOff = () => { sessionStorage.removeItem('rv_voice'); if (state.party?.members.some((m) => m.pid === state.me.pid && m.voice)) send({ t: 'voice', on: false }); };
async function doStart() {
  if (!state.party) { toast('Der Sprachchat läuft in der Party. Lade zuerst jemanden ein.', 'error'); return false; }
  if (!navigator.mediaDevices?.getUserMedia) { toast('Dein Browser unterstützt hier kein Mikrofon. Über https oder localhost klappt es.', 'error'); return false; }
  let s;
  try { s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
  catch { voiceOff(); toast('Kein Zugriff aufs Mikrofon. Erlaub es in der Adressleiste und versuch es noch einmal.', 'error'); return false; }
  if (!state.party) { s.getTracks().forEach((t) => t.stop()); sessionStorage.removeItem('rv_voice'); return false; }
  stream = s; clearInterval(meter);
  voice.on = true; voice.muted = false;
  sessionStorage.setItem('rv_voice', '1');
  localAnalyser = analyserFor(stream);
  send({ t: 'voice', on: true });
  for (const m of state.party.members) if (m.pid !== state.me.pid && m.voice) send({ t: 'rtc', to: m.pid, data: { type: 'hello' } });
  meter = setInterval(() => {
    voice.levels.set(state.me.pid, voice.muted ? 0 : level(localAnalyser));
    for (const [pid, p] of peers) voice.levels.set(pid, level(p.analyser));
    emit('voice:levels', voice.levels);
  }, 140);
  emit('voice:state', voice);
  return true;
}
export function stopVoice() {
  if (!voice.on) return;
  voice.on = false;
  sessionStorage.removeItem('rv_voice');
  clearInterval(meter);
  for (const pid of [...peers.keys()]) closePeer(pid);
  stream?.getTracks().forEach((t) => t.stop()); stream = null;
  voice.levels.clear();
  send({ t: 'voice', on: false });
  emit('voice:levels', voice.levels); emit('voice:state', voice);
}
export function toggleMute() {
  if (!voice.on) return;
  voice.muted = !voice.muted;
  stream.getAudioTracks().forEach((t) => { t.enabled = !voice.muted; });
  emit('voice:state', voice);
}
// Nach einem Seitenwechsel (Lobby → Match) den Sprachchat wieder aufnehmen
export function resumeVoice() {
  if (sessionStorage.getItem('rv_voice') === '1' && state.party) startVoice();
}
