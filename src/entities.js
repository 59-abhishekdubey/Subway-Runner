// ============================================================
// SUBWAY RUNNER v2 — Articulated 3D Entity Builders
// Named limb pivots (no fragile child-index hacks!)
// ============================================================

import * as THREE from 'three';
import { LANE_WIDTH, LANES, TRACK_SEG_LEN, TRAIN_HEIGHT, TRAIN_LEN } from './data.js';

function mat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: opts.roughness ?? 0.68,
    metalness: opts.metalness ?? 0.08,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.ei ?? 0,
    map: opts.map ?? null,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1,
  });
}

function box(w, h, d, material) {
  return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
}

// ── CHARACTER MESH WITH NAMED RIG ───────────────────────────
export function buildCharacterRig(charData, boardData) {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  bodyPivot.name = 'bodyPivot';
  root.add(bodyPivot);

  const pc = mat(charData.color, { roughness: 0.55 });
  const sc = mat(charData.secondary, { roughness: 0.72 });
  const ac = mat(charData.accent, { roughness: 0.35, emissive: charData.accent, ei: 0.32 });
  const skin = mat(charData.skinColor, { roughness: 0.62 });
  const shoeMat = mat(0xf8fafc, { roughness: 0.45 });
  const shoeSole = mat(charData.accent, { roughness: 0.4, emissive: charData.accent, ei: 0.25 });

  // Torso (jacket / hoodie)
  const torso = box(0.76, 0.9, 0.48, pc);
  torso.position.y = 1.18;
  torso.castShadow = true;
  bodyPivot.add(torso);

  // Accent chest stripe / zipper
  const stripe = box(0.78, 0.14, 0.5, ac);
  stripe.position.y = 1.38;
  bodyPivot.add(stripe);
  const zip = box(0.08, 0.86, 0.5, mat(0x0f172a));
  zip.position.y = 1.18;
  bodyPivot.add(zip);

  // Backpack + spray can on back (+Z faces camera when running toward -Z)
  const pack = box(0.56, 0.64, 0.26, mat(0x78350f, { roughness: 0.8 }));
  pack.position.set(0, 1.2, 0.32);
  pack.castShadow = true;
  bodyPivot.add(pack);
  const spray = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.28, 8), ac);
  spray.position.set(0.18, 1.0, 0.46);
  spray.rotation.x = 0.25;
  bodyPivot.add(spray);

  // Head pivot
  const headGroup = new THREE.Group();
  headGroup.position.y = 1.9;
  bodyPivot.add(headGroup);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 12), skin);
  head.castShadow = true;
  headGroup.add(head);

  // Hair base
  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.335, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
    mat(charData.hairColor, { roughness: 0.85 })
  );
  hair.position.y = 0.02;
  headGroup.add(hair);

  // Distinct headgear per character
  const hatMat = mat(charData.hatColor, { roughness: 0.55 });
  if (charData.bodyStyle === 'cap') {
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.34, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5),
      hatMat
    );
    cap.position.y = 0.06;
    headGroup.add(cap);
    // Backwards cap brim (+Z facing camera)
    const brim = box(0.46, 0.06, 0.3, hatMat);
    brim.position.set(0, 0.08, 0.34);
    brim.rotation.x = 0.12;
    headGroup.add(brim);
  } else if (charData.bodyStyle === 'beanie') {
    const beanie = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.32, 10), hatMat);
    beanie.position.y = 0.2;
    headGroup.add(beanie);
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), ac);
    pom.position.y = 0.38;
    headGroup.add(pom);
  } else if (charData.bodyStyle === 'visor') {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.12, 12), hatMat);
    band.position.y = 0.1;
    headGroup.add(band);
    const brim = box(0.52, 0.05, 0.26, ac);
    brim.position.set(0, 0.08, -0.32);
    headGroup.add(brim);
  } else if (charData.bodyStyle === 'mohawk') {
    for (let i = -1; i <= 2; i++) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.38, 6), hatMat);
      spike.position.set(0, 0.35 - Math.abs(i) * 0.04, i * 0.14);
      spike.rotation.x = i * 0.22;
      headGroup.add(spike);
    }
  }

  // Arms (pivoted at shoulder)
  const makeArm = (x) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 1.5, 0);
    const arm = box(0.22, 0.62, 0.22, pc);
    arm.position.y = -0.26;
    arm.castShadow = true;
    pivot.add(arm);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), skin);
    hand.position.y = -0.6;
    pivot.add(hand);
    bodyPivot.add(pivot);
    return pivot;
  };
  const armL = makeArm(-0.5);
  const armR = makeArm(0.5);

  // Legs (pivoted at hip)
  const makeLeg = (x) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.74, 0);
    const leg = box(0.27, 0.56, 0.27, sc);
    leg.position.y = -0.28;
    leg.castShadow = true;
    pivot.add(leg);
    const shoe = box(0.3, 0.18, 0.42, shoeMat);
    shoe.position.set(0, -0.62, -0.06);
    shoe.castShadow = true;
    pivot.add(shoe);
    const sole = box(0.32, 0.06, 0.44, shoeSole);
    sole.position.set(0, -0.71, -0.06);
    sole.name = 'sole';
    pivot.add(sole);
    bodyPivot.add(pivot);
    return { pivot, sole, shoe };
  };
  const legL = makeLeg(-0.2);
  const legR = makeLeg(0.2);

  // ── 3D HOVERBOARD UNDER FEET ──────────────────────────────
  const boardGroup = new THREE.Group();
  const boardDeck = box(0.88, 0.11, 2.05, mat(boardData.color, {
    roughness: 0.25, metalness: 0.4, emissive: boardData.color, ei: 0.35,
  }));
  boardDeck.position.y = 0.09;
  boardGroup.add(boardDeck);
  const boardTrim = box(0.94, 0.06, 2.1, mat(boardData.trim, { roughness: 0.4 }));
  boardTrim.position.y = 0.06;
  boardGroup.add(boardTrim);
  const boardGlow = new THREE.Mesh(
    new THREE.RingGeometry(0.65, 1.05, 24),
    new THREE.MeshBasicMaterial({ color: boardData.glow, transparent: true, opacity: 0.55, side: THREE.DoubleSide })
  );
  boardGlow.rotation.x = -Math.PI / 2;
  boardGlow.position.y = 0.03;
  boardGroup.add(boardGlow);
  boardGroup.visible = false;
  root.add(boardGroup);

  // ── 3D JETPACK (visible while flying!) ───────────────────
  const jetpackGroup = new THREE.Group();
  const tankMat = mat(0xf97316, { roughness: 0.3, metalness: 0.5, emissive: 0xc2410c, ei: 0.25 });
  [-0.2, 0.2].forEach((tx) => {
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.72, 10), tankMat);
    tank.position.set(tx, 1.25, 0.42);
    jetpackGroup.add(tank);
    const nozzle = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.26, 8), mat(0x334155, { metalness: 0.7 }));
    nozzle.position.set(tx, 0.85, 0.42);
    jetpackGroup.add(nozzle);
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.11, 0.58, 8),
      new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.9 })
    );
    flame.rotation.x = Math.PI;
    flame.position.set(tx, 0.54, 0.42);
    jetpackGroup.add(flame);
  });
  jetpackGroup.visible = false;
  bodyPivot.add(jetpackGroup);

  // ── 3D U-MAGNET (hovers above shoulder) ───────────────────
  const magnetGroup = new THREE.Group();
  const magRed = mat(0xef4444, { emissive: 0xef4444, ei: 0.4 });
  const magBlue = mat(0x3b82f6, { emissive: 0x3b82f6, ei: 0.4 });
  const magArc = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.06, 8, 16, Math.PI), magRed);
  magArc.rotation.z = Math.PI;
  magArc.position.set(0, 2.58, 0);
  magnetGroup.add(magArc);
  const tipL = box(0.12, 0.16, 0.12, magBlue); tipL.position.set(-0.24, 2.48, 0); magnetGroup.add(tipL);
  const tipR = box(0.12, 0.16, 0.12, magBlue); tipR.position.set(0.24, 2.48, 0); magnetGroup.add(tipR);
  magnetGroup.visible = false;
  bodyPivot.add(magnetGroup);

  // Shield aura ring (for hoverboard / Spike perk / invincibility)
  const shieldSphere = new THREE.Mesh(
    new THREE.SphereGeometry(1.18, 14, 14),
    new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0, wireframe: true })
  );
  shieldSphere.position.y = 1.05;
  root.add(shieldSphere);

  return {
    root,
    bodyPivot,
    headGroup,
    armL,
    armR,
    legL,
    legR,
    boardGroup,
    boardDeck,
    boardGlow,
    jetpackGroup,
    magnetGroup,
    shieldSphere,
    defaultSoleColor: charData.accent,
  };
}

