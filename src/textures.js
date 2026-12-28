// ============================================================
// SUBWAY RUNNER v2 — Procedural Canvas Texture Factory
// Zero external images needed — crisp high-craft textures
// cached per theme for fast WebGL rendering.
// ============================================================

import * as THREE from 'three';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function finalizeTexture(canvas, repeatX = 1, repeatY = 1, isColor = true) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export class TextureBank {
  constructor() {
    this._letterCache = new Map();
    this._themeCache = new Map();
  }

  getThemeTextures(theme) {
    if (this._themeCache.has(theme.id)) return this._themeCache.get(theme.id);
    const bundle = {
      track: this._createTrackBallast(theme),
      ground: this._createGroundStripe(theme),
      barrierStripe: this._createHazardStripe('#dc2626', '#ffffff'),
      highBarrierSign: this._createHighBarrierBanner(),
      trainSide: this._createTrainSide(theme, false),
      trainSideOncoming: this._createTrainSide(theme, true),
      trainFront: this._createTrainFront(theme, false),
      trainFrontOncoming: this._createTrainFront(theme, true),
      ramp: this._createRampTexture(),
      buildings: theme.buildingPalette.map((hex) => this._createBuildingFacade(hex, theme)),
      sky: this._createSkyTexture(theme),
      billboard: this._createBillboard(theme),
    };
    this._themeCache.set(theme.id, bundle);
    return bundle;
  }

  _createTrackBallast(theme) {
    const c = makeCanvas(256, 256);
    const ctx = c.getContext('2d');
    const baseHex = '#' + theme.trackColor.toString(16).padStart(6, '0');
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 256, 256);

    // Subtle gravel noise pebbles for speed perception
    for (let i = 0; i < 1200; i++) {
      const x = Math.random() * 256;
      const y = Math.random() * 256;
      const s = 1 + Math.random() * 2.5;
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.16)';
      ctx.fillRect(x, y, s, s);
    }

    // Subtle concrete ballast bed strips under the 3 lanes
    ctx.fillStyle = 'rgba(0,0,0,0.08)';
    [42, 128, 214].forEach((cx) => {
      ctx.fillRect(cx - 28, 0, 56, 256);
    });
    return finalizeTexture(c, 1, 2);
  }

  _createGroundStripe(theme) {
    const c = makeCanvas(128, 128);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#' + theme.groundColor.toString(16).padStart(6, '0');
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = '#' + theme.groundStripe.toString(16).padStart(6, '0');
    ctx.fillRect(0, 0, 128, 64);
    // Subtle speckle
    for (let i = 0; i < 180; i++) {
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.07)';
      ctx.fillRect(Math.random() * 128, Math.random() * 128, 3, 3);
    }
    return finalizeTexture(c, 1, 2);
  }

  _createHazardStripe(c1, c2) {
    const c = makeCanvas(256, 64);
    const ctx = c.getContext('2d');
    ctx.fillStyle = c2;
    ctx.fillRect(0, 0, 256, 64);
    ctx.fillStyle = c1;
    for (let x = -64; x < 320; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 64);
      ctx.lineTo(x + 24, 64);
      ctx.lineTo(x + 56, 0);
      ctx.lineTo(x + 32, 0);
      ctx.closePath();
      ctx.fill();
    }
    return finalizeTexture(c, 1, 1);
  }

  _createHighBarrierBanner() {
    const c = makeCanvas(512, 160);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#b91c1c';
    ctx.fillRect(0, 0, 512, 160);
    // Top & bottom hazard bars
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, 0, 512, 24);
    ctx.fillRect(0, 136, 512, 24);
    ctx.fillStyle = '#111827';
    for (let x = -30; x < 540; x += 40) {
      ctx.fillRect(x, 0, 20, 24);
      ctx.fillRect(x + 12, 136, 20, 24);
    }
    // Clear white chevron arrows pointing DOWN (roll!)
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 48px "Arial Black", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('▼  ROLL  ▼', 256, 80);
    return finalizeTexture(c, 1, 1);
  }

  _createRampTexture() {
    const c = makeCanvas(128, 256);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(0, 0, 128, 256);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, 12, 256);
    ctx.fillRect(116, 0, 12, 256);
    // Glowing upward chevron arrows inviting player onto train roof
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    for (let y = 40; y < 250; y += 54) {
      ctx.beginPath();
      ctx.moveTo(28, y + 22);
      ctx.lineTo(64, y);
      ctx.lineTo(100, y + 22);
      ctx.stroke();
    }
    return finalizeTexture(c, 1, 1);
  }

  _createTrainSide(theme, oncoming) {
    const c = makeCanvas(512, 192);
    const ctx = c.getContext('2d');
    const primary = oncoming ? theme.oncomingColor : theme.trainPrimary;
    const stripe = oncoming ? theme.oncomingStripe : theme.trainStripe;

    // Metallic brushed body
    const grad = ctx.createLinearGradient(0, 0, 0, 192);
    grad.addColorStop(0, primary);
    grad.addColorStop(0.55, primary);
    grad.addColorStop(1, '#1f2937');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 192);

    // Subtle corrugated horizontal ribs
    ctx.fillStyle = 'rgba(0,0,0,0.08)';
    for (let y = 118; y < 168; y += 7) ctx.fillRect(0, y, 512, 2);

    // Bold racing stripe
    ctx.fillStyle = stripe;
    ctx.fillRect(0, 114, 512, 18);
    ctx.fillRect(0, 16, 512, 10);

    // Recessed doors & windows
    const bays = [24, 152, 280, 408];
    bays.forEach((bx, idx) => {
      // Doors on bay 1 and 3
      if (idx === 1 || idx === 3) {
        ctx.fillStyle = 'rgba(0,0,0,0.28)';
        ctx.fillRect(bx, 34, 72, 146);
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(bx + 34, 34, 4, 146);
        ctx.fillStyle = theme.trainWindows;
        ctx.fillRect(bx + 8, 46, 22, 48);
        ctx.fillRect(bx + 42, 46, 22, 48);
      } else {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(bx - 4, 40, 88, 56);
        const wGrad = ctx.createLinearGradient(0, 44, 0, 92);
        wGrad.addColorStop(0, '#ffffff');
        wGrad.addColorStop(0.28, theme.trainWindows);
        wGrad.addColorStop(1, '#0284c7');
        ctx.fillStyle = wGrad;
        ctx.fillRect(bx, 44, 80, 48);
        // Gloss diagonal reflection
        ctx.fillStyle = 'rgba(255,255,255,0.28)';
        ctx.beginPath();
        ctx.moveTo(bx + 12, 44);
        ctx.lineTo(bx + 30, 44);
        ctx.lineTo(bx + 10, 92);
        ctx.lineTo(bx, 92);
        ctx.closePath();
        ctx.fill();
      }
    });

    // Stylized street-art accent tag on side
    ctx.save();
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = oncoming ? '#fef08a' : '#ffffff';
    ctx.font = '900 18px "Arial Black", sans-serif';
    ctx.fillText(oncoming ? 'EXPRESS ▸▸' : theme.trainLabel, 24, 152);
    ctx.restore();

    return finalizeTexture(c, 1, 1);
  }

  _createTrainFront(theme, oncoming) {
    const c = makeCanvas(256, 256);
    const ctx = c.getContext('2d');
    const primary = oncoming ? theme.oncomingColor : theme.trainPrimary;
    const stripe = oncoming ? theme.oncomingStripe : theme.trainStripe;

    ctx.fillStyle = primary;
    ctx.fillRect(0, 0, 256, 256);

    // Top destination sign
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(36, 18, 184, 30);
    ctx.fillStyle = oncoming ? '#facc15' : '#4ade80';
    ctx.font = 'bold 18px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(oncoming ? 'EXPRESS!' : theme.trainLabel, 128, 39);

    // Wide windshield
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(24, 60, 208, 86);
    const wg = ctx.createLinearGradient(0, 64, 0, 140);
    wg.addColorStop(0, '#93c5fd');
    wg.addColorStop(0.5, '#1e3a5f');
    wg.addColorStop(1, '#0f172a');
    ctx.fillStyle = wg;
    ctx.fillRect(30, 66, 196, 74);

    // Stripe
    ctx.fillStyle = stripe;
    ctx.fillRect(0, 162, 256, 24);

    // Headlight sockets
    ctx.fillStyle = oncoming ? '#fffde7' : '#fef08a';
    ctx.beginPath(); ctx.arc(54, 212, 18, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(202, 212, 18, 0, Math.PI * 2); ctx.fill();

    // Bumper
    ctx.fillStyle = '#111827';
    ctx.fillRect(0, 236, 256, 20);

    return finalizeTexture(c, 1, 1);
  }

  _createBuildingFacade(baseHex, theme) {
    const c = makeCanvas(256, 512);
    const ctx = c.getContext('2d');
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 256, 512);

    // Subtle vertical pilasters
    ctx.fillStyle = 'rgba(0,0,0,0.08)';
    ctx.fillRect(0, 0, 12, 512);
    ctx.fillRect(244, 0, 12, 512);

    // Floor ledges
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    for (let y = 0; y < 512; y += 64) {
      ctx.fillRect(0, y, 256, 6);
    }

    // Crisp window grid
    const cols = 4;
    const rows = 7;
    for (let r = 0; r < rows; r++) {
      for (let col = 0; col < cols; col++) {
        const wx = 24 + col * 54;
        const wy = 24 + r * 64;
        const lit = Math.random() < (theme.isNight ? 0.58 : 0.72);
        ctx.fillStyle = 'rgba(0,0,0,0.28)';
        ctx.fillRect(wx - 2, wy - 2, 42, 40);
        ctx.fillStyle = lit ? theme.windowLit : theme.windowDark;
        ctx.fillRect(wx, wy, 38, 36);
        if (lit) {
          ctx.fillStyle = 'rgba(255,255,255,0.32)';
          ctx.fillRect(wx, wy, 14, 36);
        }
      }
    }

    // Ground storefront awning
    ctx.fillStyle = theme.isNight ? '#ec4899' : '#1e293b';
    ctx.fillRect(0, 468, 256, 16);
    return finalizeTexture(c, 1, 1);
  }

  _createSkyTexture(theme) {
    const c = makeCanvas(512, 256);
    const ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, theme.skyTop);
    g.addColorStop(0.55, theme.skyMid);
    g.addColorStop(1, theme.skyBot);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 256);

    // Stars for Tokyo night
    if (theme.isNight) {
      for (let i = 0; i < 160; i++) {
        const a = 0.25 + Math.random() * 0.75;
        ctx.fillStyle = `rgba(255,255,255,${a})`;
        const r = Math.random() > 0.88 ? 2 : 1;
        ctx.fillRect(Math.random() * 512, Math.random() * 145, r, r);
      }
    } else {
      // Soft stylized clouds
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      for (let i = 0; i < 9; i++) {
        const cx = Math.random() * 512;
        const cy = 50 + Math.random() * 85;
        const rw = 36 + Math.random() * 44;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rw, 10 + Math.random() * 8, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Glowing sun / moon disk
    const sx = 512 * theme.sunPos.x;
    const sy = 256 * (1 - theme.sunPos.y);
    const glow = ctx.createRadialGradient(sx, sy, 4, sx, sy, 58);
    glow.addColorStop(0, theme.sunColor);
    glow.addColorStop(0.28, theme.sunColor + 'cc');
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sx - 64, sy - 64, 128, 128);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _createBillboard(theme) {
    const c = makeCanvas(512, 112);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 512, 112);
    const grad = ctx.createLinearGradient(0, 0, 512, 0);
    grad.addColorStop(0, theme.isNight ? '#ec4899' : '#f59e0b');
    grad.addColorStop(1, theme.isNight ? '#38bdf8' : '#ef4444');
    ctx.strokeStyle = grad;
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, 504, 104);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 42px "Arial Black", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(theme.name, 256, 56);
    return finalizeTexture(c, 1, 1);
  }

  getLetterTexture(letter) {
    if (this._letterCache.has(letter)) return this._letterCache.get(letter);
    const c = makeCanvas(128, 128);
    const ctx = c.getContext('2d');
    const bg = ctx.createRadialGradient(48, 38, 8, 64, 64, 72);
    bg.addColorStop(0, '#fff7ae');
    bg.addColorStop(0.55, '#fbbf24');
    bg.addColorStop(1, '#b45309');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, 112, 112);
    ctx.fillStyle = '#1e1b4b';
    ctx.font = '900 84px "Arial Black", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(letter.toUpperCase(), 64, 69);
    const tex = finalizeTexture(c, 1, 1);
    this._letterCache.set(letter, tex);
    return tex;
  }
}
