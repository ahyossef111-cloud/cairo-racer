/* ============================================================
   Cairo Night Racer 2 — 6-car race, pseudo-3D, no dependencies
   ============================================================ */
(function () {
'use strict';

var W = 0, H = 0, DPR = 1;
var canvas = document.getElementById('c');
var ctx = canvas.getContext('2d', { alpha: false });

/* ---------------- helpers ---------------- */
function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
function lerp(a, b, t) { return a + (b - a) * t; }
function rand(a, b) { return a + Math.random() * (b - a); }
function randInt(a, b) { return Math.floor(rand(a, b + 1)); }
function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
function easeIn(a, b, p) { return a + (b - a) * p * p; }
function easeOut(a, b, p) { return a + (b - a) * (1 - Math.pow(1 - p, 2)); }
function easeInOut(a, b, p) { return a + (b - a) * ((-Math.cos(p * Math.PI) / 2) + 0.5); }
var ARD = '٠١٢٣٤٥٦٧٨٩';
function ar(n) { return String(n).replace(/\d/g, function (d) { return ARD[+d]; }); }
function fmtTime(sec) {
  if (!isFinite(sec) || sec < 0) sec = 0;
  var m = Math.floor(sec / 60), s = sec - m * 60;
  return m + ':' + (s < 10 ? '0' : '') + s.toFixed(2);
}
function $(id) { return document.getElementById(id); }
var params = new URLSearchParams(location.search);
function Q(k, d) { var v = params.get(k); return v === null ? d : v; }

/* ---------------- config ---------------- */
var CFG = {
  segLen: 200,
  roadW: 2000,
  drawDist: 170,
  camHeight: 1150,
  fov: 100,
  baseDepth: 1 / Math.tan((100 / 2) * Math.PI / 180),
  maxKmh: 268,
  boostKmh: 318,
  unitsPerKmh: 46,
  laps: parseInt(Q('laps', '3'), 10) || 3,
  fogColor: [10, 16, 22]
};
var camDepth = CFG.baseDepth;

/* ---------------- canvas sizing ---------------- */
function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, parseFloat(Q('dpr', '2')));
  var w = window.innerWidth, h = window.innerHeight;
  W = Math.round(w * DPR); H = Math.round(h * DPR);
  canvas.width = W; canvas.height = H;
  canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
  horizonY = Math.round(H * 0.44);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  buildStatic();
}
window.addEventListener('resize', function () { setTimeout(resize, 60); });
window.addEventListener('orientationchange', function () { setTimeout(resize, 160); });

/* ---------------- track ---------------- */
var segments = [];
var trackLen = 0;

function lastY() { return segments.length ? segments[segments.length - 1].p2.y : 0; }

function addSegment(curve, y) {
  var n = segments.length;
  segments.push({
    index: n,
    curve: curve,
    p1: { y: lastY(), z: n * CFG.segLen, screen: {} },
    p2: { y: y, z: (n + 1) * CFG.segLen, screen: {} },
    sprites: [],
    cars: [],
    fogLvl: 0,
    clip: 0,
    band: 0
  });
}

function addRoad(enter, hold, leave, curve, y) {
  var startY = lastY(), endY = startY + y;
  var total = enter + hold + leave;
  var n;
  for (n = 0; n < enter; n++) addSegment(easeIn(0, curve, n / enter), easeInOut(startY, endY, n / total));
  for (n = 0; n < hold; n++) addSegment(curve, easeInOut(startY, endY, (enter + n) / total));
  for (n = 0; n < leave; n++) addSegment(easeInOut(curve, 0, n / leave), easeInOut(startY, endY, (enter + hold + n) / total));
}

function buildTrack() {
  segments = [];
  addRoad(60, 60, 60, 0, 0);        // start / finish straight
  addRoad(40, 40, 40, 2.2, 0);      // right sweeper
  addRoad(30, 30, 30, 0, 2600);     // crest up
  addRoad(45, 45, 45, -3.0, 0);     // long left
  addRoad(30, 30, 30, 0, -2600);    // down
  addRoad(25, 25, 25, 4.2, 0);      // hard right
  addRoad(40, 40, 40, 0, 2000);     // up
  addRoad(45, 45, 45, -2.0, 0);     // left
  addRoad(30, 30, 30, 0, -2000);    // down
  addRoad(50, 50, 50, 1.4, 0);      // fast sweeper
  addRoad(70, 70, 70, 0, 0);        // main straight
  trackLen = segments.length * CFG.segLen;

  // start / finish band on the first segments
  var i;
  for (i = 0; i < 4; i++) segments[i].startLine = true;
}

/* ---------------- scenery ---------------- */
function addSprite(seg, sp) { if (seg) seg.sprites.push(sp); }

function placeScenery() {
  var i, seg, side;
  for (i = 0; i < segments.length; i++) {
    seg = segments[i];
    side = (i % 2 === 0) ? 1 : -1;

    // street lamps every 14 segments, both sides offset
    if (i % 14 === 3) {
      addSprite(seg, { img: SPR.lamp, off: 1.26, w: 240, lift: 0, pool: 1.15, refl: true, rc: '255,186,104' });
      addSprite(seg, { img: SPR.lamp, off: -1.26, w: 240, lift: 0, pool: 1.15, refl: true, rc: '255,186,104' });
    }
    // palms
    if (i % 19 === 7) addSprite(seg, { img: SPR.palm, off: side * rand(1.5, 1.9), w: rand(1500, 2100), lift: 0 });
    // buildings: far ring first so near ones overlap them
    if (i % 7 === 2) {
      addSprite(seg, { img: pick(SPR.buildings), off: rand(3.1, 4.8), w: rand(2000, 3200), lift: 0 });
      addSprite(seg, { img: pick(SPR.buildings), off: -rand(3.1, 4.8), w: rand(2000, 3200), lift: 0 });
    }
    if (i % 5 === 0) {
      addSprite(seg, { img: pick(SPR.buildings), off: rand(1.95, 2.5), w: rand(1400, 2300), lift: 0, pool: 2.0 });
      addSprite(seg, { img: pick(SPR.buildings), off: -rand(1.95, 2.5), w: rand(1400, 2300), lift: 0, pool: 2.0 });
    }
    // shop signs
    if (i % 23 === 11) addSprite(seg, { img: pick(SPR.signs), off: side * rand(1.34, 1.5), w: rand(1200, 1700), lift: 620 });
    // minaret / tower silhouettes further out
    if (i % 37 === 5) addSprite(seg, { img: SPR.minaret, off: -rand(4.2, 5.6), w: rand(2400, 3200), lift: 0 });
  }
  // start gantry over the road
  addSprite(segments[26], { img: SPR.gantry, off: 0, w: 4600, lift: 0 });
}

/* ---------------- fog palette ---------------- */
var PAL = [];
function buildPalette() {
  var steps = 14, i, t, r, g, b, fr = CFG.fogColor[0], fg = CFG.fogColor[1], fb = CFG.fogColor[2];
  for (i = 0; i < steps; i++) {
    t = i / (steps - 1);
    function mix(c1, c2) { return Math.round(lerp(c1, c2, t * 0.94)); }
    PAL.push({
      ground: 'rgb(' + mix(14, fr) + ',' + mix(20, fg) + ',' + mix(26, fb) + ')',
      ground2: 'rgb(' + mix(10, fr) + ',' + mix(15, fg) + ',' + mix(21, fb) + ')',
      road: 'rgb(' + mix(32, fr) + ',' + mix(36, fg) + ',' + mix(42, fb) + ')',
      road2: 'rgb(' + mix(27, fr) + ',' + mix(31, fg) + ',' + mix(37, fb) + ')',
      rumbleA: 'rgb(' + mix(196, fr) + ',' + mix(200, fg) + ',' + mix(204, fb) + ')',
      rumbleB: 'rgb(' + mix(122, fr) + ',' + mix(58, fg) + ',' + mix(52, fb) + ')',
      lane: 'rgb(' + mix(206, fr) + ',' + mix(212, fg) + ',' + mix(218, fb) + ')',
      edge: 'rgb(' + mix(168, fr) + ',' + mix(176, fg) + ',' + mix(184, fb) + ')'
    });
  }
}
/* ---------------- sprite factory ---------------- */
var SPR = { buildings: [], signs: [], cars: [] };

function mk(w, h) {
  var c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
  return c;
}

