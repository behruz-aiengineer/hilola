
// utils.js — easing, quality detection, typography, texture helpers

function clamp(v, min = 0, max = 1) { return Math.min(max, Math.max(min, v)); }
function lerp(a, b, t) { return a + (b - a) * t; }
function smoothstep(e0, e1, x) { const t = clamp((x - e0) / (e1 - e0)); return t * t * (3 - 2 * t); }
function smootherstep(e0, e1, x) { const t = clamp((x - e0) / (e1 - e0)); return t * t * t * (t * (t * 6 - 15) + 10); }
function easeOutCubic(t) { const c = clamp(t); return 1 - Math.pow(1 - c, 3); }
function easeInOutCubic(t) { const c = clamp(t); return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2; }
function damp(current, target, lambda, dt) { return lerp(current, target, 1 - Math.exp(-lambda * dt)); }
function seededRandom(seed) {
  let s = seed >>> 0;
  return function () {
    s += 0x6d2b79f5;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function detectQuality() {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const narrow = window.innerWidth < 768;
  const uaMobile = /Android|iPhone|iPad|iPod|Mobile|Opera Mini/i.test(navigator.userAgent);
  const isMobile = coarse || narrow || uaMobile;
  const memory = navigator.deviceMemory ?? 8;
  const cores = navigator.hardwareConcurrency ?? 8;
  const isLowPower = isMobile || memory <= 4 || cores <= 4;
  const dprCap = isLowPower ? 1.6 : 2;
  const pixelRatio = Math.min(window.devicePixelRatio || 1, dprCap);
  return {
    isMobile, isLowPower, pixelRatio,
    wordMultiplier: isLowPower ? 1 : 1.45,
    starCount: isLowPower ? 1500 : 2900,
    bokehCount: isLowPower ? 70 : 150,
    bloomStrength: isLowPower ? 0.34 : 0.46,
    bloomRadius: 0.52,
    msaa: isLowPower ? 2 : 4,
    enableParallax: !isLowPower && !reducedMotion,
    reducedMotion,
  };
}

const FONT_STACKS = {
  Latn: '"Segoe UI", "Helvetica Neue", "Noto Sans", "Arial Unicode MS", Arial, sans-serif',
  Cyrl: '"Segoe UI", "Noto Sans", "Arial Unicode MS", Arial, sans-serif',
  Arab: '"Segoe UI", "Noto Naskh Arabic", "Geeza Pro", Tahoma, "Arial Unicode MS", Arial, sans-serif',
  Hebr: '"Segoe UI", "Noto Sans Hebrew", "Arial Hebrew", "Gisha", Arial, sans-serif',
  Deva: '"Nirmala UI", "Noto Sans Devanagari", Mangal, sans-serif',
  Beng: '"Nirmala UI", "Noto Sans Bengali", Vrinda, sans-serif',
  Guru: '"Nirmala UI", "Noto Sans Gurmukhi", Raavi, sans-serif',
  Gujr: '"Nirmala UI", "Noto Sans Gujarati", Shruti, sans-serif',
  Orya: '"Nirmala UI", "Noto Sans Oriya", Kalinga, sans-serif',
  Taml: '"Nirmala UI", "Noto Sans Tamil", Latha, sans-serif',
  Telu: '"Nirmala UI", "Noto Sans Telugu", Gautami, sans-serif',
  Knda: '"Nirmala UI", "Noto Sans Kannada", Tunga, sans-serif',
  Mlym: '"Nirmala UI", "Noto Sans Malayalam", Kartika, sans-serif',
  Sinh: '"Nirmala UI", "Noto Sans Sinhala", "Iskoola Pota", sans-serif',
  Thai: '"Leelawadee UI", "Noto Sans Thai", Tahoma, sans-serif',
  Laoo: '"Leelawadee UI", "Noto Sans Lao", "DokChampa", sans-serif',
  Khmr: '"Khmer UI", "Noto Sans Khmer", "Leelawadee UI", sans-serif',
  Mymr: '"Myanmar Text", "Noto Sans Myanmar", sans-serif',
  Tibt: '"Microsoft Himalaya", "Noto Sans Tibetan", "Kailasa", sans-serif',
  Ethi: '"Nyala", "Noto Sans Ethiopic", "Abyssinica SIL", sans-serif',
  Geor: '"Sylfaen", "Noto Sans Georgian", sans-serif',
  Armn: '"Sylfaen", "Noto Sans Armenian", sans-serif',
  Jpan: '"Yu Gothic UI", "Yu Gothic", "Meiryo", "Hiragino Sans", "Noto Sans CJK JP", sans-serif',
  Kore: '"Malgun Gothic", "Apple SD Gothic Neo", "Noto Sans CJK KR", sans-serif',
  Hans: '"Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", "SimHei", sans-serif',
  Cher: '"Gadugi", "Noto Sans Cherokee", sans-serif',
  Cans: '"Euphemia", "Noto Sans Canadian Aboriginal", "Pigiarniq", sans-serif',
  Thaa: '"MV Boli", "Noto Sans Thaana", sans-serif',
};

function fontStack(script) { return FONT_STACKS[script] || FONT_STACKS.Latn; }

function renderPhraseCanvas(text, label, script, dir, scale = 1) {
  const stack = fontStack(script);
  const phraseSize = Math.round(54 * scale);
  const labelSize = Math.round(16 * scale);
  const padX = Math.round(22 * scale);
  const padTop = Math.round(14 * scale);
  const padBottom = Math.round(12 * scale);
  const gap = Math.round(6 * scale);
  const maxPhraseWidth = Math.round(1320 * scale);

  const measure = document.createElement('canvas').getContext('2d');
  measure.direction = dir === 'rtl' ? 'rtl' : 'ltr';
  measure.font = `600 ${phraseSize}px ${stack}`;
  let phraseW = measure.measureText(text).width;
  measure.font = `500 ${labelSize}px ${stack}`;
  const labelW = measure.measureText(label).width;

  let shrink = 1;
  if (phraseW > maxPhraseWidth) shrink = maxPhraseWidth / phraseW;
  const fs = Math.max(12, Math.round(phraseSize * shrink));

  const canvas = document.createElement('canvas');
  const width = Math.ceil(Math.max(phraseW * shrink, labelW) + padX * 2);
  const height = Math.ceil(padTop + fs * 1.28 + gap + labelSize * 1.35 + padBottom);
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  ctx.direction = dir === 'rtl' ? 'rtl' : 'ltr';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  const cx = canvas.width / 2;
  const phraseY = padTop + fs * 1.02;

  ctx.font = `600 ${fs}px ${stack}`;
  const grad = ctx.createLinearGradient(0, padTop, 0, padTop + fs * 1.22);
  grad.addColorStop(0, '#fff7fa');
  grad.addColorStop(0.55, '#ffe3ec');
  grad.addColorStop(1, '#ffc0d6');
  ctx.fillStyle = grad;
  ctx.shadowColor = 'rgba(255, 105, 160, 0.55)';
  ctx.shadowBlur = 14 * scale;
  ctx.fillText(text, cx, phraseY);
  ctx.shadowBlur = 0;
  ctx.shadowColor = 'transparent';

  ctx.font = `500 ${labelSize}px ${stack}`;
  ctx.fillStyle = 'rgba(255, 196, 214, 0.78)';
  try { ctx.letterSpacing = `${Math.round(1.6 * scale)}px`; } catch (e) {}
  ctx.fillText(label, cx, phraseY + gap + labelSize * 1.15);

  return { canvas, aspect: width / height };
}

function createTextTexture(phrase) {
  const tex = new THREE.CanvasTexture(phrase.canvas);
  tex.encoding = THREE.sRGBEncoding;
  tex.anisotropy = 4;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}
