// ============================================================
// SUBWAY RUNNER v2 — Core Game Engine & UI Controller
// ============================================================

import * as THREE from 'three';
import {
  LANES,
  LANE_WIDTH,
  TRAIN_HEIGHT,
  PLAYER_HALF_W,
  PHYSICS,
  SPEED_TIERS,
  CHARACTERS,
  BOARDS,
  BOARD_PACK_COST,
  POWERUP_TYPES,
  UPGRADE_MAX_LEVEL,
  UPGRADE_STEP_SEC,
  UPGRADE_COSTS,
  THEMES,
  MISSION_POOL,
  DAILY_WORDS,
} from './data.js';
import { loadSave, saveSave } from './storage.js';
import { SoundSystem } from './audio.js';
import { TextureBank } from './textures.js';
import { ParticleSystem } from './particles.js';
import { buildCharacterRig, buildInspectorDuo } from './entities.js';
import { TrackManager } from './trackManager.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * Math.min(1, t);
const randInt = (a, b) => Math.floor(Math.random() * (b - a + 1)) + a;

class MissionTracker {
  constructor(save, onComplete) {
    this.multiplierLevel = save.multiplierLevel || 1;
    this.currentSet = Array.isArray(save.missionSet) && save.missionSet.length === 3
      ? save.missionSet
      : this._generateSet();
    this.progress = Array.isArray(save.missionProgress) && save.missionProgress.length === 3
      ? [...save.missionProgress]
      : [0, 0, 0];
    this.runStats = { coins: 0, distance: 0, powerups: 0, rolls: 0, jumps: 0, nearmiss: 0, board: 0, survive: 0 };
    this.onComplete = onComplete;
  }

  _generateSet() {
    const pool = [...MISSION_POOL];
    const set = [];
    for (let i = 0; i < 3; i++) {
      const idx = randInt(0, pool.length - 1);
      set.push({ ...pool[idx] });
      pool.splice(idx, 1);
    }
    return set;
  }

  track(type, amount = 1) {
    if (this.runStats[type] === undefined) return;
    this.runStats[type] += amount;
    let changed = false;
    this.currentSet.forEach((m, i) => {
      if (m.type !== type || this.progress[i] >= m.target) return;
      const nextVal = Math.min(m.target, Math.floor(this.runStats[type]));
      if (nextVal !== this.progress[i]) {
        this.progress[i] = nextVal;
        changed = true;
      }
    });
    if (changed && this.progress.every((p, i) => p >= this.currentSet[i].target)) {
      this.multiplierLevel = Math.min(30, this.multiplierLevel + 1);
      this.currentSet = this._generateSet();
      this.progress = [0, 0, 0];
      this.onComplete?.(this.multiplierLevel);
    }
    return changed;
  }

  getActive() {
    const idx = this.currentSet.findIndex((m, i) => this.progress[i] < m.target);
    const i = idx === -1 ? 0 : idx;
    return { m: this.currentSet[i], p: this.progress[i], i };
  }

  getSaveData() {
    return {
      multiplierLevel: this.multiplierLevel,
      missionSet: this.currentSet,
      missionProgress: this.progress,
    };
  }
}

class WordHunt {
  constructor(save) {
    const today = new Date().toDateString();
    const dayIdx = Math.floor(Date.now() / 86400000);
    this.word = DAILY_WORDS[dayIdx % DAILY_WORDS.length];
    this.date = today;
    this.collected = save.wordHuntDate === today ? new Set(save.wordHuntIndices || []) : new Set();
    this.complete = this.collected.size >= this.word.length;
  }

  getNeededIndices() {
    const out = [];
    for (let i = 0; i < this.word.length; i++) {
      if (!this.collected.has(i)) out.push(i);
    }
    return out;
  }

  collect(index) {
    if (this.complete || this.collected.has(index)) return null;
    this.collected.add(index);
    if (this.collected.size >= this.word.length) {
      this.complete = true;
      return 'complete';
    }
    return 'found';
  }

  getSaveData() {
    return {
      wordHuntDate: this.date,
      wordHuntIndices: [...this.collected],
    };
  }
}

export class Game {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.save = loadSave();
    this.sound = new SoundSystem(this.save.muted);
    this.texBank = new TextureBank();

    this.state = 'menu'; // 'menu' | 'playing' | 'paused' | 'dead'
    this.clock = new THREE.Clock();
    this.elapsed = 0;
    this.menuTime = 0;

    // Run stats
    this.score = 0;
    this.distance = 0;
    this.coinsThisRun = 0;
    this.nearMissCount = 0;
    this.gameSpeed = SPEED_TIERS[0].speed;
    this.speedTierIdx = 0;
    this.lastMilestone = 0;
    this.deathTimer = 0;

    // Player physics state
    this.lane = 1;
    this.prevLaneX = LANES[1];
    this.playerX = LANES[1];
    this.playerY = 0;
    this.groundY = 0;
    this.vy = 0;
    this.isGrounded = true;
    this.coyoteTimer = 0;
    this.usedDoubleJump = false;
    this.isRolling = false;
    this.rollTimer = 0;
    this.leanAngle = 0;
    this.animCycle = 0;
    this.stumbleTimer = 0;
    this.invincibleTimer = 0;
    this.boardActive = false;
    this.boardTimer = 0;
    this.activePowerups = new Map(); // id -> { typeData, remaining, max }
    this.inputBuffer = null; // { action, timer }
    this.shakeTimer = 0;
    this.shakePower = 0;

    // UI banner timers
    this.bannerTimer = 0;

    this._initThree();
    this._initLighting();
    this._initWorld();
    this._bindUI();
    this._syncSettingsUI();
    this._renderMenu();