/* --- rear view of a car --- */
function makeCar(body, accent, isPlayer) {
  var w = 360, h = 198, c = mk(w, h), g = c.getContext('2d');
  var cx = w / 2;
  var bottom = h - 14;

  // contact shadow
  var sh = g.createRadialGradient(cx, bottom + 4, 8, cx, bottom + 4, w * 0.55);
  sh.addColorStop(0, 'rgba(0,0,0,0.85)');
  sh.addColorStop(0.5, 'rgba(0,0,0,0.42)');
  sh.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = sh;
  g.beginPath(); g.ellipse(cx, bottom + 4, w * 0.55, h * 0.12, 0, 0, 7); g.fill();

  // wheels
  function wheel(x) {
    g.fillStyle = '#05070a';
    g.beginPath();
    if (g.roundRect) g.roundRect(x, h * 0.66, w * 0.115, h * 0.29, 6); else g.rect(x, h * 0.66, w * 0.115, h * 0.29);
    g.fill();
    g.fillStyle = 'rgba(160,185,200,0.16)';
    g.fillRect(x + 3, h * 0.70, w * 0.09, 4);
  }
  wheel(cx - w * 0.475);
  wheel(cx + w * 0.36);

  // body silhouette
  var bg = g.createLinearGradient(0, h * 0.28, 0, bottom);
  bg.addColorStop(0, body[0]);
  bg.addColorStop(0.30, body[1]);
  bg.addColorStop(0.66, body[2]);
  bg.addColorStop(1, body[3]);
  g.fillStyle = bg;
  g.beginPath();
  g.moveTo(cx - w * 0.425, bottom - 4);
  g.lineTo(cx - w * 0.455, h * 0.60);
  g.quadraticCurveTo(cx - w * 0.455, h * 0.505, cx - w * 0.395, h * 0.475);
  g.quadraticCurveTo(cx - w * 0.345, h * 0.375, cx - w * 0.245, h * 0.345);
  g.lineTo(cx + w * 0.245, h * 0.345);
  g.quadraticCurveTo(cx + w * 0.345, h * 0.375, cx + w * 0.395, h * 0.475);
  g.quadraticCurveTo(cx + w * 0.455, h * 0.505, cx + w * 0.455, h * 0.60);
  g.lineTo(cx + w * 0.425, bottom - 4);
  g.closePath(); g.fill();

  // soft specular sweep across the body
  g.save();
  g.beginPath();
  g.moveTo(cx - w * 0.425, bottom - 4);
  g.lineTo(cx - w * 0.455, h * 0.60);
  g.quadraticCurveTo(cx - w * 0.455, h * 0.505, cx - w * 0.395, h * 0.475);
  g.quadraticCurveTo(cx - w * 0.345, h * 0.375, cx - w * 0.245, h * 0.345);
  g.lineTo(cx + w * 0.245, h * 0.345);
  g.quadraticCurveTo(cx + w * 0.345, h * 0.375, cx + w * 0.395, h * 0.475);
  g.quadraticCurveTo(cx + w * 0.455, h * 0.505, cx + w * 0.455, h * 0.60);
  g.lineTo(cx + w * 0.425, bottom - 4);
  g.closePath(); g.clip();
  var sp = g.createLinearGradient(cx - w * 0.3, h * 0.42, cx + w * 0.15, h * 0.75);
  sp.addColorStop(0, 'rgba(200,225,240,0.20)');
  sp.addColorStop(0.45, 'rgba(200,225,240,0.04)');
  sp.addColorStop(1, 'rgba(200,225,240,0)');
  g.fillStyle = sp;
  g.fillRect(0, 0, w, h);
  g.restore();

  // rear glass
  var wg = g.createLinearGradient(0, h * 0.35, 0, h * 0.53);
  wg.addColorStop(0, 'rgba(150,195,215,0.55)');
  wg.addColorStop(0.30, 'rgba(22,34,44,0.98)');
  wg.addColorStop(1, 'rgba(6,10,15,1)');
  g.fillStyle = wg;
  g.beginPath();
  g.moveTo(cx - w * 0.215, h * 0.368);
  g.lineTo(cx + w * 0.215, h * 0.368);
  g.lineTo(cx + w * 0.275, h * 0.515);
  g.lineTo(cx - w * 0.275, h * 0.515);
  g.closePath(); g.fill();
  // glass reflection streak
  g.save();
  g.beginPath();
  g.moveTo(cx - w * 0.215, h * 0.368); g.lineTo(cx + w * 0.215, h * 0.368);
  g.lineTo(cx + w * 0.275, h * 0.515); g.lineTo(cx - w * 0.275, h * 0.515);
  g.closePath(); g.clip();
  g.globalAlpha = 0.30; g.fillStyle = '#d7ecf7';
  g.beginPath();
  g.moveTo(cx - w * 0.05, h * 0.355); g.lineTo(cx + w * 0.07, h * 0.355);
  g.lineTo(cx - w * 0.10, h * 0.53); g.lineTo(cx - w * 0.22, h * 0.53);
  g.closePath(); g.fill();
  g.restore();

  // roof edge highlight
  g.strokeStyle = 'rgba(190,220,240,0.30)'; g.lineWidth = 2.5;
  g.beginPath(); g.moveTo(cx - w * 0.245, h * 0.347); g.lineTo(cx + w * 0.245, h * 0.347); g.stroke();

  // spoiler
  g.fillStyle = '#0a0e12';
  g.beginPath();
  if (g.roundRect) g.roundRect(cx - w * 0.44, h * 0.535, w * 0.88, h * 0.035, 4); else g.rect(cx - w * 0.44, h * 0.535, w * 0.88, h * 0.035);
  g.fill();
  g.fillStyle = 'rgba(190,215,230,0.20)';
  g.fillRect(cx - w * 0.44, h * 0.535, w * 0.88, 2);

  // tail light bar
  var ty = h * 0.605, th = h * 0.048;
  var tg = g.createLinearGradient(0, ty, 0, ty + th);
  tg.addColorStop(0, '#ff6a44');
  tg.addColorStop(0.45, '#e21c0c');
  tg.addColorStop(1, '#6d0702');
  g.fillStyle = tg;
  g.beginPath();
  if (g.roundRect) g.roundRect(cx - w * 0.375, ty, w * 0.75, th, 5); else g.rect(cx - w * 0.375, ty, w * 0.75, th);
  g.fill();
  g.save();
  g.globalCompositeOperation = 'lighter';
  var gl = g.createLinearGradient(0, ty - 6, 0, ty + th + 8);
  gl.addColorStop(0, 'rgba(255,70,30,0)');
  gl.addColorStop(0.5, 'rgba(255,80,40,0.55)');
  gl.addColorStop(1, 'rgba(255,60,20,0)');
  g.fillStyle = gl;
  g.fillRect(cx - w * 0.42, ty - 6, w * 0.84, th + 14);
  g.restore();
  // brighter end caps
  g.fillStyle = '#ffd7c8';
  g.fillRect(cx - w * 0.365, ty + 2, w * 0.055, th - 4);
  g.fillRect(cx + w * 0.31, ty + 2, w * 0.055, th - 4);

  // bumper / diffuser
  g.fillStyle = 'rgba(8,11,15,0.92)';
  g.beginPath();
  if (g.roundRect) g.roundRect(cx - w * 0.34, h * 0.68, w * 0.68, h * 0.15, 6); else g.rect(cx - w * 0.34, h * 0.68, w * 0.68, h * 0.15);
  g.fill();
  // plate
  g.fillStyle = 'rgba(212,222,224,0.88)';
  g.fillRect(cx - w * 0.06, h * 0.715, w * 0.12, h * 0.05);
  g.fillStyle = 'rgba(28,38,48,0.9)';
  g.fillRect(cx - w * 0.046, h * 0.728, w * 0.092, h * 0.024);
  // exhausts
  g.fillStyle = '#0a0d10';
  g.beginPath(); g.arc(cx - w * 0.155, h * 0.80, 7, 0, 7); g.fill();
  g.beginPath(); g.arc(cx + w * 0.155, h * 0.80, 7, 0, 7); g.fill();
  g.fillStyle = 'rgba(255,120,60,0.35)';
  g.beginPath(); g.arc(cx - w * 0.155, h * 0.80, 3.5, 0, 7); g.fill();
  g.beginPath(); g.arc(cx + w * 0.155, h * 0.80, 3.5, 0, 7); g.fill();

  // shoulder rim light
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.strokeStyle = 'rgba(180,215,235,0.35)'; g.lineWidth = 3;
  g.beginPath();
  g.moveTo(cx - w * 0.40, h * 0.472);
  g.quadraticCurveTo(cx - w * 0.345, h * 0.375, cx - w * 0.245, h * 0.348);
  g.moveTo(cx + w * 0.40, h * 0.472);
  g.quadraticCurveTo(cx + w * 0.345, h * 0.375, cx + w * 0.245, h * 0.348);
  g.stroke();
  g.restore();

  if (accent) {
    g.fillStyle = accent;
    g.globalAlpha = 0.75;
    g.fillRect(cx - w * 0.452, h * 0.545, w * 0.05, h * 0.055);
    g.fillRect(cx + w * 0.402, h * 0.545, w * 0.05, h * 0.055);
    g.globalAlpha = 1;
  }
  if (isPlayer) {
    g.save();
    g.globalCompositeOperation = 'lighter';
    var ug = g.createRadialGradient(cx, bottom - 2, 4, cx, bottom - 2, w * 0.5);
    ug.addColorStop(0, 'rgba(255,70,40,0.42)');
    ug.addColorStop(1, 'rgba(255,60,30,0)');
    g.fillStyle = ug;
    g.beginPath(); g.ellipse(cx, bottom - 2, w * 0.5, h * 0.09, 0, 0, 7); g.fill();
    g.restore();
  }
  return c;
}

/* --- street lamp --- */
function makeLamp() {
  var w = 140, h = 520, c = mk(w, h), g = c.getContext('2d');
  g.strokeStyle = '#2b3138'; g.lineWidth = 7;
  g.beginPath(); g.moveTo(22, h - 4); g.lineTo(22, 74); g.stroke();
  g.strokeStyle = '#3a424a'; g.lineWidth = 5;
  g.beginPath(); g.moveTo(22, 76); g.quadraticCurveTo(30, 40, 86, 44); g.stroke();
  g.fillStyle = '#4a535c';
  g.beginPath(); g.ellipse(88, 46, 22, 9, 0.2, 0, 7); g.fill();
  g.save();
  g.globalCompositeOperation = 'lighter';
  var gl = g.createRadialGradient(88, 50, 2, 88, 50, 120);
  gl.addColorStop(0, 'rgba(255,238,190,1)');
  gl.addColorStop(0.16, 'rgba(255,206,120,0.72)');
  gl.addColorStop(0.45, 'rgba(255,170,70,0.22)');
  gl.addColorStop(1, 'rgba(255,150,40,0)');
  g.fillStyle = gl;
  g.beginPath(); g.arc(88, 50, 120, 0, 7); g.fill();
  g.restore();
  return c;
}

/* --- palm --- */
function makePalm() {
  var w = 220, h = 420, c = mk(w, h), g = c.getContext('2d');
  g.strokeStyle = '#241d18'; g.lineWidth = 12; g.lineCap = 'round';
  g.beginPath(); g.moveTo(112, h - 4); g.quadraticCurveTo(104, h * 0.5, 124, 96); g.stroke();
  g.strokeStyle = '#2c241d'; g.lineWidth = 8;
  g.beginPath(); g.moveTo(112, h - 4); g.quadraticCurveTo(106, h * 0.55, 122, 100); g.stroke();
  var i, a, L;
  for (i = 0; i < 9; i++) {
    a = -Math.PI / 2 + (i - 4) * 0.42;
    L = 74 + (i % 3) * 18;
    g.strokeStyle = i % 2 ? '#1d3326' : '#24402e';
    g.lineWidth = 9;
    g.beginPath();
    g.moveTo(124, 96);
    g.quadraticCurveTo(124 + Math.cos(a) * L * 0.6, 96 + Math.sin(a) * L * 0.8,
      124 + Math.cos(a) * L, 96 + Math.sin(a) * L * 0.55 + 16);
    g.stroke();
  }
  return c;
}

