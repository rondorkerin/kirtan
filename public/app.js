{
const $ = i => document.getElementById(i), SYL = ['Om', 'na', 'mah', 'Shi', 'vā', 'ya'];
const LIVE = [6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 16, 12];
const JOIN = ['The leader begins', 'Harmonium joins', 'Drum joins', 'Bass joins', 'Hand cymbals join', 'More voices join', 'Claps join', 'Everyone is moving', 'The tune climbs', 'Rising', 'Let go', 'All together, every line', 'Come home, slowly'];
const vol = { lead: 1, choir: 1, band: 1, me: 1 };
try { Object.assign(vol, JSON.parse(localStorage.kirtanVol || '{}')); } catch (e) {}
let song, ctx, bus = {}, t0 = 0, run = 0, playing = false, live = [], cache = new Map(), stream, micNode, micSrc, pre, mode = 'listen';
let level = 0, sung = 0, hz = 0, hzAt = 0, round = -1, ended = false, open = 0, raw = 0, heard = 0, wakeLock;
const songReady = fetch('song.json').then(r => r.json()).then(s => { song = s; s.rounds.forEach((r, i) => {
  const b = document.createElement('button'); b.ariaLabel = `Round ${i + 1}: ${JOIN[i]}`; b.onclick = () => seek(i); $('rounds').append(b); }); return s; });
for (const k of [0, 1]) SYL.forEach((s, i) => { const e = document.createElement('i'); e.textContent = s; $('l' + k).append(e, i === 0 || i === 2 ? ' ' : ''); });

/* ---------- sound ---------- */
function hall(sec) { const n = ctx.sampleRate * sec, b = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let z = 0;
    for (let i = 0; i < n; i++) { const t = i / n, k = .75 - .6 * t; z += ((Math.random() * 2 - 1) - z) * k; d[i] = z * Math.pow(10, -3 * t) * Math.min(1, i / 900); } }
  return b; }
async function build() {
  ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
  const g = v => { const n = ctx.createGain(); n.gain.value = v; return n; };
  const limit = ctx.createDynamicsCompressor(); limit.threshold.value = -9; limit.ratio.value = 6; limit.attack.value = .004; limit.release.value = .2;
  bus.master = g(1.5); bus.master.connect(limit).connect(ctx.destination);
  for (const k of ['lead', 'choir', 'band', 'me']) { bus[k] = g(vol[k]); bus[k].connect(bus.master); }
  bus.swell = g(.8); bus.swell.connect(bus.choir);
  bus.meIn = g(0); const dry = g(.75), wet = g(.6), rev = ctx.createConvolver(); rev.buffer = hall(3.4);
  bus.meIn.connect(dry).connect(bus.me); bus.meIn.connect(rev).connect(wet).connect(bus.me);
  ctx.onstatechange = () => { if (playing && ctx.state !== 'running' && ctx.state !== 'closed') { playing = false; ui(); } };
}
async function openMic(id) {
  const clean = mode === 'speaker';
  const audio = { echoCancellation: clean, noiseSuppression: false, autoGainControl: false, channelCount: 1 };
  if (id) audio.deviceId = { exact: id };
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('none');
  const s = await navigator.mediaDevices.getUserMedia({ audio });
  closeMic(); stream = s;
  s.getAudioTracks()[0].onended = () => { closeMic(); say('The microphone was disconnected. Tap Mic off to turn it back on.'); };
  if (!micNode) {
    try { await ctx.audioWorklet.addModule('worklet.js'); }
    catch (e) { const src = await (await fetch('worklet.js')).text(); await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([src], { type: 'text/javascript' }))); }
    micNode = new AudioWorkletNode(ctx, 'choir-of-you', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2] });
    micNode.port.onmessage = e => { level = e.data.level; raw = e.data.raw; open = e.data.open; if (e.data.f) { hz = e.data.f; hzAt = performance.now(); } };
    pre = ctx.createGain(); pre.connect(micNode); micNode.connect(bus.meIn);
  }
  micSrc = ctx.createMediaStreamSource(s); micSrc.connect(pre); post(); ui(); listMics();
}
function closeMic() { stream?.getTracks().forEach(t => { t.onended = null; t.stop(); }); micSrc?.disconnect(); stream = micSrc = null; level = raw = open = 0; ui(); }
function post() { micNode?.port.postMessage({ count: LIVE[Math.max(0, round)] }); }
const load = r => { if (!cache.has(r)) cache.set(r, Promise.all(['lead', 'choir', 'band'].map(async k => {
  const q = await fetch(`audio/${k}${r}.mp3`); if (!q.ok) throw new Error('load'); const a = await q.arrayBuffer();
  return new Promise((y, n) => ctx.decodeAudioData(a, y, n)); }))); return cache.get(r); };