// ── INSPECTOR + GUARD DOG ───────────────────────────────────
export function buildInspectorDuo() {
  const group = new THREE.Group();

  // Inspector
  const cop = new THREE.Group();
  const uni = mat(0x1e40af, { roughness: 0.65 });
  const dark = mat(0x0f172a, { roughness: 0.7 });
  const skin = mat(0xf4c39c, { roughness: 0.6 });

  const body = box(0.95, 1.05, 0.62, uni);
  body.position.y = 1.2; body.castShadow = true; cop.add(body);
  const belt = box(0.98, 0.14, 0.64, dark);
  belt.position.y = 0.85; cop.add(belt);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.35, 10, 10), skin);
  head.position.y = 2.02; cop.add(head);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.38, 0.24, 10), dark);
  cap.position.y = 2.34; cop.add(cap);
  const badge = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), mat(0xfacc15, { emissive: 0xfacc15, ei: 0.6 }));
  badge.position.set(0, 2.36, -0.35); cop.add(badge);

  const armL = box(0.24, 0.68, 0.24, uni); armL.position.set(-0.62, 1.25, 0); cop.add(armL);
  const armR = box(0.24, 0.68, 0.24, uni); armR.position.set(0.62, 1.25, 0); cop.add(armR);
  const legL = box(0.3, 0.7, 0.3, dark); legL.position.set(-0.22, 0.38, 0); cop.add(legL);
  const legR = box(0.3, 0.7, 0.3, dark); legR.position.set(0.22, 0.38, 0); cop.add(legR);
  cop.position.x = -0.35;
  group.add(cop);

  // Guard Dog
  const dog = new THREE.Group();
  const fur = mat(0x92400e, { roughness: 0.82 });
  const dogBody = box(0.46, 0.38, 0.86, fur);
  dogBody.position.y = 0.48; dogBody.castShadow = true; dog.add(dogBody);
  const dogHead = box(0.36, 0.32, 0.38, fur);
  dogHead.position.set(0, 0.68, -0.5); dog.add(dogHead);
  const earL = box(0.09, 0.2, 0.12, mat(0x451a03)); earL.position.set(-0.14, 0.88, -0.44); dog.add(earL);
  const earR = box(0.09, 0.2, 0.12, mat(0x451a03)); earR.position.set(0.14, 0.88, -0.44); dog.add(earR);
  const tail = box(0.1, 0.1, 0.32, fur); tail.position.set(0, 0.64, 0.52); tail.rotation.x = 0.45; dog.add(tail);
  dog.position.set(0.85, 0, -0.6);
  group.add(dog);

  return { group, cop, armL, armR, legL, legR, dog, tail };
}