/* --- building silhouette with lit windows --- */
function makeBuilding(seed) {
  var w = 256, h = 900, c = mk(w, h), g = c.getContext('2d');
  var r = (function (s) { return function () { s = (s * 16807) % 2147483647; return s / 2147483647; }; })(seed * 7919 + 13);
  var bodyH = h * (0.62 + r() * 0.38);
  var y0 = h - bodyH;
  var grd = g.createLinearGradient(0, y0, 0, h);
  grd.addColorStop(0, '#18212a');
  grd.addColorStop(0.55, '#111820');
  grd.addColorStop(1, '#080d12');
  g.fillStyle = grd;
  g.fillRect(4, y0, w - 8, bodyH);
  // parapet + roof clutter
  g.fillStyle = '#0d1319';
  g.fillRect(2, y0 - 6, w - 4, 10);
  if (r() > 0.55) { g.fillRect(w * 0.2, y0 - 30, 16, 26); }
  if (r() > 0.6) { g.fillRect(w * 0.68, y0 - 22, 22, 18); }

  // window grid
  var cols = 9, padX = 12, cellW = (w - padX * 2) / cols;
  var rows = Math.floor(bodyH / 22), i, j;
  for (j = 1; j < rows - 1; j++) {
    // a whole floor is sometimes dark
    var floorLit = r() < 0.72;
    for (i = 0; i < cols; i++) {
      if (!floorLit && r() < 0.7) continue;
      if (r() > 0.52) continue;
      var warm = r() < 0.82;
      var a = 0.30 + r() * 0.55;
      g.fillStyle = warm ? 'rgba(255,198,124,' + a.toFixed(2) + ')' : 'rgba(150,220,240,' + a.toFixed(2) + ')';
      g.fillRect(padX + i * cellW + 2, y0 + 12 + j * 22, cellW - 5, 9);
    }
  }
  // shopfront glow at the base
  var sg = g.createLinearGradient(0, h - 90, 0, h);
  sg.addColorStop(0, 'rgba(255,170,80,0)');
  sg.addColorStop(1, 'rgba(255,170,80,0.30)');
  g.fillStyle = sg;
  g.fillRect(4, h - 90, w - 8, 90);
  // occasional neon strip
  if (r() > 0.72) {
    g.save();
    g.globalAlpha = 0.55;
    g.fillStyle = r() > 0.5 ? 'rgba(255,90,130,0.9)' : 'rgba(120,225,255,0.9)';
    g.fillRect(w - 22, y0 + 20, 5, bodyH * 0.42);
    g.restore();
  }
  return c;
}

/* --- shop sign board (Arabic) --- */
function makeSign(text, color) {
  var w = 260, h = 90, c = mk(w, h), g = c.getContext('2d');
  g.fillStyle = 'rgba(10,14,18,0.92)';
  if (g.roundRect) { g.beginPath(); g.roundRect(2, 2, w - 4, h - 4, 10); g.fill(); } else g.fillRect(2, 2, w - 4, h - 4);
  g.save();
  g.shadowColor = color; g.shadowBlur = 26;
  g.strokeStyle = color; g.lineWidth = 4;
  if (g.roundRect) { g.beginPath(); g.roundRect(6, 6, w - 12, h - 12, 8); g.stroke(); } else g.strokeRect(6, 6, w - 12, h - 12);
  g.fillStyle = color;
  g.font = '700 46px "Cairo","Tajawal",Tahoma,sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, w / 2, h / 2 + 3);
  g.restore();
  return c;
}

/* --- distant minaret --- */
function makeMinaret() {
  var w = 120, h = 420, c = mk(w, h), g = c.getContext('2d');
  g.fillStyle = '#0f171e';
  g.fillRect(w / 2 - 22, 150, 44, h - 150);
  g.beginPath(); g.moveTo(w / 2 - 22, 150); g.lineTo(w / 2, 60); g.lineTo(w / 2 + 22, 150); g.closePath(); g.fill();
  g.beginPath(); g.arc(w / 2, 56, 7, 0, 7); g.fill();
  g.fillRect(w / 2 - 32, 210, 64, 10);
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.fillStyle = 'rgba(120,255,190,0.55)';
  g.fillRect(w / 2 - 8, 168, 16, 12);
  g.restore();
  return c;
}

/* --- start gantry --- */
function makeGantry() {
  var w = 720, h = 300, c = mk(w, h), g = c.getContext('2d');
  g.fillStyle = '#0d1216';
  g.fillRect(20, 40, 26, h - 40);
  g.fillRect(w - 46, 40, 26, h - 40);
  g.fillRect(10, 30, w - 20, 26);
  g.fillStyle = '#161d24';
  g.fillRect(10, 30, w - 20, 8);
  // banner
  var bg = g.createLinearGradient(0, 60, 0, 150);
  bg.addColorStop(0, '#151d24');
  bg.addColorStop(1, '#0a1014');
  g.fillStyle = bg;
  g.fillRect(50, 58, w - 100, 92);
  g.save();
  g.shadowColor = '#ffb347'; g.shadowBlur = 24;
  g.fillStyle = '#ffd58a';
  g.font = '800 54px "Cairo","Tajawal",Tahoma,sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('سباق القاهرة', w / 2, 106);
  g.restore();
  // checkered start strip
  var i;
  for (i = 0; i < 16; i++) {
    g.fillStyle = i % 2 ? '#e8eef2' : '#12181d';
    g.fillRect(30 + i * ((w - 60) / 16), 160, (w - 60) / 16, 16);
  }
  return c;
}

/* --- sky and skyline --- */
var SKY = null, SKYLINE = null;
function buildSky() {
  var sw = Math.round(W * 1.5), sh = Math.round(H * 0.78);
  SKY = mk(sw, sh);
  var g = SKY.getContext('2d');
  var grd = g.createLinearGradient(0, 0, 0, sh);
  grd.addColorStop(0, '#01040a');
  grd.addColorStop(0.42, '#071019');
  grd.addColorStop(0.72, '#122029');
  grd.addColorStop(0.9, '#26343a');
  grd.addColorStop(1, '#4a4238');
  g.fillStyle = grd; g.fillRect(0, 0, sw, sh);

  // stars
  var i;
  for (i = 0; i < 220; i++) {
    var x = Math.random() * sw, y = Math.random() * sh * 0.62;
    var a = Math.random() * 0.55 + 0.06;
    g.fillStyle = 'rgba(210,235,255,' + a.toFixed(2) + ')';
    g.fillRect(x, y, Math.random() < 0.15 ? 2 : 1, Math.random() < 0.15 ? 2 : 1);
  }
  // moon
  var mx = sw * 0.72, my = sh * 0.20, mr = Math.max(18, W * 0.035);
  var mg = g.createRadialGradient(mx, my, mr * 0.2, mx, my, mr * 5);
  mg.addColorStop(0, 'rgba(255,248,225,0.5)');
  mg.addColorStop(0.2, 'rgba(255,240,200,0.12)');
  mg.addColorStop(1, 'rgba(255,230,180,0)');
  g.fillStyle = mg; g.beginPath(); g.arc(mx, my, mr * 5, 0, 7); g.fill();
  g.fillStyle = '#f7f0d8'; g.beginPath(); g.arc(mx, my, mr, 0, 7); g.fill();

  // city light dome
  var cg = g.createRadialGradient(sw * 0.5, sh, 10, sw * 0.5, sh, sw * 0.7);
  cg.addColorStop(0, 'rgba(255,172,96,0.30)');
  cg.addColorStop(0.4, 'rgba(220,140,80,0.10)');
  cg.addColorStop(1, 'rgba(180,110,70,0)');
  g.fillStyle = cg; g.fillRect(0, sh * 0.3, sw, sh * 0.7);

  /* skyline silhouettes */
  SKYLINE = mk(sw, Math.round(H * 0.3));
  var sg = SKYLINE.getContext('2d'), shh = SKYLINE.height, sww = SKYLINE.width;
  // far haze blocks
  var x2 = 0;
  while (x2 < sww) {
    var bw = rand(20, 70), bh = rand(shh * 0.25, shh * 0.7);
    sg.fillStyle = 'rgba(26,40,50,0.85)';
    sg.fillRect(x2, shh - bh, bw, bh);
    x2 += bw * 0.9;
  }
  // near blocks with windows
  x2 = -20;
  while (x2 < sww) {
    var bw2 = rand(28, 88), bh2 = rand(shh * 0.35, shh * 0.95);
    var bx = x2, by = shh - bh2;
    var bgr = sg.createLinearGradient(0, by, 0, shh);
    bgr.addColorStop(0, 'rgba(14,21,28,0.97)');
    bgr.addColorStop(1, 'rgba(8,13,18,0.99)');
    sg.fillStyle = bgr;
    sg.fillRect(bx, by, bw2, bh2);
    var k, j;
    for (k = 0; k < Math.floor(bw2 / 9); k++) {
      for (j = 0; j < Math.floor(bh2 / 12); j++) {
        if (Math.random() < 0.34) {
          sg.fillStyle = Math.random() < 0.8 ? 'rgba(255,196,120,0.55)' : 'rgba(150,225,240,0.45)';
          sg.fillRect(bx + 4 + k * 9, by + 6 + j * 12, 3.5, 4.5);
        }
      }
    }
    x2 += bw2 + rand(2, 14);
  }
  // Cairo Tower
  var tx = sww * 0.24, th = shh * 1.02;
  sg.fillStyle = 'rgba(10,16,22,1)';
  sg.fillRect(tx - 7, shh - th * 0.62, 14, th * 0.62);
  sg.beginPath();
  sg.ellipse(tx, shh - th * 0.66, 26, 12, 0, 0, 7);
  sg.fill();
  sg.fillRect(tx - 4, shh - th * 0.98, 8, th * 0.32);
  sg.beginPath(); sg.moveTo(tx - 4, shh - th * 0.98); sg.lineTo(tx, shh - th * 1.02); sg.lineTo(tx + 4, shh - th * 0.98); sg.closePath(); sg.fill();
  sg.save();
  sg.globalCompositeOperation = 'lighter';
  sg.fillStyle = 'rgba(255,150,170,0.28)';
  sg.beginPath(); sg.ellipse(tx, shh - th * 0.66, 20, 8, 0, 0, 7); sg.fill();
  sg.restore();
  // minarets
  var m;
  for (m = 0; m < 7; m++) {
    var mx2 = rand(0, sww), mh = shh * rand(0.5, 0.9);
    sg.fillStyle = 'rgba(11,17,23,1)';
    sg.fillRect(mx2 - 5, shh - mh, 10, mh);
    sg.beginPath(); sg.moveTo(mx2 - 7, shh - mh); sg.lineTo(mx2, shh - mh - 26); sg.lineTo(mx2 + 7, shh - mh); sg.closePath(); sg.fill();
    sg.fillRect(mx2 - 10, shh - mh * 0.62, 20, 5);
  }
  // fog over the skyline base
  var fg = sg.createLinearGradient(0, shh * 0.35, 0, shh);
  fg.addColorStop(0, 'rgba(18,28,34,0)');
  fg.addColorStop(0.6, 'rgba(20,30,37,0.55)');
  fg.addColorStop(1, 'rgba(24,34,40,0.92)');
  sg.fillStyle = fg; sg.fillRect(0, 0, sww, shh);
}