function silence() { for (const s of live) try { s.stop(); } catch (e) {} live = []; }
async function seek(r) {
  const id = ++run; silence(); ended = false; say('Tuning up'); t0 = 1e9;
  try { if (ctx.state !== 'running') await ctx.resume(); await load(r); } catch (e) { cache.delete(r); if (id === run) { say('The music did not load. Check your connection and tap the round again.'); playing = false; ui(); } return; }
  if (id !== run) return;
  t0 = ctx.currentTime + .2 - (r ? song.rounds[r].at : 0); playing = true; round = -1; say(''); ui(); chain(r, id);
}
async function chain(r, id) {
  for (; r < song.rounds.length; r++) {
    let b; try { b = await load(r); } catch (e) { cache.delete(r); try { b = await load(r); } catch (e) { cache.delete(r); continue; } }
    if (id !== run) return;
    const when = t0 + song.rounds[r].at, now = ctx.currentTime, off = Math.max(0, now + .03 - when);
    b.forEach((buf, i) => { if (off >= buf.duration) return; const s = ctx.createBufferSource(); s.buffer = buf; s.connect([bus.lead, bus.swell, bus.band][i]); s.start(when + off, off); live.push(s);
      s.onended = () => { live = live.filter(x => x !== s); }; });
    cache.delete(r); if (r + 1 < song.rounds.length) load(r + 1).catch(() => {});
    // the next round is scheduled half a round ahead, so old audio can be freed
    while (id === run && r + 1 < song.rounds.length && ctx.currentTime < t0 + song.rounds[r + 1].at - 9) await new Promise(y => setTimeout(y, 400));
    if (id !== run) return;
  }
}
async function begin(m) {
  mode = m; $('msg').hidden = true; const bs = $('start').querySelectorAll('button'); bs.forEach(b => b.disabled = true);
  try {
    if (navigator.audioSession) try { navigator.audioSession.type = m === 'listen' ? 'playback' : 'play-and-record'; } catch (e) {}
    if (!ctx) await build(); ctx.resume(); await songReady;
    if (m !== 'listen') await openMic();
    bus.me.gain.value = vol.me * (m === 'speaker' ? .45 : 1);
    $('start').hidden = true; $('play').hidden = false; keepAwake(); await seek(0);
  } catch (e) {
    const n = e && e.name; $('msg').hidden = false;
    $('msg').textContent = n === 'NotAllowedError' ? 'The microphone is blocked. Allow it in your browser settings for this site, then tap again. If you opened this inside another app, open it in Safari or Chrome instead.'
      : n === 'NotFoundError' ? 'No microphone was found. Plug one in, or tap Just listen.'
      : e.message === 'none' ? 'This browser gives no microphone here. Open the page in Safari or Chrome, or tap Just listen.'
      : 'Something did not load. Check your connection and tap again.';
  }
  bs.forEach(b => b.disabled = false);
}
async function keepAwake() { try { wakeLock = await navigator.wakeLock?.request('screen'); } catch (e) {} }
document.addEventListener('visibilitychange', () => { if (!document.hidden && playing) keepAwake(); });