// ── TRACK SEGMENT ───────────────────────────────────────────
export function buildTrackSegment(theme, tex, segIndex = 0) {
  const g = new THREE.Group();
  const totalW = LANE_WIDTH * 3 + 1.6;

  // Textured ballast track bed
  const track = box(totalW, 0.4, TRACK_SEG_LEN, mat(0xffffff, { map: tex.track, roughness: 0.94 }));
  track.position.y = -0.2;
  track.receiveShadow = true;
  g.add(track);

  // Wooden railroad ties
  const tieMat = mat(theme.tieColor, { roughness: 0.9 });
  const tieCount = 12;
  for (let i = 0; i < tieCount; i++) {
    const tie = box(totalW - 0.6, 0.08, 0.34, tieMat);
    tie.position.set(0, 0.02, -TRACK_SEG_LEN / 2 + i * (TRACK_SEG_LEN / tieCount) + 1.5);
    tie.receiveShadow = true;
    g.add(tie);
  }

  // Gleaming steel rails (2 per lane)
  const railMat = mat(theme.railColor, { roughness: 0.32, metalness: 0.72 });
  LANES.forEach((lx) => {
    [-0.78, 0.78].forEach((offset) => {
      const rail = box(0.11, 0.12, TRACK_SEG_LEN, railMat);
      rail.position.set(lx + offset, 0.09, 0);
      g.add(rail);
    });
  });

  // Subtle lane divider lines
  const divMat = mat(theme.laneLineColor, {
    roughness: 0.5,
    emissive: theme.isNight ? theme.laneLineColor : 0x000000,
    ei: theme.isNight ? 0.35 : 0,
  });
  [-LANE_WIDTH / 2, LANE_WIDTH / 2].forEach((dx) => {
    const div = box(0.08, 0.03, TRACK_SEG_LEN, divMat);
    div.position.set(dx, 0.015, 0);
    g.add(div);
  });

  // Side embankments
  const groundMat = mat(0xffffff, { map: tex.ground, roughness: 0.95 });
  const sideW = 18;
  [-1, 1].forEach((side) => {
    const em = box(sideW, 0.36, TRACK_SEG_LEN, groundMat);
    em.position.set(side * (totalW / 2 + sideW / 2), -0.16, 0);
    em.receiveShadow = true;
    g.add(em);

    // Concrete retaining curb
    const curb = box(0.65, 1.35, TRACK_SEG_LEN, mat(theme.wallColor, { roughness: 0.85 }));
    curb.position.set(side * (totalW / 2 + 0.32), 0.55, 0);
    curb.receiveShadow = true;
    g.add(curb);
  });

  // High-clearance overhead gantry (y = 11.8 so Jetpack at y = 7.4 has HUGE headroom!)
  const archMat = mat(theme.archColor, { roughness: 0.75 });
  const gantryZ = 0;
  [-1, 1].forEach((side) => {
    const pillar = box(0.9, 12.2, 0.9, archMat);
    pillar.position.set(side * (totalW / 2 + 0.9), 6.1, gantryZ);
    pillar.castShadow = true;
    g.add(pillar);
  });
  const topBeam = box(totalW + 2.7, 0.75, 0.85, archMat);
  topBeam.position.set(0, 12.0, gantryZ);
  g.add(topBeam);

  // Overhead station billboard deterministically placed so every world displays its sign
  if (segIndex % 2 === 1) {
    const sign = box(7.8, 1.7, 0.25, mat(0xffffff, {
      map: tex.billboard,
      emissive: theme.isNight ? 0x60a5fa : 0x000000,
      ei: theme.isNight ? 0.28 : 0,
    }));
    sign.position.set(0, 12.0, gantryZ + 0.52);
    g.add(sign);
  }

  // Overhead thin catenary wires
  const wireMat = mat(0x1f2937, { roughness: 0.6 });
  LANES.forEach((lx) => {
    const wire = box(0.04, 0.04, TRACK_SEG_LEN, wireMat);
    wire.position.set(lx, 11.1, 0);
    g.add(wire);
  });

  // Theme props along side embankments (trees / Tokyo lanterns / Paris lamps)
  for (let i = -1; i <= 1; i += 2) {
    const pz = i * 9;
    [-1, 1].forEach((side) => {
      const px = side * (totalW / 2 + 2.3);
      if (theme.propType === 'tree') {
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 2.4, 7), mat(0x713f12));
        trunk.position.set(px, 1.2, pz); g.add(trunk);
        const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(1.45, 0), mat(0x22c55e, { roughness: 0.82 }));
        crown.position.set(px, 3.1, pz); crown.castShadow = true; g.add(crown);
      } else if (theme.propType === 'lantern') {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 4.4, 6), mat(0xbe123c));
        post.position.set(px, 2.2, pz); g.add(post);
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 8), mat(0xf472b6, { emissive: 0xf472b6, ei: 1.1 }));
        bulb.position.set(px, 4.5, pz); g.add(bulb);
      } else {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, 4.8, 6), mat(0x1f2937, { metalness: 0.6 }));
        post.position.set(px, 2.4, pz); g.add(post);
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), mat(0xfef08a, { emissive: 0xfde047, ei: 1.2 }));
        lamp.position.set(px, 4.9, pz); g.add(lamp);
      }
    });
  }

  // Buildings properly oriented facing inward toward the track
  [-1, 1].forEach((side) => {
    const count = 2;
    for (let i = 0; i < count; i++) {
      const w = 6.2 + Math.random() * 4.5;
      const h = 13 + Math.random() * 19;
      const d = 10 + Math.random() * 6;
      const texFacade = tex.buildings[Math.floor(Math.random() * tex.buildings.length)];
      const sideMat = mat(0xffffff, {
        map: texFacade,
        roughness: 0.85,
        emissive: theme.isNight ? 0x2e1065 : 0x000000,
        ei: theme.isNight ? 0.15 : 0,
      });
      const bld = box(w, h, d, sideMat);
      bld.position.set(
        side * (totalW / 2 + 5.6 + w / 2),
        h / 2 - 0.1,
        -TRACK_SEG_LEN / 2 + i * (TRACK_SEG_LEN / 2) + TRACK_SEG_LEN / 4
      );
      g.add(bld);
    }
  });

  return g;
}

