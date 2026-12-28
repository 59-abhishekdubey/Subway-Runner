// ============================================================
// SUBWAY RUNNER v2 — Smart Track & Pattern Generator
// Guaranteed-solvable chunks, train rooftops with ramps,
// oncoming express trains, smooth magnet pull animations,
// and exact segment recycling without floating-point drift.
// ============================================================

import {
  LANES,
  TRACK_SEG_LEN,
  TRACK_SEGS,
  TRAIN_HEIGHT,
  TRAIN_LEN,
  POWERUP_TYPES,
} from './data.js';
import {
  buildTrackSegment,
  buildTrainMesh,
  buildRampMesh,
  buildLowBarrier,
  buildHighBarrier,
  buildCoinMesh,
  buildPowerupMesh,
  buildLetterTokenMesh,
} from './entities.js';

const randInt = (a, b) => Math.floor(Math.random() * (b - a + 1)) + a;

export class TrackManager {
  constructor(scene, theme, texBank) {
    this.scene = scene;
    this.theme = theme;
    this.texBank = texBank;
    this.tex = texBank.getThemeTextures(theme);

    this.segments = [];
    this.obstacles = [];
    this.coins = [];
    this.powerups = [];
    this.letters = [];

    this.nextPatternZ = -58;
    this.patternCount = 0;
    this.letterQueue = [];
    this.nextLetterCooldown = 3;

    this._initSegments();
  }

  _initSegments() {
    for (let i = 0; i < TRACK_SEGS; i++) {
      const seg = buildTrackSegment(this.theme, this.tex, i);
      seg.position.z = -i * TRACK_SEG_LEN;
      this.scene.add(seg);
      this.segments.push(seg);
    }
  }

  setLetterQueue(indicesNeeded, word) {
    this.letterQueue = indicesNeeded.map((idx) => ({ index: idx, char: word[idx] }));
    this.nextLetterCooldown = 2;
  }

  spawnInitialVista() {
    // A scenic opening vista so the menu & first second look rich immediately
    this._addTrain(0, -56, false, false);
    this._addTrain(2, -74, false, true);
    this._coinLine(1, -24, 6, 3.0, 0.75);
    this._coinLine(2, -62, 5, 2.8, TRAIN_HEIGHT + 0.9);
  }

  _addObstacle(type, lane, z, extra = {}) {
    let mesh;
    let halfLen = 0.6;
    let speedMult = 0;
    let headlightGroup = null;

    if (type === 'train') {
      const built = buildTrainMesh(this.theme, this.tex, extra.oncoming);
      mesh = built.mesh;
      headlightGroup = built.headlightGroup;
      halfLen = TRAIN_LEN / 2;
      speedMult = extra.oncoming ? 0.58 : 0; // Oncoming trains approach toward player
    } else if (type === 'ramp') {
      mesh = buildRampMesh(this.tex);
      halfLen = 4.5;
    } else if (type === 'barrier') {
      mesh = buildLowBarrier(this.tex);
      halfLen = 0.45;
    } else {
      mesh = buildHighBarrier(this.tex);
      halfLen = 0.5;
    }

    mesh.position.set(LANES[lane], 0, z);
    this.scene.add(mesh);
    const obs = {
      type,
      lane,
      z,
      halfLen,
      mesh,
      alive: true,
      oncoming: Boolean(extra.oncoming),
      speedMult,
      headlightGroup,
      warned: false,
      passed: false,
      nearMissed: false,
      hasRamp: Boolean(extra.hasRamp),
    };
    this.obstacles.push(obs);
    return obs;
  }

  _addTrain(lane, z, oncoming = false, withRamp = false) {
    if (withRamp && !oncoming) {
      this._addObstacle('ramp', lane, z + TRAIN_LEN / 2 + 4.4);
    }
    return this._addObstacle('train', lane, z, { oncoming, hasRamp: withRamp });
  }