function buildSprites() {
  SPR.cars = [
    makeCar(['#3d4a55', '#2a343d', '#1b2229', '#0e1318'], '#7fd8ea'),
    makeCar(['#5a3a2a', '#41271b', '#2b1a12', '#150c08'], '#ffb347'),
    makeCar(['#2f3a52', '#1e2738', '#141b27', '#0a0e15'], '#9fd8ff'),
    makeCar(['#3a4a3c', '#26332a', '#18211b', '#0c110e'], '#9ef7b0'),
    makeCar(['#4a2c3c', '#331d29', '#22131b', '#120a0e'], '#ff7fb0')
  ];
  SPR.player = makeCar(['#c8341c', '#9c2112', '#6d130b', '#3d0a06'], '#ffd08a', true);
  SPR.lamp = makeLamp();
  SPR.palm = makePalm();
  SPR.minaret = makeMinaret();
  SPR.gantry = makeGantry();
  SPR.buildings = [];
  var i;
  for (i = 0; i < 7; i++) SPR.buildings.push(makeBuilding(i + 1));
  SPR.signs = [
    makeSign('مطعم', '#ffb347'),
    makeSign('كافيه', '#7fd8ea'),
    makeSign('بنزين', '#9ef7b0'),
    makeSign('القاهرة', '#ff9f7f'),
    makeSign('فندق', '#c9a0ff')
  ];
  SPR.pool = mk(160, 80);
  var pg = SPR.pool.getContext('2d');
  var prg = pg.createRadialGradient(80, 40, 2, 80, 40, 78);
  prg.addColorStop(0, 'rgba(255,205,130,0.62)');
  prg.addColorStop(0.45, 'rgba(255,170,80,0.20)');
  prg.addColorStop(1, 'rgba(255,150,50,0)');
  pg.fillStyle = prg; pg.fillRect(0, 0, 160, 80);
}

function buildStatic() {
  buildSky();
  buildSprites();
}
/* ---------------- projection + rendering ---------------- */
var horizonY = 0;
var blurCanvas = null, blurCtx = null, blurOn = true;

function project(p, offX, camY, cz, depth) {
  var s = depth / Math.max(cz, 1);
  var sc = p.screen;
  sc.s = s;
  sc.x = W / 2 + s * offX * W / 2;
  sc.y = horizonY - s * (p.y - camY) * H / 2;
  sc.w = s * CFG.roadW * W / 2;
  sc.z = cz;
}

function poly(x1, y1, x2, y2, x3, y3, x4, y4, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.lineTo(x4, y4);
  ctx.closePath(); ctx.fill();
}

var skyScroll = 0;
var rain = [];

function initRain() {
  rain = [];
  var i;
  for (i = 0; i < 130; i++) {
    rain.push({ x: Math.random(), y: Math.random(), l: rand(0.02, 0.06), v: rand(0.55, 1.5), a: rand(0.10, 0.34) });
  }
}

function renderRoad(baseSeg, basePercent, playerX, camDepthNow, speedPct) {
  var playerY = lerp(baseSeg.p1.y, baseSeg.p2.y, basePercent);
  var camY = playerY + CFG.camHeight;
  var x = 0, dx = -(baseSeg.curve * basePercent);
  var maxy = H;
  var N = segments.length;
  var n, seg, s1, s2, y1, y2, w1, w2, x1, x2, r1, r2;
  var drawn = [];

  for (n = 0; n < CFG.drawDist; n++) {
    seg = segments[(baseSeg.index + n) % N];
    var cz1 = (n - basePercent) * CFG.segLen;
    var cz2 = cz1 + CFG.segLen;
    seg.drawn = false;
    if (cz2 <= 2) { x += dx; dx += seg.curve; continue; }

    project(seg.p1, x - playerX * CFG.roadW, camY, Math.max(cz1, 2), camDepthNow);
    project(seg.p2, x + dx - playerX * CFG.roadW, camY, cz2, camDepthNow);

    x += dx;
    dx += seg.curve;

    s1 = seg.p1.screen; s2 = seg.p2.screen;
    y1 = s1.y; y2 = s2.y; w1 = s1.w; w2 = s2.w; x1 = s1.x; x2 = s2.x;
    seg.clip = maxy;

    if (s1.z <= 2 || y2 >= y1 || y2 >= maxy) continue;

    var fog = Math.pow(n / CFG.drawDist, 1.5);
    var pi = Math.min(PAL.length - 1, Math.floor(fog * (PAL.length - 1)));
    var P = PAL[pi];
    seg.fogLvl = pi;
    seg.drawn = true;
    seg.sp1 = s1;

    r1 = w1 / 8.5; r2 = w2 / 8.5;

    // ground
    ctx.fillStyle = (seg.index % 2 === 0) ? P.ground : P.ground2;
    ctx.fillRect(0, Math.floor(y2), W, Math.ceil(y1 - y2) + 1);

    // rumble strips
    if (w1 > 2) {
      var rb = (Math.floor(seg.index / 3) % 2) ? P.rumbleA : P.rumbleB;
      poly(x1 - w1 - r1, y1, x1 - w1, y1, x2 - w2, y2, x2 - w2 - r2, y2, rb);
      poly(x1 + w1 + r1, y1, x1 + w1, y1, x2 + w2, y2, x2 + w2 + r2, y2, rb);
    }

    // asphalt (alternate a hair for texture)
    var roadCol = (seg.index % 4 < 2) ? P.road : P.road2;
    poly(x1 - w1, y1, x1 + w1, y1, x2 + w2, y2, x2 - w2, y2, roadCol);

    // start / finish chequer
    if (seg.startLine) {
      var sq = 8, q;
      for (q = 0; q < sq; q++) {
        var f1 = -1 + 2 * (q / sq), f2 = -1 + 2 * ((q + 1) / sq);
        poly(x1 + w1 * f1, y1, x1 + w1 * f2, y1, x2 + w2 * f2, y2, x2 + w2 * f1, y2,
          (q + (seg.index % 2)) % 2 ? 'rgba(232,238,242,0.92)' : 'rgba(14,19,24,0.92)');
      }
    }

    // lane markings
    if (w1 > 6 && n < 110) {
      var lw1 = Math.max(1, w1 * 0.012), lw2 = Math.max(1, w2 * 0.012);
      if (Math.floor(seg.index / 3) % 2 === 0) {
        poly(x1 - lw1, y1, x1 + lw1, y1, x2 + lw2, y2, x2 - lw2, y2, P.lane);
        [-0.36, 0.36].forEach(function (o) {
          var a1 = x1 + w1 * o, a2 = x2 + w2 * o;
          poly(a1 - lw1 * 0.7, y1, a1 + lw1 * 0.7, y1, a2 + lw2 * 0.7, y2, a2 - lw2 * 0.7, y2, P.lane);
        });
      }
      // road edge lines
      poly(x1 - w1 * 0.955, y1, x1 - w1 * 0.925, y1, x2 - w2 * 0.925, y2, x2 - w2 * 0.955, y2, P.edge);
      poly(x1 + w1 * 0.925, y1, x1 + w1 * 0.955, y1, x2 + w2 * 0.955, y2, x2 + w2 * 0.925, y2, P.edge);
    }

    maxy = y2;
    drawn.push(n);
  }
  return drawn;
}

function drawSprite(img, sp, scr, alpha) {
  if (!scr) return;
  var wpx = sp.w * scr.s * W / 2;
  if (wpx < 1.5) return;
  var hpx = wpx * (img.height / img.width);
  var sx = scr.x + sp.off * scr.w;
  var baseY = scr.y - (sp.lift || 0) * scr.s * W / 2;

  if (sx + wpx / 2 < -40 || sx - wpx / 2 > W + 40) return;
  if (baseY - hpx > H) return;

  // wet-road light pool
  if (sp.pool && SPR.pool) {
    var pw = scr.w * sp.pool, ph = Math.max(2, pw * 0.26);
    if (pw > 4) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.42;
      ctx.drawImage(SPR.pool, sx - pw / 2, baseY - ph * 0.55, pw, ph);
      ctx.restore();
    }
  }
  ctx.globalAlpha = alpha;
  ctx.drawImage(img, 0, 0, img.width, img.height, sx - wpx / 2, baseY - hpx, wpx, hpx);
  // wet reflection
  if (sp.refl && wpx > 8) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = alpha * 0.16;
    ctx.translate(sx, baseY);
    ctx.scale(1, -0.55);
    ctx.drawImage(img, 0, 0, img.width, img.height, -wpx / 2, 0, wpx, hpx);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

function drawCarSprite(car, scr, img, alpha) {
  var wpx = car.w * scr.s * W / 2;
  if (wpx < 2) return;
  var hpx = wpx * (img.height / img.width);
  var sx = scr.x + car.off * scr.w;
  var baseY = scr.y;
  if (sx + wpx / 2 < -30 || sx - wpx / 2 > W + 30) return;
  ctx.globalAlpha = alpha;
  ctx.drawImage(img, 0, 0, img.width, img.height, sx - wpx / 2, baseY - hpx * 0.86, wpx, hpx);
  ctx.globalAlpha = 1;
}

/* ---------------- main render ---------------- */
var shakeX = 0, shakeY = 0, shakeAmp = 0;
var boostFlash = 0;