// ── OBSTACLE BUILDERS ───────────────────────────────────────
export function buildTrainMesh(theme, tex, oncoming = false) {
  const g = new THREE.Group();
  const w = LANE_WIDTH - 0.36;
  const h = TRAIN_HEIGHT;

  const sideMat = mat(0xffffff, {
    map: oncoming ? tex.trainSideOncoming : tex.trainSide,
    roughness: 0.38,
    metalness: 0.25,
  });
  const frontMat = mat(0xffffff, {
    map: oncoming ? tex.trainFrontOncoming : tex.trainFront,
    roughness: 0.35,
    metalness: 0.2,
    emissive: oncoming ? 0x450a0a : 0x000000,
    ei: oncoming ? 0.2 : 0,
  });
  const roofMat = mat(theme.trainRoof, { roughness: 0.72, metalness: 0.15 });
  const darkMat = mat(0x111827, { roughness: 0.8 });

  // BoxGeometry face order: +x, -x, +y, -y, +z, -z
  const materials = [sideMat, sideMat, roofMat, darkMat, frontMat, frontMat];
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, TRAIN_LEN), materials);
  body.position.y = h / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // AC units on roof for silhouette detail
  [-4.2, 4.2].forEach((az) => {
    const ac = box(1.7, 0.22, 2.2, mat(0x94a3b8, { roughness: 0.5 }));
    ac.position.set(0, h + 0.08, az);
    g.add(ac);
  });

  // Glowing headlight beam cones on oncoming express trains!
  let headlightGroup = null;
  if (oncoming) {
    headlightGroup = new THREE.Group();
    [-0.95, 0.95].forEach((hx) => {
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.26, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xfffde7 })
      );
      bulb.position.set(hx, 0.95, TRAIN_LEN / 2 + 0.12);
      headlightGroup.add(bulb);
      const beam = new THREE.Mesh(
        new THREE.ConeGeometry(1.15, 7.5, 10, 1, true),
        new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.18, side: THREE.DoubleSide })
      );
      beam.rotation.x = Math.PI / 2;
      beam.position.set(hx, 0.9, TRAIN_LEN / 2 + 3.8);
      headlightGroup.add(beam);
    });
    g.add(headlightGroup);
  }

  return { mesh: g, headlightGroup };
}