/* ---------- controls ---------- */
const say = s => { $('note').textContent = s; };
function ui() { $('go').textContent = ended ? 'Sing again' : playing ? 'Pause' : 'Play'; $('mic').textContent = stream ? 'Mic on' : 'Mic off'; $('mic').ariaPressed = !!stream; }
$('hp').onclick = () => begin('headphones'); $('spk').onclick = () => begin('speaker'); $('lis').onclick = () => begin('listen');
$('go').onclick = async () => { if (ended || t0 > 1e8) return seek(ended ? 0 : Math.max(0, round)); if (playing) { playing = false; await ctx.suspend(); } else { await ctx.resume(); playing = true; } ui(); };
$('hear').onclick = () => { if (!stream) $('mic').click(); else if (silentFor > 5) $('mixb').click(); };
$('mic').onclick = async () => { if (stream) { closeMic(); return; } try { if (mode === 'listen') { mode = 'speaker'; bus.me.gain.value = vol.me * .45; } if (navigator.audioSession) navigator.audioSession.type = 'play-and-record'; await openMic(); say(''); } catch (e) { say('The microphone is not available here.'); } };
for (const [k, n] of [['lead', 'Leader'], ['choir', 'Chorus'], ['band', 'Music'], ['me', 'Your chorus']]) {
  const l = document.createElement('label'), i = document.createElement('input'); l.htmlFor = i.id = 'v-' + k; l.textContent = n;
  Object.assign(i, { type: 'range', min: 0, max: 1.6, step: .02 }); i.value = vol[k];
  i.oninput = () => { vol[k] = +i.value; bus[k]?.gain.setTargetAtTime(vol[k] * (k === 'me' && mode === 'speaker' ? .45 : 1), ctx.currentTime, .03); try { localStorage.kirtanVol = JSON.stringify(vol); } catch (e) {} };
  $('mix').append(l, i);
}
async function listMics() { try { const d = (await navigator.mediaDevices.enumerateDevices()).filter(x => x.kind === 'audioinput' && x.deviceId); $('mics')?.remove(); $('micl')?.remove(); if (d.length < 2) return;
  const l = document.createElement('label'), s = document.createElement('select'); l.id = 'micl'; l.htmlFor = s.id = 'mics'; l.textContent = 'Microphone';
  const cur = stream.getAudioTracks()[0].getSettings().deviceId; d.forEach((x, i) => s.add(new Option(x.label || 'Microphone ' + (i + 1), x.deviceId, false, x.deviceId === cur)));
  s.onchange = () => openMic(s.value).catch(() => say('That microphone did not open.')); $('mix').append(l, s); } catch (e) {} }
$('mixb').onclick = () => { $('mix').hidden = !$('mix').hidden; $('mixb').ariaExpanded = !$('mix').hidden; };

/* ---------- picture ---------- */
const cv = $('cv'), g = cv.getContext('2d'), calm = matchMedia('(prefers-reduced-motion:reduce)').matches; let W, H, DPR;
const size = () => { DPR = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight; cv.width = W * DPR; cv.height = H * DPR; }; addEventListener('resize', size); size();
const lamps = []; // rings of singers, nearest the centre first; every third one is yours once you sing
{ let id = 0; [[9, .40], [15, .66], [28, .95]].forEach(([n, r], q) => { for (let i = 0; i < n; i++) { const a = (i + q * .5) / n * 6.2832; lamps.push({ x: Math.cos(a) * r, y: Math.sin(a) * r, s: id++, on: 0 }); } });
  lamps.forEach((l, i) => l.mine = i % 13 < 4 && i % 13 % 2 === 0 || i % 13 === 7); }
const mine = lamps.filter(l => l.mine), theirs = lamps.filter(l => !l.mine), order = lamps.slice().sort((a, b) => a.y - b.y);
function flame(x, y, h, a, col) { if (a < .02) return;
  g.globalAlpha = a; g.fillStyle = '#6b1a2b'; g.beginPath(); g.ellipse(x, y + h * .10, h * .42, h * .17, 0, 0, 7); g.fill();
  g.fillStyle = '#c4633a'; g.beginPath(); g.ellipse(x, y, h * .42, h * .12, 0, 0, 7); g.fill();
  g.fillStyle = col; g.beginPath(); g.moveTo(x, y - h); g.bezierCurveTo(x + h * .12, y - h * .62, x + h * .3, y - h * .42, x + h * .2, y - h * .12); g.quadraticCurveTo(x, y + h * .06, x - h * .2, y - h * .12); g.bezierCurveTo(x - h * .3, y - h * .42, x - h * .1, y - h * .6, x, y - h); g.fill();
  g.fillStyle = '#fff3cf'; g.beginPath(); g.ellipse(x, y - h * .25, h * .09, h * .2, 0, 0, 7); g.fill(); g.globalAlpha = 1; }