function render(state) {
  var baseSeg = state.baseSeg, basePercent = state.basePercent;
  var speedPct = state.speed / CFG.boostKmh;
  var spd = clamp(state.speed / CFG.maxKmh, 0, 1.35);

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#05080c';
  ctx.fillRect(0, 0, W, H);

  // camera shake
  shakeAmp = lerp(shakeAmp, spd * spd * 2.2 + (state.boosting ? 5.5 : 0) + state.crash * 26, 0.22);
  shakeX = (Math.random() - 0.5) * shakeAmp * DPR;
  shakeY = (Math.random() - 0.5) * shakeAmp * DPR;

  // FOV widens with speed
  var depth = CFG.baseDepth * (1 + 0.26 * Math.pow(clamp(spd, 0, 1), 1.4));
  camDepth = depth;

  ctx.save();
  ctx.translate(shakeX, shakeY);

  /* --- sky --- */
  var skyOff = -skyScroll * 0.35;
  var skyW = Math.max(W * 1.5, W + 2);
  var skyH = SKY.height * (W / SKY.width);
  ctx.drawImage(SKY, clamp(skyOff, -(SKY.width - W), 0), 0, SKY.width, SKY.height, 0, horizonY - skyH + 2, skyW, skyH);

  /* --- skyline --- */
  if (SKYLINE) {
    var slW = Math.max(W * 1.35, W + 2);
    var slH = SKYLINE.height * (slW / SKYLINE.width);
    var slOff = clamp(-skyScroll * 0.62 - W * 0.05, -(slW - W), 0);
    ctx.globalAlpha = 0.95;
    ctx.drawImage(SKYLINE, 0, 0, SKYLINE.width, SKYLINE.height, slOff, horizonY - slH + 4, slW, slH);
    ctx.globalAlpha = 1;
  }

  /* --- road --- */
  renderRoad(baseSeg, basePercent, state.playerX, depth, spd);

  /* --- fog band at the horizon --- */
  var fogG = ctx.createLinearGradient(0, horizonY - H * 0.04, 0, horizonY + H * 0.22);
  fogG.addColorStop(0, 'rgba(12,19,25,0)');
  fogG.addColorStop(0.22, 'rgba(12,19,25,0.80)');
  fogG.addColorStop(0.55, 'rgba(11,17,23,0.30)');
  fogG.addColorStop(1, 'rgba(10,16,22,0)');
  ctx.fillStyle = fogG;
  ctx.fillRect(0, horizonY - H * 0.04, W, H * 0.26);

  /* --- scenery + AI cars, far to near --- */
  var N = segments.length, n, seg, k;
  for (n = CFG.drawDist - 1; n >= 0; n--) {
    seg = segments[(baseSeg.index + n) % N];
    if (!seg.drawn) continue;
    var alpha = 1 - Math.pow(n / CFG.drawDist, 2.2) * 0.92;
    for (k = 0; k < seg.sprites.length; k++) {
      var sp = seg.sprites[k];
      drawSprite(sp.img, sp, seg.p1.screen, alpha);
    }
    if (seg.cars && seg.cars.length) {
      seg.cars.sort(function (a, b) { return b.off - a.off; });
      for (k = 0; k < seg.cars.length; k++) {
        var c = seg.cars[k];
        drawCarSprite(c, seg.p1.screen, c.img, alpha);
      }
    }
  }

  /* --- headlight cones on the wet road --- */
  var hy = H * 0.995, hx = W / 2 + state.playerX * W * 0.13;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  var hg = ctx.createLinearGradient(0, hy, 0, horizonY + H * 0.12);
  hg.addColorStop(0, 'rgba(255,240,205,0.13)');
  hg.addColorStop(0.35, 'rgba(255,225,170,0.045)');
  hg.addColorStop(1, 'rgba(255,215,150,0)');
  ctx.fillStyle = hg;
  ctx.beginPath();
  ctx.moveTo(hx - W * 0.10, hy);
  ctx.lineTo(hx - W * 0.52, horizonY + H * 0.10);
  ctx.lineTo(hx + W * 0.52, horizonY + H * 0.10);
  ctx.lineTo(hx + W * 0.10, hy);
  ctx.closePath();
  ctx.fill();
  // near pool under the nose
  var np = ctx.createRadialGradient(hx, H * 0.93, 6, hx, H * 0.93, W * 0.55);
  np.addColorStop(0, 'rgba(255,235,195,0.14)');
  np.addColorStop(1, 'rgba(255,220,170,0)');
  ctx.fillStyle = np;
  ctx.fillRect(0, H * 0.72, W, H * 0.28);
  ctx.restore();

  /* --- player car --- */
  drawPlayer(state);

  /* --- rain --- */
  drawRain(state);

  /* --- speed lines --- */
  drawSpeedLines(spd, state);

  /* --- motion blur ghost --- */
  if (blurOn && blurCanvas && spd > 0.55) {
    blurCtx.globalAlpha = 1;
    blurCtx.drawImage(canvas, 0, 0, blurCanvas.width, blurCanvas.height);
    ctx.save();
    ctx.globalAlpha = clamp((spd - 0.55) * 0.42, 0, 0.30);
    ctx.drawImage(blurCanvas, 0, 0, W, H);
    ctx.restore();
  }

  /* --- boost flash --- */
  if (boostFlash > 0.01) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var bf = ctx.createRadialGradient(W / 2, H * 0.85, 10, W / 2, H * 0.85, W * 0.95);
    bf.addColorStop(0, 'rgba(150,235,255,' + (0.26 * boostFlash).toFixed(3) + ')');
    bf.addColorStop(0.4, 'rgba(60,170,255,' + (0.12 * boostFlash).toFixed(3) + ')');
    bf.addColorStop(1, 'rgba(30,120,255,0)');
    ctx.fillStyle = bf;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
    boostFlash *= 0.90;
  }

  /* --- grade: vignette + cool shadows --- */
  var vg = ctx.createRadialGradient(W / 2, H * 0.55, Math.min(W, H) * 0.28, W / 2, H * 0.55, Math.max(W, H) * 0.78);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(0.65, 'rgba(2,5,9,0.30)');
  vg.addColorStop(1, 'rgba(1,3,6,0.78)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(8,26,40,0.10)';
  ctx.fillRect(0, 0, W, H);

  ctx.restore();
}

function drawPlayer(state) {
  var img = SPR.player;
  var wpx = W * 0.40;
  var hpx = wpx * (img.height / img.width);
  var x = W / 2 + state.playerX * W * 0.062;
  var y = H * 0.935 - hpx * 0.86;
  // subtle tilt when steering
  var tilt = state.steer * 0.05;
  ctx.save();
  ctx.translate(x, y + hpx / 2);
  ctx.rotate(tilt);
  // brake glow when slowing
  if (state.brake) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var bg = ctx.createRadialGradient(0, hpx * 0.30, 4, 0, hpx * 0.30, wpx * 0.5);
    bg.addColorStop(0, 'rgba(255,60,30,0.55)');
    bg.addColorStop(1, 'rgba(255,40,20,0)');
    ctx.fillStyle = bg;
    ctx.beginPath(); ctx.ellipse(0, hpx * 0.30, wpx * 0.5, hpx * 0.18, 0, 0, 7); ctx.fill();
    ctx.restore();
  }
  ctx.drawImage(img, -wpx / 2, -hpx / 2, wpx, hpx);
  ctx.restore();

  // boost jets behind the exhausts
  if (state.boosting) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var fy = y + hpx * 0.98;
    [-0.14, 0.14].forEach(function (o) {
      var fx = x + o * wpx;
      var fl = ctx.createRadialGradient(fx, fy, 1, fx, fy, wpx * 0.20);
      fl.addColorStop(0, 'rgba(225,250,255,0.9)');
      fl.addColorStop(0.30, 'rgba(120,215,255,0.45)');
      fl.addColorStop(1, 'rgba(50,140,255,0)');
      ctx.fillStyle = fl;
      ctx.beginPath();
      ctx.ellipse(fx, fy + Math.random() * 5, wpx * 0.10, hpx * 0.30, 0, 0, 7);
      ctx.fill();
    });
    ctx.restore();
  }
}

function drawRain(state) {
  var spd = clamp(state.speed / CFG.maxKmh, 0, 1.3);
  ctx.save();
  ctx.strokeStyle = 'rgba(190,225,240,0.5)';
  ctx.lineWidth = Math.max(1, 1.2 * DPR);
  ctx.beginPath();
  var i, d, x, y, len;
  for (i = 0; i < rain.length; i++) {
    d = rain[i];
    x = d.x * W;
    y = d.y * H;
    len = (d.l * H) * (1 + spd * 1.4);
    ctx.globalAlpha = d.a * (0.55 + spd * 0.6);
    ctx.moveTo(x, y);
    ctx.lineTo(x - len * 0.16, y + len);
  }
  ctx.stroke();
  ctx.restore();
}

function updateRain(dt, speed) {
  var i, d, spd = clamp(speed / CFG.maxKmh, 0, 1.3);
  for (i = 0; i < rain.length; i++) {
    d = rain[i];
    d.y += d.v * dt * (1.1 + spd * 1.8);
    d.x -= dt * 0.05 * (1 + spd);
    if (d.y > 1.05) { d.y = -0.05; d.x = Math.random(); }
    if (d.x < -0.05) d.x = 1.05;
  }
}