export function buildRampMesh(tex) {
  const g = new THREE.Group();
  const rampLen = 9.0;
  const angle = Math.atan2(TRAIN_HEIGHT, rampLen);
  const hyp = Math.sqrt(TRAIN_HEIGHT * TRAIN_HEIGHT + rampLen * rampLen);

  const deck = box(LANE_WIDTH - 0.5, 0.22, hyp, mat(0xffffff, {
    map: tex.ramp,
    roughness: 0.5,
    emissive: 0xf59e0b,
    ei: 0.18,
  }));
  deck.rotation.x = -angle;
  deck.position.set(0, TRAIN_HEIGHT / 2 - 0.06, 0);
  deck.castShadow = true;
  deck.receiveShadow = true;
  g.add(deck);

  // Side support wedge so it looks grounded
  const sideMat = mat(0x1e293b, { roughness: 0.8 });
  const pillar = box(LANE_WIDTH - 0.56, TRAIN_HEIGHT * 0.55, 0.4, sideMat);
  pillar.position.set(0, TRAIN_HEIGHT * 0.275, -rampLen * 0.3);
  g.add(pillar);

  return g;
}

export function buildLowBarrier(tex) {
  const g = new THREE.Group();
  const postMat = mat(0x334155, { roughness: 0.55, metalness: 0.4 });
  [-1.2, 1.2].forEach((px) => {
    const post = box(0.22, 1.48, 0.22, postMat);
    post.position.set(px, 0.74, 0);
    post.castShadow = true;
    g.add(post);
    const foot = box(0.32, 0.12, 0.72, postMat);
    foot.position.set(px, 0.06, 0);
    g.add(foot);
  });

  const board = box(2.85, 0.72, 0.24, mat(0xffffff, { map: tex.barrierStripe, roughness: 0.45 }));
  board.position.set(0, 1.02, 0);
  board.castShadow = true;
  g.add(board);

  // Flashing amber warning beacon
  const beacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 8, 8),
    mat(0xfacc15, { emissive: 0xfacc15, ei: 1.2 })
  );
  beacon.position.set(0, 1.56, 0);
  g.add(beacon);

  return g;
}