const ripples = []; let lastRip = 0, prevT = performance.now();
const noteAt = (r, t) => { for (let p = 0; p < 4; p++) for (let i = 0; i < 6; i++) { const n = r.phrases[p][i]; if (t >= n[0] - .05 && t < n[1]) { const q = n[2].reduce((a, q) => t >= q[0] - .02 ? q : a, n[2][0]); return { p, i, s: q[1], lo: q[2], hi: q[3] }; } } return null; };
let sentT, silentFor = 0, micText = '';
function meter(now, singing, turn, dt) { // say plainly whether the mic is hearing you
  if (singing) { heard = 1; silentFor = 0; } else if (turn && playing && stream) silentFor += dt;
  const m = !stream ? 'Mic is off. Tap here to sing' : singing ? 'I hear you' : silentFor > 5 ? "I can't hear you. Sing closer, or pick another mic in Volumes" : 'Mic is on';
  if (m !== micText) { $('hear').lastElementChild.textContent = micText = m; $('hear').className = !stream ? 'off' : singing ? 'yes' : silentFor > 5 ? 'no' : ''; }
  const db = stream ? Math.max(0, Math.min(1, (20 * Math.log10(raw + 1e-6) + 66) / 48)) : 0; $('hear').firstElementChild.style.transform = `scaleX(${db.toFixed(3)})`;
}
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min(.1, (now - prevT) / 1000); prevT = now;
  const on = ctx && song && t0 < 1e8, t = on ? ctx.currentTime - t0 - (ctx.outputLatency || 0) : -1;
  let R = null, turn = false, nt = null;
  if (on && !ended) {
    let r = 0; while (r + 1 < song.rounds.length && t >= song.rounds[r + 1].begin - .4) r++;
    R = song.rounds[r];
    if (r !== round) { round = r; post(); say(JOIN[r]); [...$('rounds').children].forEach((b, i) => b.className = i < r ? 'done' : i === r ? 'cur' : ''); }
    turn = t >= R.turn - .35; nt = noteAt(R, t); const all = r === 11;
    const who = t < R.begin - 1.5 ? 'Settle in and listen' : turn ? 'Your turn, sing with everyone' : all ? 'Everyone sings, all the way through' : t > R.turn - 2.2 ? 'Get ready' : 'The leader sings';
    if ($('who').textContent !== who) $('who').textContent = who; $('app').className = turn || all ? 'turn' : '';
    const ph = nt ? nt.p : t >= R.phrases[2][5][1] ? 3 : turn ? 2 : t >= R.phrases[0][5][1] ? 1 : 0;
    for (const k of [0, 1]) { const el = $('l' + k); el.classList.toggle('now', (ph % 2) === k); const P = R.phrases[(ph >> 1) * 2 + k]; for (let i = 0; i < 6; i++) el.children[i].classList.toggle('on', t >= P[i][0] - .04 && t > R.begin - 1); }
    const key = nt ? nt.s + '/' + nt.lo : ''; if (key !== sentT) { sentT = key; micNode?.port.postMessage(nt ? { target: nt.s % 12, low: nt.lo, high: nt.hi } : { target: null }); }
    if (t > song.end - .3) { ended = true; playing = false; run++; silence(); closeMic(); wakeLock?.release?.(); say('Om shanti. Thank you for singing.'); $('who').textContent = ''; ui(); }
  }
  // your voice: level it, open the live chorus, and lift the generated one with you
  const singing = stream && open && now - hzAt < 250 && playing; sung += ((singing ? Math.min(1, level / .05) : 0) - sung) * Math.min(1, dt * (singing ? 5 : 1.6));
  meter(now, singing, turn || round === 11, dt);
  if (ctx && playing) { bus.meIn.gain.setTargetAtTime(turn || round === 11 ? 3.6 : 1.4, ctx.currentTime, .15); bus.swell.gain.setTargetAtTime(stream && heard ? .6 + .8 * sung : 1, ctx.currentTime, .25); }
  /* draw */
  g.setTransform(DPR, 0, 0, DPR, 0, 0); g.fillStyle = '#3a0a1c'; g.fillRect(0, 0, W, H);
  const lane = $('play').hidden ? null : $('lane').getBoundingClientRect(), sp = lane ? $('space').getBoundingClientRect() : { top: H * .06, bottom: H * .36 };
  const cx = W / 2, cy = (sp.top + sp.bottom) / 2 + 6, ry = Math.max(40, Math.min((sp.bottom - sp.top) / 2 - 16, 190)), rx = Math.min(W * .47, 430, ry * 2.4), u = Math.min(34, Math.max(17, ry * .19));
  g.fillStyle = '#4d1026'; g.beginPath(); g.ellipse(cx, cy, rx * 1.12, ry * 1.12, 0, 0, 7); g.fill(); g.fillStyle = '#5f1730'; g.beginPath(); g.ellipse(cx, cy, rx * .8, ry * .8, 0, 0, 7); g.fill(); g.fillStyle = '#74203a'; g.beginPath(); g.ellipse(cx, cy, rx * .5, ry * .5, 0, 0, 7); g.fill();
  if (sung > .15 && now - lastRip > 300 && !calm) { lastRip = now; ripples.push({ r: .05, a: sung }); }
  for (let i = ripples.length; i--;) { const q = ripples[i]; q.r += dt * .7; q.a -= dt * .55; if (q.a <= 0) { ripples.splice(i, 1); continue; } g.globalAlpha = q.a * .8; g.strokeStyle = '#ffb02e'; g.lineWidth = 3; g.beginPath(); g.ellipse(cx, cy, rx * 1.15 * q.r, ry * 1.15 * q.r, 0, 0, 7); g.stroke(); g.globalAlpha = 1; }
  const idle = !on, nT = idle ? 14 : R ? Math.min(theirs.length, R.size) : 4, nM = stream ? LIVE[Math.max(0, round)] : 0;
  const everyone = turn || round === 11;
  theirs.forEach((l, i) => l.to = i < nT ? (idle ? .85 : everyone ? 1 : .42) : 0); mine.forEach((l, i) => l.to = i < nM ? .16 + .84 * sung : 0);
  for (const l of order) { l.on += (l.to - l.on) * Math.min(1, dt * 4); const w = calm ? 0 : Math.sin(now / 130 + l.s * 2.4) * .07, d = .8 + .3 * (l.y + 1) / 2; flame(cx + l.x * rx, cy + l.y * ry, u * d * (.75 + .5 * l.on + w), l.on, l.mine ? '#ff6f91' : '#ffb02e'); }
  const lead = R && nt && !everyone ? 1 : .55; flame(cx, cy - ry * .06, u * (1.35 + .5 * lead + (calm ? 0 : Math.sin(now / 110) * .06)), 1, '#ffb02e');
  if (stream) flame(cx, cy + ry * .24, u * (1.1 + 1.9 * sung), .6 + .4 * Math.min(1, sung * 2), '#ff6f91');
  if (lane && lane.height && R) { // the tune as bars, your pitch as a dot
    const half = nt ? nt.p >> 1 : t >= R.turn - .35 ? 1 : 0, A = R.phrases[half * 2], B = R.phrases[half * 2 + 1], a = A[0][0], b = B[5][1], X = q => lane.left + 8 + (q - a) / (b - a) * (lane.width - 16), Y = s => lane.bottom - 12 - (s + 1) / 14 * (lane.height - 20);
    g.lineCap = 'round'; g.lineWidth = 8;
    for (const P of [A, B]) for (const n of P) n[2].forEach((q, i) => { const e = n[2][i + 1] ? n[2][i + 1][0] : n[1], x0 = X(q[0]) + 4, x1 = Math.max(x0 + .1, X(e) - 5); g.strokeStyle = t >= q[0] && t < e ? '#ffb02e' : t >= e ? '#c79aa0' : '#8d2340'; g.beginPath(); g.moveTo(x0, Y(q[1])); g.lineTo(x1, Y(q[1])); g.stroke(); });
    if (stream && now - hzAt < 180 && open && t > a - .5 && t < b + .3) { let s = 12 * Math.log2(hz / 146.832); const c = nt ? nt.s : 6; while (s - c > 6) s -= 12; while (c - s > 6) s += 12; g.fillStyle = '#ff6f91'; g.strokeStyle = '#f3e6dc'; g.lineWidth = 2.5; g.beginPath(); g.arc(Math.min(lane.right - 8, Math.max(lane.left + 8, X(t))), Y(Math.max(-2, Math.min(14, s))), 8, 0, 7); g.fill(); g.stroke(); }
  }
}
requestAnimationFrame(frame);
self.__k = { get s() { return { state: ctx?.state, t: ctx ? ctx.currentTime - t0 : 0, round, level, hz, sung, raw, open, heard, live: live.length, lat: ctx?.outputLatency, stream: !!stream }; }, get ctx() { return ctx; }, bus };
}