function drawSpeedLines(spd, state) {
  if (spd < 0.45) return;
  var inten = clamp((spd - 0.45) / 0.55, 0, 1);
  var cx = W / 2, cy = horizonY + H * 0.02;
  var i, a, r0, r1, len;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  for (i = 0; i < 44; i++) {
    a = (i / 44) * Math.PI * 2 + Math.random() * 0.04;
    r0 = W * (0.34 + Math.random() * 0.42);
    len = W * (0.06 + Math.random() * 0.16) * inten;
    r1 = r0 + len;
    ctx.strokeStyle = 'rgba(190,230,255,' + (0.05 + 0.16 * inten * Math.random()).toFixed(3) + ')';
    ctx.lineWidth = (0.8 + Math.random() * 2.2) * DPR;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0 * 1.35);
    ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1 * 1.35);
    ctx.stroke();
  }
  if (state.boosting) {
    for (i = 0; i < 22; i++) {
      a = (i / 22) * Math.PI * 2;
      r0 = W * 0.30;
      r1 = W * (0.9 + Math.random() * 0.4);
      ctx.strokeStyle = 'rgba(140,220,255,' + (0.10 + Math.random() * 0.16).toFixed(3) + ')';
      ctx.lineWidth = (1 + Math.random() * 2.5) * DPR;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0 * 1.3);
      ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1 * 1.3);
      ctx.stroke();
    }
  }
  ctx.restore();
}
/* ---------------- audio (all generated in code) ---------------- */
var AU = (function () {
  var A = {
    ctx: null, master: null, ready: false, muted: false,
    engineGain: null, noiseGain: null, tyreGain: null, windGain: null, rainGain: null, fxGain: null
  };
  var noiseBuf = null;

  function makeNoise(ctx) {
    var len = Math.floor(ctx.sampleRate * 2), i;
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var d = buf.getChannelData(0);
    for (i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }
  function noiseSource(ctx, loop) {
    var s = ctx.createBufferSource();
    s.buffer = noiseBuf; s.loop = !!loop;
    return s;
  }
  function gainNode(ctx, v) {
    var g = ctx.createGain(); g.gain.value = v; return g;
  }
  function set(param, v, tc) {
    try { param.setTargetAtTime(v, A.ctx.currentTime, tc || 0.06); } catch (e) { param.value = v; }
  }

  A.init = function () {
    if (A.ctx) {
      if (A.ctx.state === 'suspended') A.ctx.resume();
      return A.ctx;
    }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    var ctx = new AC();
    A.ctx = ctx;
    noiseBuf = makeNoise(ctx);

    A.master = gainNode(ctx, 0.95);
    A.master.connect(ctx.destination);

    /* engine tone */
    A.engineGain = gainNode(ctx, 0.0001);
    var efilter = ctx.createBiquadFilter();
    efilter.type = 'lowpass'; efilter.frequency.value = 800; efilter.Q.value = 5;
    var o1 = ctx.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 55;
    var o2 = ctx.createOscillator(); o2.type = 'square'; o2.frequency.value = 27.5;
    var o2g = gainNode(ctx, 0.6);
    o1.connect(efilter); o2.connect(o2g); o2g.connect(efilter);
    efilter.connect(A.engineGain); A.engineGain.connect(A.master);
    o1.start(); o2.start();

    /* engine induction noise */
    var en = noiseSource(ctx, true);
    var ebf = ctx.createBiquadFilter();
    ebf.type = 'bandpass'; ebf.frequency.value = 300; ebf.Q.value = 1.1;
    A.noiseGain = gainNode(ctx, 0.0001);
    en.connect(ebf); ebf.connect(A.noiseGain); A.noiseGain.connect(A.master); en.start();

    /* tyre / road */
    var tn = noiseSource(ctx, true);
    var tbf = ctx.createBiquadFilter();
    tbf.type = 'bandpass'; tbf.frequency.value = 1100; tbf.Q.value = 0.9;
    A.tyreGain = gainNode(ctx, 0.0001);
    tn.connect(tbf); tbf.connect(A.tyreGain); A.tyreGain.connect(A.master); tn.start();

    /* wind */
    var wn = noiseSource(ctx, true);
    var wbf = ctx.createBiquadFilter();
    wbf.type = 'lowpass'; wbf.frequency.value = 700;
    A.windGain = gainNode(ctx, 0.0001);
    wn.connect(wbf); wbf.connect(A.windGain); A.windGain.connect(A.master); wn.start();

    /* rain */
    var rn = noiseSource(ctx, true);
    var rbf = ctx.createBiquadFilter();
    rbf.type = 'highpass'; rbf.frequency.value = 2600;
    A.rainGain = gainNode(ctx, 0.045);
    rn.connect(rbf); rbf.connect(A.rainGain); A.rainGain.connect(A.master); rn.start();

    A.fxGain = gainNode(ctx, 1);
    A.fxGain.connect(A.master);

    A.analyser = ctx.createAnalyser();
    A.analyser.fftSize = 2048;
    A.master.connect(A.analyser);
    A._buf = new Float32Array(A.analyser.fftSize);

    A.nodes = { efilter: efilter, ebf: ebf, tbf: tbf, o1: o1, o2: o2 };

    if (ctx.state === 'suspended') ctx.resume();
    // iOS unlock
    try {
      var b = ctx.createBuffer(1, 1, 22050);
      var s = ctx.createBufferSource(); s.buffer = b; s.connect(ctx.destination); s.start(0);
    } catch (e) {}
    A.ready = true;
    return ctx;
  };

  /* continuous engine / road sound driven by the game loop */
  var GEARS = [0, 0.15, 0.31, 0.47, 0.63, 0.81, 1.0];
  A.update = function (kmh, boosting, running) {
    if (!A.ctx || !A.ready) return;
    var ctx = A.ctx;
    var pct = clamp(kmh / CFG.maxKmh, 0, 1.35);
    var g = 0, i;
    for (i = 0; i < GEARS.length - 1; i++) if (pct >= GEARS[i]) g = i;
    var lo = GEARS[g], hi = GEARS[Math.min(g + 1, GEARS.length - 1)];
    var rpm = clamp((pct - lo) / Math.max(0.0001, hi - lo), 0, 1);
    rpm = 0.30 + rpm * 0.70;
    var base = 34 + rpm * 128 + g * 7 + (boosting ? 16 : 0);
    set(A.nodes.o1.frequency, base, 0.05);
    set(A.nodes.o2.frequency, base * 0.5, 0.05);
    set(A.nodes.efilter.frequency, 340 + rpm * 1500 + pct * 800, 0.08);
    var eGain = running ? (0.075 + 0.085 * pct) : 0.0001;
    set(A.engineGain.gain, eGain, 0.10);
    set(A.noiseGain.gain, running ? 0.012 + 0.035 * rpm : 0.0001, 0.10);
    set(A.tyreGain.gain, running ? 0.008 + 0.045 * pct : 0.0001, 0.10);
    set(A.windGain.gain, running ? 0.004 + 0.075 * pct * pct : 0.0001, 0.10);
  };

  A.rev = function (t) {
    if (!A.ctx || !A.ready) return;
    var rpm = 0.45 + 0.55 * Math.abs(Math.sin(t * 5.5));
    set(A.nodes.o1.frequency, 40 + rpm * 130, 0.04);
    set(A.nodes.o2.frequency, (40 + rpm * 130) * 0.5, 0.04);
    set(A.nodes.efilter.frequency, 400 + rpm * 1600, 0.06);
    set(A.engineGain.gain, 0.06 + 0.05 * rpm, 0.06);
    set(A.noiseGain.gain, 0.012 + 0.02 * rpm, 0.06);
  };

  A.boost = function () {
    if (!A.ctx || !A.ready) return;
    var ctx = A.ctx, t = ctx.currentTime;
    var src = noiseSource(ctx, false);
    var bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.6;
    bp.frequency.setValueAtTime(260, t);
    bp.frequency.exponentialRampToValueAtTime(5200, t + 0.55);
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.30, t + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.85);
    src.connect(bp); bp.connect(g); g.connect(A.fxGain);
    src.start(t); src.stop(t + 0.9);
    var o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(220, t);
    o.frequency.exponentialRampToValueAtTime(70, t + 0.5);
    var og = ctx.createGain();
    og.gain.setValueAtTime(0.16, t);
    og.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
    o.connect(og); og.connect(A.fxGain); o.start(t); o.stop(t + 0.6);
  };

  A.crash = function () {
    if (!A.ctx || !A.ready) return;
    var ctx = A.ctx, t = ctx.currentTime;
    var src = noiseSource(ctx, false);
    var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1800;
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.42, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
    src.connect(lp); lp.connect(g); g.connect(A.fxGain);
    src.start(t); src.stop(t + 0.45);
    var o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(120, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.3);
    var og = ctx.createGain();
    og.gain.setValueAtTime(0.34, t);
    og.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
    o.connect(og); og.connect(A.fxGain); o.start(t); o.stop(t + 0.36);
  };

  A.beep = function (freq, dur, vol) {
    if (!A.ctx || !A.ready) return;
    var ctx = A.ctx, t = ctx.currentTime;
    var o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = freq;
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol || 0.16, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + (dur || 0.16));
    var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3000;
    o.connect(lp); lp.connect(g); g.connect(A.fxGain);
    o.start(t); o.stop(t + (dur || 0.16) + 0.02);
  };

  A.setMuted = function (m) {
    A.muted = m;
    if (A.master) set(A.master.gain, m ? 0.0001 : 0.95, 0.08);
    return A.muted;
  };

  A.rms = function () {
    if (!A.analyser) return 0;
    A.analyser.getFloatTimeDomainData(A._buf);
    var i, sum = 0;
    for (i = 0; i < A._buf.length; i++) sum += A._buf[i] * A._buf[i];
    return Math.sqrt(sum / A._buf.length);
  };

  A.state = function () {
    if (!A.ctx) return { ctx: 'none', master: 0, engine: 0 };
    return {
      rms: +A.rms().toFixed(5),
      ctx: A.ctx.state,
      sampleRate: A.ctx.sampleRate,
      master: A.master ? +A.master.gain.value.toFixed(4) : 0,
      engine: A.engineGain ? +A.engineGain.gain.value.toFixed(4) : 0,
      noise: A.noiseGain ? +A.noiseGain.gain.value.toFixed(4) : 0,
      tyre: A.tyreGain ? +A.tyreGain.gain.value.toFixed(4) : 0,
      wind: A.windGain ? +A.windGain.gain.value.toFixed(4) : 0,
      rain: A.rainGain ? +A.rainGain.gain.value.toFixed(4) : 0,
      muted: A.muted
    };
  };
  return A;
})();
/* ---------------- game state ---------------- */
var G = {
  phase: 'menu',
  position: 0,
  totalDist: 0,
  speed: 0,
  playerX: 0,
  steer: 0,
  nitro: 1,
  boosting: false,
  lap: 1,
  raceTime: 0,
  lapStartTime: 0,
  bestLap: Infinity,
  lastLap: 0,
  crash: 0,
  cars: [],
  rank: 6,
  lastRank: 6,
  countdown: 0,
  finished: false,
  baseSeg: null,
  basePercent: 0,
  brake: false
};

var fpsAvg = 60, frameDt = 0.016;

/* ---------------- AI field ---------------- */
var AI_SPEC = [
  { base: 0.995, off: -0.30, name: 'أحمد' },
  { base: 0.968, off: 0.34, name: 'سيف' },
  { base: 0.982, off: -0.02, name: 'كريم' },
  { base: 0.952, off: 0.52, name: 'محمود' },
  { base: 0.938, off: -0.55, name: 'طارق' }
];

function buildAI() {
  G.cars = [];
  var i, s;
  for (i = 0; i < AI_SPEC.length; i++) {
    s = AI_SPEC[i];
    G.cars.push({
      img: SPR.cars[i % SPR.cars.length],
      base: s.base * CFG.maxKmh,
      speed: 0,
      off: s.off,
      wantOff: s.off,
      dist: 1500 * (i + 1),
      phase: Math.random() * 6.28,
      hitCd: 0
    });
  }
}