export function buildHighBarrier(tex) {
  const g = new THREE.Group();
  const postMat = mat(0x1e293b, { roughness: 0.5, metalness: 0.5 });

  // TRUE HOLLOW ARCHWAY underneath (clear y = 0..1.45 to roll straight through!)
  [-1.4, 1.4].forEach((px) => {
    const post = box(0.26, 3.6, 0.28, postMat);
    post.position.set(px, 1.8, 0);
    post.castShadow = true;
    g.add(post);
  });

  const sign = box(3.05, 1.55, 0.28, mat(0xffffff, {
    map: tex.highBarrierSign,
    roughness: 0.45,
    emissive: 0x7f1d1d,
    ei: 0.15,
  }));
  sign.position.set(0, 2.28, 0);
  sign.castShadow = true;
  g.add(sign);

  // Top red strobe beacons
  [-1.25, 1.25].forEach((bx) => {
    const light = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 8, 8),
      mat(0xff1744, { emissive: 0xff1744, ei: 1.4 })
    );
    light.position.set(bx, 3.68, 0);
    g.add(light);
  });

  return g;
}

// ── COLLECTIBLES ────────────────────────────────────────────
export function buildCoinMesh(isGolden = false) {
  const r = isGolden ? 0.5 : 0.36;
  const col = isGolden ? 0xffe066 : 0xffc107;
  const emi = isGolden ? 0xff9f0a : 0xd97706;
  const geo = new THREE.CylinderGeometry(r, r, 0.12, 16);
  const m = new THREE.Mesh(geo, mat(col, { roughness: 0.18, metalness: 0.85, emissive: emi, ei: isGolden ? 0.65 : 0.38 }));
  m.rotation.x = Math.PI / 2;
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(r * 0.72, 0.04, 6, 14),
    mat(0xffffff, { emissive: col, ei: 0.45, roughness: 0.2 })
  );
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.065;
  m.add(rim);
  return m;
}

