/* I love you, Hilola — in every language of the world.
   Words float like a galaxy, gather into a 3D heart, then bloom into a 3D rose. */
(() => {
  'use strict';

  // ---------------------------------------------------------------- helpers
  const TAU = Math.PI * 2;
  const CAM_Z = 6;
  const FOV = (42 * Math.PI) / 180;
  const TAN_HALF_FOV = Math.tan(FOV / 2);
  const WORLD_HALF_H = CAM_Z * TAN_HALF_FOV;
  const PROJ_F = 1 / TAN_HALF_FOV;

  const HEART_CY = -0.18;
  const HEART_THICK = 0.46;
  const HEART_Y = 0.18;
  const HEART_FIT_RADIUS = 1.44;
  const FLOWER_FIT_RADIUS = 2.15;
  const HERO_COUNT = 30;

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const smoothstep = (a, b, x) => {
    const t = clamp01((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  };
  const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const rng = mulberry32(20260214);
  const rand = (a, b) => a + (b - a) * rng();

  // ------------------------------------------------------------ tiny mat4
  const M4 = {
    identity() {
      return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
    },
    mul(a, b) {
      const o = new Float32Array(16);
      for (let c = 0; c < 4; c++) {
        for (let r = 0; r < 4; r++) {
          o[c * 4 + r] =
            a[r] * b[c * 4] +
            a[4 + r] * b[c * 4 + 1] +
            a[8 + r] * b[c * 4 + 2] +
            a[12 + r] * b[c * 4 + 3];
        }
      }
      return o;
    },
    translation(x, y, z) {
      return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
    },
    scaling(s) {
      return new Float32Array([s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, 0, 0, 0, 1]);
    },
    rotationX(a) {
      const c = Math.cos(a), s = Math.sin(a);
      return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]);
    },
    rotationY(a) {
      const c = Math.cos(a), s = Math.sin(a);
      return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]);
    },
    rotationZ(a) {
      const c = Math.cos(a), s = Math.sin(a);
      return new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
    },
    perspective(fov, aspect, near, far) {
      const f = 1 / Math.tan(fov / 2);
      const nf = 1 / (near - far);
      return new Float32Array([
        f / aspect, 0, 0, 0,
        0, f, 0, 0,
        0, 0, (far + near) * nf, -1,
        0, 0, 2 * far * near * nf, 0
      ]);
    },
    point(m, x, y, z) {
      return [
        m[0] * x + m[4] * y + m[8] * z + m[12],
        m[1] * x + m[5] * y + m[9] * z + m[13],
        m[2] * x + m[6] * y + m[10] * z + m[14]
      ];
    },
    dir(m, x, y, z) {
      const nx = m[0] * x + m[4] * y + m[8] * z;
      const ny = m[1] * x + m[5] * y + m[9] * z;
      const nz = m[2] * x + m[6] * y + m[10] * z;
      const len = Math.hypot(nx, ny, nz) || 1;
      return [nx / len, ny / len, nz / len];
    }
  };

  // --------------------------------------------------------------- DOM
  const $ = (id) => document.getElementById(id);
  const starsCanvas = $('stars');
  const stageCanvas = $('stage');
  const wordLayer = $('words');
  const hintEl = $('hint');
  const finalEl = $('final');
  const progressBar = $('progress-bar');

  let W = 0, H = 0, DPR = 1, aspect = 1, halfW = 2.3;
  let heartFit = 1, flowerFit = 1, orbitFit = 1, baseFont = 13;
  let vpMatrix = M4.identity();

  let progress = 0;
  let targetProgress = 0;
  let pointerX = 0, pointerY = 0, smPointerX = 0, smPointerY = 0;
  let time = 0;
  let lastNow = 0;

  const words = [];
  const stars = [];
  const particles = [];
  const particleArrays = {
    pos: new Float32Array(440 * 3),
    col: new Float32Array(440 * 3),
    size: new Float32Array(440),
    alpha: new Float32Array(440)
  };

  const SCATTER_COLORS = ['#ffe8f0', '#ffd3e2', '#ffc2d8', '#ffb3cc', '#fff0f5', '#ffa3c2', '#ffe0ea'];
  const ORBIT_COLORS = ['#fff0f5', '#ffd9e5', '#ffa8c5', '#ff86ad', '#ffbfd5', '#ff719c', '#ffe4ee', '#ff92b6'];

  // ----------------------------------------------------- heart surface math
  // Classic heart outline, puffed into a plump 3D shape.
  function heartOutline(t) {
    const s = Math.sin(t), c = Math.cos(t);
    return [
      s * s * s,
      (13 * c - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 16
    ];
  }

  function heartFrame(t, s, side) {
    const eps = 0.0015;
    const pt = (tt, ss) => {
      const o = heartOutline(tt);
      return [
        ss * o[0],
        HEART_CY + ss * (o[1] - HEART_CY),
        side * HEART_THICK * Math.pow(Math.max(0, 1 - ss * ss), 0.62)
      ];
    };
    const p = pt(t, s);
    const ta = pt(t + eps, s), tb = pt(t - eps, s);
    const sa = pt(t, Math.min(1, s + eps)), sb = pt(t, Math.max(0, s - eps));
    const ax = ta[0] - tb[0], ay = ta[1] - tb[1], az = ta[2] - tb[2];
    const bx = sa[0] - sb[0], by = sa[1] - sb[1], bz = sa[2] - sb[2];
    let nx = ay * bz - az * by;
    let ny = az * bx - ax * bz;
    let nz = ax * by - ay * bx;
    let len = Math.hypot(nx, ny, nz);
    if (len < 1e-7) {
      nx = p[0];
      ny = p[1] - HEART_CY;
      nz = p[2];
      len = Math.hypot(nx, ny, nz) || 1;
    }
    // Always point away from the centre, so the puffed surface lights cleanly.
    if (nx * p[0] + ny * (p[1] - HEART_CY) + nz * p[2] < 0) {
      nx = -nx; ny = -ny; nz = -nz;
    }
    len = Math.hypot(nx, ny, nz) || 1;
    return { p, n: [nx / len, ny / len, nz / len] };
  }

  function buildHeartGeometry() {
    const T = 132, S = 22;
    const pos = [], norm = [], uv = [], meta = [], info = [], idx = [];
    for (const side of [1, -1]) {
      const base = pos.length / 3;
      for (let i = 0; i < T; i++) {
        const t = (i / T) * TAU;
        for (let j = 0; j <= S; j++) {
          const s = j / S;
          const f = heartFrame(t, s, side);
          pos.push(f.p[0], f.p[1], f.p[2]);
          norm.push(f.n[0], f.n[1], f.n[2]);
          uv.push(s, i / T);
          meta.push(0, 0, 0, 0);
          info.push(0, 0);
        }
      }
      for (let i = 0; i < T; i++) {
        const i2 = (i + 1) % T;
        for (let j = 0; j < S; j++) {
          const a = base + i * (S + 1) + j;
          const b = base + i2 * (S + 1) + j;
          const c = a + 1;
          const d = b + 1;
          idx.push(a, b, c, b, d, c);
        }
      }
    }
    return {
      pos: new Float32Array(pos),
      norm: new Float32Array(norm),
      uv: new Float32Array(uv),
      meta: new Float32Array(meta),
      info: new Float32Array(info),
      idx: new Uint16Array(idx)
    };
  }

  // ----------------------------------------------------------- flower mesh
  const FLOWER_LAYERS = [
    { count: 3, baseY: 0.26, baseR: 0.03, len: 0.62, width: 0.40, tilt: 0.16, cup: 0.34, curl: 0.06, close: 0.30, tone: 0.00, az: 0.20 },
    { count: 4, baseY: 0.18, baseR: 0.07, len: 0.83, width: 0.52, tilt: 0.38, cup: 0.30, curl: 0.10, close: 0.54, tone: 0.22, az: 0.70 },
    { count: 5, baseY: 0.10, baseR: 0.12, len: 1.00, width: 0.66, tilt: 0.58, cup: 0.26, curl: 0.16, close: 0.78, tone: 0.44, az: 0.32 },
    { count: 6, baseY: 0.02, baseR: 0.17, len: 1.13, width: 0.78, tilt: 0.78, cup: 0.22, curl: 0.22, close: 1.00, tone: 0.66, az: 0.88 },
    { count: 7, baseY: -0.06, baseR: 0.22, len: 1.23, width: 0.88, tilt: 0.95, cup: 0.18, curl: 0.28, close: 1.18, tone: 0.84, az: 0.45 },
    { count: 8, baseY: -0.14, baseR: 0.27, len: 1.30, width: 0.95, tilt: 1.10, cup: 0.14, curl: 0.32, close: 1.33, tone: 1.00, az: 0.12 }
  ];

  function petalLocal(L, u, v) {
    const profile = Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(clamp01(u), 0.62))), 0.55);
    const halfW = L.width * profile;
    const ct = Math.cos(L.tilt), st = Math.sin(L.tilt);
    const x = v * halfW;
    const vv = v * v;
    const y =
      L.len * ct * u +
      L.cup * L.len * vv * u * (0.6 + 0.4 * u) +
      0.022 * L.len * Math.sin(u * 9 + L.tone * 5) * vv * u;
    const z =
      L.len * st * u +
      L.curl * L.len * Math.pow(u, 2.6) -
      L.cup * L.len * 0.42 * vv * u;
    return [x, y, z];
  }

  function petalFrame(L, u, v) {
    const e = 0.002;
    const p = petalLocal(L, u, v);
    const pu = petalLocal(L, Math.min(1, u + e), v);
    const pv = petalLocal(L, u, Math.min(1, v + e));
    const ax = pu[0] - p[0], ay = pu[1] - p[1], az = pu[2] - p[2];
    const bx = pv[0] - p[0], by = pv[1] - p[1], bz = pv[2] - p[2];
    let nx = ay * bz - az * by;
    let ny = az * bx - ax * bz;
    let nz = ax * by - ay * bx;
    const len = Math.hypot(nx, ny, nz) || 1;
    return { p, n: [nx / len, ny / len, nz / len] };
  }

  function buildFlowerGeometry() {
    const NU = 18, NV = 14;
    const pos = [], norm = [], uv = [], meta = [], info = [], idx = [];
    const frand = mulberry32(777);
    for (const L of FLOWER_LAYERS) {
      for (let pi = 0; pi < L.count; pi++) {
        const az = (pi / L.count) * TAU + L.az + (frand() - 0.5) * 0.12;
        const sizeMul = 0.93 + frand() * 0.14;
        const base = pos.length / 3;
        for (let iu = 0; iu <= NU; iu++) {
          const u = iu / NU;
          for (let iv = 0; iv <= NV; iv++) {
            const v = (iv / NV) * 2 - 1;
            const f = petalFrame(L, u, v);
            pos.push(f.p[0] * sizeMul, f.p[1] * sizeMul, f.p[2] * sizeMul);
            norm.push(f.n[0], f.n[1], f.n[2]);
            uv.push((v + 1) * 0.5, u);
            meta.push(az, L.baseY, L.baseR, L.close);
            info.push(L.tone, frand());
          }
        }
        const stride = NV + 1;
        for (let iu = 0; iu < NU; iu++) {
          for (let iv = 0; iv < NV; iv++) {
            const a = base + iu * stride + iv;
            const b = a + stride;
            const c = a + 1;
            const d = b + 1;
            idx.push(a, b, c, b, d, c);
          }
        }
      }
    }
    return {
      pos: new Float32Array(pos),
      norm: new Float32Array(norm),
      uv: new Float32Array(uv),
      meta: new Float32Array(meta),
      info: new Float32Array(info),
      idx: new Uint16Array(idx)
    };
  }

  // ---------------------------------------------------- heart text layout
  // The heart front is filled with tight rows of words, like the reference.
  const OUTLINE = (() => {
    const n = 720, pts = [];
    for (let i = 0; i < n; i++) {
      const o = heartOutline((i / n) * TAU);
      pts.push([o[0], o[1]]);
    }
    return pts;
  })();

  const SIL_N = 720;
  const SIL_R = (() => {
    const r = new Float32Array(SIL_N);
    const ok = new Uint8Array(SIL_N);
    const steps = 2880;
    for (let i = 0; i < steps; i++) {
      const o = heartOutline((i / steps) * TAU);
      const rx = o[0], ry = o[1] - HEART_CY;
      let a = Math.atan2(ry, rx);
      if (a < 0) a += TAU;
      const bin = Math.floor((a / TAU) * SIL_N) % SIL_N;
      const rad = Math.hypot(rx, ry);
      if (!ok[bin] || rad > r[bin]) { r[bin] = rad; ok[bin] = 1; }
    }
    for (let i = 0; i < SIL_N; i++) {
      if (ok[i]) continue;
      for (let d = 1; d < SIL_N; d++) {
        const a = (i - d + SIL_N) % SIL_N, b = (i + d) % SIL_N;
        if (ok[a]) { r[i] = r[a]; break; }
        if (ok[b]) { r[i] = r[b]; break; }
      }
    }
    return r;
  })();

  function silhouetteRadius(x, y) {
    let a = Math.atan2(y - HEART_CY, x);
    if (a < 0) a += TAU;
    const f = (a / TAU) * SIL_N;
    const i0 = Math.floor(f) % SIL_N;
    const i1 = (i0 + 1) % SIL_N;
    const k = f - Math.floor(f);
    return SIL_R[i0] + (SIL_R[i1] - SIL_R[i0]) * k;
  }

  // Horizontal slices of the heart silhouette at height y.
  function rowIntervals(y) {
    const xs = [];
    const n = OUTLINE.length;
    for (let i = 0; i < n; i++) {
      const a = OUTLINE[i], b = OUTLINE[(i + 1) % n];
      if ((a[1] <= y && b[1] > y) || (b[1] <= y && a[1] > y)) {
        const t = (y - a[1]) / (b[1] - a[1]);
        xs.push(a[0] + (b[0] - a[0]) * t);
      }
    }
    xs.sort((p, q) => p - q);
    const out = [];
    for (let i = 0; i + 1 < xs.length; i += 2) {
      if (xs[i + 1] - xs[i] > 0.004) out.push([xs[i], xs[i + 1]]);
    }
    return out;
  }

  let heartYMin = 0, heartYMax = 0;
  for (const p of OUTLINE) {
    if (p[1] < heartYMin) heartYMin = p[1];
    if (p[1] > heartYMax) heartYMax = p[1];
  }

  function layoutHeartWords() {
    if (!words.length) return;
    const pxPerUnit = (H / (2 * WORLD_HALF_H)) * heartFit;
    if (!(pxPerUnit > 1)) return;
    const rand = mulberry32(424242);
    const padY = 0.012;

    let T0 = 0;
    for (let i = 0; i < words.length; i++) T0 += Math.max(10, words[i].width);

    const rowsFor = (sizeK) => {
      const step = (baseFont * 1.02 * sizeK) / pxPerUnit;
      const rows = [];
      let capPx = 0;
      for (let y = heartYMax - padY; y >= heartYMin + padY; y -= step) {
        const ints = rowIntervals(y);
        const segs = [];
        for (let i = 0; i < ints.length; i++) {
          const wpx = (ints[i][1] - ints[i][0]) * pxPerUnit;
          if (wpx < baseFont * 1.5 * sizeK) continue;
          segs.push({ xa: ints[i][0], xb: ints[i][1] });
          capPx += wpx;
        }
        rows.push({ y, segs });
      }
      return { rows, capPx, step };
    };

    // Pick the word size so all words fill about one full layer plus a light overlay.
    const baseCap = rowsFor(1).capPx;
    const k = clamp(Math.sqrt((1.14 * baseCap) / T0), 0.5, 1.45);
    const { rows, step } = rowsFor(k);

    const pool = words.map((w) => ({ w, size: k * (0.9 + rand() * 0.22) }));
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      const tmp = pool[i]; pool[i] = pool[j]; pool[j] = tmp;
    }

    const placeAt = (item, x, y) => {
      const w = item.w;
      const dx = x, dy = y - HEART_CY;
      const r = Math.hypot(dx, dy);
      const R = silhouetteRadius(x, y) || 1;
      const s = clamp(r / R, 0, 0.985);
      const z = HEART_THICK * Math.pow(Math.max(0, 1 - s * s), 0.62);
      let nx = 0, ny = 0, nz = 1;
      if (s > 0.02 && r > 1e-5) {
        const dzd = -HEART_THICK * 0.62 * Math.pow(Math.max(1e-4, 1 - s * s), -0.38) * 2 * s / R;
        nx = -dzd * dx / r;
        ny = -dzd * dy / r;
      }
      const nl = Math.hypot(nx, ny, nz) || 1;
      w.hx = x; w.hy = y; w.hz = z;
      w.hnx = nx / nl; w.hny = ny / nl; w.hnz = nz / nl;
      w.hScale = item.size;
      item.done = true;
    };

    const placeSegment = (y, seg, strict) => {
      const avail = (seg[1] - seg[0]) * pxPerUnit * 0.95;
      if (avail < baseFont * 1.1 * k) return;
      const chosen = [];
      let used = 0;
      while (qi < pool.length) {
        const it = pool[qi];
        const wp = Math.max(8, it.w.width) * it.size;
        const gap = baseFont * it.size * 0.42;
        if (chosen.length === 0 && wp > avail) break;
        if (chosen.length > 0 && used + gap + wp > avail) break;
        chosen.push({ it, wp, gap });
        used += (chosen.length === 1 ? 0 : gap) + wp;
        qi++;
      }
      if (!chosen.length) return;
      let total = 0;
      for (let c = 0; c < chosen.length; c++) total += chosen[c].wp + (c > 0 ? chosen[c].gap : 0);
      let cursor = (seg[0] + seg[1]) * 0.5 - total / (2 * pxPerUnit);
      for (let c = 0; c < chosen.length; c++) {
        const ch = chosen[c];
        const cx = cursor + ch.wp / (2 * pxPerUnit);
        cursor += (ch.wp + ch.gap) / pxPerUnit;
        const yy = y + (rand() - 0.5) * step * (strict ? 0.1 : 0.3);
        placeAt(ch.it, cx, yy);
      }
    };

    let qi = 0;
    // Layer 0 fills the heart in clean rows.
    for (let ri = 0; ri < rows.length && qi < pool.length; ri++) {
      const row = rows[ri];
      for (let si = 0; si < row.segs.length && qi < pool.length; si++) {
        placeSegment(row.y, row.segs[si], true);
      }
    }
    // Leftover words sit in a light overlay between the rows.
    for (let pass = 0; pass < 3 && qi < pool.length; pass++) {
      for (let ri = pass % 2; ri < rows.length && qi < pool.length; ri += 2) {
        const row = rows[ri];
        const y = row.y - step * 0.5;
        const ints = rowIntervals(y);
        for (let si = 0; si < ints.length && qi < pool.length; si++) {
          placeSegment(y, { xa: ints[si][0], xb: ints[si][1] }, false);
        }
      }
    }
    // Safety net: any word that did not fit goes on the face.
    for (let i = 0; i < pool.length; i++) {
      if (pool[i].done) continue;
      const y = lerp(heartYMin + 0.15, heartYMax - 0.15, rand());
      const ints = rowIntervals(y);
      if (!ints.length) { placeAt(pool[i], (rand() - 0.5) * 0.6, -0.15); continue; }
      const seg = ints[Math.floor(rand() * ints.length)];
      placeAt(pool[i], lerp(seg[0], seg[1], 0.2 + rand() * 0.6), y);
    }
  }

  // ------------------------------------------------------------- build words
  function buildWords() {
    const n = LANGUAGES.length;
    const startAspect = Math.max(0.45, window.innerWidth / Math.max(1, window.innerHeight));
    const cols = Math.max(4, Math.round(Math.sqrt(n * startAspect)));
    const rows = Math.ceil(n / cols);
    const cells = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) cells.push([c, r]);
    for (let i = cells.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = cells[i]; cells[i] = cells[j]; cells[j] = tmp;
    }

    const halfCount = Math.ceil(n / 2);
    const heroCount = window.innerWidth < 640 ? 20 : HERO_COUNT;
    for (let i = 0; i < n; i++) {
      const item = LANGUAGES[i] || { t: 'I love you, Hilola', d: 'ltr' };
      const el = document.createElement('span');
      el.className = 'word';
      el.textContent = item.t;
      el.dir = item.d || 'ltr';
      const scatterColor = SCATTER_COLORS[i % SCATTER_COLORS.length];
      el.style.color = scatterColor;
      wordLayer.appendChild(el);

      const cell = cells[i];
      const u = (cell[0] + 0.5 + (rng() - 0.5) * 0.7) / cols;
      const v = (cell[1] + 0.5 + (rng() - 0.5) * 0.7) / rows;
      const depth = 0.55 + rng() * 0.6;
      const hero = i < heroCount;
      // A few words are bold, like the bright words in the reference heart.
      const bold = rng() < 0.15;
      if (bold) el.style.fontWeight = '700';

      // Heart-surface position is set later by layoutHeartWords().
      const frame = { p: [0, HEART_CY, 0], n: [0, 0, 1] };

      // Orbit around the rose after the heart dissolves.
      let orbit;
      if (hero) {
        orbit = {
          hero: true,
          ang0: i * 2.39996323 + rng() * 0.7,
          r: 1.95 + rng() * 0.62,
          yAmp: 0.10 + rng() * 0.36,
          yBase: (rng() - 0.5) * 0.85,
          phase: rng() * TAU,
          speed: (0.13 + rng() * 0.10) * (i % 3 === 0 ? -1 : 1),
          scale: 0.86 + rng() * 0.34,
          alphaMul: 0.82 + rng() * 0.18,
          ring: i % 2 === 0,
          ringR: 2.05 + rng() * 0.48,
          ringY: (rng() - 0.5) * 0.5,
          ringAng: rng() * TAU
        };
      } else {
        orbit = {
          hero: false,
          ang0: rng() * TAU,
          r: 2.35 + rng() * 1.35,
          yAmp: 0.25 + rng() * 0.6,
          yBase: (rng() - 0.5) * 2.3,
          phase: rng() * TAU,
          speed: (0.03 + rng() * 0.07) * (rng() < 0.5 ? -1 : 1),
          scale: 0.6 + rng() * 0.38,
          alphaMul: 0.6 + rng() * 0.4,
          ring: false
        };
      }

      words.push({
        el, i, langIndex: i, hero,
        u, v, depth,
        driftPhase: rng() * TAU,
        driftPhase2: rng() * TAU,
        driftSpeed: 0.35 + rng() * 0.5,
        driftAmp: 0.6 + rng() * 0.8,
        rotAmp: 2 + rng() * 5,
        rotPhase: rng() * TAU,
        scatterScale: hero ? lerp(0.82, 1.12, depth) : lerp(0.68, 1.06, depth) * 0.92,
        scatterAlpha: hero ? 0.66 + 0.3 * depth : 0.34 + 0.48 * depth,
        scatterColor,
        hx: frame.p[0], hy: frame.p[1], hz: frame.p[2],
        hnx: frame.n[0], hny: frame.n[1], hnz: frame.n[2],
        bold,
        hScale: 0.5,
        hDelay: rng() * 0.07,
        omDelay: rng() * 0.12,
        arc: (rng() < 0.5 ? -1 : 1) * (0.9 + rng() * 0.5),
        orbitRotAmp: hero ? (rng() - 0.5) * 10 : (rng() - 0.5) * 24,
        orbitRotPhase: rng() * TAU,
        colorIndex: Math.floor(rng() * ORBIT_COLORS.length),
        swapAt: 6 + rng() * 14,
        orbit,
        width: 100,
        lastAlpha: -1
      });
    }
  }

  // ---------------------------------------------------------------- stars 2D
  let sctx = null;
  function initStars() {
    sctx = starsCanvas.getContext('2d');
    const palette = ['255, 238, 245', '255, 190, 215', '255, 218, 231', '255, 156, 194', '255, 248, 251'];
    const count = 300;
    for (let i = 0; i < count; i++) {
      stars.push({
        u: rng(), v: rng(),
        r: 0.35 + Math.pow(rng(), 2.3) * 1.65,
        tw: 0.7 + rng() * 2.6,
        ph: rng() * TAU,
        speed: 0.12 + rng() * 0.3,
        amp: 0.004 + rng() * 0.009,
        col: palette[Math.floor(rng() * palette.length)],
        base: 0.3 + rng() * 0.62,
        big: rng() < 0.075
      });
    }
  }

  function drawStars(t, glow, glowFit) {
    if (!sctx) return;
    sctx.setTransform(1, 0, 0, 1, 0, 0);
    sctx.clearRect(0, 0, starsCanvas.width, starsCanvas.height);
    sctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    if (glow > 0.01 && glowFit) {
      // Soft crimson halo behind the heart.
      const pxUnit = H / (2 * WORLD_HALF_H);
      const gx = W / 2;
      const gy = H / 2 - (HEART_Y - 0.15 * glowFit) * pxUnit;
      const gr = (2.1 * glowFit) * pxUnit;
      const g1 = sctx.createRadialGradient(gx, gy, 0, gx, gy, gr);
      g1.addColorStop(0, 'rgba(225, 18, 66, ' + (0.34 * glow).toFixed(3) + ')');
      g1.addColorStop(0.45, 'rgba(170, 8, 46, ' + (0.20 * glow).toFixed(3) + ')');
      g1.addColorStop(1, 'rgba(90, 2, 24, 0)');
      sctx.fillStyle = g1;
      sctx.fillRect(0, 0, W, H);
      const g2 = sctx.createRadialGradient(gx, gy, 0, gx, gy, gr * 0.55);
      g2.addColorStop(0, 'rgba(255, 60, 96, ' + (0.22 * glow).toFixed(3) + ')');
      g2.addColorStop(1, 'rgba(255, 40, 90, 0)');
      sctx.fillStyle = g2;
      sctx.fillRect(0, 0, W, H);
    }
    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      const x = s.u * W + Math.sin(t * s.speed + s.ph) * W * s.amp + smPointerX * 6 * (0.4 + s.r * 0.3);
      const y = s.v * H + Math.cos(t * s.speed * 0.7 + s.ph * 1.3) * H * s.amp * 0.8 + smPointerY * 5 * (0.4 + s.r * 0.3);
      const tw = 0.62 + 0.38 * Math.sin(t * s.tw + s.ph);
      const a = clamp01(s.base * tw * (0.7 + 0.3 * smoothstep(0, 2, t)));
      const r = s.r;
      const color = 'rgba(' + s.col + ', 1)';
      if (s.big) {
        sctx.globalAlpha = a * 0.45;
        sctx.strokeStyle = color;
        sctx.lineWidth = 0.7;
        sctx.beginPath();
        sctx.moveTo(x - r * 3.6, y); sctx.lineTo(x + r * 3.6, y);
        sctx.moveTo(x, y - r * 3.6); sctx.lineTo(x, y + r * 3.6);
        sctx.stroke();
      }
      sctx.globalAlpha = a;
      sctx.fillStyle = color;
      sctx.beginPath();
      sctx.arc(x, y, r, 0, TAU);
      sctx.fill();
      if (r > 1.05) {
        sctx.globalAlpha = a * 0.16;
        sctx.beginPath();
        sctx.arc(x, y, r * 2.8, 0, TAU);
        sctx.fill();
      }
    }
    sctx.globalAlpha = 1;
  }

  // -------------------------------------------------------------- particles
  function initParticles() {
    const palette = [
      [1.0, 0.74, 0.84], [1.0, 0.42, 0.62], [1.0, 0.9, 0.93],
      [1.0, 0.22, 0.48], [1.0, 0.62, 0.80], [1.0, 0.55, 0.70]
    ];
    for (let i = 0; i < 440; i++) {
      particles.push({
        su: rand(-1.14, 1.14),
        sv: rand(-1.08, 1.08),
        sz: rand(-1.2, 1.2),
        rad: Math.pow(rng(), 0.72),
        phase: rng() * TAU,
        speed: (rng() - 0.5) * 0.9,
        jitter: rng() * 0.07,
        tw: 1.0 + rng() * 3.0,
        twPhase: rng() * TAU,
        size: 0.5 + rng(),
        color: palette[Math.floor(rng() * palette.length)]
      });
    }
  }

  // ---------------------------------------------------------------- WebGL
  let gl = null;
  let meshProg = null;
  let meshLoc = null;
  let pointProg = null;
  let pointLoc = null;
  let heartMesh = null;
  let flowerMesh = null;
  let pointBuf = null;

  const MESH_VS = `
    attribute vec3 aPos;
    attribute vec3 aNorm;
    attribute vec2 aUv;
    attribute vec4 aMeta;
    attribute vec2 aInfo;
    uniform mat4 uVP;
    uniform mat4 uModel;
    uniform float uKind;
    uniform float uOpen;
    uniform float uSwirl;
    varying vec3 vWorld;
    varying vec3 vNorm;
    varying vec2 vUv;
    varying vec2 vInfo;
    varying vec3 vObj;
    void main() {
      vec3 p = aPos;
      vec3 n = aNorm;
      if (uKind > 0.5) {
        // Petal: fold inward into a bud, then rotate around the flower axis.
        float fold = -(1.0 - uOpen) * aMeta.w;
        float cf = cos(fold);
        float sf = sin(fold);
        float py = p.y * cf - p.z * sf;
        float pz = p.y * sf + p.z * cf;
        float ny = n.y * cf - n.z * sf;
        float nz = n.y * sf + n.z * cf;
        p = vec3(p.x, py + aMeta.y, pz + aMeta.z);
        n = vec3(n.x, ny, nz);
        float az = aMeta.x + uSwirl * (0.35 + 0.55 * aInfo.x);
        float ca = cos(az);
        float sa = sin(az);
        p = vec3(p.x * ca + p.z * sa, p.y, -p.x * sa + p.z * ca);
        n = vec3(n.x * ca + n.z * sa, n.y, -n.x * sa + n.z * ca);
      }
      vec4 world = uModel * vec4(p, 1.0);
      vWorld = world.xyz;
      vObj = p;
      vNorm = (uModel * vec4(n, 0.0)).xyz;
      vUv = aUv;
      vInfo = aInfo;
      gl_Position = uVP * world;
    }
  `;

  const MESH_FS = `
    #ifdef GL_FRAGMENT_PRECISION_HIGH
      precision highp float;
    #else
      precision mediump float;
    #endif
    uniform float uTime;
    uniform float uKind;
    uniform float uOpacity;
    uniform float uDissolve;
    uniform vec3 uCamPos;
    varying vec3 vWorld;
    varying vec3 vNorm;
    varying vec2 vUv;
    varying vec2 vInfo;
    varying vec3 vObj;

    float hash31(vec3 p) {
      p = fract(p * 0.1031);
      p += dot(p, p.yzx + 33.33);
      return fract((p.x + p.y) * p.z);
    }
    float vnoise(vec3 p) {
      vec3 i = floor(p);
      vec3 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      float n000 = hash31(i);
      float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
      float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
      float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
      float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
      float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
      float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
      float n111 = hash31(i + vec3(1.0, 1.0, 1.0));
      float nx00 = mix(n000, n100, f.x);
      float nx10 = mix(n010, n110, f.x);
      float nx01 = mix(n001, n101, f.x);
      float nx11 = mix(n011, n111, f.x);
      float nxy0 = mix(nx00, nx10, f.y);
      float nxy1 = mix(nx01, nx11, f.y);
      return mix(nxy0, nxy1, f.z);
    }
    float fbm(vec3 p) {
      return 0.62 * vnoise(p) + 0.38 * vnoise(p * 2.03 + vec3(1.7));
    }

    void main() {
      vec3 V = normalize(uCamPos - vWorld);
      vec3 N = normalize(vNorm);
      if (dot(N, V) < 0.0) N = -N;

      bool isFlower = uKind > 0.5;
      vec3 base;

      if (isFlower) {
        // vUv.x = across petal (0..1), vUv.y = base -> tip (0..1)
        float ac = vUv.x * 2.0 - 1.0;
        float al = vUv.y;
        float tone = vInfo.x;
        vec3 cDeep = vec3(0.16, 0.001, 0.028);
        vec3 cWine = vec3(0.46, 0.005, 0.075);
        vec3 cCrimson = vec3(0.84, 0.018, 0.125);
        vec3 cRose = vec3(0.99, 0.075, 0.24);
        vec3 cPink = vec3(1.0, 0.25, 0.43);
        vec3 cBlush = vec3(1.0, 0.55, 0.69);
        base = mix(cDeep, cWine, smoothstep(0.0, 0.25, tone));
        base = mix(base, cCrimson, smoothstep(0.16, 0.55, tone));
        base = mix(base, cRose, smoothstep(0.46, 0.82, tone));
        base = mix(base, cPink, smoothstep(0.8, 1.0, tone) * 0.8);
        float edge = smoothstep(0.52, 1.0, abs(ac));
        float tip = smoothstep(0.55, 1.0, al);
        base *= 0.86 + 0.22 * vInfo.y;
        base *= mix(0.58, 1.0, smoothstep(0.0, 0.32, al));
        base = mix(base, cBlush, edge * (0.05 + 0.26 * tip) + tip * 0.14);
        float vein = 0.5 + 0.5 * cos(ac * 22.0 + sin(al * 5.0 + vInfo.y * 4.0) * 1.4);
        base *= 0.9 + 0.1 * vein * edge;
        float core = (1.0 - smoothstep(0.0, 0.35, tone)) * (1.0 - 0.55 * al);
        base += vec3(0.95, 0.16, 0.2) * core * 0.34;
        base += vec3(0.75, 0.04, 0.16) * pow(1.0 - al, 2.0) * 0.18;
      } else {
        float s = vUv.x;
        float ang = vUv.y * 6.28318;
        // Saturated ruby-crimson body, bright toward the front face.
        vec3 cDeep = vec3(0.46, 0.012, 0.075);
        vec3 cMid = vec3(0.86, 0.03, 0.135);
        vec3 cBright = vec3(1.0, 0.085, 0.20);
        vec3 cPink = vec3(1.0, 0.34, 0.46);
        base = mix(cDeep, cMid, smoothstep(0.0, 0.55, s));
        base = mix(base, cBright, smoothstep(0.42, 0.94, s));
        float swirl = 0.5 + 0.5 * sin(ang * 3.0 - s * 5.0 + uTime * 0.55);
        base += vec3(0.20, 0.014, 0.055) * swirl * smoothstep(0.15, 1.0, s);
        base = mix(base, cPink, smoothstep(0.92, 1.0, s) * 0.42);
      }

      // Shared studio lighting: side key for a strong 3D gradient, pink fill, gloss.
      vec3 L1 = normalize(vec3(-0.58, 0.64, 0.62));
      vec3 L2 = normalize(vec3(0.72, -0.28, 0.5));
      float wrap = clamp(dot(N, L1) * 0.5 + 0.5, 0.0, 1.0);
      float fill = clamp(dot(N, L2), 0.0, 1.0);
      vec3 H1 = normalize(L1 + V);
      vec3 H2 = normalize(L2 + V);
      float specPow = isFlower ? 34.0 : 72.0;
      float spec = pow(clamp(dot(N, H1), 0.0, 1.0), specPow);
      float spec2 = pow(clamp(dot(N, H2), 0.0, 1.0), 18.0);
      float fres = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.8);
      float ao = isFlower ? mix(0.46, 1.0, smoothstep(0.0, 0.42, vUv.y)) : 1.0;

      float lit = isFlower
        ? (0.16 + 0.62 * wrap + 0.55 * pow(wrap, 3.0) + 0.18 * fill)
        : (0.38 + 0.42 * wrap + 0.34 * pow(wrap, 3.0) + 0.10 * fill);
      vec3 col = base * lit * ao;
      col += vec3(1.0, 0.84, 0.9) * spec * (isFlower ? 0.62 : 0.5);
      col += vec3(1.0, 0.28, 0.48) * spec2 * 0.14;
      col += vec3(1.0, 0.2, 0.44) * fres * (isFlower ? 0.42 : 0.55);
      float back = pow(clamp(dot(-N, L1) * 0.5 + 0.5, 0.0, 1.0), 3.0);
      col += vec3(0.9, 0.06, 0.24) * back * (isFlower ? 0.1 : 0.16);

      col = vec3(1.0) - exp(-col * 1.2);
      col = pow(col, vec3(0.96));

      float alpha = uOpacity;
      if (!isFlower && uDissolve > 0.001) {
        // The heart burns away into glowing petals of light.
        float n = fbm(vObj * 3.4 + vec3(0.0, uTime * 0.10, 0.0));
        float thr = uDissolve * 1.16 - 0.08;
        float d = n - thr;
        if (d < 0.0) discard;
        float edgeGlow = 1.0 - smoothstep(0.0, 0.085, d);
        col += vec3(1.0, 0.62, 0.78) * edgeGlow * 2.4;
        alpha *= smoothstep(0.0, 0.04, d);
      }
      // Premultiplied alpha: keeps soft edges clean over the transparent canvas.
      gl_FragColor = vec4(col * alpha, alpha);
    }
  `;

  const POINT_VS = `
    attribute vec3 aPos;
    attribute vec3 aColor;
    attribute float aSize;
    attribute float aAlpha;
    uniform mat4 uVP;
    varying vec3 vColor;
    varying float vAlpha;
    void main() {
      gl_Position = uVP * vec4(aPos, 1.0);
      gl_PointSize = aSize;
      vColor = aColor;
      vAlpha = aAlpha;
    }
  `;

  const POINT_FS = `
    precision mediump float;
    varying vec3 vColor;
    varying float vAlpha;
    void main() {
      vec2 c = gl_PointCoord - 0.5;
      float d = length(c) * 2.0;
      float glow = pow(max(0.0, 1.0 - d), 2.2);
      float core = smoothstep(0.34, 0.0, d);
      float light = glow * 0.8 + core * 0.65;
      // Alpha follows the glow, so the square sprite corners never show.
      gl_FragColor = vec4(vColor * light * vAlpha, clamp(light * vAlpha * 0.45, 0.0, 1.0));
    }
  `;

  function compileShader(type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(sh);
      gl.deleteShader(sh);
      throw new Error('Shader compile failed: ' + log);
    }
    return sh;
  }

  function createProgram(vsSrc, fsSrc) {
    const vs = compileShader(gl.VERTEX_SHADER, vsSrc);
    const fs = compileShader(gl.FRAGMENT_SHADER, fsSrc);
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(prog);
      gl.deleteProgram(prog);
      throw new Error('Program link failed: ' + log);
    }
    return prog;
  }

  function makeBuffer(target, data) {
    const buf = gl.createBuffer();
    gl.bindBuffer(target, buf);
    gl.bufferData(target, data, gl.STATIC_DRAW);
    return buf;
  }

  function uploadMesh(geo) {
    return {
      pos: makeBuffer(gl.ARRAY_BUFFER, geo.pos),
      norm: makeBuffer(gl.ARRAY_BUFFER, geo.norm),
      uv: makeBuffer(gl.ARRAY_BUFFER, geo.uv),
      meta: makeBuffer(gl.ARRAY_BUFFER, geo.meta),
      info: makeBuffer(gl.ARRAY_BUFFER, geo.info),
      idx: makeBuffer(gl.ELEMENT_ARRAY_BUFFER, geo.idx),
      count: geo.idx.length
    };
  }

  function initGL() {
    try {
      gl = stageCanvas.getContext('webgl', {
        alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'high-performance'
      }) || stageCanvas.getContext('experimental-webgl');
    } catch (err) {
      gl = null;
    }
    if (!gl) {
      stageCanvas.style.display = 'none';
      return;
    }
    try {
      meshProg = createProgram(MESH_VS, MESH_FS);
      meshLoc = {
        aPos: gl.getAttribLocation(meshProg, 'aPos'),
        aNorm: gl.getAttribLocation(meshProg, 'aNorm'),
        aUv: gl.getAttribLocation(meshProg, 'aUv'),
        aMeta: gl.getAttribLocation(meshProg, 'aMeta'),
        aInfo: gl.getAttribLocation(meshProg, 'aInfo'),
        uVP: gl.getUniformLocation(meshProg, 'uVP'),
        uModel: gl.getUniformLocation(meshProg, 'uModel'),
        uKind: gl.getUniformLocation(meshProg, 'uKind'),
        uOpen: gl.getUniformLocation(meshProg, 'uOpen'),
        uSwirl: gl.getUniformLocation(meshProg, 'uSwirl'),
        uTime: gl.getUniformLocation(meshProg, 'uTime'),
        uOpacity: gl.getUniformLocation(meshProg, 'uOpacity'),
        uDissolve: gl.getUniformLocation(meshProg, 'uDissolve'),
        uCamPos: gl.getUniformLocation(meshProg, 'uCamPos')
      };
      pointProg = createProgram(POINT_VS, POINT_FS);
      pointLoc = {
        aPos: gl.getAttribLocation(pointProg, 'aPos'),
        aColor: gl.getAttribLocation(pointProg, 'aColor'),
        aSize: gl.getAttribLocation(pointProg, 'aSize'),
        aAlpha: gl.getAttribLocation(pointProg, 'aAlpha'),
        uVP: gl.getUniformLocation(pointProg, 'uVP')
      };
      heartMesh = uploadMesh(buildHeartGeometry());
      flowerMesh = uploadMesh(buildFlowerGeometry());
      pointBuf = {
        pos: gl.createBuffer(),
        col: gl.createBuffer(),
        size: gl.createBuffer(),
        alpha: gl.createBuffer()
      };
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.disable(gl.CULL_FACE);
      gl.clearColor(0, 0, 0, 0);
      gl.viewport(0, 0, stageCanvas.width, stageCanvas.height);
    } catch (err) {
      console.error(err);
      gl = null;
      stageCanvas.style.display = 'none';
    }
  }

  function disableAttribs(n) {
    for (let i = 0; i < n; i++) gl.disableVertexAttribArray(i);
  }

  function bindAttr(loc, buf, size) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
  }

  function drawMesh(mesh, kind, model, open, swirl, opacity, dissolve) {
    gl.useProgram(meshProg);
    disableAttribs(6);
    bindAttr(meshLoc.aPos, mesh.pos, 3);
    bindAttr(meshLoc.aNorm, mesh.norm, 3);
    bindAttr(meshLoc.aUv, mesh.uv, 2);
    bindAttr(meshLoc.aMeta, mesh.meta, 4);
    bindAttr(meshLoc.aInfo, mesh.info, 2);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.idx);

    gl.uniformMatrix4fv(meshLoc.uVP, false, vpMatrix);
    gl.uniformMatrix4fv(meshLoc.uModel, false, model);
    gl.uniform1f(meshLoc.uKind, kind);
    gl.uniform1f(meshLoc.uOpen, open);
    gl.uniform1f(meshLoc.uSwirl, swirl);
    gl.uniform1f(meshLoc.uTime, time);
    gl.uniform1f(meshLoc.uOpacity, opacity);
    gl.uniform1f(meshLoc.uDissolve, dissolve);
    gl.uniform3f(meshLoc.uCamPos, 0, 0, CAM_Z);
    gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0);
  }

  // --------------------------------------------------------------- layout
  function resize() {
    W = Math.max(1, window.innerWidth);
    H = Math.max(1, window.innerHeight);
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    aspect = W / H;
    halfW = WORLD_HALF_H * aspect;
    // Short landscape screens need a touch more room for the final caption.
    const shortK = H < 560 ? clamp(H / 560, 0.72, 1) : 1;
    heartFit = Math.min((halfW * 0.9) / 1.02, (WORLD_HALF_H * 0.84) / 1.0625) * shortK;
    flowerFit = Math.min(1, (halfW * 0.84) / FLOWER_FIT_RADIUS) * shortK;
    orbitFit = Math.min(1, (halfW * 0.88) / (2.45 * flowerFit));
    baseFont = clamp(Math.min(W, H) * 0.0152, 11.5, 15) * (H < 480 && W > H ? 0.86 : 1);

    stageCanvas.width = Math.round(W * DPR);
    stageCanvas.height = Math.round(H * DPR);
    starsCanvas.width = Math.round(W * DPR);
    starsCanvas.height = Math.round(H * DPR);

    if (gl) gl.viewport(0, 0, stageCanvas.width, stageCanvas.height);

    const proj = M4.perspective(FOV, aspect, 0.1, 60);
    const view = M4.translation(0, 0, -CAM_Z);
    vpMatrix = M4.mul(proj, view);

    for (let i = 0; i < words.length; i++) {
      words[i].el.style.fontSize = baseFont.toFixed(2) + 'px';
    }
    // Measure once after the font-size writes, so scatter words can stay on screen.
    for (let i = 0; i < words.length; i++) {
      words[i].width = words[i].el.offsetWidth || 100;
    }
    layoutHeartWords();
  }

  // ------------------------------------------------------------- interaction
  let touchY = null;
  let orbitColored = false;

  function onWheel(e) {
    e.preventDefault();
    let dy = e.deltaY;
    if (e.deltaMode === 1) dy *= 18;
    else if (e.deltaMode === 2) dy *= H;
    targetProgress = clamp01(targetProgress + (dy / (Math.min(H, 900) * 2.0)));
  }

  function onTouchStart(e) {
    if (e.touches.length === 1) touchY = e.touches[0].clientY;
  }

  function onTouchMove(e) {
    if (touchY === null || e.touches.length !== 1) return;
    e.preventDefault();
    const y = e.touches[0].clientY;
    const dy = touchY - y;
    touchY = y;
    if (dy !== 0) targetProgress = clamp01(targetProgress + dy / (Math.min(H, 900) * 0.95));
  }

  function onTouchEnd(e) {
    if (!e.touches || e.touches.length === 0) touchY = null;
  }

  function onKeyDown(e) {
    if (e.key === 'ArrowDown' || e.key === 'PageDown' || e.key === ' ') {
      e.preventDefault();
      targetProgress = clamp01(targetProgress + 0.09);
    } else if (e.key === 'ArrowUp' || e.key === 'PageUp') {
      e.preventDefault();
      targetProgress = clamp01(targetProgress - 0.09);
    } else if (e.key === 'Home') {
      e.preventDefault();
      targetProgress = 0;
    } else if (e.key === 'End') {
      e.preventDefault();
      targetProgress = 1;
    }
  }

  function onPointerMove(e) {
    if (e.pointerType === 'touch') return;
    pointerX = (e.clientX / W) * 2 - 1;
    pointerY = -((e.clientY / H) * 2 - 1);
  }

  function bindEvents() {
    window.addEventListener('resize', resize);
    window.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    window.addEventListener('touchcancel', onTouchEnd, { passive: true });
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('gesturestart', (e) => e.preventDefault());
  }

  // ------------------------------------------------------------ UI + cycling
  const ui = { hintShown: true, finalShown: false, lastBar: -1 };

  function updateUI(p) {
    const bar = Math.round(p * 100);
    if (bar !== ui.lastBar) {
      ui.lastBar = bar;
      if (progressBar) progressBar.style.width = bar + '%';
    }
    const showHint = p < 0.02;
    if (showHint !== ui.hintShown) {
      ui.hintShown = showHint;
      if (hintEl) hintEl.classList.toggle('hide', !showHint);
    }
    const showFinal = p > 0.84;
    if (showFinal !== ui.finalShown) {
      ui.finalShown = showFinal;
      if (finalEl) finalEl.classList.toggle('show', showFinal);
    }
  }

  function updateWordSwaps(t, orbitVis) {
    if (orbitVis > 0.55 && !orbitColored) {
      orbitColored = true;
      for (let i = 0; i < words.length; i++) {
        const w = words[i];
        if (w.hero) {
          w.colorIndex = (w.i * 3 + 1) % ORBIT_COLORS.length;
          w.el.style.color = ORBIT_COLORS[w.colorIndex];
        }
      }
    } else if (orbitVis < 0.22 && orbitColored) {
      orbitColored = false;
      for (let i = 0; i < words.length; i++) {
        const w = words[i];
        w.el.style.color = w.scatterColor;
        w.lastAlpha = -1;
      }
    }
    if (orbitVis < 0.9) return;
    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      if (!w.orbit.hero || t < w.swapAt) continue;
      let next = (w.langIndex + 19 + Math.floor(rng() * (LANGUAGES.length - 19))) % LANGUAGES.length;
      if (next === w.langIndex) next = (next + 1) % LANGUAGES.length;
      w.langIndex = next;
      const item = LANGUAGES[next];
      w.el.textContent = item.t;
      w.el.dir = item.d || 'ltr';
      w.colorIndex = (w.colorIndex + 1 + Math.floor(rng() * 3)) % ORBIT_COLORS.length;
      w.el.style.color = ORBIT_COLORS[w.colorIndex];
      w.swapAt = t + 3.4 + rng() * 4.8;
    }
  }

  // ---------------------------------------------------------------- render
  function render(t, dt, p) {
    const r = clamp((p - 0.01) / 0.385, 0, 1);            // gather into heart
    const o = clamp((p - 0.5) / 0.3, 0, 1);               // heart -> orbiting words
    const hd = smoothstep(0.545, 0.785, p);               // heart dissolves
    const fr = clamp((p - 0.55) / 0.25, 0, 1);            // rose opens
    const fo = easeInOutCubic(fr);
    const heartOpacity = smoothstep(0.07, 0.36, p);
    const flowerOpacity = smoothstep(0.545, 0.64, p);
    const orbitVis = easeInOutCubic(o);

    updateUI(p);
    updateWordSwaps(t, orbitVis);
    const heartGlow = smoothstep(0.12, 0.8, r) * (1 - hd) * (1 - 0.55 * orbitVis);
    drawStars(t, heartGlow, heartFit);

    // ---------- object transforms
    // Gentle sway keeps the text-covered front toward the viewer.
    const heartRotY = Math.sin(t * 0.32) * 0.42 + Math.sin(t * 0.13 + 1.0) * 0.12 + smPointerX * 0.22 + hd * 1.15;
    const heartRotX = -0.03 + smPointerY * 0.14 + Math.sin(t * 0.5) * 0.03 - hd * 0.22;
    const heartRotZ = Math.sin(t * 0.33) * 0.035 + smPointerX * 0.08 + hd * 0.22;
    const heartBeat = 1 + 0.016 * Math.sin(t * 2.15) * smoothstep(0.34, 0.58, p) * (1 - hd);
    const heartScale = heartFit * (0.88 + 0.12 * easeOutCubic(easeInOutCubic(r))) * (1 - 0.42 * hd) * heartBeat;
    const heartCenterY = HEART_Y + 0.022 * Math.sin(t * 0.8);
    let heartModel = M4.translation(0, heartCenterY, 0);
    heartModel = M4.mul(heartModel, M4.rotationY(heartRotY));
    heartModel = M4.mul(heartModel, M4.rotationZ(heartRotZ));
    heartModel = M4.mul(heartModel, M4.rotationX(heartRotX));
    heartModel = M4.mul(heartModel, M4.scaling(heartScale));

    const spin = t * 0.36 + fr * 0.55;
    const tiltX = 0.62 + 0.055 * Math.sin(t * 0.42) + smPointerY * 0.12;
    const tiltZ = -0.06 + 0.03 * Math.sin(t * 0.31) + smPointerX * 0.10;
    const flowerCenterY = -0.06 + 0.04 * Math.sin(t * 0.75);
    const flowerScale = flowerFit * (0.56 + 0.44 * easeOutCubic(fr));
    const orbitModel = M4.mul(
      M4.translation(0, flowerCenterY, 0),
      M4.mul(M4.rotationZ(tiltZ), M4.rotationX(tiltX))
    );
    const flowerModel = M4.mul(
      orbitModel,
      M4.mul(M4.rotationY(spin), M4.scaling(flowerScale))
    );

    // ---------- WebGL scene
    if (gl) {
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(true);
      gl.enable(gl.DEPTH_TEST);

      // Rose first, so the dissolving heart sits in front of it.
      if (flowerOpacity > 0.001) {
        drawMesh(flowerMesh, 1.0, flowerModel, fo, (1 - fo) * 0.55, flowerOpacity, 0.0);
      }
      if (heartOpacity > 0.001 && hd < 0.995) {
        drawMesh(heartMesh, 0.0, heartModel, 0.0, 0.0, heartOpacity, hd);
      }
      drawParticles(t, r, o, orbitModel);
    }

    // ---------- words
    const marginX = Math.max(14, W * 0.025);
    const marginTop = Math.max(46, H * 0.06);
    const marginBottom = Math.max(84, H * 0.1);
    const unit = Math.min(W, H);
    const appearSpan = 1.25;

    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      const orb = w.orbit;

      // 1) floating scatter position
      const amp = unit * (0.012 + 0.018 * w.depth) * w.driftAmp;
      const sxBase = marginX + w.u * (W - 2 * marginX);
      const syBase = marginTop + w.v * (H - marginTop - marginBottom);
      const par = (w.depth - 0.35) * 0.8;
      let x = sxBase
        + Math.sin(t * w.driftSpeed + w.driftPhase) * amp
        + Math.sin(t * 0.27 + w.driftPhase2) * amp * 0.6
        + smPointerX * 16 * par;
      let y = syBase
        + Math.cos(t * w.driftSpeed * 0.83 + w.driftPhase2) * amp * 0.8
        + Math.sin(t * 0.21 + w.driftPhase) * amp * 0.4
        + smPointerY * 11 * par;
      // On narrow screens, distant words get a little smaller so the field stays readable.
      const scatterK = W < 600 && !w.hero ? 0.84 : 1;
      // Keep every floating phrase fully inside the screen, even long ones.
      const halfWord = (w.width * 0.5) * w.scatterScale * scatterK + 12;
      x = W > halfWord * 2 + 16 ? clamp(x, halfWord + 8, W - halfWord - 8) : W / 2;
      let sc = w.scatterScale * scatterK;
      const appear = smoothstep(0.0, appearSpan, t - (i % 19) * 0.03);
      let al = w.scatterAlpha * (w.hero ? 1 : 0.92) * appear;
      let rot = Math.sin(t * 0.52 + w.rotPhase) * w.rotAmp;

      // 2) point on the rotating heart surface
      const hp = M4.point(heartModel, w.hx, w.hy, w.hz);
      const hn = M4.dir(heartModel, w.hnx, w.hny, w.hnz);
      const hzc = CAM_Z - hp[2];
      const hPersp = CAM_Z / hzc;
      const hpx = W / 2 + ((hp[0] * PROJ_F) / aspect / hzc) * (W / 2);
      const hpy = H / 2 - ((hp[1] * PROJ_F) / hzc) * (H / 2);
      const vx = -hp[0], vy = -hp[1], vz = CAM_Z - hp[2];
      const facing = (hn[0] * vx + hn[1] * vy + hn[2] * vz) / (Math.hypot(vx, vy, vz) || 1);
      const hFront = smoothstep(0.0, 0.3, facing);
      const hAlpha = 0.1 + 0.86 * hFront;

      const hcP = easeInOutCubic(clamp01(r * 1.09 - w.hDelay));
      x = lerp(x, hpx, hcP);
      y = lerp(y, hpy, hcP);
      sc = lerp(sc, w.hScale * hPersp, hcP);
      al = lerp(al, hAlpha, hcP);
      rot = lerp(rot, 0, hcP);

      // 3) orbit position around the rose (animated in real time)
      let omP = clamp01(o * 1.13 - w.omDelay);
      if (omP > 0.0001) {
        omP = easeInOutCubic(omP);
        let opx, opy, opz, oPersp;
        if (orb.ring) {
          // A loose halo ring around the whole bloom (half of the hero words).
          const rw = orb.ringR * flowerFit * orbitFit;
          const ra = orb.ringAng + t * orb.speed * 0.9;
          const rx = Math.cos(ra) * rw * 1.12;
          const ry = Math.sin(ra) * rw * 0.72 + orb.ringY * flowerFit * orbitFit + flowerCenterY;
          const rz = Math.sin(ra * 1.3 + orb.phase) * 0.85 * flowerFit;
          const rzc = CAM_Z - rz;
          oPersp = CAM_Z / rzc;
          opx = W / 2 + ((rx * PROJ_F) / aspect / rzc) * (W / 2);
          opy = H / 2 - ((ry * PROJ_F) / rzc) * (H / 2);
          opz = rz;
        } else {
          // A tilted orbit that sweeps in front of and behind the petals.
          const oa = orb.ang0 + t * orb.speed;
          const orr = orb.r * flowerFit * orbitFit;
          const oyy = (orb.yBase + Math.sin(oa * 1.35 + orb.phase) * orb.yAmp) * flowerFit * orbitFit;
          const ozz = Math.sin(oa) * orr * 0.94;
          const olx = Math.cos(oa) * orr;
          const op = M4.point(orbitModel, olx, oyy, ozz);
          const ozc = CAM_Z - op[2];
          oPersp = CAM_Z / ozc;
          opx = W / 2 + ((op[0] * PROJ_F) / aspect / ozc) * (W / 2);
          opy = H / 2 - ((op[1] * PROJ_F) / ozc) * (H / 2);
          opz = op[2];
        }

        const zFront = smoothstep(-0.62 * flowerFit, 0.22 * flowerFit, opz);
        const edgeFade = smoothstep(0.0, 0.06, Math.min(opx / W, 1 - opx / W, opy / H, 1 - opy / H));
        const oAlpha = orb.hero
          ? (0.42 + 0.58 * zFront) * 0.97 * orb.alphaMul * edgeFade
          : (0.055 + 0.27 * zFront) * 0.92 * orb.alphaMul * edgeFade;
        const oRot = Math.sin(t * (orb.hero ? 0.5 : 0.3) + w.orbitRotPhase) * w.orbitRotAmp;

        // Arc outward as the word leaves the heart.
        const sw = Math.sin(Math.PI * omP);
        const ang = sw * w.arc * 0.85;
        const ca = Math.cos(ang), sa = Math.sin(ang);
        const grow = 1 + 0.16 * sw;
        const dx = x - W / 2, dy = y - H / 2;
        const ax = W / 2 + (dx * ca - dy * sa) * grow;
        const ay = H / 2 + (dx * sa + dy * ca) * grow;

        x = lerp(ax, opx, omP);
        y = lerp(ay, opy, omP);
        sc = lerp(sc, orb.scale * oPersp, omP);
        al = lerp(al, oAlpha, omP);
        rot = lerp(rot, oRot, omP);
      }

      // Reserve a clean band for the final caption at the top.
      const capMix = smoothstep(0.8, 0.86, p);
      if (capMix > 0.001) {
        al *= lerp(1, smoothstep(H * 0.11, H * 0.2, y), capMix);
      }

      if (Math.abs(al - w.lastAlpha) > 0.006 || (al <= 0.001 && w.lastAlpha !== 0)) {
        w.lastAlpha = al;
        w.el.style.opacity = al <= 0.001 ? '0' : al.toFixed(3);
      }
      w.el.style.transform =
        'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0) ' +
        'translate(-50%,-50%) rotate(' + rot.toFixed(2) + 'deg) scale(' + sc.toFixed(3) + ')';
    }
  }

  function drawParticles(t, r, o, orbitModel) {
    const count = W < 700 ? 260 : 440;
    const pa = particleArrays;
    const pos = pa.pos, col = pa.col, size = pa.size, alpha = pa.alpha;
    const pScale = 0.74 + 0.26 * Math.min(1.5, Math.min(W, H) / 800);
    const glowBoost = 1 + 0.55 * Math.sin(Math.PI * o);

    for (let i = 0; i < count; i++) {
      const p = particles[i];
      const hcP = easeInOutCubic(clamp01(r * 1.08 - p.jitter));
      const omP = easeInOutCubic(clamp01(o * 1.12 - p.jitter));

      // dust floating in the whole room
      let x = p.su * halfW + smPointerX * 0.06;
      let y = p.sv * WORLD_HALF_H + smPointerY * 0.05;
      let z = p.sz * 1.4 + Math.sin(t * 0.22 + p.phase) * 0.12;

      // halo around the heart
      const hr = (1.35 + 1.25 * p.rad) * heartFit;
      const ha = p.phase + t * p.speed * 0.22 + (1 - r) * 2.0;
      const hx = Math.cos(ha) * hr;
      const hy = Math.sin(ha * 1.27 + p.phase) * hr * 0.86;
      const hz = Math.sin(ha) * hr * 0.70;
      x = lerp(x, hx, hcP);
      y = lerp(y, hy, hcP);
      z = lerp(z, hz, hcP);

      // cloud around the rose, with a little burst during the change
      const oa = p.phase + t * p.speed * 0.4;
      const orr = (1.65 + 1.55 * p.rad) * flowerFit * orbitFit;
      const ox = Math.cos(oa) * orr;
      const oy = (p.rad - 0.5) * 1.7 * flowerFit + Math.sin(oa * 1.5 + p.phase) * 0.26 * flowerFit;
      const oz = Math.sin(oa) * orr * 0.92;
      const op = M4.point(orbitModel, ox, oy, oz);
      const burst = Math.sin(Math.PI * omP);
      const fx = op[0] + Math.cos(oa) * burst * 0.55 * flowerFit;
      const fy = op[1] + Math.sin(oa * 1.3 + p.phase) * burst * 0.55 * flowerFit;
      const fz = op[2] + Math.sin(oa) * burst * 0.5 * flowerFit;
      x = lerp(x, fx, omP);
      y = lerp(y, fy, omP);
      z = lerp(z, fz, omP);

      const persp = CAM_Z / Math.max(0.8, CAM_Z - z);
      const tw = 0.45 + 0.55 * Math.sin(t * p.tw + p.twPhase);
      const a = clamp01((0.32 + 0.68 * tw) * (0.55 + 0.45 * p.rad)) * glowBoost;

      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
      col[i * 3] = p.color[0]; col[i * 3 + 1] = p.color[1]; col[i * 3 + 2] = p.color[2];
      size[i] = clamp((1.9 + 3.1 * p.size) * persp * DPR * pScale, 1, 28);
      alpha[i] = a;
    }

    gl.useProgram(pointProg);
    gl.uniformMatrix4fv(pointLoc.uVP, false, vpMatrix);
    disableAttribs(6);
    gl.bindBuffer(gl.ARRAY_BUFFER, pointBuf.pos);
    gl.bufferData(gl.ARRAY_BUFFER, pos.subarray(0, count * 3), gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(pointLoc.aPos);
    gl.vertexAttribPointer(pointLoc.aPos, 3, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, pointBuf.col);
    gl.bufferData(gl.ARRAY_BUFFER, col.subarray(0, count * 3), gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(pointLoc.aColor);
    gl.vertexAttribPointer(pointLoc.aColor, 3, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, pointBuf.size);
    gl.bufferData(gl.ARRAY_BUFFER, size.subarray(0, count), gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(pointLoc.aSize);
    gl.vertexAttribPointer(pointLoc.aSize, 1, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, pointBuf.alpha);
    gl.bufferData(gl.ARRAY_BUFFER, alpha.subarray(0, count), gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(pointLoc.aAlpha);
    gl.vertexAttribPointer(pointLoc.aAlpha, 1, gl.FLOAT, false, 0, 0);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.depthMask(false);
    gl.drawArrays(gl.POINTS, 0, count);
    gl.depthMask(true);
  }

  // ------------------------------------------------------------------ loop
  function frame(now) {
    requestAnimationFrame(frame);
    if (!lastNow) lastNow = now;
    let dt = (now - lastNow) / 1000;
    lastNow = now;
    if (dt < 0) dt = 0;
    if (dt > 0.05) dt = 0.05;
    time += dt;

    const pk = 1 - Math.exp(-5.6 * dt);
    progress += (targetProgress - progress) * pk;
    if (Math.abs(targetProgress - progress) < 0.00035) progress = targetProgress;
    const mk = 1 - Math.exp(-3.0 * dt);
    smPointerX += (pointerX - smPointerX) * mk;
    smPointerY += (pointerY - smPointerY) * mk;

    render(time, dt, progress);
  }

  // ------------------------------------------------------------------- init
  function init() {
    buildWords();
    initStars();
    initParticles();
    resize();
    initGL();
    bindEvents();

    // Deep link to a moment of the story: index.html?p=0.5
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.has('p')) {
        targetProgress = clamp01(parseFloat(params.get('p')) || 0);
        progress = targetProgress;
      }
    } catch (err) { /* ignore */ }

    window.__setProgress = (v, immediate) => {
      targetProgress = clamp01(Number(v) || 0);
      if (immediate) progress = targetProgress;
    };
    window.__love = {
      setProgress: (v, immediate) => window.__setProgress(v, immediate),
      get progress() { return progress; },
      get target() { return targetProgress; }
    };

    lastNow = performance.now();
    requestAnimationFrame(frame);
  }

  init();
})();