function resetRace() {
  G.phase = 'countdown';
  G.countdown = 3.7;
  G.position = 0;
  G.totalDist = 0;
  G.speed = 0;
  G.playerX = 0;
  G.steer = 0;
  G.nitro = 1;
  G.boosting = false;
  G.lap = 1;
  G.raceTime = 0;
  G.lapStartTime = 0;
  G.bestLap = Infinity;
  G.lastLap = 0;
  G.crash = 0;
  G.rank = 6;
  G.lastRank = 6;
  G.finished = false;
  G.brake = false;
  boostFlash = 0;
  buildAI();
  bucketCars();
  showScreen(null);
  ui.hud.classList.add('on');
  ui.cd.classList.add('on');
  lastCd = '';
}

/* ---------------- update ---------------- */
function update(dt) {
  var N = segments.length;
  var now = performance.now() / 1000;

  if (G.phase === 'menu') {
    G.baseSeg = segments[0];
    G.basePercent = 0;
    G.speed = 0;
    updateRain(dt, 40);
    AU.update(0, false, false);
    return;
  }

  if (G.phase === 'countdown') {
    G.countdown -= dt;
    G.baseSeg = segments[Math.floor(G.position / CFG.segLen) % N];
    G.basePercent = (G.position % CFG.segLen) / CFG.segLen;
    AU.rev(now);
    var c = Math.ceil(G.countdown - 0.7);
    var label = G.countdown <= 0.7 ? 'انطلق!' : ar(c);
    if (label !== lastCd) {
      lastCd = label;
      ui.cd.textContent = label;
      ui.cd.classList.remove('pop');
      void ui.cd.offsetWidth;
      ui.cd.classList.add('pop');
      if (G.countdown > 0.7) AU.beep(760, 0.16, 0.18); else AU.beep(1240, 0.42, 0.22);
    }
    updateRain(dt, 10);
    if (G.countdown <= 0) {
      G.phase = 'race';
      ui.cd.classList.remove('on');
      AU.beep(1240, 0.3, 0.2);
    }
    bucketCars();
    return;
  }

  if (G.phase === 'race') {
    G.raceTime += dt;

    /* --- speed --- */
    var wantBoost = G.boosting && G.nitro > 0.02;
    if (wantBoost && !G.wasBoost) {
      G.speed = Math.min(CFG.boostKmh, G.speed + 10);
      boostFlash = 1;
      AU.boost();
      shakeAmp = 9;
    }
    G.wasBoost = wantBoost;
    var target = wantBoost ? CFG.boostKmh : CFG.maxKmh;
    var a0 = wantBoost ? 168 : 122;
    var dv = a0 * (1 - G.speed / target);
    if (G.speed < target) G.speed += dv * dt;
    else G.speed += (target - G.speed) * dt * 3.2;

    if (wantBoost) {
      G.nitro = Math.max(0, G.nitro - dt * 0.34);
      if (G.nitro <= 0) G.boosting = false;
    } else {
      G.nitro = Math.min(1, G.nitro + dt * 0.085);
      G.boosting = false;
    }

    var speedPct = clamp(G.speed / CFG.maxKmh, 0, 1.25);
    var units = G.speed * CFG.unitsPerKmh;

    /* --- position along track --- */
    G.position += units * dt;
    G.totalDist += units * dt;
    if (G.position >= trackLen) {
      G.position -= trackLen;
      onLapComplete();
    }

    G.baseSeg = segments[Math.floor(G.position / CFG.segLen) % N];
    G.basePercent = (G.position % CFG.segLen) / CFG.segLen;

    /* --- steering --- */
    var steerIn = readSteer();
    G.steer = lerp(G.steer, steerIn, clamp(dt * 9, 0, 1));
    var grip = 1.25 - 0.42 * speedPct;
    G.playerX += G.steer * grip * dt;
    // centrifugal drift on curves
    G.playerX -= G.baseSeg.curve * speedPct * dt * 0.055;
    G.playerX = clamp(G.playerX, -1.12, 1.12);
    G.brake = (steerIn === 0 && Math.abs(G.steer) < 0.05) ? false : false;

    // off-road penalty
    if (Math.abs(G.playerX) > 1.02) {
      G.speed = Math.max(60, G.speed - dt * 220);
      shakeAmp = Math.max(shakeAmp, 6);
    }

    /* --- AI --- */
    updateAI(dt, speedPct, now);

    /* --- collisions --- */
    checkCollisions(dt);

    /* --- rank --- */
    var ahead = 0, i;
    for (i = 0; i < G.cars.length; i++) if (G.cars[i].dist > G.totalDist) ahead++;
    G.rank = ahead + 1;
    if (G.rank < G.lastRank && G.phase === 'race') {
      banner('تجاوزت! المركز ' + ar(G.rank), '#9ef7b0');
    }
    G.lastRank = G.rank;

    G.crash *= Math.pow(0.02, dt);
    updateRain(dt, G.speed);
    AU.update(G.speed, G.boosting, true);
    skyScroll = clamp(skyScroll + G.baseSeg.curve * speedPct * dt * 700, -W * 0.6, SKY.width - W);
    bucketCars();
    return;
  }

  if (G.phase === 'finish') {
    G.speed = Math.max(0, G.speed - dt * 120);
    var u2 = G.speed * CFG.unitsPerKmh;
    G.position += u2 * dt;
    if (G.position >= trackLen) G.position -= trackLen;
    G.baseSeg = segments[Math.floor(G.position / CFG.segLen) % N];
    G.basePercent = (G.position % CFG.segLen) / CFG.segLen;
    updateAI(dt, clamp(G.speed / CFG.maxKmh, 0, 1), now);
    updateRain(dt, G.speed);
    AU.update(G.speed, false, G.speed > 30);
    bucketCars();
  }
}

function readSteer() {
  var v = 0;
  if (input.left) v -= 1;
  if (input.right) v += 1;
  if (input.dragSteer !== 0) v = clamp(input.dragSteer, -1, 1);
  return v;
}

function updateAI(dt, speedPct, now) {
  var i, j, c, seg, curve, target, gap;
  for (i = 0; i < G.cars.length; i++) {
    c = G.cars[i];
    seg = segments[Math.floor((c.dist % trackLen) / CFG.segLen) % segments.length];
    curve = seg.curve;

    target = c.base * (1 - Math.min(0.20, Math.abs(curve) * 0.030));
    target *= 1 + Math.sin(now * 0.55 + c.phase) * 0.022;
    // light rubber band so the pack stays in sight
    gap = G.totalDist - c.dist;
    target *= 1 + clamp(gap / 70000, -0.06, 0.07);
    if (G.phase === 'countdown') target = 0;
    var acc = 112 * (1 - c.speed / Math.max(1, target));
    if (acc < 0) acc = (target - c.speed) * 2.6;
    c.speed = Math.max(0, c.speed + acc * dt);
    c.dist += c.speed * CFG.unitsPerKmh * dt;
    c.hitCd = Math.max(0, c.hitCd - dt);

    // racing line: hug the inside of the bend
    var want = clamp(-curve * 0.085, -0.72, 0.72);
    // avoid whatever is directly ahead
    for (j = 0; j < G.cars.length; j++) {
      if (j === i) continue;
      var o = G.cars[j];
      var rel = o.dist - c.dist;
      if (rel > 0 && rel < 5200 && Math.abs(o.off - c.off) < 0.42) {
        want = c.off + (c.off >= o.off ? 0.42 : -0.42);
      }
    }
    var pGap = c.dist - G.totalDist;
    if (pGap > -2500 && pGap < 4200 && Math.abs(G.playerX - c.off) < 0.44) {
      want = c.off + (c.off >= G.playerX ? 0.46 : -0.46);
    }
    want = clamp(want, -0.78, 0.78);
    c.off += (want - c.off) * clamp(dt * 1.7, 0, 1);
  }
}

function checkCollisions(dt) {
  var i, c, rel, dx;
  for (i = 0; i < G.cars.length; i++) {
    c = G.cars[i];
    rel = c.dist - G.totalDist;
    if (rel > -600 && rel < 1100 && c.hitCd <= 0) {
      dx = G.playerX - c.off;
      if (Math.abs(dx) < 0.30) {
        c.hitCd = 1.5;
        G.speed = Math.max(95, G.speed * 0.78);
        G.crash = 1;
        boostFlash = Math.max(boostFlash, 0.5);
        shakeAmp = 22;
        AU.crash();
        G.playerX = clamp(G.playerX + (dx >= 0 ? 0.34 : -0.34), -1.1, 1.1);
        c.off = clamp(c.off + (dx >= 0 ? -0.26 : 0.26), -0.82, 0.82);
        c.speed *= 0.86;
      }
    }
  }
}

function bucketCars() {
  var i, N = segments.length, pIdx = G.baseSeg ? G.baseSeg.index : 0;
  for (i = 0; i < N; i++) if (segments[i].cars.length) segments[i].cars.length = 0;
  for (i = 0; i < G.cars.length; i++) {
    var c = G.cars[i];
    var rel = c.dist - G.totalDist;
    if (rel < 200 || rel > CFG.drawDist * CFG.segLen) continue;
    var n = Math.floor(rel / CFG.segLen);
    var seg = segments[(pIdx + n) % N];
    seg.cars.push({ off: c.off, w: 760, img: c.img });
  }
}

function onLapComplete() {
  var lapTime = G.raceTime - G.lapStartTime;
  G.lastLap = lapTime;
  if (lapTime < G.bestLap) G.bestLap = lapTime;
  G.lapStartTime = G.raceTime;
  if (G.lap >= CFG.laps) {
    finishRace();
  } else {
    G.lap++;
    banner('اللفة ' + ar(G.lap) + ' / ' + ar(CFG.laps), '#ffe6b0');
  }
}

function finishRace() {
  G.phase = 'finish';
  G.finished = true;
  G.boosting = false;
  ui.cd.classList.remove('on');
  ui.hud.classList.remove('on');
  var ahead = 0, i;
  for (i = 0; i < G.cars.length; i++) if (G.cars[i].dist > G.totalDist) ahead++;
  G.rank = ahead + 1;
  var place = G.rank;
  var ord = ['', 'الأول', 'التاني', 'التالت', 'الرابع', 'الخامس', 'السادس'];
  ui.overTitle.textContent = place === 1 ? 'فزت! 🏆' : 'خلّصت السباق';
  ui.overPos.textContent = 'المركز ' + ar(place) + ' من ' + ar(G.cars.length + 1) + ' — ' + ord[place];
  ui.overTime.textContent = fmtTime(G.raceTime);
  ui.overBest.textContent = isFinite(G.bestLap) ? fmtTime(G.bestLap) : '—';
  showScreen('over');
  AU.update(0, false, false);
}

