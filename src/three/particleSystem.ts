import * as THREE from 'three';

interface Particle {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  color: THREE.Color;
  life: number;
  maxLife: number;
  size: number;
  gravity: number;
}

const MAX_PARTICLES = 180;
const _dummy = new THREE.Object3D();

/**
 * Pooled 3D particle bursts for captures, promotions, and victory confetti.
 * Zero per-frame allocations in update loop.
 */
export class ParticleBurstSystem {
  public readonly mesh: THREE.InstancedMesh;
  private particles: Particle[] = [];
  private cursor = 0;

  constructor(scene: THREE.Scene) {
    const geo = new THREE.OctahedronGeometry(0.08, 0);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.25,
      metalness: 0.35,
      emissive: 0x222222,
    });

    this.mesh = new THREE.InstancedMesh(geo, mat, MAX_PARTICLES);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;

    const zeroColor = new THREE.Color(0xffffff);
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        color: new THREE.Color(0xffd700),
        life: 0,
        maxLife: 1,
        size: 1,
        gravity: 9,
      });
      _dummy.position.set(0, -50, 0);
      _dummy.scale.setScalar(0);
      _dummy.updateMatrix();
      this.mesh.setMatrixAt(i, _dummy.matrix);
      this.mesh.setColorAt(i, zeroColor);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    scene.add(this.mesh);
  }

  public emitBurst(
    origin: THREE.Vector3,
    palette: number[],
    count = 26,
    speed = 4.2,
  ): void {
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.cursor];
      this.cursor = (this.cursor + 1) % MAX_PARTICLES;

      p.active = true;
      p.pos.copy(origin);
      p.pos.y += 0.45;

      const angle = Math.random() * Math.PI * 2;
      const elev = 0.35 + Math.random() * 0.85;
      const spd = speed * (0.55 + Math.random() * 0.65);

      p.vel.set(
        Math.cos(angle) * Math.cos(elev) * spd,
        Math.sin(elev) * spd + 1.4,
        Math.sin(angle) * Math.cos(elev) * spd,
      );
      p.color.setHex(palette[i % palette.length]);
      p.life = 0;
      p.maxLife = 0.55 + Math.random() * 0.45;
      p.size = 0.7 + Math.random() * 0.85;
      p.gravity = 9.5;
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  public update(dt: number): void {
    let anyUpdated = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;

      anyUpdated = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        _dummy.position.set(0, -50, 0);
        _dummy.scale.setScalar(0);
        _dummy.updateMatrix();
        this.mesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }

      p.vel.y -= p.gravity * dt;
      p.pos.addScaledVector(p.vel, dt);
      if (p.pos.y < 0.08) {
        p.pos.y = 0.08;
        p.vel.y *= -0.45;
        p.vel.x *= 0.8;
        p.vel.z *= 0.8;
      }

      const t = p.life / p.maxLife;
      const scale = p.size * (1 - t * t);
      _dummy.position.copy(p.pos);
      _dummy.rotation.set(p.life * 6, p.life * 4.5, p.life * 3);
      _dummy.scale.setScalar(Math.max(0.01, scale));
      _dummy.updateMatrix();

      this.mesh.setMatrixAt(i, _dummy.matrix);
      this.mesh.setColorAt(i, p.color);
    }

    if (anyUpdated) {
      this.mesh.instanceMatrix.needsUpdate = true;
      if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    }
  }

  public dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
