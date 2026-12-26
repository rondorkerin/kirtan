// One live voice in, a stereo choir of it out.
// Finds your pitch, cuts your voice into pitch-synchronous grains, and re-sings
// them as many people: each with its own tuning, octave, delay, place and throat size.
const SCALE = [0, 2, 4, 5, 7, 9, 11]; // above D
const mod = (a, n) => ((a % n) + n) % n;

class ChoirOfYou extends AudioWorkletProcessor {
  constructor() {
    super();
    this.N = 1 << 16; this.M = this.N - 1;
    this.buf = new Float32Array(this.N);
    this.w = 0;                      // samples written so far
    this.dN = 2048; this.dec = new Float32Array(this.dN); this.dw = 0;
    this.acc = 0; this.accN = 0; this.lp = 0;
    this.D = Math.max(1, Math.round(sampleRate / 12000));
    this.dr = sampleRate / this.D;
    this.W = Math.round(this.dr * .028);
    this.maxLag = Math.ceil(this.dr / 75); this.minLag = Math.floor(this.dr / 1000);
    this.lin = new Float32Array(this.W + this.maxLag + 2);
    this.df = new Float32Array(this.maxLag + 2);
    this.hop = 0; this.rep = 0;
    this.f = 0; this.voiced = 0; this.vEnv = 0; this.env = 0; this.shift = 0;
    this.marks = new Float64Array(64); this.mk = 0;
    this.target = null; this.low = -5; this.high = 4;
    this.raw = 0; this.floor = .0006; this.ref = .01; this.g = 4; this.open = 0; // automatic level, so quiet mics work
    this.voices = []; this.count = 0;
    const P = [ // octave, throat size, pan
      [0, 1.06, -.35], [0, .93, .4], [-12, .86, -.7], [0, 1.1, .75], [12, 1.14, -.15], [0, .9, -.9],
      [-12, .82, .55], [0, 1.03, .1], [12, 1.18, .85], [0, .96, -.55], [-12, .88, .95], [0, 1.13, -1],
      [12, 1.1, .3], [0, .87, .65], [-12, .84, -.2], [0, 1.08, 1]];
    P.forEach((p, i) => this.voices.push({ part: [0, 0, 0, -1, 0, 1, 0, 0, 0, -1, -1, 0, 0, 1, 0, -1][i],
      oct: p[0], size: p[1], l: Math.cos((p[2] + 1) * Math.PI / 4), r: Math.sin((p[2] + 1) * Math.PI / 4),
      det: ((i * 7) % 11 - 5) * 2.6, delay: (.004 + ((i * 5) % 16) * .0036) * sampleRate,
      rate: 4.6 + (i % 5) * .27, ph: i, next: 0, gain: 0, lev: p[0] === 12 ? .5 : p[0] === -12 ? .9 : .85, grains: []
    }));
    // sympathetic strings: D A D F# A
    this.str = [146.83, 220, 293.66, 369.99, 440].map((f, i) => ({
      b: new Float32Array(Math.round(sampleRate / f)), i: 0, z: 0, l: .9 - i * .15, r: .3 + i * .15 }));
    this.port.onmessage = e => { const d = e.data;
      if ('target' in d) this.target = d.target;
      if ('count' in d) this.count = d.count;
      if ('low' in d) { this.low = d.low; this.high = d.high; } };
  }
  pitch() {
    const { W, maxLag, minLag, lin, df, dec, dN } = this, L = W + maxLag + 1;
    if (this.dw < L) return;
    for (let i = 0; i < L; i++) lin[i] = dec[(this.dw - L + i) & (dN - 1)];
    let sum = 0, best = -1; df[0] = 1;
    for (let t = 1; t <= maxLag; t++) {
      let s = 0; for (let i = 0; i < W; i++) { const x = lin[i] - lin[i + t]; s += x * x; }
      sum += s; df[t] = sum > 0 ? s * t / sum : 1;
    }
    for (let t = minLag; t < maxLag; t++) if (df[t] < .18) { while (t + 1 < maxLag && df[t + 1] < df[t]) t++; best = t; break; }
    if (best > 1 && this.open) {
      const a = df[best - 1], b = df[best], c = df[best + 1], q = a - 2 * b + c, f = this.dr / (best + (q ? .5 * (a - c) / q : 0));
      const jump = this.voiced && Math.abs(Math.log2(f / this.f)) > .3;
      this.f = !this.voiced || jump ? f : this.f + (f - this.f) * .6;
      this.voiced = 1;
    } else this.voiced = 0;
    if (this.voiced) { // how far to move to be in tune, always by the shortest way
      const m = 12 * Math.log2(this.f / 146.832); let goal = null;
      if (this.target !== null) { const d = mod(this.target - m + 6, 12) - 6; if (Math.abs(d) < 3.2) goal = d; }
      if (goal === null) for (const s of SCALE) { const d = mod(s - m + 6, 12) - 6; if (goal === null || Math.abs(d) < Math.abs(goal)) goal = d; }
      this.shift += (goal * .88 - this.shift) * .3;
    }
  }
  at(p) { const i = Math.floor(p), f = p - i, a = this.buf[i & this.M]; return a + (this.buf[(i + 1) & this.M] - a) * f; }
  mark() { // follow one point of the wave, period by period
    const P = sampleRate / (this.f || 150);
    let last = this.marks[(this.mk - 1) & 63] || this.w - 3 * P;
    if (this.w - last > 6 * P) last = this.w - 4 * P;
    while (last + P * 1.25 < this.w) {
      let c = Math.round(last + P);
      if (this.voiced) { const r = Math.floor(P * .18); let bv = -1, bi = c;
        for (let i = c - r; i <= c + r; i++) { const v = this.buf[i & this.M] + .5 * (this.buf[(i - 2) & this.M] + this.buf[(i + 2) & this.M]); if (v > bv) { bv = v; bi = i; } } c = bi; }
      this.marks[this.mk++ & 63] = c; last = c;
    }
  }
  nearest(t) { let b = this.marks[(this.mk - 1) & 63], bd = 1e9;
    for (let i = 1; i <= Math.min(64, this.mk); i++) { const m = this.marks[(this.mk - i) & 63], d = Math.abs(m - t); if (d < bd) { bd = d; b = m; } else if (m < t) break; }
    return b; }
  process(inp, out) {
    const x = inp[0] && inp[0][0], L = out[0][0], R = out[0][1] || out[0][0], n = L.length;
    const start = this.w;
    for (let i = 0; i < n; i++) {
      const q = x ? x[i] : 0, aq = Math.abs(q); this.raw += (aq - this.raw) * (aq > this.raw ? .004 : .0004);
      const s = q * this.g; this.buf[this.w++ & this.M] = s;
      const a = Math.abs(s); this.env += (a - this.env) * (a > this.env ? .004 : .0004);
      this.lp += (s - this.lp) * .35; this.acc += this.lp;
      if (++this.accN === this.D) { this.dec[this.dw++ & (this.dN - 1)] = this.acc / this.D; this.acc = this.accN = 0; }
    }
    this.hop += n; if (this.hop >= 512) { this.hop = 0; this.pitch(); }
    this.mark();
    this.open = this.raw > Math.max(.0008, this.floor * 2.2) ? 1 : 0;
    if (this.raw < this.floor) this.floor += (this.raw - this.floor) * .02; else if (!this.voiced) this.floor += (this.raw - this.floor) * .0004;
    this.floor = Math.max(.0001, this.floor);
    if (this.open) this.ref += (this.raw - this.ref) * (this.raw > this.ref ? .05 : .004);
    this.g += (Math.min(40, Math.max(.4, .07 / this.ref)) - this.g) * .02;
    const open = this.open, P = sampleRate / (this.f || 150);
    const v0 = this.vEnv; this.vEnv += ((this.voiced ? 1 : 0) - v0) * .12;
    const norm = 1 / Math.sqrt(Math.max(3, this.count));
    for (let k = 0; k < this.voices.length; k++) {
      const v = this.voices[k], g0 = v.gain;
      v.gain += ((k < this.count && open ? 1 : 0) - v.gain) * .03;
      if (g0 < 1e-3 && v.gain < 1e-3) { v.grains.length = 0; v.next = 0; continue; }
      v.ph += 2 * Math.PI * v.rate * n / sampleRate;
      const cents = v.det + 9 * Math.sin(v.ph);
      const fo = (this.f || 150) * Math.pow(2, (this.shift + v.oct + (v.part < 0 ? this.low : v.part > 0 ? this.high : 0) + cents / 100) / 12), T = sampleRate / Math.min(1400, Math.max(50, fo));
      if (this.voiced) while (v.next < n) {
        const half = P / v.size, c = this.nearest(start + v.next - v.delay - P * 1.3);
        if (v.grains.length < 14) v.grains.push({ at: v.next - half, c, half, size: v.size, a: Math.sqrt(T / P) * v.lev });
        v.next += T;
      } else if (v.next < n) v.next = n;
      v.next -= n;
      const gl = v.l * norm, gr = v.r * norm;
      for (let q = v.grains.length - 1; q >= 0; q--) {
        const g = v.grains[q], len = 2 * g.half, i0 = Math.max(0, Math.ceil(g.at)); let i = i0;
        // the first half of a grain that is already due starts at once
        for (; i < n; i++) { const t = i - g.at; if (t >= len) break;
          const w = .5 - .5 * Math.cos(2 * Math.PI * t / len), s = this.at(g.c + (t - g.half) * g.size) * w * g.a * (g0 + (v.gain - g0) * i / n);
          L[i] += s * gl; R[i] += s * gr; }
        g.at -= n; if (g.at + len <= 0) v.grains.splice(q, 1);
      }
      const ua = (1 - v0) * .5 * v.lev, ub = (1 - this.vEnv) * .5 * v.lev; // breath and consonants
      if (ua > .01 || ub > .01) for (let i = 0; i < n; i++) { const s = this.at(start + i - v.delay - 1) * (ua + (ub - ua) * i / n) * (g0 + (v.gain - g0) * i / n); L[i] += s * gl; R[i] += s * gr; }
    }
    for (const s of this.str) for (let i = 0; i < n; i++) {
      const o = s.b[s.i]; s.z += (o - s.z) * .62; s.b[s.i] = s.z * .9965 + (x && open ? x[i] * .035 : 0);
      if (++s.i === s.b.length) s.i = 0; L[i] += o * s.l * .5; R[i] += o * s.r * .5; }
    this.rep += n; if (this.rep >= 1600) { this.rep = 0; this.port.postMessage({ level: this.env, raw: this.raw, open: this.open, f: this.voiced ? this.f : 0 }); }
    return true;
  }
}
registerProcessor('choir-of-you', ChoirOfYou);