export function buildPowerupMesh(typeData) {
  const g = new THREE.Group();
  const aura = new THREE.Mesh(
    new THREE.SphereGeometry(0.68, 12, 12),
    mat(typeData.color, { transparent: true, opacity: 0.36, emissive: typeData.color, ei: 0.75 })
  );
  g.add(aura);

  if (typeData.id === 'magnet') {
    const arc = new THREE.Mesh(
      new THREE.TorusGeometry(0.32, 0.1, 8, 16, Math.PI),
      mat(0xef4444, { emissive: 0xef4444, ei: 0.45 })
    );
    arc.rotation.z = Math.PI;
    arc.position.y = 0.1;
    g.add(arc);
    [-0.32, 0.32].forEach((x) => {
      const tip = box(0.18, 0.24, 0.18, mat(0x93c5fd, { emissive: 0x3b82f6, ei: 0.5 }));
      tip.position.set(x, -0.05, 0);
      g.add(tip);
    });
  } else if (typeData.id === 'jetpack') {
    [-0.18, 0.18].forEach((x) => {
      const t = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.65, 10), mat(0xf97316, { emissive: 0xc2410c, ei: 0.4 }));
      t.position.set(x, 0, 0);
      g.add(t);
    });
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.38, 8), mat(0xfde047, { emissive: 0xfde047, ei: 1.0 }));
    flame.rotation.x = Math.PI;
    flame.position.y = -0.45;
    g.add(flame);
  } else if (typeData.id === 'sneakers') {
    const sole = box(0.56, 0.16, 0.85, mat(0xffffff, { emissive: 0x10b981, ei: 0.4 }));
    sole.position.y = -0.15;
    g.add(sole);
    const upper = box(0.46, 0.34, 0.62, mat(0x10b981, { emissive: 0x059669, ei: 0.5 }));
    upper.position.set(0, 0.08, 0.08);
    g.add(upper);
  } else {
    const star = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.42, 0),
      mat(0xfacc15, { emissive: 0xa855f7, ei: 0.8, metalness: 0.6, roughness: 0.2 })
    );
    g.add(star);
  }
  return g;
}

export function buildLetterTokenMesh(letter, texBank) {
  const g = new THREE.Group();
  const faceTex = texBank.getLetterTexture(letter);
  const faceMat = mat(0xffffff, { map: faceTex, emissive: 0xf59e0b, ei: 0.32, roughness: 0.25 });
  const sideMat = mat(0xfbbf24, { emissive: 0xd97706, ei: 0.35, metalness: 0.7, roughness: 0.25 });
  const cube = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 0.95, 0.22),
    [sideMat, sideMat, sideMat, sideMat, faceMat, faceMat]
  );
  g.add(cube);

  const halo = new THREE.Mesh(
    new THREE.RingGeometry(0.62, 0.76, 16),
    new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.6, side: THREE.DoubleSide })
  );
  g.add(halo);
  return g;
}
