'use strict';
/* Cairo Night Racer - pseudo-3D endless racer, canvas 2D, phone first */
(function () {
  const canvas = document.getElementById('c');
  const ctx = canvas.getContext('2d', { alpha: false });
  let W = 360, H = 640, DPR = 1;

  function resize() {
    const vw = Math.max(240, window.innerWidth);
    const vh = Math.max(320, window.innerHeight);
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    const px = vw * vh * dpr * dpr;
    if (px > 1250000) dpr *= Math.sqrt(1250000 / px);
    DPR = dpr;
    W = vw; H = vh;
    canvas.width = Math.round(vw * dpr);
    canvas.height = Math.round(vh * dpr);
    canvas.style.width = vw + 'px';
    canvas.style.height = vh + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    buildStatic();
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 220));

  /* ---------------- helpers ---------------- */
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const rand = (a, b) => a + Math.random() * (b - a);
  const randi = (a, b) => Math.floor(rand(a, b + 1));
  const easeIn = (a, b, p) => a + (b - a) * p * p;
  const easeInOut = (a, b, p) => a + (b - a) * (-Math.cos(p * Math.PI) / 2 + 0.5);
  function mk(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  }
  function roundRect(g, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }

  /* ---------------- road geometry ---------------- */
  const SEG = 200;
  const ROAD_W = 2200;      // half width in world units
  const RUMBLE = 3;
  const CAM_H = 1100;
  const FOV = 100;
  const DRAW_DIST = 190;
  const CAM_DEPTH = 1 / Math.tan((FOV / 2) * Math.PI / 180);
  const PLAYER_Z = CAM_H * CAM_DEPTH;
  const MAX_SPEED = 12000;
  const TOP_KMH = 160;
  const LANES = [-0.62, 0, 0.62];
  const METERS = 400;

  const segments = [];
  let trackLength = 0;

  function addSegment(curve) {
    const n = segments.length;
    segments.push({
      index: n,
      p1: { world: { y: 0, z: n * SEG }, camera: {}, screen: {} },
      p2: { world: { y: 0, z: (n + 1) * SEG }, camera: {}, screen: {} },
      curve: curve,
      sprites: [],
      clip: 0,
      fog: 0
    });
  }
  function addRoad(enter, hold, leave, curve) {
    let n;
    for (n = 0; n < enter; n++) addSegment(easeIn(0, curve, n / enter));
    for (n = 0; n < hold; n++) addSegment(curve);
    for (n = 0; n < leave; n++) addSegment(easeInOut(curve, 0, n / leave));
  }

  function buildTrack() {
    segments.length = 0;
    addRoad(40, 60, 40, 0);
    const pattern = [2.2, -3.4, 1.6, 4.2, -2.0, -4.6, 3.0, -1.4, 4.8, -3.8, 2.6, -2.2];
    for (let i = 0; i < pattern.length; i++) {
      addRoad(50, 70, 50, pattern[i]);
      addRoad(30, 40, 30, 0);
    }
    addRoad(40, 80, 40, 0);
    trackLength = segments.length * SEG;
  }
  function findSegment(z) {
    const i = Math.floor(z / SEG) % segments.length;
    return segments[(i + segments.length) % segments.length];
  }

  /* ---------------- palette ---------------- */
  const COL = {
    skyTop: '#04080d',
    skyMid: '#0d1a22',
    skyLow: '#26343a',
    skyWarm: '#5c4430',
    groundA: '#0a1015',
    groundB: '#0c1319',
    roadA: '#1b242c',
    roadB: '#171f26',
    rumbleA: '#27313a',
    rumbleB: '#e0b768',
    lane: 'rgba(228,238,244,0.72)',
    edge: 'rgba(150,228,242,0.40)',
    fog: 'rgba(14,26,34,0.92)'
  };
  const ARABIC_FONT = '"Noto Kufi Arabic","Noto Naskh Arabic","Cairo","Tajawal","Amiri","DejaVu Sans",Tahoma,sans-serif';

  /* ---------------- sprite factories ---------------- */
  const SIGNS = [
    { t: 'قصر العيد', c: '#ffb545' },
    { t: 'أمل بالقاهرة', c: '#57e0c8' },
    { t: 'النور', c: '#ffd479' },
    { t: 'مطعم الشرق', c: '#ff8a5c' },
    { t: 'بقالة النيل', c: '#ffe27a' },
    { t: 'كافيه النجوم', c: '#6fe3ff' },
    { t: 'صيدلية العروبة', c: '#7ef0b0' },
    { t: 'حلواني الفؤاد', c: '#ffbf6b' },
    { t: 'فرش وموبيليا', c: '#ffa04d' },
    { t: 'كشري التحرير', c: '#ffd166' }
  ];

  function makePlayerCar() {
    const w = 460, h = 320, c = mk(w, h), g = c.getContext('2d');
    const cx = w / 2;
    // ground shadow
    g.save();
    const sh = g.createRadialGradient(cx, 300, 10, cx, 300, 190);
    sh.addColorStop(0, 'rgba(0,0,0,0.72)');
    sh.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = sh;
    g.beginPath(); g.ellipse(cx, 300, 205, 26, 0, 0, Math.PI * 2); g.fill();
    g.restore();

    // wheels
    g.fillStyle = '#0a0a0c';
    roundRect(g, 28, 216, 62, 84, 14); g.fill();
    roundRect(g, 370, 216, 62, 84, 14); g.fill();
    g.fillStyle = '#14161a';
    roundRect(g, 40, 236, 38, 46, 10); g.fill();
    roundRect(g, 382, 236, 38, 46, 10); g.fill();

    // body
    const body = new Path2D();
    body.moveTo(56, 246);
    body.bezierCurveTo(40, 200, 48, 150, 84, 128);
    body.bezierCurveTo(120, 106, 176, 100, cx, 98);
    body.bezierCurveTo(284, 100, 340, 106, 376, 128);
    body.bezierCurveTo(412, 150, 420, 200, 404, 246);
    body.bezierCurveTo(360, 264, 100, 264, 56, 246);
    body.closePath();
    const bg = g.createLinearGradient(0, 96, 0, 268);
    bg.addColorStop(0, '#e63a20');
    bg.addColorStop(0.30, '#c02414');
    bg.addColorStop(0.70, '#8e1710');
    bg.addColorStop(1, '#5a0d08');
    g.fillStyle = bg;
    g.fill(body);

    // gold racing band
    g.save();
    g.clip(body);
    g.translate(cx, 180);
    g.rotate(-0.62);
    g.fillStyle = '#d9a83a';
    g.fillRect(-34, -170, 96, 340);
    g.fillStyle = 'rgba(255,230,160,0.55)';
    g.fillRect(-34, -170, 16, 340);
    g.restore();

    // side haunch shading
    g.save(); g.clip(body);
    const side = g.createLinearGradient(40, 0, 150, 0);
    side.addColorStop(0, 'rgba(0,0,0,0.55)'); side.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = side; g.fillRect(0, 90, 190, 200);
    const side2 = g.createLinearGradient(w - 40, 0, w - 150, 0);
    side2.addColorStop(0, 'rgba(0,0,0,0.55)'); side2.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = side2; g.fillRect(w - 190, 90, 190, 200);
    g.restore();

    // rear window
    g.beginPath();
    g.moveTo(150, 108); g.lineTo(310, 108); g.lineTo(342, 152); g.lineTo(118, 152);
    g.closePath();
    const wg = g.createLinearGradient(0, 104, 0, 156);
    wg.addColorStop(0, '#1a2b33'); wg.addColorStop(0.55, '#0b1418'); wg.addColorStop(1, '#131f26');
    g.fillStyle = wg; g.fill();
    g.strokeStyle = 'rgba(180,220,235,0.22)'; g.lineWidth = 2; g.stroke();
    // window highlights (wet)
    g.save(); g.globalAlpha = 0.18; g.strokeStyle = '#dff4ff'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(170, 118); g.lineTo(230, 118); g.stroke();
    g.beginPath(); g.moveTo(250, 128); g.lineTo(300, 128); g.stroke();
    g.restore();

    // rear wing
    g.fillStyle = '#15171b';
    roundRect(g, 70, 58, 320, 20, 8); g.fill();
    g.fillStyle = '#d9a83a';
    g.fillRect(70, 58, 320, 5);
    g.fillStyle = '#1c1f24';
    g.fillRect(120, 74, 16, 34);
    g.fillRect(324, 74, 16, 34);

    // tail lights
    g.save();
    g.shadowColor = 'rgba(255,40,20,0.95)'; g.shadowBlur = 34;
    g.fillStyle = '#ff2d16';
    roundRect(g, 74, 158, 96, 30, 10); g.fill();
    roundRect(g, 290, 158, 96, 30, 10); g.fill();
    g.shadowBlur = 16;
    g.fillStyle = '#ff6a4d';
    roundRect(g, 84, 165, 74, 15, 7); g.fill();
    roundRect(g, 302, 165, 74, 15, 7); g.fill();
    g.restore();

    // centre plate / number
    g.fillStyle = 'rgba(12,10,10,0.85)';
    roundRect(g, 196, 196, 68, 46, 6); g.fill();
    g.fillStyle = '#ffe9b8';
    g.font = 'bold 40px "DejaVu Sans",Arial,sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('27', 230, 220);

    // diffuser
    g.fillStyle = '#101216';
    roundRect(g, 96, 250, 268, 34, 10); g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.7)'; g.lineWidth = 3;
    for (let i = 0; i < 7; i++) { const x = 118 + i * 36; g.beginPath(); g.moveTo(x, 254); g.lineTo(x, 282); g.stroke(); }
    // exhausts
    g.fillStyle = '#2a2c30';
    g.beginPath(); g.arc(184, 266, 11, 0, 7); g.fill();
    g.beginPath(); g.arc(276, 266, 11, 0, 7); g.fill();

    // wet specular streaks
    g.save(); g.globalCompositeOperation = 'lighter';
    const sp = g.createLinearGradient(0, 120, 0, 250);
    sp.addColorStop(0, 'rgba(255,255,255,0.16)');
    sp.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = sp;
    g.fillRect(96, 120, 8, 130);
    g.fillRect(352, 120, 6, 130);
    g.restore();

    return c;
  }

  function makeTrafficCar(kind, color) {
    const w = 260, h = kind === 'van' ? 200 : 168, c = mk(w, h), g = c.getContext('2d');
    const cx = w / 2;
    g.save();
    const sh = g.createRadialGradient(cx, h - 8, 4, cx, h - 8, 110);
    sh.addColorStop(0, 'rgba(0,0,0,0.7)'); sh.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = sh; g.beginPath(); g.ellipse(cx, h - 8, 118, 14, 0, 0, 7); g.fill();
    g.restore();
    // wheels
    g.fillStyle = '#0b0b0d';
    roundRect(g, 14, h - 46, 34, 42, 8); g.fill();
    roundRect(g, w - 48, h - 46, 34, 42, 8); g.fill();
    // body
    const top = kind === 'van' ? 22 : 46;
    const bg = g.createLinearGradient(0, top, 0, h - 12);
    bg.addColorStop(0, color[0]); bg.addColorStop(0.55, color[1]); bg.addColorStop(1, color[2]);
    g.fillStyle = bg;
    roundRect(g, 22, top, w - 44, h - top - 26, 16); g.fill();
    // window
    g.fillStyle = 'rgba(12,20,26,0.92)';
    roundRect(g, 46, top + 12, w - 92, kind === 'van' ? 54 : 38, 8); g.fill();
    g.strokeStyle = 'rgba(190,225,240,0.14)'; g.lineWidth = 2; g.stroke();
    // tail lights
    g.save();
    g.shadowColor = 'rgba(255,60,30,0.9)'; g.shadowBlur = 20;
    g.fillStyle = '#ff4a24';
    roundRect(g, 28, h - 82, 42, 24, 7); g.fill();
    roundRect(g, w - 70, h - 82, 42, 24, 7); g.fill();
    g.fillStyle = '#ffd9a0';
    roundRect(g, 30, h - 79, 38, 8, 4); g.fill();
    roundRect(g, w - 68, h - 79, 38, 8, 4); g.fill();
    g.restore();
    // plate
    g.fillStyle = 'rgba(235,235,225,0.5)';
    roundRect(g, cx - 26, h - 58, 52, 20, 4); g.fill();
    return c;
  }

  function makePalm() {
    const w = 260, h = 600, c = mk(w, h), g = c.getContext('2d');
    const bx = w / 2;
    // trunk
    g.strokeStyle = '#1b1710';
    g.lineWidth = 15;
    g.beginPath();
    g.moveTo(bx + 6, h);
    g.bezierCurveTo(bx + 2, h * 0.66, bx - 10, h * 0.42, bx - 16, h * 0.24);
    g.stroke();
    g.strokeStyle = 'rgba(90,70,45,0.35)'; g.lineWidth = 4;
    g.beginPath();
    g.moveTo(bx + 12, h - 4);
    g.bezierCurveTo(bx + 8, h * 0.66, bx - 4, h * 0.42, bx - 10, h * 0.24);
    g.stroke();
    // fronds
    const top = { x: bx - 16, y: h * 0.24 };
    const fronds = 11;
    for (let i = 0; i < fronds; i++) {
      const a = -Math.PI + (i / (fronds - 1)) * Math.PI;
      const len = 96 + Math.random() * 40;
      const ex = top.x + Math.cos(a) * len;
      const ey = top.y + Math.sin(a) * len * 0.62 + 26;
      g.strokeStyle = i % 2 ? 'rgba(22,40,32,0.95)' : 'rgba(15,30,24,0.95)';
      g.lineWidth = 11 - i * 0.3;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(top.x, top.y);
      g.quadraticCurveTo((top.x + ex) / 2 + 8, (top.y + ey) / 2 - 26, ex, ey);
      g.stroke();
    }
    // coconuts
    g.fillStyle = '#241a10';
    g.beginPath(); g.arc(top.x + 6, top.y + 12, 9, 0, 7); g.fill();
    g.beginPath(); g.arc(top.x - 12, top.y + 18, 8, 0, 7); g.fill();
    return c;
  }

  function makeLamp() {
    const w = 180, h = 560, c = mk(w, h), g = c.getContext('2d');
    const bx = w * 0.62;
    // halo
    const hg = g.createRadialGradient(bx - 6, 74, 2, bx - 6, 74, 120);
    hg.addColorStop(0, 'rgba(255,225,160,1)');
    hg.addColorStop(0.18, 'rgba(255,196,96,0.62)');
    hg.addColorStop(0.5, 'rgba(255,170,60,0.18)');
    hg.addColorStop(1, 'rgba(255,150,40,0)');
    g.fillStyle = hg;
    g.beginPath(); g.arc(bx - 6, 74, 120, 0, 7); g.fill();
    // pole
    g.fillStyle = '#0e1216';
    g.fillRect(bx - 5, 90, 10, h - 90);
    g.fillStyle = '#151b21';
    g.fillRect(bx - 9, h - 16, 18, 16);
    // arm
    g.strokeStyle = '#0e1216'; g.lineWidth = 8; g.lineCap = 'round';
    g.beginPath(); g.moveTo(bx, 120); g.quadraticCurveTo(bx - 26, 92, bx - 12, 80); g.stroke();
    // lantern
    g.fillStyle = '#1a1d20';
    roundRect(g, bx - 24, 58, 34, 26, 6); g.fill();
    g.fillStyle = '#ffd489';
    roundRect(g, bx - 19, 63, 24, 15, 4); g.fill();
    g.save(); g.globalCompositeOperation = 'lighter';
    const core = g.createRadialGradient(bx - 7, 70, 0, bx - 7, 70, 46);
    core.addColorStop(0, 'rgba(255,235,190,0.9)');
    core.addColorStop(1, 'rgba(255,190,90,0)');
    g.fillStyle = core;
    g.beginPath(); g.arc(bx - 7, 70, 46, 0, 7); g.fill();
    g.restore();
    return c;
  }

  function makeBuilding(opt) {
    const w = 460, h = opt.h;
    const c = mk(w, h), g = c.getContext('2d');
    // facade
    const fg = g.createLinearGradient(0, 0, 0, h);
    fg.addColorStop(0, '#0b1116'); fg.addColorStop(0.7, '#0a0f14'); fg.addColorStop(1, '#060a0e');
    g.fillStyle = fg;
    g.fillRect(0, 0, w, h);
    // vertical pilasters
    g.fillStyle = 'rgba(30,42,50,0.55)';
    for (let x = 12; x < w; x += 74) g.fillRect(x, 0, 7, h);
    // cornice lines
    g.fillStyle = 'rgba(52,66,74,0.5)';
    for (let y = 40; y < h - 140; y += 96) g.fillRect(0, y, w, 6);

    // windows
    const cols = 4, rows = Math.max(3, Math.floor((h - 220) / 96));
    const cellW = w / cols, cellH = (h - 220) / rows;
    for (let r = 0; r < rows; r++) {
      for (let col = 0; col < cols; col++) {
        const lit = Math.random() < 0.74;
        const x = col * cellW + cellW * 0.22;
        const y = 26 + r * cellH + cellH * 0.18;
        const ww = cellW * 0.56, hh = cellH * 0.5;
        if (lit) {
          const warm = Math.random();
          const col2 = warm > 0.78 ? 'rgba(150,225,235,0.95)' : warm > 0.4 ? 'rgba(255,196,110,0.95)' : 'rgba(255,170,80,0.95)';
          g.save();
          g.shadowColor = warm > 0.78 ? 'rgba(120,220,240,0.55)' : 'rgba(255,170,70,0.55)';
          g.shadowBlur = 20;
          g.fillStyle = col2;
          g.fillRect(x, y, ww, hh);
          g.restore();
          // curtain shadow
          g.fillStyle = 'rgba(0,0,0,0.28)';
          g.fillRect(x, y, ww * 0.34, hh);
        } else {
          g.fillStyle = 'rgba(18,26,32,0.95)';
          g.fillRect(x, y, ww, hh);
        }
        // balcony
        if (r % 2 === 1) {
          g.fillStyle = 'rgba(10,14,18,0.9)';
          g.fillRect(x - 8, y + hh, ww + 16, 7);
          g.fillStyle = 'rgba(60,74,84,0.35)';
          for (let k = 0; k < 6; k++) g.fillRect(x - 6 + k * ((ww + 12) / 6), y + hh - 12, 2, 12);
        }
      }
    }

    // ground floor shop front
    const gy = h - 150;
    g.fillStyle = '#0d1418';
    g.fillRect(0, gy, w, 150);
    const shop = g.createLinearGradient(0, gy, 0, h);
    shop.addColorStop(0, 'rgba(255,186,96,0.30)');
    shop.addColorStop(1, 'rgba(255,150,50,0.06)');
    g.fillStyle = shop;
    g.fillRect(20, gy + 58, w - 40, 86);
    // doorway glow
    g.save(); g.globalCompositeOperation = 'lighter';
    const dg = g.createRadialGradient(w * 0.5, h - 40, 4, w * 0.5, h - 40, 150);
    dg.addColorStop(0, 'rgba(255,196,120,0.55)');
    dg.addColorStop(1, 'rgba(255,150,60,0)');
    g.fillStyle = dg; g.fillRect(0, gy, w, 150);
    g.restore();
    // door frames
    g.fillStyle = 'rgba(8,10,12,0.85)';
    g.fillRect(w * 0.36, gy + 66, 14, 84);
    g.fillRect(w * 0.6, gy + 66, 14, 84);

    // sign board
    const sign = opt.sign;
    if (sign) {
      const sy = gy - 74, sh2 = 70;
      g.fillStyle = 'rgba(6,10,12,0.94)';
      roundRect(g, 14, sy, w - 28, sh2, 8); g.fill();
      g.strokeStyle = sign.c; g.lineWidth = 3; g.globalAlpha = 0.85;
      roundRect(g, 14, sy, w - 28, sh2, 8); g.stroke(); g.globalAlpha = 1;
      g.save();
      g.shadowColor = sign.c; g.shadowBlur = 34;
      g.fillStyle = sign.c;
      g.direction = 'rtl';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      let fs = 46;
      g.font = 'bold ' + fs + 'px ' + ARABIC_FONT;
      while (g.measureText(sign.t).width > w - 66 && fs > 18) {
        fs -= 2; g.font = 'bold ' + fs + 'px ' + ARABIC_FONT;
      }
      g.fillText(sign.t, w / 2, sy + sh2 / 2 + 2);
      g.restore();
      // sign spill light on facade
      g.save(); g.globalCompositeOperation = 'lighter';
      const sg = g.createLinearGradient(0, sy - 40, 0, sy + 120);
      sg.addColorStop(0, 'rgba(0,0,0,0)');
      sg.addColorStop(0.5, 'rgba(255,190,110,0.10)');
      sg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = sg; g.fillRect(0, sy - 40, w, 160);
      g.restore();
    }
    return c;
  }

  function makeBillboard(text, colr) {
    const w = 520, h = 300, c = mk(w, h), g = c.getContext('2d');
    g.fillStyle = '#0a1014';
    roundRect(g, 8, 8, w - 16, h - 70, 10); g.fill();
    g.save();
    g.shadowColor = colr; g.shadowBlur = 24;
    g.strokeStyle = colr; g.lineWidth = 4;
    roundRect(g, 8, 8, w - 16, h - 70, 10); g.stroke();
    g.restore();
    g.fillStyle = colr;
    g.direction = 'rtl'; g.textAlign = 'center'; g.textBaseline = 'middle';
    let fs = 64;
    g.font = 'bold ' + fs + 'px ' + ARABIC_FONT;
    while (g.measureText(text).width > w - 60 && fs > 20) { fs -= 3; g.font = 'bold ' + fs + 'px ' + ARABIC_FONT; }
    g.save(); g.shadowColor = colr; g.shadowBlur = 22;
    g.fillText(text, w / 2, h / 2 - 34);
    g.restore();
    // legs
    g.fillStyle = '#0d1216';
    g.fillRect(w * 0.3, h - 70, 14, 66);
    g.fillRect(w * 0.7 - 14, h - 70, 14, 66);
    return c;
  }

  const SPR = {};
  function buildSprites() {
    SPR.player = makePlayerCar();
    SPR.traffic = [
      makeTrafficCar('sedan', ['#6d8296', '#465c6c', '#22303a']),
      makeTrafficCar('sedan', ['#a2937a', '#6e6250', '#2f2a22']),
      makeTrafficCar('van', ['#7d948a', '#4d6459', '#26332d']),
      makeTrafficCar('sedan', ['#b04a3a', '#7a2c22', '#3a1210'])
    ];
    SPR.palm = makePalm();
    SPR.lamp = makeLamp();
    SPR.buildings = [];
    for (let i = 0; i < 6; i++) {
      SPR.buildings.push(makeBuilding({ h: 720 + (i % 3) * 150, sign: SIGNS[i % SIGNS.length] }));
    }
    SPR.billboards = [
      makeBillboard('أهلًا بالقاهرة', '#ff9a4d'),
      makeBillboard('النيل', '#57e0c8')
    ];
    // light pool on wet road
    SPR.pool = mk(128, 64);
    const pg = SPR.pool.getContext('2d');
    const prg = pg.createRadialGradient(64, 32, 2, 64, 32, 62);
    prg.addColorStop(0, 'rgba(255,205,130,0.65)');
    prg.addColorStop(0.45, 'rgba(255,170,80,0.22)');
    prg.addColorStop(1, 'rgba(255,150,50,0)');
    pg.fillStyle = prg;
    pg.fillRect(0, 0, 128, 64);

    // reflection streak
    SPR.streak = mk(32, 128);
    const sg = SPR.streak.getContext('2d');
    const lg = sg.createLinearGradient(0, 0, 0, 128);
    lg.addColorStop(0, 'rgba(255,255,255,0.85)');
    lg.addColorStop(0.35, 'rgba(255,255,255,0.28)');
    lg.addColorStop(1, 'rgba(255,255,255,0)');
    sg.fillStyle = lg; sg.fillRect(0, 0, 32, 128);
  }

  /* ---------------- static background ---------------- */
  const BG = { canvas: null, w: 0, h: 0, horizon: 0 };
  let fogGrad = null, sheenGrad = null, vignette = null, ambientGrad = null;

  function drawMinaret(g, x, baseY, hgt, col) {
    const wdt = Math.max(3, hgt * 0.045);
    g.fillStyle = col;
    g.fillRect(x - wdt / 2, baseY - hgt, wdt, hgt);
    // balconies
    for (let i = 1; i <= 2; i++) {
      const y = baseY - hgt * (0.35 + i * 0.2);
      g.fillRect(x - wdt * 1.5, y, wdt * 3, Math.max(2, hgt * 0.02));
    }
    // cap + dome
    const cy = baseY - hgt;
    g.beginPath();
    g.moveTo(x - wdt * 1.4, cy);
    g.quadraticCurveTo(x, cy - hgt * 0.14, x + wdt * 1.4, cy);
    g.closePath();
    g.fill();
    // crescent
    g.strokeStyle = col; g.lineWidth = Math.max(1, hgt * 0.008);
    g.beginPath(); g.arc(x, cy - hgt * 0.17, hgt * 0.028, 0.6, 5.4); g.stroke();
  }

  function drawCairoTower(g, x, baseY, hgt) {
    const col = '#070d12';
    // shaft
    g.fillStyle = col;
    g.beginPath();
    g.moveTo(x - hgt * 0.035, baseY);
    g.lineTo(x - hgt * 0.016, baseY - hgt * 0.82);
    g.lineTo(x + hgt * 0.016, baseY - hgt * 0.82);
    g.lineTo(x + hgt * 0.035, baseY);
    g.closePath();
    g.fill();
    // lattice cross bars
    g.strokeStyle = 'rgba(120,170,190,0.16)';
    g.lineWidth = Math.max(1, hgt * 0.004);
    for (let i = 0; i < 12; i++) {
      const y = baseY - hgt * (0.08 + i * 0.06);
      const wd = hgt * (0.033 - i * 0.0014);
      g.beginPath(); g.moveTo(x - wd, y); g.lineTo(x + wd, y); g.stroke();
    }
    // crown
    g.fillStyle = '#0a1116';
    g.beginPath();
    g.ellipse(x, baseY - hgt * 0.84, hgt * 0.05, hgt * 0.05, 0, 0, 7);
    g.fill();
    g.save();
    g.globalCompositeOperation = 'lighter';
    const cg = g.createRadialGradient(x, baseY - hgt * 0.85, 0, x, baseY - hgt * 0.85, hgt * 0.16);
    cg.addColorStop(0, 'rgba(190,240,255,0.75)');
    cg.addColorStop(0.4, 'rgba(110,210,235,0.22)');
    cg.addColorStop(1, 'rgba(80,180,210,0)');
    g.fillStyle = cg;
    g.beginPath(); g.arc(x, baseY - hgt * 0.85, hgt * 0.16, 0, 7); g.fill();
    g.restore();
    // antenna
    g.strokeStyle = 'rgba(180,220,235,0.5)';
    g.lineWidth = Math.max(1, hgt * 0.006);
    g.beginPath(); g.moveTo(x, baseY - hgt * 0.88); g.lineTo(x, baseY - hgt * 0.99); g.stroke();
    g.fillStyle = 'rgba(255,90,70,0.9)';
    g.beginPath(); g.arc(x, baseY - hgt * 0.99, Math.max(1.2, hgt * 0.008), 0, 7); g.fill();
  }

  function buildStatic() {
    // --- sky / skyline layer ---
    const bw = Math.round(W * 1.7), bh = Math.round(H * 0.62);
    const c = mk(bw, bh);
    const g = c.getContext('2d');
    const horizon = Math.round(H * 0.5);
    const sky = g.createLinearGradient(0, 0, 0, horizon);
    sky.addColorStop(0, '#050b11');
    sky.addColorStop(0.32, '#0f1f29');
    sky.addColorStop(0.62, '#22343e');
    sky.addColorStop(0.84, '#42504f');
    sky.addColorStop(1, '#7a6446');
    g.fillStyle = sky;
    g.fillRect(0, 0, bw, horizon + 4);

    // city glow
    const cg3 = g.createRadialGradient(bw * 0.55, horizon, 10, bw * 0.55, horizon, W * 0.85);
    cg3.addColorStop(0, 'rgba(255,180,100,0.34)');
    cg3.addColorStop(0.35, 'rgba(220,150,90,0.14)');
    cg3.addColorStop(1, 'rgba(180,120,80,0)');
    g.fillStyle = cg3;
    g.fillRect(0, horizon - W * 0.85, bw, W * 0.85);
    // stars
    for (let i = 0; i < 90; i++) {
      const x = Math.random() * bw, y = Math.random() * horizon * 0.55;
      g.fillStyle = 'rgba(210,230,240,' + rand(0.08, 0.4).toFixed(2) + ')';
      g.fillRect(x, y, 1.4, 1.4);
    }

    // clouds
    for (let i = 0; i < 16; i++) {
      const cx2 = Math.random() * bw, cy2 = rand(H * 0.05, horizon * 0.72);
      const rw = rand(W * 0.12, W * 0.4), rh = rand(14, 40);
      const cg2 = g.createRadialGradient(cx2, cy2, 2, cx2, cy2, rw);
      cg2.addColorStop(0, 'rgba(30,44,54,0.55)');
      cg2.addColorStop(0.6, 'rgba(22,34,44,0.3)');
      cg2.addColorStop(1, 'rgba(18,28,36,0)');
      g.fillStyle = cg2;
      g.beginPath(); g.ellipse(cx2, cy2, rw, rh, 0, 0, 7); g.fill();
    }

    // moon
    const mx = bw * 0.79, my = H * 0.105, mr = Math.max(16, H * 0.032);
    g.save();
    g.globalCompositeOperation = 'lighter';
    const mg = g.createRadialGradient(mx, my, mr * 0.4, mx, my, mr * 6);
    mg.addColorStop(0, 'rgba(220,240,255,0.42)');
    mg.addColorStop(0.35, 'rgba(150,190,220,0.10)');
    mg.addColorStop(1, 'rgba(120,170,200,0)');
    g.fillStyle = mg;
    g.beginPath(); g.arc(mx, my, mr * 6, 0, 7); g.fill();
    g.restore();
    g.fillStyle = '#eef6fb';
    g.beginPath(); g.arc(mx, my, mr, 0, 7); g.fill();
    g.fillStyle = 'rgba(190,208,220,0.55)';
    g.beginPath(); g.arc(mx - mr * 0.3, my - mr * 0.2, mr * 0.22, 0, 7); g.fill();
    g.beginPath(); g.arc(mx + mr * 0.25, my + mr * 0.3, mr * 0.15, 0, 7); g.fill();
    g.beginPath(); g.arc(mx + mr * 0.05, my - mr * 0.45, mr * 0.1, 0, 7); g.fill();

    // --- skyline ---
    const skyCol = '#060b10';
    const baseY = horizon + 2;
    let x = -20;
    while (x < bw + 20) {
      const bwd = rand(W * 0.045, W * 0.13);
      const bht = rand(H * 0.05, H * 0.19);
      g.fillStyle = skyCol;
      g.fillRect(x, baseY - bht, bwd, bht);
      // windows
      const cols = Math.max(2, Math.floor(bwd / 9));
      const rows = Math.max(2, Math.floor(bht / 11));
      for (let r = 0; r < rows; r++) {
        for (let cc = 0; cc < cols; cc++) {
          if (Math.random() < 0.58) {
            g.fillStyle = Math.random() < 0.75 ? 'rgba(255,196,120,0.95)' : 'rgba(150,225,240,0.9)';
            g.fillRect(x + 3 + cc * (bwd - 6) / cols, baseY - bht + 4 + r * (bht - 8) / rows, 2.2, 2.6);
          }
        }
      }
      x += bwd + rand(2, 12);
    }
    // dome mosque
    const dx = bw * 0.42, dh = H * 0.13;
    g.fillStyle = skyCol;
    g.beginPath();
    g.ellipse(dx, baseY - dh * 0.35, W * 0.055, dh * 0.5, 0, Math.PI, 0);
    g.fill();
    g.fillRect(dx - W * 0.055, baseY - dh * 0.35, W * 0.11, dh * 0.36);
    drawMinaret(g, dx - W * 0.075, baseY, H * 0.175, skyCol);
    drawMinaret(g, dx + W * 0.075, baseY, H * 0.155, skyCol);
    drawMinaret(g, bw * 0.24, baseY, H * 0.115, skyCol);
    drawCairoTower(g, bw * 0.63, baseY, H * 0.30);

    // river bridge lights
    g.fillStyle = 'rgba(255,205,130,0.55)';
    for (let i = 0; i < 34; i++) {
      const bx2 = bw * 0.66 + i * (W * 0.011);
      g.beginPath(); g.arc(bx2, baseY - 4 - Math.sin(i * 0.4) * 3, 1.6, 0, 7); g.fill();
    }

    // haze at skyline base
    const hz = g.createLinearGradient(0, horizon - H * 0.13, 0, horizon + 2);
    hz.addColorStop(0, 'rgba(40,58,66,0)');
    hz.addColorStop(0.65, 'rgba(48,66,72,0.42)');
    hz.addColorStop(1, 'rgba(70,74,66,0.75)');
    g.fillStyle = hz;
    g.fillRect(0, horizon - H * 0.13, bw, H * 0.13 + 4);

    BG.canvas = c; BG.w = bw; BG.h = bh; BG.horizon = horizon;

    // --- gradients ---
    fogGrad = ctx.createLinearGradient(0, horizon - H * 0.20, 0, horizon + H * 0.22);
    fogGrad.addColorStop(0, 'rgba(64,82,88,0)');
    fogGrad.addColorStop(0.40, 'rgba(72,90,94,0.42)');
    fogGrad.addColorStop(0.54, 'rgba(30,44,52,0.62)');
    fogGrad.addColorStop(0.75, 'rgba(18,30,38,0.30)');
    fogGrad.addColorStop(1, 'rgba(14,24,30,0)');

    sheenGrad = ctx.createLinearGradient(0, horizon, 0, H);
    sheenGrad.addColorStop(0, 'rgba(170,210,225,0.20)');
    sheenGrad.addColorStop(0.30, 'rgba(140,180,200,0.09)');
    sheenGrad.addColorStop(1, 'rgba(90,140,160,0.0)');

    ambientGrad = ctx.createLinearGradient(0, H * 0.58, 0, H);
    ambientGrad.addColorStop(0, 'rgba(255,150,60,0)');
    ambientGrad.addColorStop(1, 'rgba(255,150,60,0.07)');

    vignette = ctx.createRadialGradient(W / 2, H * 0.55, H * 0.25, W / 2, H * 0.55, H * 0.95);
    vignette.addColorStop(0, 'rgba(0,0,0,0)');
    vignette.addColorStop(1, 'rgba(0,0,0,0.55)');

    buildRain();
  }

  /* ---------------- scenery placement ---------------- */
  function populate() {
    for (let i = 0; i < segments.length; i++) segments[i].sprites.length = 0;
    const push = (i, sp) => { segments[i % segments.length].sprites.push(sp); };
    let b = 0;
    for (let i = 30; i < segments.length - 10; i += 24) {
      const side = (Math.floor(i / 24) % 3 === 2) ? 1 : -1;
      push(i, { img: SPR.buildings[b++ % SPR.buildings.length], off: side * rand(2.05, 2.5), w: rand(4200, 5400), lift: 0, refl: false, pool: 1.9 });
      if (Math.random() < 0.45) push(i + 1, { img: SPR.buildings[b++ % SPR.buildings.length], off: side * rand(3.2, 4.0), w: rand(4200, 5600), lift: 0, refl: false });
    }
    for (let i = 40; i < segments.length - 10; i += 22) {
      const side = (Math.floor(i / 22) % 2 === 0) ? 1 : -1;
      push(i, { img: SPR.palm, off: side * rand(1.55, 1.85), w: rand(1200, 1600), lift: 0, refl: false });
    }
    for (let i = 18; i < segments.length - 10; i += 16) {
      const side = (Math.floor(i / 16) % 2 === 0) ? -1 : 1;
      push(i, { img: SPR.lamp, off: side * 1.07, w: 190, lift: 0, refl: true, pool: 1.25, rc: '255,190,110' });
    }
    for (let i = 70; i < segments.length - 10; i += 150) {
      push(i, { img: SPR.billboards[i % SPR.billboards.length], off: -1.62, w: 2400, lift: 520, refl: true, rc: '255,150,90' });
    }
  }

  /* ---------------- rain ---------------- */
  const rain = [];
  function buildRain() {
    rain.length = 0;
    const n = Math.round(clamp(W * H / 6200, 60, 170));
    for (let i = 0; i < n; i++) {
      rain.push({ x: Math.random() * W, y: Math.random() * H, l: rand(14, 34), s: rand(620, 1300), a: rand(0.14, 0.42) });
    }
  }

  function tintStreak(rgb) {
    const c = mk(32, 128), g = c.getContext('2d');
    g.drawImage(SPR.streak, 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = 'rgb(' + rgb + ')';
    g.fillRect(0, 0, 32, 128);
    return c;
  }

  /* ---------------- projection ---------------- */
  function project(p, camX, camY, camZ) {
    p.camera.x = (p.world.x || 0) - camX;
    p.camera.y = (p.world.y || 0) - camY;
    p.camera.z = (p.world.z || 0) - camZ;
    p.screen.scale = CAM_DEPTH / p.camera.z;
    p.screen.x = Math.round(W / 2 + p.screen.scale * p.camera.x * W / 2);
    p.screen.y = Math.round(H / 2 - p.screen.scale * p.camera.y * H / 2);
    p.screen.w = Math.round(p.screen.scale * ROAD_W * W / 2);
  }

  function poly(x1, y1, x2, y2, x3, y3, x4, y4, col) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.lineTo(x4, y4);
    ctx.closePath(); ctx.fill();
  }

  let n0 = 1;
  function drawSegment(seg) {
    const p1 = seg.p1.screen, p2 = seg.p2.screen;
    const dark = Math.floor(seg.index / RUMBLE) % 2 === 0;
    if (n0 && (seg.index >> 1) % 2 === 0) {
      ctx.fillStyle = 'rgba(18,26,33,0.55)';
      ctx.fillRect(0, p2.y, W, p1.y - p2.y + 1);
    }
    const r1 = p1.w * 0.085, r2 = p2.w * 0.085;
    const rc = dark ? COL.rumbleA : COL.rumbleB;
    poly(p1.x - p1.w - r1, p1.y, p1.x - p1.w, p1.y, p2.x - p2.w, p2.y, p2.x - p2.w - r2, p2.y, rc);
    poly(p1.x + p1.w + r1, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x + p2.w + r2, p2.y, rc);
    poly(p1.x - p1.w, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x - p2.w, p2.y, dark ? COL.roadA : COL.roadB);
    // lane dividers
    if (dark) {
      const lw1 = Math.max(0.8, p1.w * 0.012), lw2 = Math.max(0.8, p2.w * 0.012);
      for (let l = -1; l <= 1; l += 2) {
        const a1 = p1.x + l * p1.w / 3, a2 = p2.x + l * p2.w / 3;
        poly(a1 - lw1, p1.y, a1 + lw1, p1.y, a2 + lw2, p2.y, a2 - lw2, p2.y, COL.lane);
      }
    }
    // edge lines
    const e1 = Math.max(0.8, p1.w * 0.018), e2 = Math.max(0.8, p2.w * 0.018);
    poly(p1.x - p1.w + e1, p1.y, p1.x - p1.w + e1 * 2, p1.y, p2.x - p2.w + e2 * 2, p2.y, p2.x - p2.w + e2, p2.y, COL.edge);
    poly(p1.x + p1.w - e1 * 2, p1.y, p1.x + p1.w - e1, p1.y, p2.x + p2.w - e2, p2.y, p2.x + p2.w - e2 * 2, p2.y, COL.edge);
  }

  function drawStreak(sx, bottom, wpx, hpx, rgb, strength) {
    if (wpx < 1.5) return;
    const img = SPR['streak_' + rgb] || SPR.streak_255_190_110;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = strength * clamp(1 - (bottom - H * 0.5) / (H * 0.9), 0.05, 1);
    ctx.drawImage(img, sx - wpx / 2, bottom, wpx, hpx);
    ctx.restore();
  }

  function drawSprite(seg, sp) {
    const s = seg.p1.screen;
    if (!s || !s.scale || s.scale <= 0) return;
    const wpx = sp.w * s.scale * (W / 2);
    if (wpx < 1.5) return;
    const img = sp.img;
    const hpx = wpx * (img.height / img.width);
    const sx = s.x + sp.off * s.w;
    if (sx - wpx / 2 > W + 60 || sx + wpx / 2 < -60) return;
    const liftPx = (sp.lift || 0) * s.scale * (W / 2);
    const bottom = s.y - liftPx;
    const top = bottom - hpx;
    let drawH = hpx, srcH = img.height;
    if (bottom > seg.clip) {
      const hidden = bottom - seg.clip;
      if (hidden >= hpx) return;
      const frac = 1 - hidden / hpx;
      srcH = img.height * frac;
      drawH = hpx * frac;
    }
    if (drawH < 1) return;
    if (sp.glow) {
      const gw = wpx * 1.7;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.85;
      const gr = ctx.createRadialGradient(sx, bottom - hpx * 0.42, 1, sx, bottom - hpx * 0.42, gw * 0.6);
      gr.addColorStop(0, 'rgba(255,70,40,0.55)');
      gr.addColorStop(0.45, 'rgba(255,40,20,0.18)');
      gr.addColorStop(1, 'rgba(255,30,10,0)');
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.arc(sx, bottom - hpx * 0.42, gw * 0.6, 0, 7);
      ctx.fill();
      ctx.restore();
    }
    if (sp.pool && SPR.pool) {
      const pw = s.w * sp.pool;
      const ph = Math.max(1.5, s.w * sp.pool * 0.30);
      if (pw > 3) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.42;
        ctx.drawImage(SPR.pool, s.x - pw / 2, bottom - ph * 0.62, pw, ph);
        ctx.restore();
      }
    }
    ctx.drawImage(img, 0, 0, img.width, srcH, sx - wpx / 2, top, wpx, drawH);
    if (sp.refl) {
      drawStreak(sx, bottom, wpx * 0.5, hpx * 2.4, sp.rc, 0.55);
      if (sp.pool) drawStreak(s.x + sp.off * s.w * 0.34, bottom, wpx * 1.1, hpx * 3.6, sp.rc, 0.40);
    }
  }

  /* ---------------- render ---------------- */
  let bgShift = 0;

  function render() {
    const baseSegment = findSegment(G.position);
    const basePercent = (G.position % SEG) / SEG;
    const camX = G.playerX * ROAD_W;
    let maxy = H;
    let x = 0;
    let dx = -(baseSegment.curve * basePercent);

    // sky
    const bgX = -W * 0.35 + clamp(-G.playerX * 26, -W * 0.12, W * 0.12) + bgShift;
    ctx.fillStyle = '#05090d';
    ctx.fillRect(0, 0, W, H);
    if (BG.canvas) ctx.drawImage(BG.canvas, bgX, 0);

    // ground
    ctx.fillStyle = COL.groundA;
    ctx.fillRect(0, H * 0.5, W, H * 0.5);

    // road
    for (let n = 0; n < DRAW_DIST; n++) {
      const idx = (baseSegment.index + n) % segments.length;
      const seg = segments[idx];
      seg.looped = idx < baseSegment.index;
      seg.clip = maxy;
      const camZ = G.position - (seg.looped ? trackLength : 0);
      project(seg.p1, camX - x, CAM_H, camZ);
      project(seg.p2, camX - x - dx, CAM_H, camZ);
      x += dx;
      dx += seg.curve;
      if (seg.p1.camera.z <= CAM_DEPTH || seg.p2.screen.y >= seg.p1.screen.y || seg.p2.screen.y >= maxy) continue;
      drawSegment(seg);
      maxy = seg.p2.screen.y;
    }

    // fog at horizon
    ctx.fillStyle = fogGrad;
    ctx.fillRect(0, BG.horizon - H * 0.20, W, H * 0.42);

    // sprites, far to near
    for (let n = DRAW_DIST - 1; n > 0; n--) {
      const idx = (baseSegment.index + n) % segments.length;
      const seg = segments[idx];
      const list = seg.sprites;
      if (list && list.length) {
        for (let i = 0; i < list.length; i++) drawSprite(seg, list[i]);
      }
      const cl = carSegs.get(idx);
      if (cl) {
        for (let i = 0; i < cl.length; i++) {
          const car = cl[i];
          drawSprite(seg, { img: car.img, off: car.off, w: 900, lift: 0, refl: true, glow: true, rc: '255,60,30' });
        }
      }
    }

    // wet sheen
    ctx.fillStyle = sheenGrad;
    ctx.fillRect(0, BG.horizon, W, H - BG.horizon);
    if (ambientGrad) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = ambientGrad;
      ctx.fillRect(0, H * 0.58, W, H * 0.42);
      ctx.restore();
    }

    // player car
    drawPlayer();

    // rain
    drawRain();

    // speed lines
    const sp = clamp((G.speed - MAX_SPEED * 0.55) / (MAX_SPEED * 0.7), 0, 1);
    if (sp > 0.02) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = 'rgba(190,225,240,' + (0.05 + sp * 0.16).toFixed(3) + ')';
      ctx.lineWidth = 1.2;
      const cx = W / 2, cy = H * 0.52;
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * Math.PI * 2 + (G.t * 0.35);
        const r0 = H * (0.30 + (i % 5) * 0.06);
        const r1 = r0 + H * (0.12 + sp * 0.26);
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0 * 0.8);
        ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1 * 0.8);
        ctx.stroke();
      }
      ctx.restore();
    }

    // vignette
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, W, H);

    if (G.boosting && G.boost > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = 'rgba(60,190,235,' + (0.04 + Math.random() * 0.05).toFixed(3) + ')';
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }

    // crash flash
    if (G.state === 'crash' && G.crashT < 0.25) {
      ctx.fillStyle = 'rgba(255,120,60,' + (0.55 * (1 - G.crashT / 0.25)).toFixed(3) + ')';
      ctx.fillRect(0, 0, W, H);
    }
  }

  function drawPlayer() {
    const img = SPR.player;
    if (!img) return;
    const baseW = Math.min(W * 0.55, H * 0.34);
    const wpx = baseW * (1 + (G.speed / MAX_SPEED) * 0.03);
    const hpx = wpx * (img.height / img.width);
    const cx = W / 2 + G.steer * W * 0.045 + G.playerX * W * 0.035;
    const bob = Math.sin(G.t * 22) * (G.speed / MAX_SPEED) * 1.6 + (G.state === 'crash' ? Math.sin(G.t * 40) * 6 : 0);
    const cy = H * 0.885 + bob;
    ctx.save();
    if (G.state === 'crash') {
      ctx.translate(cx, cy);
      ctx.rotate(Math.sin(G.t * 9) * 0.12 * clamp(1 - G.crashT, 0, 1));
      ctx.translate(-cx, -cy);
    } else {
      ctx.translate(cx, cy);
      ctx.rotate(G.steer * 0.055);
      ctx.translate(-cx, -cy);
    }
    ctx.drawImage(img, cx - wpx / 2, cy - hpx, wpx, hpx);
    ctx.restore();
    drawStreak(cx, cy - hpx * 0.02, wpx * 0.42, hpx * 0.55, '255,60,30', 0.30);
    // tail light glow on road
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const gx = cx, gy = cy - hpx * 0.22;
    const gg = ctx.createRadialGradient(gx, gy, 2, gx, gy, wpx * 0.62);
    gg.addColorStop(0, 'rgba(255,70,40,0.20)');
    gg.addColorStop(1, 'rgba(255,40,20,0)');
    ctx.fillStyle = gg;
    ctx.beginPath(); ctx.ellipse(gx, gy, wpx * 0.62, wpx * 0.26, 0, 0, 7); ctx.fill();
    ctx.restore();
  }

  function drawRain() {
    const slant = 0.18 + (G.speed / MAX_SPEED) * 0.42;
    ctx.save();
    ctx.strokeStyle = 'rgba(205,230,245,0.85)';
    ctx.lineWidth = 1.2;
    for (let i = 0; i < rain.length; i++) {
      const d = rain[i];
      ctx.globalAlpha = d.a;
      ctx.beginPath();
      ctx.moveTo(d.x, d.y);
      ctx.lineTo(d.x - d.l * slant, d.y + d.l);
      ctx.stroke();
    }
    ctx.restore();
  }

  /* ---------------- game state ---------------- */
  const G = {
    state: 'menu',
    position: 0,
    playerX: 0,
    speed: 0,
    steer: 0,
    steerTarget: 0,
    score: 0,
    best: 0,
    kmh: 0,
    topKmh: 0,
    boost: 1,
    boosting: false,
    overtakes: 0,
    touch: false,
    distM: 0,
    targetM: 2000,
    targetsDone: 0,
    crashT: 0,
    dist: 0,
    t: 0,
    newBest: false
  };
  const cars = [];
  const carSegs = new Map();
  const sparks = [];
  let lastHud = 0, fpsAvg = 60;

  try { G.best = parseInt(localStorage.getItem('cairoRacerBest') || '0', 10) || 0; } catch (e) { G.best = 0; }
  function saveBest() {
    try { localStorage.setItem('cairoRacerBest', String(G.best)); } catch (e) {}
  }

  function initStreaks() {
    SPR['streak_255,190,110'] = tintStreak('255,190,110');
    SPR['streak_255,60,30'] = tintStreak('255,60,30');
    SPR['streak_255,150,90'] = tintStreak('255,150,90');
    SPR.streak_255_190_110 = SPR['streak_255,190,110'];
  }

  function relZ(z) {
    let d = z - G.position;
    if (d < -trackLength / 2) d += trackLength;
    if (d > trackLength / 2) d -= trackLength;
    return d;
  }
  function laneBlocked(car, lane, from, to) {
    for (let i = 0; i < cars.length; i++) {
      const o = cars[i];
      if (o === car || o.lane !== lane) continue;
      const d = relZ(o.z) - relZ(car.z);
      if (d > from && d < to) return d;
    }
    return -1;
  }
  function chooseLane(car) {
    let best = car.lane, bestGap = -1;
    for (let l = 0; l < LANES.length; l++) {
      if (l === car.lane) continue;
      if (laneBlocked(car, l, -1600, 9000) >= 0) continue;
      let gap = 30000;
      for (let i = 0; i < cars.length; i++) {
        const o = cars[i];
        if (o === car || o.lane !== l) continue;
        const d = relZ(o.z) - relZ(car.z);
        if (d > 0 && d < gap) gap = d;
      }
      if (gap > bestGap) { bestGap = gap; best = l; }
    }
    return best;
  }

  function spawnCar(car, ahead) {
    car.z = (G.position + ahead) % trackLength;
    if (car.z < 0) car.z += trackLength;
    car.lane = randi(0, LANES.length - 1);
    car.off = LANES[car.lane];
    if (ahead < 16000 && Math.abs(car.off - G.playerX) < 0.34) {
      const alt = car.lane === 0 ? 1 : car.lane === LANES.length - 1 ? LANES.length - 2 : (Math.random() < 0.5 ? car.lane - 1 : car.lane + 1);
      car.lane = alt;
      car.off = LANES[alt];
    }
    car.speed = MAX_SPEED * rand(0.26, 0.44);
    car.img = SPR.traffic[randi(0, SPR.traffic.length - 1)];
    car.passed = false;
    car.think = rand(0.4, 1.4);
    return car;
  }

  function resetGame() {
    G.position = 0; G.playerX = 0; G.speed = MAX_SPEED * 0.26; G.steer = 0; G.steerTarget = 0;
    G.score = 0; G.kmh = 0; G.topKmh = 0; G.boost = 1; G.boosting = false;
    G.crashT = 0; G.dist = 0; G.newBest = false;
    G.overtakes = 0; G.distM = 0; G.targetM = 1500; G.targetsDone = 0;
    G.touch = false; held.clear();
    cars.length = 0; sparks.length = 0;
    for (let i = 0; i < 4; i++) cars.push(spawnCar({}, 26000 + i * 5000 + rand(0, 1500)));
  }

  function startGame() {
    resetGame();
    G.state = 'playing';
    ui.start.classList.add('hide');
    ui.over.classList.add('hide');
    ui.hud.classList.add('on');
    ui.boostBtn.classList.add('on');
    ui.btnLeft.classList.add('on');
    ui.btnRight.classList.add('on');
    hintText('اضغط السهمين للتوجيه — عدّي العربيات');
    setTimeout(() => { if (G.state === 'playing') hintText(''); }, 3200);
    audio.start();
  }

  function crash() {
    if (G.state !== 'playing') return;
    G.state = 'crash';
    G.crashT = 0;
    G.boosting = false;
    G.speed *= 0.12;
    for (let i = 0; i < 26; i++) {
      sparks.push({
        x: W / 2 + rand(-W * 0.16, W * 0.16),
        y: H * 0.78 + rand(-30, 20),
        vx: rand(-260, 260), vy: rand(-420, -60),
        life: rand(0.4, 0.9), max: 0.9,
        c: Math.random() < 0.6 ? '255,180,80' : '255,90,50'
      });
    }
    audio.crash();
    if (G.score > G.best) { G.best = Math.floor(G.score); G.newBest = true; saveBest(); }
  }

  function showOver() {
    G.state = 'over';
    ui.overScore.textContent = Math.floor(G.score).toLocaleString('en-US');
    ui.overSpeed.textContent = Math.round(G.topKmh);
    ui.overBest.textContent = Math.floor(G.best).toLocaleString('en-US');
    ui.newBest.textContent = G.newBest ? 'أفضل نتيجة جديدة!' : '';
    ui.over.classList.remove('hide');
    ui.boostBtn.classList.remove('on');
    ui.btnLeft.classList.remove('on');
    ui.btnRight.classList.remove('on');
    hintText('');
    if (ui.overOt) ui.overOt.textContent = G.overtakes;
  }

  /* ---------------- update ---------------- */
  function update(dt) {
    G.t += dt;
    G.steer += (G.steerTarget - G.steer) * Math.min(1, dt * 5.5);

    if (G.state === 'playing') {
      const speedPct = G.speed / MAX_SPEED;
      const playerSeg = findSegment(G.position + PLAYER_Z);

      // boost meter
      if (G.boosting && G.boost > 0.02) {
        G.boost = Math.max(0, G.boost - dt * 0.30);
        if (G.boost <= 0.02) { G.boosting = false; }
      } else {
        G.boost = Math.min(1, G.boost + dt * 0.14);
      }

      // centrifugal push from curves
      G.playerX -= dt * speedPct * playerSeg.curve * 0.30;
      // steering
      G.playerX += G.steer * dt * 1.35 * (0.5 + 0.5 * speedPct);
      G.playerX = clamp(G.playerX, -2.6, 2.6);

      const offroad = Math.abs(G.playerX) > 1.03;
      const boostOn = G.boosting && G.boost > 0.02;
      const coasting = !G.touch;
      let target = MAX_SPEED * (boostOn ? 1.26 : 1);
      if (coasting) target = MAX_SPEED * 0.40;
      if (offroad) target *= 0.45;
      if (G.speed < target) {
        G.speed = Math.min(target, G.speed + (boostOn ? 1250 : 900) * dt);
      } else {
        const decel = coasting ? 1.25 : 2.0;
        G.speed += (target - G.speed) * Math.min(1, dt * decel);
      }

      G.position += G.speed * dt;
      G.dist += G.speed * dt;
      while (G.position >= trackLength) G.position -= trackLength;
      G.kmh = G.speed / MAX_SPEED * TOP_KMH;
      if (G.kmh > G.topKmh) G.topKmh = G.kmh;
      G.score += G.speed * dt / 130;

      bgShift += -playerSeg.curve * G.speed * dt * 0.00018;

      // traffic
      const wantCars = 4 + Math.min(6, Math.floor(G.dist / 70000));
      for (let i = 0; i < cars.length; i++) {
        const car = cars[i];
        car.z += car.speed * dt;
        if (car.z >= trackLength) car.z -= trackLength;
        if (relZ(car.z) < -2600 || relZ(car.z) > 42000) { spawnCar(car, rand(26000, 40000)); continue; }

        car.think -= dt;
        if (car.think <= 0) {
          car.think = rand(1.0, 2.0);
          if (laneBlocked(car, car.lane, 0, 9000) >= 0) {
            let blockedBy = null;
            for (let k = 0; k < cars.length; k++) {
              const o = cars[k];
              if (o === car || o.lane !== car.lane) continue;
              const d = relZ(o.z) - relZ(car.z);
              if (d > 0 && d < 9000) { blockedBy = o; break; }
            }
            if (!blockedBy || blockedBy.speed < car.speed - 200) {
              const l = chooseLane(car);
              if (l !== car.lane) car.lane = l;
            }
          }
        }
        const goal = LANES[car.lane];
        if (Math.abs(goal - car.off) > 0.004) {
          car.off += clamp(goal - car.off, -dt * 0.9, dt * 0.9);
        } else {
          car.off = goal;
        }

        const dz2 = relZ(car.z);
        if (!window.__g.invincible && dz2 > -420 && dz2 < 700 && Math.abs(car.off - G.playerX) < 0.36) { crash(); return; }
        if (dz2 < -520 && !car.passed) {
          car.passed = true;
          G.overtakes++;
          G.score += 60;
        }
        if (dz2 > 0) car.passed = false;
      }
      if (cars.length < wantCars) cars.push(spawnCar({}, rand(26000, 40000)));
      if (cars.length > wantCars + 3) cars.pop();

      G.distM = G.dist / METERS;
      if (G.distM >= G.targetM) {
        G.targetsDone++;
        G.targetM += 1500;
        G.score += 500;
        banner('الهدف اتحقق!');
      }
    }

    if (G.state === 'crash') {
      G.crashT += dt;
      G.speed *= (1 - Math.min(1, dt * 2.4));
      G.position += G.speed * dt;
      while (G.position >= trackLength) G.position -= trackLength;
      if (G.crashT > 0.85) showOver();
    }

    // sparks
    for (let i = sparks.length - 1; i >= 0; i--) {
      const p = sparks[i];
      p.life -= dt;
      if (p.life <= 0) { sparks.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 620 * dt;
    }

    // rain
    const rainSpeed = 1 + G.speed / MAX_SPEED * 1.1;
    for (let i = 0; i < rain.length; i++) {
      const d = rain[i];
      d.y += d.s * dt * rainSpeed;
      d.x -= d.s * dt * rainSpeed * (0.16 + (G.speed / MAX_SPEED) * 0.4);
      if (d.y > H + 20) { d.y = -20; d.x = Math.random() * (W + 60); }
      if (d.x < -30) d.x = W + 20;
    }

    // car segment buckets
    carSegs.clear();
    for (let i = 0; i < cars.length; i++) {
      const car = cars[i];
      const si = Math.floor(car.z / SEG) % segments.length;
      const key = (si + segments.length) % segments.length;
      let arr = carSegs.get(key);
      if (!arr) { arr = []; carSegs.set(key, arr); }
      arr.push(car);
    }
  }

  function drawSparks() {
    if (!sparks.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < sparks.length; i++) {
      const p = sparks[i];
      const a = clamp(p.life / p.max, 0, 1);
      ctx.fillStyle = 'rgba(' + p.c + ',' + (a * 0.9).toFixed(2) + ')';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 1.6 + a * 2.4, 0, 7);
      ctx.fill();
    }
    ctx.restore();
  }

  /* ---------------- audio ---------------- */
  const audio = {
    on: true, ctx: null, ready: false,
    nodes: null,
    start() {
      if (!this.on || this.ready) { this.resume(); return; }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        const a = new AC();
        this.ctx = a;
        const master = a.createGain();
        master.gain.value = 0.9;
        const an = a.createAnalyser();
        an.fftSize = 512;
        master.connect(an);
        an.connect(a.destination);
        this.analyser = an;
        // engine
        const o1 = a.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 70;
        const o2 = a.createOscillator(); o2.type = 'square'; o2.frequency.value = 35;
        const lp = a.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 620; lp.Q.value = 6;
        const eg = a.createGain(); eg.gain.value = 0.0;
        o1.connect(lp); o2.connect(lp); lp.connect(eg); eg.connect(master);
        o1.start(); o2.start();
        // rain noise
        const len = a.sampleRate * 2;
        const buf = a.createBuffer(1, len, a.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        const src = a.createBufferSource(); src.buffer = buf; src.loop = true;
        const bp = a.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1400; bp.Q.value = 0.6;
        const ng = a.createGain(); ng.gain.value = 0.055;
        src.connect(bp); bp.connect(ng); ng.connect(master);
        src.start();
        this.nodes = { o1, o2, lp, eg, ng, bp, master };
        this.master = master;
        this.noise = buf;
        this.ready = true;
        this.startMusic();
        eg.gain.setTargetAtTime(0.30, a.currentTime, 0.3);
        this.resume();
      } catch (e) { this.ready = false; }
    },
    resume() { try { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); } catch (e) {} },
    update(kmh, boosting) {
      if (!this.ready || !this.nodes) return;
      const a = this.ctx;
      const p = clamp(kmh / 260, 0, 1.35);
      try {
        this.nodes.o1.frequency.setTargetAtTime(70 + p * 150, a.currentTime, 0.08);
        this.nodes.o2.frequency.setTargetAtTime(35 + p * 75, a.currentTime, 0.08);
        this.nodes.lp.frequency.setTargetAtTime(420 + p * 1500 + (boosting ? 700 : 0), a.currentTime, 0.1);
        this.nodes.eg.gain.setTargetAtTime(G.state === 'playing' ? 0.26 + p * 0.12 : 0.06, a.currentTime, 0.15);
      } catch (e) {}
    },
    crash() {
      if (!this.ready || !this.ctx) return;
      try {
        const a = this.ctx;
        const len = Math.floor(a.sampleRate * 0.7);
        const buf = a.createBuffer(1, len, a.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.2);
        const s = a.createBufferSource(); s.buffer = buf;
        const f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1100;
        const g = a.createGain(); g.gain.value = 0.55;
        s.connect(f); f.connect(g); g.connect(a.destination);
        s.start();
      } catch (e) {}
    },
    startMusic() {
      if (!this.ctx || this.musicTimer) return;
      const a = this.ctx;
      this.musicGain = a.createGain();
      this.musicGain.gain.value = 0.34;
      this.musicGain.connect(this.master);
      this.musicNext = a.currentTime + 0.15;
      this.musicStep = 0;
      const self = this;
      this.musicTimer = setInterval(function () { self.scheduleMusic(); }, 110);
    },
    scheduleMusic() {
      if (!this.ctx || !this.musicGain) return;
      const a = this.ctx;
      const stepDur = 60 / 98 / 4;
      let guard = 0;
      while (this.musicNext < a.currentTime + 0.3 && guard++ < 24) {
        this.playStep(this.musicStep % 32, this.musicNext);
        this.musicNext += stepDur;
        this.musicStep++;
      }
    },
    playStep(i, t) {
      const a = this.ctx, out = this.musicGain;
      if (!out) return;
      if (i % 8 === 0 || i === 14) {
        const o = a.createOscillator(), g = a.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(145, t);
        o.frequency.exponentialRampToValueAtTime(46, t + 0.13);
        g.gain.setValueAtTime(0.85, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
        o.connect(g); g.connect(out);
        o.start(t); o.stop(t + 0.26);
      }
      if (i % 2 === 0 && this.noise) {
        const src = a.createBufferSource(); src.buffer = this.noise;
        const hp = a.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 6500;
        const g = a.createGain();
        g.gain.setValueAtTime(0.09, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
        src.connect(hp); hp.connect(g); g.connect(out);
        src.start(t); src.stop(t + 0.06);
      }
      if (i % 8 === 0 || i === 6 || i === 11) {
        const o = a.createOscillator(), g = a.createGain();
        o.type = 'triangle';
        o.frequency.value = i === 6 ? 174.6 : 146.8;
        g.gain.setValueAtTime(0.34, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.30);
        o.connect(g); g.connect(out);
        o.start(t); o.stop(t + 0.32);
      }
      const SCALE = [293.66, 311.13, 369.99, 392.00, 440.00, 466.16, 523.25, 587.33];
      const MEL = [4, -1, 3, 2, 0, -1, 2, 3, 4, 5, 4, 3, 2, -1, 3, -1,
                   4, 4, 5, 6, 5, 4, 3, 2, 1, 0, 2, 1, 0, -1, -1, -1];
      const n = MEL[i];
      if (n >= 0) {
        const o = a.createOscillator(), g = a.createGain(), lp = a.createBiquadFilter();
        o.type = 'sawtooth';
        o.frequency.value = SCALE[n];
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(2600, t);
        lp.frequency.exponentialRampToValueAtTime(700, t + 0.22);
        g.gain.setValueAtTime(0.001, t);
        g.gain.exponentialRampToValueAtTime(0.13, t + 0.012);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
        o.connect(lp); lp.connect(g); g.connect(out);
        o.start(t); o.stop(t + 0.28);
      }
    },
    level() {
      if (!this.analyser) return 0;
      const n = this.analyser.fftSize;
      const buf = new Uint8Array(n);
      this.analyser.getByteTimeDomainData(buf);
      let sum = 0;
      for (let i = 0; i < n; i++) { const v = (buf[i] - 128) / 128; sum += v * v; }
      return Math.sqrt(sum / n);
    },
    toggle() {
      this.on = !this.on;
      try {
        if (!this.on) {
          if (this.ctx) this.ctx.suspend();
        } else {
          if (this.ctx) this.ctx.resume(); else this.start();
        }
      } catch (e) {}
      return this.on;
    }
  };

  /* ---------------- UI ---------------- */
  const ui = {
    hud: document.getElementById('hud'),
    scoreVal: document.getElementById('scoreVal'),
    bestVal: document.getElementById('bestVal'),
    speedVal: document.getElementById('speedVal'),
    boostBar: document.getElementById('boostBar'),
    boostBtn: document.getElementById('boostBtn'),
    hint: document.getElementById('hint'),
    start: document.getElementById('start'),
    over: document.getElementById('over'),
    overScore: document.getElementById('overScore'),
    overSpeed: document.getElementById('overSpeed'),
    overBest: document.getElementById('overBest'),
    newBest: document.getElementById('newBest'),
    startBtn: document.getElementById('startBtn'),
    againBtn: document.getElementById('againBtn'),
    soundBtn: document.getElementById('soundBtn'),
    loading: document.getElementById('loading'),
    btnLeft: document.getElementById('btnLeft'),
    btnRight: document.getElementById('btnRight'),
    otCount: document.getElementById('otCount'),
    goalBar: document.getElementById('goalBar'),
    goalLbl: document.getElementById('goalLbl'),
    overOt: document.getElementById('overOt'),
    banner: document.getElementById('banner'),
    muteBtn: document.getElementById('muteBtn')
  };

  let bannerTimer = null;
  function banner(t) {
    if (!ui.banner) return;
    ui.banner.textContent = t;
    ui.banner.classList.add('on');
    if (bannerTimer) clearTimeout(bannerTimer);
    bannerTimer = setTimeout(function () { ui.banner.classList.remove('on'); }, 1600);
  }

  let hintTimer = null;
  function hintText(t) {
    ui.hint.textContent = t;
    ui.hint.classList.toggle('on', !!t);
    if (hintTimer) clearTimeout(hintTimer);
    if (t) hintTimer = setTimeout(() => ui.hint.classList.remove('on'), 3400);
  }

  function hudUpdate(now) {
    if (now - lastHud < 90) return;
    lastHud = now;
    ui.scoreVal.textContent = Math.floor(G.score).toLocaleString('en-US');
    ui.bestVal.textContent = 'أفضل ' + Math.floor(Math.max(G.best, G.score)).toLocaleString('en-US');
    ui.speedVal.textContent = Math.round(G.kmh);
    ui.boostBar.style.width = (G.boost * 100).toFixed(1) + '%';
    ui.boostBtn.classList.toggle('empty', G.boost < 0.12);
    if (ui.otCount) ui.otCount.textContent = G.overtakes;
    if (ui.goalBar) ui.goalBar.style.width = clamp(G.distM / G.targetM * 100, 0, 100).toFixed(1) + '%';
    if (ui.goalLbl) ui.goalLbl.textContent = 'الهدف ' + Math.round(G.distM) + ' / ' + G.targetM + ' م';
  }

  /* ---------------- input ---------------- */
  let ptr = null;
  const held = new Set();
  function hold(id) { held.add(id); G.touch = true; }
  function release(id) { held.delete(id); if (!held.size) G.touch = false; }
  function pDown(e) {
    if (G.state !== 'playing') return;
    if (e.target && e.target.closest && (e.target.closest('#boostBtn') || e.target.closest('.steer'))) return;
    audio.resume();
    ptr = { id: e.pointerId, startX: e.clientX, zone: e.clientX < W * 0.34 ? -1 : e.clientX > W * 0.66 ? 1 : 0 };
    hold(e.pointerId);
    G.steerTarget = ptr.zone * 0.9;
  }
  function pMove(e) {
    if (!ptr || e.pointerId !== ptr.id) return;
    const drag = (e.clientX - ptr.startX) / 62;
    G.steerTarget = clamp(ptr.zone * 0.9 + drag, -1, 1);
  }
  function pUp(e) {
    if (ptr && e.pointerId === ptr.id) { ptr = null; G.steerTarget = 0; }
    release(e.pointerId);
  }
  window.addEventListener('pointerdown', pDown, { passive: true });
  window.addEventListener('pointermove', pMove, { passive: true });
  window.addEventListener('pointerup', pUp, { passive: true });
  window.addEventListener('pointercancel', pUp, { passive: true });

  function bindSteer(el, dir) {
    if (!el) return;
    el.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      e.stopPropagation();
      el.classList.add('hit');
      hold(e.pointerId);
      if (G.state === 'playing') G.steerTarget = dir;
      try { el.setPointerCapture(e.pointerId); } catch (err) {}
    });
    var up = function (e) {
      el.classList.remove('hit');
      if (e && e.pointerId !== undefined) release(e.pointerId);
      if ((dir < 0 && G.steerTarget < 0) || (dir > 0 && G.steerTarget > 0)) G.steerTarget = 0;
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('pointerleave', up);
  }
  bindSteer(ui.btnLeft, -1);
  bindSteer(ui.btnRight, 1);

  ui.boostBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (G.state !== 'playing') return;
    G.boosting = true;
    hold(e.pointerId);
    ui.boostBtn.classList.add('hit');
  });
  const boostOff = (e) => {
    G.boosting = false;
    ui.boostBtn.classList.remove('hit');
    if (e && e.pointerId !== undefined) release(e.pointerId);
  };
  ui.boostBtn.addEventListener('pointerup', boostOff);
  ui.boostBtn.addEventListener('pointercancel', boostOff);
  ui.boostBtn.addEventListener('pointerleave', boostOff);

  window.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') { G.steerTarget = -1; G.touch = true; e.preventDefault(); }
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') { G.steerTarget = 1; G.touch = true; e.preventDefault(); }
    if (e.key === ' ' || e.key === 'Shift') { G.boosting = true; e.preventDefault(); }
    if (e.key === 'Enter' && (G.state === 'menu' || G.state === 'over')) startGame();
  });
  window.addEventListener('keyup', (e) => {
    if (['ArrowLeft', 'ArrowRight', 'a', 'A', 'd', 'D'].indexOf(e.key) >= 0) { G.steerTarget = 0; G.touch = held.size > 0; }
    if (e.key === ' ' || e.key === 'Shift') G.boosting = false;
  });

  if (ui.muteBtn) {
    ui.muteBtn.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      e.stopPropagation();
      const on = audio.toggle();
      ui.muteBtn.textContent = on ? '🔈' : '🔇';
      ui.muteBtn.classList.toggle('off', !on);
      if (ui.soundBtn) ui.soundBtn.textContent = on ? 'الصوت: مفتوح' : 'الصوت: مقفول';
      if (on) audio.start();
    });
  }

  ui.startBtn.addEventListener('click', () => { audio.resume(); startGame(); });
  ui.againBtn.addEventListener('click', () => { audio.resume(); startGame(); });
  ui.soundBtn.addEventListener('click', () => {
    const on = audio.toggle();
    ui.soundBtn.textContent = on ? 'الصوت: مفتوح' : 'الصوت: مقفول';
    if (on) audio.start();
  });

  /* ---------------- loop ---------------- */
  let last = 0, acc = 0, started = false;
  function frame(now) {
    requestAnimationFrame(frame);
    if (!last) last = now;
    let dt = (now - last) / 1000;
    last = now;
    if (!isFinite(dt) || dt < 0) dt = 0;
    if (dt > 0.1) dt = 0.1;
    fpsAvg = fpsAvg * 0.93 + (1 / Math.max(dt, 0.0001)) * 0.07;
    acc += dt;
    let guard = 0;
    while (acc >= 1 / 60 && guard++ < 4) { update(1 / 60); acc -= 1 / 60; }
    if (acc > 0.25) acc = 0;

    const sh = G.state === 'crash'
      ? (1 - Math.min(1, G.crashT / 0.8)) * 9
      : (Math.abs(G.playerX) > 1.03 ? 2.4 : 0);
    ctx.save();
    if (sh > 0.3) ctx.translate(rand(-sh, sh), rand(-sh, sh));
    render();
    ctx.restore();
    drawSparks();
    hudUpdate(now);
    audio.update(G.kmh, G.boosting && G.boost > 0.02);
  }

  /* ---------------- boot ---------------- */
  function init() {
    buildTrack();
    buildSprites();
    initStreaks();
    resize();
    populate();
    resetGame();
    ui.bestVal.textContent = 'أفضل ' + Math.floor(G.best).toLocaleString('en-US');
    ui.loading.style.display = 'none';
    requestAnimationFrame(frame);
    window.__ready = true;
  }

  window.__g = {
    get state() { return G.state; },
    get score() { return Math.floor(G.score); },
    get kmh() { return G.kmh; },
    get playerX() { return G.playerX; },
    get boost() { return G.boost; },
    get carCount() { return cars.length; },
    get fps() { return fpsAvg; },
    get topKmh() { return G.topKmh; },
    get overtakes() { return G.overtakes; },
    get distM() { return G.distM; },
    get targetM() { return G.targetM; },
    audioLevel() { return audio.level(); },
    audioReady() { return audio.ready; },
    musicOn() { return !!audio.musicTimer; },
    get touch() { return G.touch; },
    get best() { return G.best; },
    start: startGame,
    crash: crash,
    invincible: false,
    steer(v) { G.steerTarget = v; },
    boostOn(v) { G.boosting = !!v; },
    carInfo() { return cars.map(function (c) { return { off: c.off, dz: c.z - G.position }; }); },
    putCarAhead(off) {
      const c = cars[0]; if (!c) return false;
      c.z = (G.position + 400) % trackLength; c.off = off; c.speed = 0; c.passed = false;
      return true;
    }
  };

  init();
})();