    this._loop = this._loop.bind(this);
    requestAnimationFrame(this._loop);
  }

  // ── THREE.JS SCENE ──────────────────────────────────────────
  _initThree() {
    this.scene = new THREE.Scene();
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio || 1, 2));
    this.renderer.setSize(globalThis.innerWidth, globalThis.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    this.camera = new THREE.PerspectiveCamera(62, globalThis.innerWidth / globalThis.innerHeight, 0.2, 420);
    this.camera.position.set(0, 6.2, 11.8);

    // Sky dome (replaced texture on theme switch)
    const skyGeo = new THREE.SphereGeometry(220, 20, 14);
    const skyMat = new THREE.MeshBasicMaterial({ side: THREE.BackSide, depthWrite: false, fog: false });
    this.skyDome = new THREE.Mesh(skyGeo, skyMat);
    this.scene.add(this.skyDome);

    globalThis.addEventListener('resize', () => {
      this.camera.aspect = globalThis.innerWidth / globalThis.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(globalThis.innerWidth, globalThis.innerHeight);
    });
  }

  _initLighting() {
    this.ambientLight = new THREE.AmbientLight(0xffffff, 1);
    this.scene.add(this.ambientLight);

    this.hemiLight = new THREE.HemisphereLight(0x93d5ff, 0x6b8f4c, 0.65);
    this.scene.add(this.hemiLight);

    this.dirLight = new THREE.DirectionalLight(0xfff5db, 1.6);
    this.dirLight.position.set(14, 24, 12);
    this.dirLight.castShadow = true;
    this.dirLight.shadow.mapSize.set(1024, 1024);
    this.dirLight.shadow.camera.near = 2;
    this.dirLight.shadow.camera.far = 110;
    const s = 26;
    this.dirLight.shadow.camera.left = -s;
    this.dirLight.shadow.camera.right = s;
    this.dirLight.shadow.camera.top = s;
    this.dirLight.shadow.camera.bottom = -s;
    this.dirLight.shadow.bias = -0.0008;
    this.scene.add(this.dirLight);

    this.fillLight = new THREE.DirectionalLight(0xffd08a, 0.45);
    this.fillLight.position.set(-12, 8, -10);
    this.scene.add(this.fillLight);
  }

  _getCurrentTheme() {
    return THEMES.find((t) => t.id === this.save.selectedTheme) || THEMES[0];
  }

  _getCurrentChar() {
    return CHARACTERS.find((c) => c.id === this.save.selectedChar) || CHARACTERS[0];
  }

  _getCurrentBoard() {
    return BOARDS.find((b) => b.id === this.save.selectedBoard) || BOARDS[0];
  }

  _applyThemeLighting(theme) {
    const tex = this.texBank.getThemeTextures(theme);
    this.scene.background = new THREE.Color(theme.fogColor);
    this.scene.fog = new THREE.Fog(theme.fogColor, theme.fogNear, theme.fogFar);
    this.skyDome.material.map = tex.sky;
    this.skyDome.material.needsUpdate = true;

    this.ambientLight.color.setHex(theme.ambientColor);
    this.ambientLight.intensity = theme.ambientIntensity;
    this.hemiLight.color.setHex(theme.hemiSky);
    this.hemiLight.groundColor.setHex(theme.hemiGround);
    this.hemiLight.intensity = theme.hemiIntensity;
    this.dirLight.color.setHex(theme.dirColor);
    this.dirLight.intensity = theme.dirIntensity;
    this.fillLight.color.setHex(theme.fillColor);
    this.fillLight.intensity = theme.fillIntensity;
  }

  _initWorld() {
    const theme = this._getCurrentTheme();
    this._applyThemeLighting(theme);

    this.trackManager?.dispose();
    this.trackManager = new TrackManager(this.scene, theme, this.texBank);
    this.trackManager.spawnInitialVista();

    this._rebuildPlayerRig();

    if (!this.inspectorDuo) {
      this.inspectorDuo = buildInspectorDuo();
      this.scene.add(this.inspectorDuo.group);
    }
    this.inspectorZ = 5.4;
    this.inspectorDuo.group.position.set(0, 0, this.inspectorZ);

    if (!this.particles) {
      this.particles = new ParticleSystem(this.scene, 110);
    }

    if (!this.playerShadow) {
      this.playerShadow = new THREE.Mesh(
        new THREE.CircleGeometry(0.62, 16),
        new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.38 })
      );
      this.playerShadow.rotation.x = -Math.PI / 2;
      this.scene.add(this.playerShadow);
    }
  }

  _rebuildPlayerRig() {
    if (this.playerRig) {
      this.scene.remove(this.playerRig.root);
    }
    this.playerRig = buildCharacterRig(this._getCurrentChar(), this._getCurrentBoard());
    this.playerRig.root.position.set(this.playerX, this.playerY, 0);
    this.scene.add(this.playerRig.root);
  }

  // ── UI BINDING ──────────────────────────────────────────────
  _bindUI() {
    const on = (id, fn) => document.getElementById(id)?.addEventListener('click', fn);

    on('play-btn', () => this.startGame());
    on('retry-btn', () => this.startGame());
    on('menu-btn-go', () => this.showMenu());
    on('menu-btn-pause', () => this.showMenu());
    on('pause-btn', () => this.pauseGame());
    on('resume-btn', () => this.resumeGame());
    on('board-btn', () => this.activateBoard());
    on('mute-btn', () => this.toggleMute());
    on('mute-btn-menu', () => this.toggleMute());
    on('motion-btn', () => this.toggleReduceMotion());
    on('motion-btn-menu', () => this.toggleReduceMotion());

    // Shop / Drawer toggle on menu
    on('drawer-open-btn', () => this._openDrawer('characters'));
    on('drawer-close-btn', () => this._closeDrawer());

    // Drawer tabs
    document.querySelectorAll('.drawer-tab').forEach((btn) => {
      btn.addEventListener('click', () => this._switchDrawerTab(btn.dataset.tab));
    });

    // Mission pill expand/collapse in HUD
    const pill = document.getElementById('mission-pill');
    const exp = document.getElementById('hud-missions');
    pill?.addEventListener('click', () => {
      const open = exp.classList.toggle('open');
      pill.setAttribute('aria-expanded', String(open));
    });
    exp?.addEventListener('click', () => {
      exp.classList.remove('open');
      pill.setAttribute('aria-expanded', 'false');
    });

    // Touch controls buttons for mobile convenience
    on('touch-left', () => this.queueAction('left'));
    on('touch-right', () => this.queueAction('right'));
    on('touch-jump', () => this.queueAction('jump'));
    on('touch-roll', () => this.queueAction('roll'));

    // Keyboard controls with preventDefault on game keys
    this.heldKeys = new Set();
    globalThis.addEventListener('keydown', (e) => {
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      if (this.heldKeys.has(e.code)) return;
      this.heldKeys.add(e.code);

      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (this.state === 'playing') this.pauseGame();
        else if (this.state === 'paused') this.resumeGame();
        return;
      }
      if (e.code === 'KeyM') {
        this.toggleMute();
        return;
      }
      if (this.state === 'menu' && (e.code === 'Enter' || e.code === 'Space')) {
        if (!document.getElementById('drawer').classList.contains('open')) {
          this.startGame();
        }
        return;
      }
      if (this.state === 'dead' && (e.code === 'Enter' || e.code === 'Space')) {
        if (document.getElementById('gameover-screen').classList.contains('active')) {
          this.startGame();
        }
        return;
      }
      if (this.state !== 'playing') return;

      if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.queueAction('left');
      else if (e.code === 'ArrowRight' || e.code === 'KeyD') this.queueAction('right');
      else if (e.code === 'ArrowUp' || e.code === 'KeyW') this.queueAction('jump');
      else if (e.code === 'ArrowDown' || e.code === 'KeyS' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        this.queueAction('roll');
      } else if (e.code === 'Space' || e.code === 'KeyE') {
        this.activateBoard();
      }
    });
    globalThis.addEventListener('keyup', (e) => this.heldKeys.delete(e.code));

    // Swipe gestures
    let startX = 0;
    let startY = 0;
    let startTime = 0;
    let lastTapTime = 0;
    this.canvas.addEventListener('touchstart', (e) => {
      if (e.touches.length !== 1) return;
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      startTime = performance.now();
    }, { passive: true });
    this.canvas.addEventListener('touchend', (e) => {
      if (this.state !== 'playing') return;
      const t = e.changedTouches[0];
      const dx = t.clientX - startX;
      const dy = t.clientY - startY;
      const dt = performance.now() - startTime;
      if (Math.hypot(dx, dy) < 26) {
        // Double tap activates Hoverboard!
        if (performance.now() - lastTapTime < 280) {
          this.activateBoard();
          lastTapTime = 0;
        } else {
          lastTapTime = performance.now();
        }
        return;
      }
      if (dt > 500) return;
      if (Math.abs(dx) > Math.abs(dy)) {
        this.queueAction(dx > 0 ? 'right' : 'left');
      } else {
        this.queueAction(dy < 0 ? 'jump' : 'roll');
      }
    }, { passive: true });

    // Auto-pause when tab loses focus
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.state === 'playing') this.pauseGame();
    });
  }

  _openDrawer(tab = 'characters') {
    const drawer = document.getElementById('drawer');
    drawer.classList.add('open');
    drawer.setAttribute('aria-hidden', 'false');
    this._switchDrawerTab(tab);
  }

  _closeDrawer() {
    const drawer = document.getElementById('drawer');
    drawer.classList.remove('open');
    drawer.setAttribute('aria-hidden', 'true');
  }

  _switchDrawerTab(tab) {
    document.querySelectorAll('.drawer-tab').forEach((b) => {
      const active = b.dataset.tab === tab;
      b.classList.toggle('active', active);
      b.setAttribute('aria-selected', String(active));
    });
    document.querySelectorAll('.drawer-panel').forEach((p) => {
      p.classList.toggle('active', p.id === `panel-${tab}`);
    });
    this._renderDrawerPanels();
  }

  toggleMute() {
    this.save.muted = !this.save.muted;
    this.sound.setMuted(this.save.muted);
    saveSave(this.save);
    this._syncSettingsUI();
  }

  toggleReduceMotion() {
    this.save.reduceMotion = !this.save.reduceMotion;
    saveSave(this.save);
    this._syncSettingsUI();
  }

  _syncSettingsUI() {
    const mLabel = this.save.muted ? '🔇' : '🔊';
    ['mute-btn', 'mute-btn-menu'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) {
        el.textContent = mLabel;
        el.setAttribute('aria-label', this.save.muted ? 'Unmute audio' : 'Mute audio');
      }
    });
    const motionText = this.save.reduceMotion ? 'Motion: Calm' : 'Motion: Full';
    ['motion-btn', 'motion-btn-menu'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.textContent = motionText;
    });
  }

  // ── MENU & SHOP RENDERING ───────────────────────────────────
  _hex(c) {
    return '#' + c.toString(16).padStart(6, '0');
  }

  _renderMenu() {
    document.getElementById('menu-best').textContent = Math.floor(this.save.highScore).toLocaleString();
    document.getElementById('menu-coins').textContent = this.save.totalCoins.toLocaleString();
    document.getElementById('menu-mult').textContent = `×${this.save.multiplierLevel}`;
    document.getElementById('menu-boards').textContent = this.save.hoverboards;

    // Quick world pills right on main menu for instant theme preview!
    const worldRow = document.getElementById('menu-worlds');
    worldRow.innerHTML = '';
    THEMES.forEach((th) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'world-chip' + (this.save.selectedTheme === th.id ? ' active' : '');
      btn.innerHTML = `<span class="wc-dot" style="background:${th.swatch}"></span><span>${th.name.split(' ')[0]}</span>`;
      btn.addEventListener('click', () => {
        this.save.selectedTheme = th.id;
        saveSave(this.save);
        this._initWorld();
        this._renderMenu();
      });
      worldRow.appendChild(btn);
    });

    this._renderDrawerPanels();
  }

  _renderDrawerPanels() {
    document.getElementById('drawer-coins').textContent = this.save.totalCoins.toLocaleString();

    // Characters panel
    const charGrid = document.getElementById('char-grid');
    charGrid.innerHTML = '';
    CHARACTERS.forEach((ch) => {
      const unlocked = this.save.unlockedChars.includes(ch.id);
      const selected = this.save.selectedChar === ch.id;
      const canAfford = this.save.totalCoins >= ch.cost;
      const card = document.createElement('div');
      card.className = 'shop-card' + (selected ? ' selected' : '');
      card.innerHTML = `
        <div class="avatar-disc" style="background:linear-gradient(135deg,${this._hex(ch.color)},${this._hex(ch.secondary)}); border-color:${this._hex(ch.accent)}">${ch.badge}</div>
        <div class="sc-title">${ch.name}</div>
        <div class="sc-sub">${ch.perkLabel}</div>
        <div class="sc-desc">${ch.perkDesc}</div>
        <button type="button" class="sc-btn ${selected ? 'is-selected' : unlocked ? 'is-ready' : canAfford ? 'is-buy' : 'is-locked'}">
          ${selected ? 'SELECTED' : unlocked ? 'EQUIP' : `${ch.cost} COINS`}
        </button>`;
      card.querySelector('button').addEventListener('click', () => {
        if (selected) return;
        if (unlocked) {
          this.save.selectedChar = ch.id;
          saveSave(this.save);
          this._rebuildPlayerRig();
          this._renderMenu();
        } else if (canAfford) {
          this.save.totalCoins -= ch.cost;
          this.save.unlockedChars.push(ch.id);
          this.save.selectedChar = ch.id;
          saveSave(this.save);
          this.sound.playPowerup();
          this._toast(`Unlocked ${ch.name}!`, '#facc15');
          this._rebuildPlayerRig();
          this._renderMenu();
        } else {
          this._toast(`Need ${ch.cost - this.save.totalCoins} more coins`, '#f87171');
        }
      });
      charGrid.appendChild(card);
    });

    // Hoverboards panel
    const boardGrid = document.getElementById('board-grid');
    boardGrid.innerHTML = `
      <div class="pack-banner">
        <div>
          <div class="pb-title">Hoverboard Pack (×3)</div>
          <div class="pb-sub">You own <strong>${this.save.hoverboards}</strong> boards · Press SPACE or double-tap to ride</div>
        </div>
        <button type="button" id="buy-board-pack" class="sc-btn is-buy">${BOARD_PACK_COST} COINS</button>
      </div>`;
    boardGrid.querySelector('#buy-board-pack').addEventListener('click', () => {
      if (this.save.totalCoins < BOARD_PACK_COST) {
        this._toast(`Need ${BOARD_PACK_COST - this.save.totalCoins} more coins`, '#f87171');
        return;
      }
      this.save.totalCoins -= BOARD_PACK_COST;
      this.save.hoverboards += 3;
      saveSave(this.save);
      this.sound.playCoin(true);
      this._toast('+3 Hoverboards!', '#22d3ee');
      this._renderMenu();
    });

    const boardList = document.createElement('div');
    boardList.className = 'card-grid';
    BOARDS.forEach((b) => {
      const unlocked = this.save.unlockedBoards.includes(b.id);
      const selected = this.save.selectedBoard === b.id;
      const canAfford = this.save.totalCoins >= b.cost;
      const card = document.createElement('div');
      card.className = 'shop-card' + (selected ? ' selected' : '');
      card.innerHTML = `
        <div class="board-swatch" style="background:linear-gradient(135deg,${this._hex(b.color)},${this._hex(b.trim)}); box-shadow:0 0 18px ${this._hex(b.glow)}66"></div>
        <div class="sc-title">${b.name}</div>
        <div class="sc-desc">${b.perk}</div>
        <button type="button" class="sc-btn ${selected ? 'is-selected' : unlocked ? 'is-ready' : canAfford ? 'is-buy' : 'is-locked'}">
          ${selected ? 'ACTIVE' : unlocked ? 'EQUIP' : `${b.cost} COINS`}
        </button>`;
      card.querySelector('button').addEventListener('click', () => {
        if (selected) return;
        if (unlocked) {
          this.save.selectedBoard = b.id;
          saveSave(this.save);
          this._rebuildPlayerRig();
          this._renderMenu();
        } else if (canAfford) {
          this.save.totalCoins -= b.cost;
          this.save.unlockedBoards.push(b.id);
          this.save.selectedBoard = b.id;
          saveSave(this.save);
          this.sound.playPowerup();
          this._toast(`Unlocked ${b.name} Board!`, '#22d3ee');
          this._rebuildPlayerRig();
          this._renderMenu();
        } else {
          this._toast(`Need ${b.cost - this.save.totalCoins} more coins`, '#f87171');
        }
      });
      boardList.appendChild(card);
    });
    boardGrid.appendChild(boardList);

    // Upgrades panel
    const upgGrid = document.getElementById('upgrade-grid');
    upgGrid.innerHTML = '';
    POWERUP_TYPES.forEach((pu) => {
      const lvl = clamp(this.save.upgrades[pu.id] || 1, 1, UPGRADE_MAX_LEVEL);
      const isMax = lvl >= UPGRADE_MAX_LEVEL;
      const cost = isMax ? 0 : UPGRADE_COSTS[lvl];
      const dur = (pu.baseDuration + (lvl - 1) * UPGRADE_STEP_SEC).toFixed(1);
      const pips = Array.from({ length: UPGRADE_MAX_LEVEL }, (_, i) =>
        `<span class="lvl-pip ${i < lvl ? 'filled' : ''}" style="${i < lvl ? `background:${pu.ringColor}` : ''}"></span>`
      ).join('');
      const row = document.createElement('div');
      row.className = 'upgrade-row';
      row.innerHTML = `
        <div class="ur-icon" style="border-color:${pu.ringColor}">${pu.icon}</div>
        <div class="ur-meta">
          <div class="ur-title">${pu.label} <span class="ur-dur">${dur}s</span></div>
          <div class="lvl-pips">${pips}</div>
        </div>
        <button type="button" class="sc-btn ${isMax ? 'is-selected' : this.save.totalCoins >= cost ? 'is-buy' : 'is-locked'}">
          ${isMax ? 'MAX' : `${cost} C`}
        </button>`;
      if (!isMax) {
        row.querySelector('button').addEventListener('click', () => {
          if (this.save.totalCoins < cost) {
            this._toast(`Need ${cost - this.save.totalCoins} more coins`, '#f87171');
            return;
          }
          this.save.totalCoins -= cost;
          this.save.upgrades[pu.id] = lvl + 1;
          saveSave(this.save);
          this.sound.playPowerup();
          this._toast(`${pu.short} → Lv.${lvl + 1}`, pu.ringColor);
          this._renderMenu();
        });
      }
      upgGrid.appendChild(row);
    });

    // Worlds panel
    const worldGrid = document.getElementById('world-grid');
    worldGrid.innerHTML = '';
    THEMES.forEach((th) => {
      const sel = this.save.selectedTheme === th.id;
      const card = document.createElement('div');
      card.className = 'shop-card' + (sel ? ' selected' : '');
      card.innerHTML = `
        <div class="world-swatch" style="background:${th.swatch}"></div>
        <div class="sc-title">${th.name}</div>
        <div class="sc-desc">${th.subtitle}</div>
        <button type="button" class="sc-btn ${sel ? 'is-selected' : 'is-ready'}">${sel ? 'ACTIVE' : 'SELECT'}</button>`;
      card.addEventListener('click', () => {
        this.save.selectedTheme = th.id;
        saveSave(this.save);
        this._initWorld();
        this._renderMenu();
      });
      worldGrid.appendChild(card);
    });

    // Missions panel
    const msBox = document.getElementById('drawer-missions');
    const ms = this.save.missionSet || [];
    const mp = this.save.missionProgress || [0, 0, 0];
    msBox.innerHTML = `<div class="missions-head">Current Score Multiplier: <strong>×${this.save.multiplierLevel}</strong></div>`;
    if (!ms.length) {
      msBox.innerHTML += '<p class="missions-empty">Start your first run to receive 3 active missions. Completing a set permanently boosts your score multiplier!</p>';
    } else {
      ms.forEach((m, i) => {
        const p = Math.min(mp[i] || 0, m.target);
        const pct = Math.min(100, (p / m.target) * 100);
        const done = p >= m.target;
        msBox.innerHTML += `
          <div class="mission-card ${done ? 'done' : ''}">
            <div class="mc-row"><span>${done ? '✓ ' : ''}${m.text.replace('{n}', m.target)}</span><span>${p}/${m.target}</span></div>
            <div class="mc-bar"><div style="width:${pct}%"></div></div>
          </div>`;
      });
    }
  }

  // ── RUN LIFECYCLE ───────────────────────────────────────────
  showMenu() {
    this.state = 'menu';
    this.sound.stopRunLoop();
    document.getElementById('menu-screen').classList.add('active');
    document.getElementById('hud').classList.remove('active');
    document.getElementById('gameover-screen').classList.remove('active');
    document.getElementById('pause-screen').classList.remove('active');
    this._closeDrawer();

    this.lane = 1;
    this.playerX = LANES[1];
    this.playerY = 0;
    this.isRolling = false;
    this.boardActive = false;
    this.activePowerups.clear();
    this._initWorld();
    this._renderMenu();
  }

  startGame() {
    this.sound.unlock();
    this._closeDrawer();

    this.state = 'playing';
    document.getElementById('menu-screen').classList.remove('active');
    document.getElementById('gameover-screen').classList.remove('active');
    document.getElementById('pause-screen').classList.remove('active');
    document.getElementById('hud').classList.add('active');
    document.getElementById('hud-missions').classList.remove('open');

    this.score = 0;
    this.distance = 0;
    this.coinsThisRun = 0;
    this.nearMissCount = 0;
    this.elapsed = 0;
    this.gameSpeed = SPEED_TIERS[0].speed;
    this.speedTierIdx = 0;
    this.lastMilestone = 0;

    this.lane = 1;
    this.prevLaneX = LANES[1];
    this.playerX = LANES[1];
    this.playerY = 0;
    this.groundY = 0;
    this.vy = 0;
    this.isGrounded = true;
    this.coyoteTimer = 0;
    this.usedDoubleJump = false;
    this.isRolling = false;
    this.rollTimer = 0;
    this.leanAngle = 0;
    this.stumbleTimer = 0;
    this.invincibleTimer = 0;
    this.boardActive = false;
    this.boardTimer = 0;
    this.activePowerups.clear();
    this.inputBuffer = null;

    this._initWorld();

    // Spike character perk: start every run with a free temporary shield!
    if (this._getCurrentChar().id === 'spike') {
      this.invincibleTimer = 4.0;
      this._toast('Spike Shield Ready!', '#f97316');
    }

    this.missions = new MissionTracker(this.save, (newMult) => {
      this.sound.playMissionComplete();
      this._showBanner(`×${newMult} MULTIPLIER!`);
      this._flash('#22c55e', 0.16, 180);
    });

    this.wordHunt = new WordHunt(this.save);
    this.trackManager.setLetterQueue(this.wordHunt.getNeededIndices(), this.wordHunt.word);
    this._renderWordHuntHUD();
    this._renderMissionHUD();
    this._renderPowerupHUD();
    this._updateBoardHUD();
    this._updateHUD();

    this.sound.playWhistle();
    this.sound.startRunLoop();
    this.clock.getDelta();
  }

  pauseGame() {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    this.sound.pause();
    document.getElementById('pause-score').textContent = `Score: ${Math.floor(this.score).toLocaleString()} · ${Math.floor(this.distance)}m`;
    document.getElementById('pause-screen').classList.add('active');
  }

  resumeGame() {
    if (this.state !== 'paused') return;
    this.state = 'playing';
    document.getElementById('pause-screen').classList.remove('active');
    this.sound.resume();
    this.clock.getDelta();
  }

  // ── INPUT ACTIONS & BUFFERING ───────────────────────────────
  queueAction(action) {
    if (this.state !== 'playing') return;
    if (action === 'left' || action === 'right') {
      this._doLaneSwitch(action === 'right' ? 1 : -1);
      return;
    }
    if (!this._tryAction(action)) {
      this.inputBuffer = { action, timer: PHYSICS.inputBufferTime };
    }
  }

  _tryAction(action) {
    const flying = this.activePowerups.has('jetpack');
    if (flying) return true;

    if (action === 'jump') {
      const canGroundJump = this.isGrounded || this.coyoteTimer > 0;
      const canDouble = !canGroundJump && !this.usedDoubleJump && this._getCurrentChar().id === 'tricky';
      if (!canGroundJump && !canDouble) return false;

      if (this.isRolling) {
        this.isRolling = false;
        this.rollTimer = 0;
      }
      const hasSneakers = this.activePowerups.has('sneakers');
      const blazeBonus = this.boardActive && this._getCurrentBoard().id === 'blaze' ? 1.12 : 1;
      if (canGroundJump) {
        this.vy = PHYSICS.jumpVel * (hasSneakers ? PHYSICS.sneakerJumpMult : 1) * blazeBonus;
        this.isGrounded = false;
        this.coyoteTimer = 0;
        this.usedDoubleJump = false;
        this.sound.playJump(hasSneakers);
        this.particles.burst(this.playerX, this.playerY + 0.1, 0, hasSneakers ? 0x10b981 : 0xfde68a, 6, {
          speed: 3.5, life: 0.28, reduced: this.save.reduceMotion,
        });
      } else {
        this.vy = PHYSICS.doubleJumpVel;
        this.usedDoubleJump = true;
        this.sound.playJump(true);
        this.particles.burst(this.playerX, this.playerY, 0, 0x22d3ee, 8, {
          speed: 4.5, life: 0.3, reduced: this.save.reduceMotion,
        });
      }
      return true;
    }

    if (action === 'roll') {
      if (!this.isGrounded) {
        // Snappy fast-fall slam!
        this.vy = Math.min(this.vy, PHYSICS.fastFallVel);
      }
      this.isRolling = true;
      this.rollTimer = PHYSICS.rollDuration;
      this.sound.playRoll();
      this.particles.burst(this.playerX, this.playerY + 0.15, 0.2, 0xe2e8f0, 5, {
        speed: 3, life: 0.25, reduced: this.save.reduceMotion,
      });
      return true;
    }
    return false;
  }

  _doLaneSwitch(dir) {
    const next = clamp(this.lane + dir, 0, 2);
    if (next === this.lane) {
      // Tiny nudge shake when hitting side wall
      this._shake(2.5, 0.12);
      return;
    }
    this.prevLaneX = LANES[this.lane];
    this.lane = next;
    this.leanAngle = -dir * 0.36;
    this.sound.playLaneSwitch();
  }

  activateBoard() {
    if (this.state !== 'playing' || this.boardActive) return;
    if (this.save.hoverboards <= 0) {
      this._toast('No hoverboards left — check Shop!', '#f87171');
      return;
    }
    this.save.hoverboards--;
    saveSave(this.save);
    this.boardActive = true;
    this.boardTimer = PHYSICS.boardDuration;
    this.sound.playBoardOn();
    this.missions.track('board', 1);
    this._flash('#22d3ee', 0.18, 160);
    this._toast('Hoverboard Active!', '#22d3ee');
    this.particles.burst(this.playerX, this.playerY + 0.3, 0, this._getCurrentBoard().glow, 12, {
      speed: 5, life: 0.38, reduced: this.save.reduceMotion,
    });
    this._updateBoardHUD();
  }

  _activatePowerup(typeData) {
    const lvl = clamp(this.save.upgrades[typeData.id] || 1, 1, UPGRADE_MAX_LEVEL);
    const dur = typeData.baseDuration + (lvl - 1) * UPGRADE_STEP_SEC;
    this.activePowerups.set(typeData.id, { typeData, remaining: dur, max: dur });
    this.sound.playPowerup();
    this.missions.track('powerups', 1);
    this._flash(typeData.ringColor, 0.15, 130);
    this._toast(`${typeData.icon} ${typeData.label} (${dur.toFixed(0)}s)`, typeData.ringColor);
    this.particles.burst(this.playerX, this.playerY + 1.2, 0, typeData.color, 14, {
      speed: 6, life: 0.42, reduced: this.save.reduceMotion,
    });
    if (typeData.id === 'jetpack') {
      this.isRolling = false;
      this.sound.setJetpack(true);
    }
    this._renderPowerupHUD();
  }

  // ── MAIN LOOP ───────────────────────────────────────────────
  _loop() {
    requestAnimationFrame(this._loop);
    const dt = Math.min(this.clock.getDelta(), 0.05);

    if (this.state === 'menu') {
      this._updateMenuScene(dt);
    } else if (this.state === 'playing') {
      this._updatePlaying(dt);
    } else if (this.state === 'dead') {
      this._updateDeath(dt);
    }

    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) document.getElementById('mission-banner').classList.remove('show');
    }

    this.renderer.render(this.scene, this.camera);
  }

  _updateMenuScene(dt) {
    this.menuTime += dt;
    // Gently animate runner in idle groove on live sunlit tracks!
    const rig = this.playerRig;
    if (rig) {
      rig.root.position.set(0, 0, 0);
      rig.bodyPivot.position.y = Math.abs(Math.sin(this.menuTime * 2.8)) * 0.08;
      rig.bodyPivot.rotation.set(0, Math.sin(this.menuTime * 0.7) * 0.28, 0);
      rig.armL.rotation.x = Math.sin(this.menuTime * 2.8) * 0.22;
      rig.armR.rotation.x = -Math.sin(this.menuTime * 2.8) * 0.22;
      rig.legL.pivot.rotation.x = 0;
      rig.legR.pivot.rotation.x = 0;
      rig.boardGroup.visible = false;
      rig.jetpackGroup.visible = false;
      rig.magnetGroup.visible = false;
    }
    this.playerShadow.position.set(0, 0.03, 0);
    this.inspectorDuo.group.position.set(0, 0, 5.2);
    // Slow scenic camera pan — runner framed cleanly between title and CTA buttons
    this.camera.position.x = Math.sin(this.menuTime * 0.35) * 1.65;
    this.camera.position.y = 3.85 + Math.sin(this.menuTime * 0.5) * 0.25;
    this.camera.position.z = 8.4;
    this.camera.lookAt(0, 1.35, -14);
  }

  _updatePlaying(dt) {
    this.elapsed += dt;

    // Speed progression
    for (let i = SPEED_TIERS.length - 1; i >= 0; i--) {
      if (this.elapsed >= SPEED_TIERS[i].threshold) {
        if (this.speedTierIdx !== i) {
          this.speedTierIdx = i;
          this._toast(`⚡ ${SPEED_TIERS[i].name} SPEED!`, SPEED_TIERS[i].color);
          this._flash(SPEED_TIERS[i].color, 0.12, 120);
        }
        break;
      }
    }
    const targetSpeed = SPEED_TIERS[this.speedTierIdx].speed + Math.min(8, this.elapsed * 0.04);
    this.gameSpeed = lerp(this.gameSpeed, targetSpeed, dt * 1.1);

    // Input buffer expiration
    if (this.inputBuffer) {
      this.inputBuffer.timer -= dt;
      if (this._tryAction(this.inputBuffer.action) || this.inputBuffer.timer <= 0) {
        this.inputBuffer = null;
      }
    }

    // Power-up timers
    let puChanged = false;
    for (const [id, entry] of this.activePowerups.entries()) {
      entry.remaining -= dt;
      if (entry.remaining <= 0) {
        this.activePowerups.delete(id);
        puChanged = true;
        if (id === 'jetpack') {
          this.sound.setJetpack(false);
          this.invincibleTimer = Math.max(this.invincibleTimer, 1.4); // Safe drop grace window
        }
      }
    }
    this._renderPowerupHUD(puChanged);

    // Hoverboard timer
    if (this.boardActive) {
      this.boardTimer -= dt;
      if (this.boardTimer <= 0) {
        this.boardActive = false;
        this.boardTimer = 0;
        this._toast('Hoverboard expired', '#94a3b8');
      } else {
        this.particles.emitBoardWake(this.playerX, 0, this._getCurrentBoard().glow, this.save.reduceMotion);
      }
      this._updateBoardHUD();
    }

    if (this.stumbleTimer > 0) this.stumbleTimer = Math.max(0, this.stumbleTimer - dt);
    if (this.invincibleTimer > 0) this.invincibleTimer = Math.max(0, this.invincibleTimer - dt);

    // Move track & obstacles
    this.trackManager.update(dt, this.gameSpeed, this.elapsed, () => this.sound.playTrainHorn());

    // Update player physics + ground/roof height resolution
    this._updatePlayerPhysics(dt);
    this._animatePlayer(dt);
    this._animateInspector(dt);
    this._checkCollisions(dt);

    // Particles
    if (this.activePowerups.has('jetpack')) {
      this.particles.emitJetpackTrail(this.playerX, this.playerY, 0, this.save.reduceMotion);
    }
    this.particles.update(dt);

    // Score & Distance
    const distDelta = this.gameSpeed * dt * 0.42;
    this.distance += distDelta;
    const x2Mult = this.activePowerups.has('x2') ? 2 : 1;
    const totalMult = this.missions.multiplierLevel * x2Mult;
    this.score += distDelta * totalMult * 2.2;

    this.missions.track('distance', distDelta);
    this.missions.track('survive', dt);
    this._renderMissionHUD();

    const milestone = Math.floor(this.distance / 500) * 500;
    if (milestone > this.lastMilestone && milestone > 0) {
      this.lastMilestone = milestone;
      this._toast(`🏁 ${milestone}m MILESTONE!`, '#38bdf8');
      this._flash('#38bdf8', 0.12, 130);
    }

    this._updateCamera(dt);
    this._updateHUD();
  }

  _updatePlayerPhysics(dt) {
    const isTricky = this._getCurrentChar().id === 'tricky';
    const isVolt = this.boardActive && this._getCurrentBoard().id === 'matrix';
    const laneSnap = PHYSICS.laneSwitchBase * (isTricky ? 1.25 : 1) * (isVolt ? 1.22 : 1);
    const targetX = LANES[this.lane];
    this.playerX = lerp(this.playerX, targetX, dt * laneSnap);
    this.leanAngle = lerp(this.leanAngle, 0, dt * 11);

    // Determine surface height underneath player (ground, ramp, or train roof!)
    let supportY = 0;
    for (const o of this.trackManager.obstacles) {
      if (Math.abs(this.playerX - LANES[o.lane]) > LANE_WIDTH * 0.42) continue;
      if (o.type === 'ramp') {
        if (o.z > -o.halfLen && o.z < o.halfLen) {
          // Smooth linear climb from front (+halfLen -> 0) to back (-halfLen -> TRAIN_HEIGHT)
          const t = clamp((o.halfLen - o.z) / (o.halfLen * 2), 0, 1);
          supportY = Math.max(supportY, t * TRAIN_HEIGHT);
        }
      } else if (o.type === 'train') {
        if (o.z > -o.halfLen - 0.5 && o.z < o.halfLen + 0.5 && this.playerY >= TRAIN_HEIGHT - 0.85) {
          supportY = Math.max(supportY, TRAIN_HEIGHT);
        }
      }
    }
    this.groundY = supportY;

    if (this.activePowerups.has('jetpack')) {
      this.playerY = lerp(this.playerY, PHYSICS.jetpackHeight, dt * 4.5);
      this.vy = 0;
      this.isGrounded = false;
    } else {
      if (!this.isGrounded) {
        this.vy += PHYSICS.gravity * dt;
        this.playerY += this.vy * dt;
        if (this.playerY <= this.groundY && this.vy <= 0) {
          this.playerY = this.groundY;
          this.vy = 0;
          this.isGrounded = true;
          this.usedDoubleJump = false;
          this.coyoteTimer = 0;
          this.particles.burst(this.playerX, this.playerY + 0.08, 0, 0xfde68a, 4, {
            speed: 2.5, life: 0.2, reduced: this.save.reduceMotion,
          });
        }
      } else {
        if (this.playerY > this.groundY + 0.25) {
          // Stepped off train roof — activate coyote grace window!
          this.isGrounded = false;
          this.coyoteTimer = PHYSICS.coyoteTime;
        } else {
          this.playerY = lerp(this.playerY, this.groundY, dt * 22);
        }
      }
      if (this.coyoteTimer > 0) this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }

    if (this.isRolling) {
      this.rollTimer -= dt;
      if (this.rollTimer <= 0) {
        this.isRolling = false;
        this.rollTimer = 0;
      }
    }
  }

  _animatePlayer(dt) {
    const rig = this.playerRig;
    rig.root.position.set(this.playerX, this.playerY, 0);
    rig.root.rotation.z = this.leanAngle;

    const flying = this.activePowerups.has('jetpack');
    const hasSneakers = this.activePowerups.has('sneakers');
    const hasMagnet = this.activePowerups.has('magnet');

    rig.boardGroup.visible = this.boardActive && !flying;
    if (this.boardActive) {
      rig.boardGlow.material.opacity = 0.45 + Math.sin(this.elapsed * 10) * 0.2;
    }
    rig.jetpackGroup.visible = flying;
    rig.magnetGroup.visible = hasMagnet;
    if (hasMagnet) rig.magnetGroup.rotation.y = Math.sin(this.elapsed * 4) * 0.35;

    // Sneaker glow tint
    const soleHex = hasSneakers ? 0x10b981 : rig.defaultSoleColor;
    rig.legL.sole.material.color.setHex(soleHex);
    rig.legR.sole.material.color.setHex(soleHex);
    rig.legL.sole.material.emissive.setHex(soleHex);
    rig.legR.sole.material.emissive.setHex(soleHex);

    // Shield wireframe aura during invincibility
    if (this.invincibleTimer > 0) {
      rig.shieldSphere.material.opacity = 0.28 + Math.sin(this.elapsed * 18) * 0.14;
      rig.shieldSphere.rotation.y += dt * 3;
      rig.root.visible = true;
    } else {
      rig.shieldSphere.material.opacity = 0;
      rig.root.visible = true;
    }

    // Articulated run / jump / roll / jetpack pose
    if (this.isRolling) {
      rig.bodyPivot.position.y = lerp(rig.bodyPivot.position.y, -0.35, dt * 18);
      rig.bodyPivot.scale.y = lerp(rig.bodyPivot.scale.y, 0.56, dt * 18);
      rig.bodyPivot.rotation.x += dt * 16; // Smooth forward somersault!
    } else {
      rig.bodyPivot.scale.y = lerp(rig.bodyPivot.scale.y, 1, dt * 14);
      rig.bodyPivot.rotation.x = lerp(rig.bodyPivot.rotation.x, flying ? 0.32 : 0.08, dt * 12);
      if (flying) {
        rig.bodyPivot.position.y = Math.sin(this.elapsed * 6) * 0.08;
        rig.legL.pivot.rotation.x = 0.4;
        rig.legR.pivot.rotation.x = 0.15;
        rig.armL.rotation.x = -0.3;
        rig.armR.rotation.x = -0.3;
      } else if (this.boardActive) {
        rig.bodyPivot.position.y = 0.14 + Math.sin(this.elapsed * 7) * 0.04;
        rig.bodyPivot.rotation.y = lerp(rig.bodyPivot.rotation.y, 0.42, dt * 10);
        rig.legL.pivot.rotation.x = -0.15;
        rig.legR.pivot.rotation.x = 0.15;
        rig.armL.rotation.x = -0.25;
        rig.armR.rotation.x = 0.25;
      } else if (!this.isGrounded) {
        rig.bodyPivot.rotation.y = lerp(rig.bodyPivot.rotation.y, 0, dt * 12);
        rig.bodyPivot.position.y = 0;
        rig.legL.pivot.rotation.x = this.vy > 0 ? -0.55 : 0.35;
        rig.legR.pivot.rotation.x = this.vy > 0 ? 0.45 : -0.3;
        rig.armL.rotation.x = -0.8;
        rig.armR.rotation.x = 0.55;
      } else {
        this.animCycle += dt * (this.gameSpeed * 0.52);
        rig.bodyPivot.rotation.y = lerp(rig.bodyPivot.rotation.y, 0, dt * 12);
        rig.bodyPivot.position.y = Math.abs(Math.sin(this.animCycle)) * 0.14;
        rig.legL.pivot.rotation.x = Math.sin(this.animCycle) * 0.85;
        rig.legR.pivot.rotation.x = -Math.sin(this.animCycle) * 0.85;
        rig.armL.rotation.x = -Math.sin(this.animCycle) * 0.78;
        rig.armR.rotation.x = Math.sin(this.animCycle) * 0.78;
      }
    }

    // Dynamic shadow disc snaps cleanly to current support surface
    const heightAboveGround = Math.max(0, this.playerY - this.groundY);
    const sScale = Math.max(0.28, 1 - heightAboveGround * 0.08);
    this.playerShadow.position.set(this.playerX, this.groundY + 0.04, 0);
    this.playerShadow.scale.setScalar(sScale);
    this.playerShadow.material.opacity = sScale * 0.4;
  }

  _animateInspector(dt) {
    // Rushes close when starting or after a stumble; drops back when running smoothly!
    const targetZ = this.stumbleTimer > 0 ? 2.85 : lerp(5.8, 11.5, clamp((this.elapsed - 2) / 14, 0, 1));
    this.inspectorZ = lerp(this.inspectorZ, targetZ, dt * 2.4);
    const g = this.inspectorDuo.group;
    g.position.set(lerp(g.position.x, this.playerX * 0.85, dt * 5), 0, this.inspectorZ);

    const t = this.elapsed * 13;
    this.inspectorDuo.legL.rotation.x = Math.sin(t) * 0.8;
    this.inspectorDuo.legR.rotation.x = -Math.sin(t) * 0.8;
    this.inspectorDuo.armL.rotation.x = -Math.sin(t) * 0.7;
    this.inspectorDuo.armR.rotation.x = Math.sin(t) * 0.7;
    this.inspectorDuo.cop.position.y = Math.abs(Math.sin(t)) * 0.14;
    this.inspectorDuo.dog.position.y = Math.abs(Math.sin(t * 1.25)) * 0.2;
    this.inspectorDuo.tail.rotation.z = Math.sin(t * 1.8) * 0.5;

    const pill = document.getElementById('inspector-pill');
    if (pill) {
      if (this.stumbleTimer > 0) {
        pill.textContent = '⚠ INSPECTOR RIGHT BEHIND YOU!';
        pill.className = 'inspector-pill danger';
      } else if (this.inspectorZ < 7.2) {
        pill.textContent = '👮 Inspector chasing';
        pill.className = 'inspector-pill warn';
      } else {
        pill.textContent = '✓ Clear lead';
        pill.className = 'inspector-pill safe';
      }
    }
  }

  // ── COLLISIONS ──────────────────────────────────────────────
  _checkCollisions(dt) {
    const isFresh = this._getCurrentChar().id === 'fresh';
    const hasMagnet = this.activePowerups.has('magnet');
    const magnetRange = hasMagnet ? (isFresh ? 28 : 19) : 0;

    if (hasMagnet) {
      this.trackManager.pullCoinsToward(this.playerX, this.playerY, magnetRange, dt, (c) => {
        this._collectCoin(c);
      });
    }

    // Standard coin pickup
    for (let i = this.trackManager.coins.length - 1; i >= 0; i--) {
      const c = this.trackManager.coins[i];
      if (!c.alive) continue;
      if (Math.abs(c.z) > 1.75) continue;
      if (Math.abs(c.mesh.position.x - this.playerX) < 1.25 && Math.abs(c.mesh.position.y - (this.playerY + 1.0)) < 1.65) {
        c.alive = false;
        this.scene.remove(c.mesh);
        this.trackManager.coins.splice(i, 1);
        this._collectCoin(c);
      }
    }

    // Power-up pickup
    for (let i = this.trackManager.powerups.length - 1; i >= 0; i--) {
      const p = this.trackManager.powerups[i];
      if (Math.abs(p.z) > 1.9) continue;
      if (Math.abs(p.mesh.position.x - this.playerX) < 1.35 && Math.abs(p.mesh.position.y - (this.playerY + 1.05)) < 1.85) {
        this.scene.remove(p.mesh);
        this.trackManager.powerups.splice(i, 1);
        this._activatePowerup(p.typeData);
      }
    }

    // Letter pickup
    for (let i = this.trackManager.letters.length - 1; i >= 0; i--) {
      const l = this.trackManager.letters[i];
      if (Math.abs(l.z) > 1.9) continue;
      if (Math.abs(l.mesh.position.x - this.playerX) < 1.35 && Math.abs(l.mesh.position.y - (this.playerY + 1.05)) < 1.85) {
        this.scene.remove(l.mesh);
        this.trackManager.letters.splice(i, 1);
        this.sound.playLetter();
        const res = this.wordHunt.collect(l.letterIndex);
        this._renderWordHuntHUD();
        if (res === 'complete') {
          this.coinsThisRun += 200;
          this.score += 1000 * this.missions.multiplierLevel;
          this.sound.playMissionComplete();
          this._showWordComplete(this.wordHunt.word);
        } else if (res === 'found') {
          this._toast(`Letter "${l.char}" found!`, '#facc15');
          this._flash('#facc15', 0.12, 110);
        }
      }
    }

    // Obstacle collisions (skip while flying Jetpack)
    if (this.activePowerups.has('jetpack')) return;

    const pTop = this.playerY + (this.isRolling ? 0.92 : 2.05);
    for (const o of this.trackManager.obstacles) {
      if (!o.alive || o.type === 'ramp') continue;
      const dx = Math.abs(this.playerX - LANES[o.lane]);
      const oxHalf = o.type === 'train' ? (LANE_WIDTH - 0.36) / 2 : 1.32;
      const inZ = o.z + o.halfLen > -0.65 && o.z - o.halfLen < 0.72;

      // Track successful jumps / rolls for real mission accuracy!
      if (!o.passed && o.z > 1.2) {
        o.passed = true;
        if (o.type === 'barrier' && dx < 1.4 && this.playerY > 0.6) {
          this.missions.track('jumps', 1);
        } else if (o.type === 'highBarrier' && dx < 1.4 && this.isRolling) {
          this.missions.track('rolls', 1);
        }
      }

      // Near-miss bonus when dodging close past a train face!
      if (o.type === 'train' && !o.nearMissed && Math.abs(o.z - o.halfLen) < 2.2 && dx > oxHalf && dx < oxHalf + 1.85 && this.playerY < TRAIN_HEIGHT - 0.5) {
        o.nearMissed = true;
        this.nearMissCount++;
        const bonus = 50 * this.missions.multiplierLevel;
        this.score += bonus;
        this.missions.track('nearmiss', 1);
        this.sound.playNearMiss();
        this._toast(`CLOSE! +${bonus}`, '#38bdf8');
      }

      if (!inZ || dx > oxHalf + PLAYER_HALF_W * 0.72) continue;

      // Did player clear it?
      if (o.type === 'barrier') {
        if (this.playerY > 1.2) continue;
      } else if (o.type === 'highBarrier') {
        if (this.isRolling && pTop < 1.45) continue;
      } else if (o.type === 'train') {
        if (this.playerY >= TRAIN_HEIGHT - 0.8) continue;
      }

      // Hit occurred! Check invincibility first
      if (this.invincibleTimer > 0) continue;

      // Check side-graze stumble on stationary/oncoming trains
      const hitFrontOfTrain = o.type === 'train' && (o.z - o.halfLen < -0.15) && (o.z + o.halfLen > -2.0 && o.z - o.halfLen < -0.2 && dx > oxHalf - 0.35);
      if (o.type === 'train' && dx > oxHalf - 0.25 && !hitFrontOfTrain) {
        this._handleStumble(o.lane);
        continue;
      }

      // Fatal collision (or hoverboard save!)
      this._handleImpact(o);
      return;
    }
  }

  _collectCoin(c) {
    const bonus = this._getCurrentChar().id === 'fresh' && Math.random() < 0.1 ? 1 : 0;
    const total = c.value + bonus;
    this.coinsThisRun += total;
    this.score += total * 10 * this.missions.multiplierLevel * (this.activePowerups.has('x2') ? 2 : 1);
    this.missions.track('coins', total);
    this.sound.playCoin(c.isGolden);
    this.particles.burst(c.mesh.position.x, c.mesh.position.y, c.mesh.position.z, c.isGolden ? 0xfff066 : 0xfbbf24, c.isGolden ? 10 : 4, {
      speed: c.isGolden ? 5 : 3.2, life: 0.28, reduced: this.save.reduceMotion,
    });
    if (c.isGolden) this._toast('★ GOLDEN COIN +5!', '#facc15');
  }

  _handleStumble(trainLane) {
    // Bounce back into previous safe lane
    const escapeDir = trainLane > this.lane ? -1 : 1;
    const targetLane = clamp(this.lane + escapeDir, 0, 2);
    this.lane = targetLane;
    if (this.stumbleTimer > 0) {
      // Second stumble while inspector is right behind -> caught!
      this._handleImpact(null);
      return;
    }
    this.stumbleTimer = PHYSICS.stumbleDuration;
    this.invincibleTimer = 0.7;
    this.sound.playStumble();
    this._shake(6, 0.25);
    this._flash('#f59e0b', 0.22, 160);
    this._toast('WHOA! Watch out!', '#fbbf24');
  }

  _handleImpact(obstacle) {
    if (this.boardActive) {
      // Hoverboard absorbs the crash and clears track ahead!
      this.boardActive = false;
      this.boardTimer = 0;
      this.invincibleTimer = 2.2;
      this.trackManager.clearAhead(-28);
      this.sound.playBoardBreak();
      this._flash('#22d3ee', 0.42, 220);
      this._shake(8, 0.3);
      this.particles.burst(this.playerX, this.playerY + 0.8, 0, this._getCurrentBoard().glow, 22, {
        speed: 9, life: 0.55, reduced: this.save.reduceMotion,
      });
      this._toast('Hoverboard Saved You!', '#22d3ee');
      this._updateBoardHUD();
      return;
    }

    if (obstacle) {
      obstacle.alive = false;
    }
    this.die();
  }

  die() {
    if (this.state === 'dead') return;
    this.state = 'dead';
    this.deathTimer = 1.15;
    this.sound.playCrash();
    this._flash('#ef4444', 0.52, 240);
    this._shake(12, 0.45);
    this.particles.burst(this.playerX, this.playerY + 1.1, 0, 0xf97316, 20, {
      speed: 8, life: 0.6, reduced: this.save.reduceMotion,
    });

    // Persist progression
    const finalScore = Math.floor(this.score);
    const isNewBest = finalScore > this.save.highScore;
    if (isNewBest) this.save.highScore = finalScore;
    this.save.bestDistance = Math.max(this.save.bestDistance || 0, Math.floor(this.distance));
    this.save.totalCoins += this.coinsThisRun;
    this.save.runsPlayed = (this.save.runsPlayed || 0) + 1;
    Object.assign(this.save, this.missions.getSaveData());
    Object.assign(this.save, this.wordHunt.getSaveData());
    saveSave(this.save);
    this._lastRunWasBest = isNewBest;

    setTimeout(() => this._showGameOver(), 950);
  }

  _updateDeath(dt) {
    if (this.deathTimer > 0) {
      this.deathTimer -= dt;
      this.playerRig.bodyPivot.rotation.x = lerp(this.playerRig.bodyPivot.rotation.x, -1.45, dt * 6);
      this.playerRig.root.position.z = lerp(this.playerRig.root.position.z, 1.8, dt * 4);
      this.camera.position.y = lerp(this.camera.position.y, 4.4, dt * 3);
      this.camera.position.z = lerp(this.camera.position.z, 8.2, dt * 3);
      this.camera.lookAt(this.playerX, 1.2, -4);
      this.particles.update(dt);
    }
  }

  _showGameOver() {
    if (this.state !== 'dead') return;
    document.getElementById('hud').classList.remove('active');
    document.getElementById('gameover-screen').classList.add('active');
    document.getElementById('go-score').textContent = Math.floor(this.score).toLocaleString();
    document.getElementById('go-best').textContent = this._lastRunWasBest
      ? '🏆 NEW HIGH SCORE!'
      : `Best: ${Math.floor(this.save.highScore).toLocaleString()}`;
    document.getElementById('go-dist').textContent = `${Math.floor(this.distance)}m`;
    document.getElementById('go-coins').textContent = `+${this.coinsThisRun}`;
    document.getElementById('go-nearmiss').textContent = this.nearMissCount;
    document.getElementById('go-mult').textContent = `×${this.missions.multiplierLevel}`;

    const list = document.getElementById('go-missions');
    list.innerHTML = '';
    this.missions.currentSet.forEach((m, i) => {
      const p = Math.min(this.missions.progress[i], m.target);
      const pct = Math.min(100, (p / m.target) * 100);
      const row = document.createElement('div');
      row.className = 'mission-card' + (p >= m.target ? ' done' : '');
      row.innerHTML = `<div class="mc-row"><span>${p >= m.target ? '✓ ' : ''}${m.text.replace('{n}', m.target)}</span><span>${p}/${m.target}</span></div><div class="mc-bar"><div style="width:${pct}%"></div></div>`;
      list.appendChild(row);
    });
  }

  // ── CAMERA ──────────────────────────────────────────────────
  _updateCamera(dt) {
    const targetFov = this.save.reduceMotion ? 62 : lerp(62, 74, clamp((this.gameSpeed - 24) / 34, 0, 1));
    this.camera.fov = lerp(this.camera.fov, targetFov, dt * 3);
    this.camera.updateProjectionMatrix();

    const flying = this.activePowerups.has('jetpack');
    const desiredX = this.playerX * 0.56;
    const desiredY = (flying ? 3.2 : 6.1) + this.playerY * (flying ? 0.85 : 0.62);
    const desiredZ = flying ? 13.5 : 10.6;

    this.camera.position.x = lerp(this.camera.position.x, desiredX, dt * 7);
    this.camera.position.y = lerp(this.camera.position.y, desiredY, dt * 5);
    this.camera.position.z = lerp(this.camera.position.z, desiredZ, dt * 5);

    if (this.shakeTimer > 0 && !this.save.reduceMotion) {
      this.shakeTimer -= dt;
      const amt = this.shakePower * (this.shakeTimer / 0.45) * 0.045;
      this.camera.position.x += (Math.random() - 0.5) * amt;
      this.camera.position.y += (Math.random() - 0.5) * amt;
    }

    this.camera.lookAt(this.playerX * 0.35, 1.8 + this.playerY * 0.48, -14);
  }

  // ── HUD RENDERERS ───────────────────────────────────────────
  _updateHUD() {
    document.getElementById('hud-score').textContent = String(Math.floor(this.score)).padStart(6, '0');
    document.getElementById('hud-coins').textContent = this.coinsThisRun;
    document.getElementById('hud-distance').textContent = `${Math.floor(this.distance)}m`;
    const x2 = this.activePowerups.has('x2') ? 2 : 1;
    const multEl = document.getElementById('hud-mult');
    multEl.textContent = `×${this.missions.multiplierLevel * x2}`;
    multEl.classList.toggle('boosted', x2 > 1);
  }

  _updateBoardHUD() {
    document.getElementById('board-count').textContent = this.save.hoverboards;
    const btn = document.getElementById('board-btn');
    btn.classList.toggle('active-board', this.boardActive);
    btn.classList.toggle('empty', this.save.hoverboards <= 0 && !this.boardActive);
    btn.classList.toggle('warn', this.boardActive && this.boardTimer < 5);
    document.getElementById('board-timer').textContent = this.boardActive ? `${Math.ceil(this.boardTimer)}s` : '';
  }

  _renderPowerupHUD() {
    const rack = document.getElementById('pu-rack');
    if (!rack) return;
    rack.innerHTML = '';
    for (const [, entry] of this.activePowerups.entries()) {
      const pct = clamp((entry.remaining / entry.max) * 100, 0, 100);
      const chip = document.createElement('div');
      chip.className = 'pu-chip';
      chip.style.borderColor = entry.typeData.ringColor;
      chip.innerHTML = `
        <span class="pu-chip-icon">${entry.typeData.icon}</span>
        <div class="pu-chip-body">
          <div class="pu-chip-top"><span>${entry.typeData.short}</span><span>${Math.ceil(entry.remaining)}s</span></div>
          <div class="pu-chip-bar"><div style="width:${pct}%;background:${entry.typeData.ringColor}"></div></div>
        </div>`;
      rack.appendChild(chip);
    }
  }

  _renderMissionHUD() {
    if (!this.missions) return;
    const { m, p } = this.missions.getActive();
    const pct = Math.min(100, (p / m.target) * 100);
    document.getElementById('mp-text').textContent = `${m.text.replace('{n}', m.target)} (${p}/${m.target})`;
    document.getElementById('mp-fill').style.width = `${pct}%`;

    const list = document.getElementById('mission-list');
    if (!list) return;
    list.innerHTML = this.missions.currentSet.map((mi, i) => {
      const pi = Math.min(this.missions.progress[i], mi.target);
      const done = pi >= mi.target;
      return `<div class="mission-card ${done ? 'done' : ''}">
        <div class="mc-row"><span>${done ? '✓ ' : ''}${mi.text.replace('{n}', mi.target)}</span><span>${pi}/${mi.target}</span></div>
        <div class="mc-bar"><div style="width:${(pi / mi.target) * 100}%"></div></div>
      </div>`;
    }).join('');
  }

  _renderWordHuntHUD() {
    const el = document.getElementById('hud-word');
    if (!el || !this.wordHunt) return;
    el.innerHTML = this.wordHunt.word.split('').map((ch, idx) => {
      const found = this.wordHunt.collected.has(idx);
      return `<span class="letter-slot ${found ? 'found' : ''}">${found ? ch : '·'}</span>`;
    }).join('');
  }

  _showWordComplete(word) {
    document.getElementById('wc-word').textContent = word;
    const box = document.getElementById('word-complete');
    box.classList.add('show');
    setTimeout(() => box.classList.remove('show'), 2500);
  }

  _showBanner(text) {
    document.getElementById('mb-text').textContent = text;
    document.getElementById('mission-banner').classList.add('show');
    this.bannerTimer = 2.4;
  }

  _toast(msg, color = '#facc15') {
    const c = document.getElementById('toast-container');
    const t = document.createElement('div');
    t.className = 'toast';
    t.style.color = color;
    t.textContent = msg;
    c.appendChild(t);
    setTimeout(() => t.remove(), 1900);
  }

  _flash(color, opacity = 0.2, duration = 140) {
    if (this.save.reduceMotion) return;
    const el = document.getElementById('screen-flash');
    el.style.background = color;
    el.style.opacity = String(opacity);
    setTimeout(() => { el.style.opacity = '0'; }, duration);
  }

  _shake(power = 5, duration = 0.25) {
    if (this.save.reduceMotion) return;
    this.shakePower = power;
    this.shakeTimer = duration;
  }
}