/* ---------------- UI wiring ---------------- */
var ui = {};
var input = { left: false, right: false, boost: false, dragSteer: 0, dragging: false, dragX: 0 };
var lastCd = '';

function showScreen(id) {
  ['start', 'over'].forEach(function (k) {
    var el = $(k);
    if (!el) return;
    if (k === id) el.classList.remove('hide'); else el.classList.add('hide');
  });
}

var bannerTimer = 0;
function banner(text, color) {
  ui.banner.textContent = text;
  ui.banner.style.color = color || '#ffe6b0';
  ui.banner.classList.add('on');
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(function () { ui.banner.classList.remove('on'); }, 1400);
}

function onTap(el, fn) {
  if (!el) return;
  var last = 0;
  function fire(e) {
    if (e && e.cancelable) e.preventDefault();
    var now = Date.now();
    if (now - last < 320) return;
    last = now;
    try { unlockAudio(); } catch (err) {}
    fn(e);
  }
  el.addEventListener('pointerdown', fire, { passive: false });
  el.addEventListener('touchstart', fire, { passive: false });
  el.addEventListener('click', function (e) { e.preventDefault(); }, false);
}

function startGame() {
  try { unlockAudio(); } catch (e) {}
  resetRace();
}

function bindUI() {
  ui.hud = $('hud');
  ui.cd = $('cd');
  ui.banner = $('banner');
  ui.speedVal = $('speedVal');
  ui.posVal = $('posVal');
  ui.lapVal = $('lapVal');
  ui.timeVal = $('timeVal');
  ui.bestVal = $('bestVal');
  ui.nitroBar = $('nitroBar');
  ui.overTitle = $('overTitle');
  ui.overPos = $('overPos');
  ui.overTime = $('overTime');
  ui.overBest = $('overBest');
  ui.muteBtn = $('muteBtn');

  function hold(el, key) {
    if (!el) return;
    var active = false;
    function down(e) {
      if (e && e.cancelable) e.preventDefault();
      if (active) return;
      active = true;
      input[key] = true;
      el.classList.add('hit');
      try { unlockAudio(); } catch (err) {}
    }
    function up(e) {
      if (e && e.cancelable) e.preventDefault();
      active = false;
      input[key] = false;
      el.classList.remove('hit');
    }
    el.addEventListener('pointerdown', down, { passive: false });
    el.addEventListener('touchstart', down, { passive: false });
    el.addEventListener('pointerup', up, { passive: false });
    el.addEventListener('pointercancel', up, { passive: false });
    el.addEventListener('pointerleave', up, { passive: false });
    el.addEventListener('touchend', up, { passive: false });
    el.addEventListener('touchcancel', up, { passive: false });
    el.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  }
  hold($('btnLeft'), 'left');
  hold($('btnRight'), 'right');
  hold($('boostBtn'), 'boost');

  // drag anywhere on the road to steer (pointer + touch)
  function cDown(x) {
    input.dragging = true; input.dragX = x; input.dragSteer = 0;
    if (G.phase === 'menu') startGame();
  }
  function cMove(x) {
    if (!input.dragging) return;
    input.dragSteer = clamp((x - input.dragX) / (window.innerWidth * 0.18), -1, 1);
  }
  function cUp() { input.dragging = false; input.dragSteer = 0; }
  canvas.addEventListener('pointerdown', function (e) { if (e.cancelable) e.preventDefault(); cDown(e.clientX); }, { passive: false });
  canvas.addEventListener('pointermove', function (e) { cMove(e.clientX); }, { passive: false });
  canvas.addEventListener('pointerup', cUp);
  canvas.addEventListener('pointercancel', cUp);
  canvas.addEventListener('touchstart', function (e) { if (e.cancelable) e.preventDefault(); cDown(e.touches[0].clientX); }, { passive: false });
  canvas.addEventListener('touchmove', function (e) { if (e.cancelable) e.preventDefault(); cMove(e.touches[0].clientX); }, { passive: false });
  canvas.addEventListener('touchend', function (e) { if (e.cancelable) e.preventDefault(); cUp(); }, { passive: false });
  canvas.addEventListener('touchcancel', cUp);

  window.addEventListener('keydown', function (e) {
    try { unlockAudio(); } catch (err) {}
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') input.left = true;
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') input.right = true;
    if (e.key === ' ' || e.key === 'Shift') { input.boost = true; e.preventDefault(); }
  });
  window.addEventListener('keyup', function (e) {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') input.left = false;
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') input.right = false;
    if (e.key === ' ' || e.key === 'Shift') input.boost = false;
  });

  // start / restart / mute: touch first, click as a fallback
  onTap($('startBtn'), startGame);
  onTap($('start'), startGame);
  onTap($('againBtn'), startGame);
  onTap(ui.muteBtn, function () {
    var m = AU.setMuted(!AU.muted);
    ui.muteBtn.textContent = m ? '🔇' : '🔈';
    ui.muteBtn.classList.toggle('off', m);
  });

  // never let the page zoom, scroll or rubber-band while playing
  document.addEventListener('touchmove', function (e) { if (e.cancelable) e.preventDefault(); }, { passive: false });
  document.addEventListener('touchstart', function (e) {
    if (e.touches && e.touches.length > 1 && e.cancelable) e.preventDefault();
  }, { passive: false });
  document.addEventListener('gesturestart', function (e) { e.preventDefault(); }, { passive: false });
  document.addEventListener('gesturechange', function (e) { e.preventDefault(); }, { passive: false });
  document.addEventListener('dblclick', function (e) { e.preventDefault(); }, { passive: false });
  document.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  setInterval(function () { G.boosting = input.boost && G.phase === 'race'; }, 40);
}

function unlockAudio() {
  if (!AU.ready) AU.init();
  else if (AU.ctx && AU.ctx.state === 'suspended') AU.ctx.resume();
}

/* ---------------- HUD ---------------- */
var hudT = 0;
function updateHUD(dt) {
  hudT += dt;
  if (hudT < 0.08) return;
  hudT = 0;
  ui.speedVal.textContent = Math.round(G.speed);
  ui.posVal.textContent = ar(G.rank) + ' / ' + ar(G.cars.length + 1);
  ui.lapVal.textContent = 'لفة ' + ar(Math.min(G.lap, CFG.laps)) + ' / ' + ar(CFG.laps);
  ui.timeVal.textContent = fmtTime(G.raceTime);
  ui.bestVal.textContent = isFinite(G.bestLap) ? fmtTime(G.bestLap) : '—';
  ui.nitroBar.style.width = (G.nitro * 100).toFixed(0) + '%';
  ui.nitroBar.style.background = G.boosting
    ? 'linear-gradient(90deg,#9ef7ff,#ffffff)'
    : (G.nitro > 0.25 ? 'linear-gradient(90deg,#1fb6d6,#7df0ff)' : 'linear-gradient(90deg,#7a4a3a,#c98a5a)');
}

/* ---------------- main loop ---------------- */
var lastTs = 0;
function frame(ts) {
  requestAnimationFrame(frame);
  if (!lastTs) lastTs = ts;
  var dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
  lastTs = ts;
  frameDt = dt;
  fpsAvg = fpsAvg * 0.92 + (1 / dt) * 0.08;
  adaptQuality();

  update(dt);
  render({
    baseSeg: G.baseSeg || segments[0],
    basePercent: G.basePercent,
    playerX: G.playerX,
    speed: G.speed,
    boosting: G.boosting,
    crash: G.crash,
    steer: G.steer,
    brake: G.brake
  });
  if (G.phase === 'race' || G.phase === 'finish') updateHUD(dt);
}

/* ---------------- adaptive quality ---------------- */
var qTimer = 0, qSteps = 0;
function adaptQuality() {
  qTimer += frameDt;
  if (qTimer < 2.5) return;
  qTimer = 0;
  if (G.phase !== 'race' && G.phase !== 'countdown') return;
  if (fpsAvg < 44 && qSteps < 3) {
    qSteps++;
    if (qSteps === 1) { CFG.drawDist = 140; }
    else if (qSteps === 2) { blurOn = false; CFG.drawDist = 120; }
    else { CFG.drawDist = 100; }
  }
}

/* ---------------- debug hooks (used for automated testing) ---------------- */
window.__dbg = function () {
  return {
    phase: G.phase,
    kmh: Math.round(G.speed),
    rank: G.rank,
    lap: G.lap,
    laps: CFG.laps,
    nitro: +G.nitro.toFixed(2),
    playerX: +G.playerX.toFixed(3),
    steer: +G.steer.toFixed(2),
    boosting: G.boosting,
    time: +G.raceTime.toFixed(2),
    best: isFinite(G.bestLap) ? +G.bestLap.toFixed(2) : null,
    fps: Math.round(fpsAvg),
    audio: AU.state(),
    cars: G.cars.map(function (c) { return { off: +c.off.toFixed(2), kmh: Math.round(c.speed), dist: Math.round(c.dist) }; }),
    size: [W, H]
  };
};
window.__race = {
  warp: function (units) { G.position += units; G.totalDist += units; while (G.position >= trackLen) { G.position -= trackLen; } return G.totalDist; },
  lapWarp: function () {
    var remaining = trackLen - G.position;
    G.position = trackLen - 400;
    return remaining;
  },
  boost: function (on) { input.boost = !!on; G.boosting = !!on; },
  steer: function (v) { input.left = v < -0.15; input.right = v > 0.15; }
};

/* ---------------- boot ---------------- */
function boot() {
  buildTrack();
  buildPalette();
  resize();
  placeScenery();
  initRain();
  blurCanvas = mk(160, 320);
  blurCtx = blurCanvas.getContext('2d');
  blurOn = Q('blur', '1') === '1';
  bindUI();
  G.baseSeg = segments[0];
  G.basePercent = 0;
  updateHUD(1);
  requestAnimationFrame(frame);
}

if (document.readyState === 'complete' || document.readyState === 'interactive') {
  setTimeout(boot, 0);
} else {
  document.addEventListener('DOMContentLoaded', boot);
}

})();