  _addCoin(lane, z, y = 0.75, isGolden = false) {
    const mesh = buildCoinMesh(isGolden);
    mesh.position.set(LANES[lane], y, z);
    this.scene.add(mesh);
    this.coins.push({
      lane,
      z,
      y,
      mesh,
      isGolden,
      value: isGolden ? 5 : 1,
      alive: true,
      magnetized: false,
      rotSpeed: 2.8 + Math.random() * 1.4,
    });
  }

  _coinLine(lane, startZ, count, spacing = 3.0, height = 0.75) {
    for (let i = 0; i < count; i++) {
      this._addCoin(lane, startZ - i * spacing, height, false);
    }
  }

  _coinArc(lane, startZ, count = 5, spacing = 2.6, baseH = 0.75, peakAdd = 2.1) {
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const y = baseH + Math.sin(t * Math.PI) * peakAdd;
      this._addCoin(lane, startZ - i * spacing, y, i === Math.floor(count / 2) && Math.random() < 0.35);
    }
  }

  _addPowerup(lane, z, y = 1.25) {
    const typeData = POWERUP_TYPES[randInt(0, POWERUP_TYPES.length - 1)];
    const mesh = buildPowerupMesh(typeData);
    mesh.position.set(LANES[lane], y, z);
    this.scene.add(mesh);
    this.powerups.push({
      typeData,
      lane,
      z,
      baseY: y,
      mesh,
      alive: true,
      phase: Math.random() * Math.PI * 2,
    });
  }

  _addLetter(lane, z, y = 1.25) {
    if (this.letterQueue.length === 0) return;
    const item = this.letterQueue.shift();
    const mesh = buildLetterTokenMesh(item.char, this.texBank);
    mesh.position.set(LANES[lane], y, z);
    this.scene.add(mesh);
    this.letters.push({
      letterIndex: item.index,
      char: item.char,
      lane,
      z,
      baseY: y,
      mesh,
      alive: true,
      phase: Math.random() * Math.PI * 2,
    });
  }

  update(dt, gameSpeed, elapsed, onTrainHorn) {
    const shift = gameSpeed * dt;

    // Exact segment recycling (find furthest back segment, snap cleanly behind it)
    let minZ = Infinity;
    for (const s of this.segments) {
      s.position.z += shift;
      if (s.position.z < minZ) minZ = s.position.z;
    }
    for (const s of this.segments) {
      if (s.position.z > TRACK_SEG_LEN * 0.9) {
        s.position.z = minZ - TRACK_SEG_LEN;
        minZ = s.position.z;
      }
    }

    // Move obstacles (oncoming trains rush faster!)
    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const o = this.obstacles[i];
      o.z += shift + (o.oncoming ? gameSpeed * o.speedMult * dt : 0);
      o.mesh.position.z = o.z;
      // Trigger warning horn as oncoming train enters sightline
      if (o.oncoming && !o.warned && o.z > -115 && o.z < -40) {
        o.warned = true;
        onTrainHorn?.();
      }
      // Subtle headlight pulse on oncoming trains
      if (o.headlightGroup) {
        const pulse = 0.14 + Math.sin(elapsed * 22) * 0.06;
        o.headlightGroup.children.forEach((child, idx) => {
          if (idx % 2 === 1 && child.material) child.material.opacity = pulse;
        });
      }
      if (o.z - o.halfLen > 24) {
        this.scene.remove(o.mesh);
        this.obstacles.splice(i, 1);
      }
    }

    // Move coins & rotate
    for (let i = this.coins.length - 1; i >= 0; i--) {
      const c = this.coins[i];
      c.z += shift;
      if (!c.magnetized) c.mesh.position.z = c.z;
      c.mesh.rotation.z += c.rotSpeed * dt;
      if (c.z > 22) {
        this.scene.remove(c.mesh);
        this.coins.splice(i, 1);
      }
    }

    // Power-ups & Letter tokens
    for (let i = this.powerups.length - 1; i >= 0; i--) {
      const p = this.powerups[i];
      p.z += shift;
      p.mesh.position.z = p.z;
      p.mesh.position.y = p.baseY + Math.sin(elapsed * 3.4 + p.phase) * 0.25;
      p.mesh.rotation.y += dt * 2.1;
      if (p.z > 22) {
        this.scene.remove(p.mesh);
        this.powerups.splice(i, 1);
      }
    }
    for (let i = this.letters.length - 1; i >= 0; i--) {
      const l = this.letters[i];
      l.z += shift;
      l.mesh.position.z = l.z;
      l.mesh.position.y = l.baseY + Math.sin(elapsed * 3.8 + l.phase) * 0.22;
      l.mesh.rotation.y += dt * 2.2;
      if (l.z > 22) {
        // Put missed letter back at end of queue so player can always finish Word Hunt!
        this.letterQueue.push({ index: l.letterIndex, char: l.char });
        this.scene.remove(l.mesh);
        this.letters.splice(i, 1);
      }
    }

    // Pattern spawning cursor
    this.nextPatternZ += shift;
    while (this.nextPatternZ > -145) {
      this._spawnPattern(this.nextPatternZ, gameSpeed);
    }
  }

  _spawnPattern(z, gameSpeed) {
    this.patternCount++;
    const intensity = Math.min(1, (gameSpeed - 22) / 30);
    const pattern = randInt(0, 6);

    if (pattern === 0) {
      // Rooftop Ramp Run! Safe open lane + ramped train with rooftop coins
      const rampLane = randInt(0, 2);
      const otherLane = (rampLane + 1) % 3;
      const openLane = (rampLane + 2) % 3;
      this._addTrain(rampLane, z - 8, false, true);
      this._coinLine(rampLane, z - 2, 5, 2.9, TRAIN_HEIGHT + 0.9);
      this._addTrain(otherLane, z - 12, false, false);
      this._coinLine(openLane, z + 4, 5, 3.0, 0.75);
      if (Math.random() < 0.35) this._addPowerup(rampLane, z - 15, TRAIN_HEIGHT + 1.2);
      this.nextPatternZ = z - 44;
    } else if (pattern === 1) {
      // Barrier Rhythm: Jump -> Roll -> Jump
      const lane = randInt(0, 2);
      const side = (lane + 1) % 3;
      this._addObstacle('barrier', lane, z);
      this._coinArc(lane, z + 5, 5, 2.5, 0.75, 2.1);
      this._addObstacle('highBarrier', lane, z - 16);
      this._coinLine(lane, z - 13, 3, 2.6, 0.55);
      this._addObstacle('barrier', side, z - 8);
      this._coinLine((lane + 2) % 3, z, 5, 3.2, 0.75);
      this.nextPatternZ = z - 36;
    } else if (pattern === 2) {
      // Double Train Canyon (always leaves 1 clear lane OR a ramp!)
      const open = randInt(0, 2);
      const blocked = [0, 1, 2].filter((l) => l !== open);
      const oncoming = intensity > 0.2 && Math.random() < 0.55;
      this._addTrain(blocked[0], z - 8, oncoming, !oncoming && Math.random() < 0.55);
      this._addTrain(blocked[1], z - 8, false, false);
      // Place a jump/roll barrier inside the open lane occasionally at higher speeds
      if (intensity > 0.35) {
        this._addObstacle(Math.random() < 0.5 ? 'barrier' : 'highBarrier', open, z - 4);
      }
      this._coinLine(open, z + 4, 6, 3.0, 0.75);
      this.nextPatternZ = z - 42;
    } else if (pattern === 3) {
      // Oncoming Express Thriller!
      const expressLane = randInt(0, 2);
      this._addTrain(expressLane, z - 28, true, false);
      const safeLane = (expressLane + (Math.random() < 0.5 ? 1 : 2)) % 3;
      this._coinLine(safeLane, z + 2, 6, 3.0, 0.75);
      if (Math.random() < 0.45) {
        const thirdLane = [0, 1, 2].find((l) => l !== expressLane && l !== safeLane);
        this._addObstacle('barrier', thirdLane, z);
        this._coinArc(thirdLane, z + 4, 5, 2.4, 0.75, 2.0);
      }
      this.nextPatternZ = z - 44;
    } else if (pattern === 4) {
      // Rooftop Transfer! Two staggered trains you can hop between
      const l1 = randInt(0, 1);
      const l2 = l1 + 1;
      this._addTrain(l1, z - 6, false, true);
      this._addTrain(l2, z - 22, false, false);
      this._coinLine(l1, z - 2, 4, 3.0, TRAIN_HEIGHT + 0.9);
      this._coinLine(l2, z - 18, 4, 3.0, TRAIN_HEIGHT + 0.9);
      this._addCoin(2 - l1 === l2 ? 0 : 2, z - 10, 0.75, true);
      this.nextPatternZ = z - 48;
    } else if (pattern === 5) {
      // High Barrier Wall (all 3 lanes rollable or 2 roll + 1 jump)
      const jumpLane = randInt(0, 2);
      [0, 1, 2].forEach((l) => {
        this._addObstacle(l === jumpLane ? 'barrier' : 'highBarrier', l, z);
      });
      this._coinLine(jumpLane, z + 4, 4, 2.6, 2.2);
      this._coinLine((jumpLane + 1) % 3, z + 4, 3, 2.6, 0.55);
      this.nextPatternZ = z - 30;
    } else {
      // Coin Bonanza S-curve / Golden lane
      for (let i = 0; i < 9; i++) {
        const lane = [0, 1, 2, 1, 0, 1, 2, 1, 0][i];
        this._addCoin(lane, z - i * 3.0, 0.75, i === 4);
      }
      if (Math.random() < 0.65) {
        this._addPowerup(1, z - 14, 1.25);
      }
      this.nextPatternZ = z - 34;
    }

    // Occasional extra power-up spawn
    if (this.patternCount % 4 === 0 && Math.random() < 0.65) {
      this._addPowerup(randInt(0, 2), z + 10, 1.3);
    }

    // Word Hunt letter spawning
    this.nextLetterCooldown--;
    if (this.letterQueue.length > 0 && this.nextLetterCooldown <= 0) {
      this._addLetter(randInt(0, 2), z + 12, 1.3);
      this.nextLetterCooldown = randInt(3, 5);
    }
  }

  // Smooth flying coin pull when Magnet is active
  pullCoinsToward(playerX, playerY, range, dt, onCollect) {
    for (let i = this.coins.length - 1; i >= 0; i--) {
      const c = this.coins[i];
      if (!c.alive) continue;
      const dx = playerX - c.mesh.position.x;
      const dy = (playerY + 1.0) - c.mesh.position.y;
      const dz = -c.mesh.position.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist < range) {
        c.magnetized = true;
        const speed = Math.min(1, dt * 16);
        c.mesh.position.x += dx * speed;
        c.mesh.position.y += dy * speed;
        c.mesh.position.z += dz * speed;
        c.z = c.mesh.position.z;
        if (dist < 1.35) {
          c.alive = false;
          this.scene.remove(c.mesh);
          this.coins.splice(i, 1);
          onCollect(c);
        }
      }
    }
  }

  // Clear obstacles close ahead (when hoverboard shatters!)
  clearAhead(maxZ = -26) {
    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const o = this.obstacles[i];
      if (o.z > maxZ && o.z < 12) {
        this.scene.remove(o.mesh);
        this.obstacles.splice(i, 1);
      }
    }
  }

  dispose() {
    this.segments.forEach((s) => this.scene.remove(s));
    this.obstacles.forEach((o) => this.scene.remove(o.mesh));
    this.coins.forEach((c) => this.scene.remove(c.mesh));
    this.powerups.forEach((p) => this.scene.remove(p.mesh));
    this.letters.forEach((l) => this.scene.remove(l.mesh));
    this.segments = [];
    this.obstacles = [];
    this.coins = [];
    this.powerups = [];
    this.letters = [];
  }
}
