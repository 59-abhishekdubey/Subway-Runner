// ============================================================
// SUBWAY RUNNER v2 — Pooled 3D Particle System
// Zero runtime allocations during gameplay.
// ============================================================

import * as THREE from 'three';

const randFloat = (a, b) => Math.random() * (b - a) + a;

export class ParticleSystem {
  constructor(scene, poolSize = 110) {
    this.scene = scene;
    this.pool = [];
    const geo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
    for (let i = 0; i < poolSize; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      scene.add(mesh);
      this.pool.push({
        mesh,
        active: false,
        vx: 0,
        vy: 0,
        vz: 0,
        gravity: 16,
        life: 0,
        maxLife: 0.4,
        scaleStart: 1,
      });
    }
  }

  burst(x, y, z, color = 0xffd700, count = 10, opts = {}) {
    if (opts.reduced) count = Math.min(count, 3);
    const speed = opts.speed ?? 6;
    const life = opts.life ?? 0.42;
    const gravity = opts.gravity ?? 16;
    const scale = opts.scale ?? 1;
    let spawned = 0;

    for (const p of this.pool) {
      if (p.active) continue;
      p.active = true;
      p.life = life * randFloat(0.75, 1.15);
      p.maxLife = p.life;
      p.gravity = gravity;
      p.scaleStart = scale * randFloat(0.65, 1.25);
      p.vx = randFloat(-speed, speed);
      p.vy = randFloat(speed * 0.25, speed * 1.15);
      p.vz = randFloat(-speed, speed) * 0.8 + (opts.vzBias ?? 0);
      p.mesh.position.set(x + randFloat(-0.25, 0.25), y + randFloat(-0.1, 0.2), z + randFloat(-0.25, 0.25));
      p.mesh.rotation.set(randFloat(0, 3), randFloat(0, 3), 0);
      p.mesh.material.color.setHex(color);
      p.mesh.material.opacity = 1;
      p.mesh.scale.setScalar(p.scaleStart);
      p.mesh.visible = true;
      spawned++;
      if (spawned >= count) break;
    }
  }

  emitJetpackTrail(x, y, z, reduced = false) {
    if (reduced) return;
    this.burst(x - 0.22, y + 0.3, z + 0.4, Math.random() > 0.4 ? 0xff7b00 : 0xfde047, 1, {
      speed: 1.5, life: 0.26, gravity: -2, scale: 1.25, vzBias: 10,
    });
    this.burst(x + 0.22, y + 0.3, z + 0.4, Math.random() > 0.4 ? 0xff7b00 : 0xfde047, 1, {
      speed: 1.5, life: 0.26, gravity: -2, scale: 1.25, vzBias: 10,
    });
  }

  emitBoardWake(x, z, color, reduced = false) {
    if (reduced) return;
    this.burst(x, 0.14, z + 0.7, color, 1, {
      speed: 1.4, life: 0.22, gravity: 2, scale: 0.75, vzBias: 8,
    });
  }

  update(dt) {
    for (const p of this.pool) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      p.vy -= p.gravity * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += dt * 7;
      p.mesh.rotation.y += dt * 5;
      const t = p.life / p.maxLife;
      p.mesh.material.opacity = t;
      p.mesh.scale.setScalar(p.scaleStart * t);
    }
  }

  dispose() {
    for (const p of this.pool) {
      this.scene.remove(p.mesh);
      p.mesh.material.dispose();
    }
    this.pool[0]?.mesh.geometry.dispose();
  }
}
