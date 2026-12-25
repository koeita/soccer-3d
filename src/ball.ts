import * as THREE from 'three';
import { BALL_RADIUS, GOAL_CONFIG, PITCH_BOUNDS } from './types';

function createBallTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Classic dark pentagon-like soccer ball patches
  ctx.fillStyle = '#111827';
  const spots: Array<[number, number, number]> = [
    [64, 64, 28],
    [192, 64, 28],
    [320, 64, 28],
    [448, 64, 28],
    [128, 128, 30],
    [256, 128, 30],
    [384, 128, 30],
    [64, 192, 28],
    [192, 192, 28],
    [320, 192, 28],
    [448, 192, 28],
  ];

  for (const [cx, cy, r] of spots) {
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5 - Math.PI / 2;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface BallUpdateCallbacks {
  onBounce?: (impactSpeed: number) => void;
  onPostHit?: () => void;
}

export class SoccerBall {
  public readonly mesh: THREE.Mesh;
  public readonly position = new THREE.Vector3(0, BALL_RADIUS, -11.2);
  public readonly prevPosition = new THREE.Vector3(0, BALL_RADIUS, -11.2);
  public readonly velocity = new THREE.Vector3();
  public spinY = 0; // Curve spin (Magnus effect)
  public topSpin = 0; // Positive = dips faster (finesse/topspin), negative = floats (chip/backspin)

  private trailLine: THREE.Line;
  private trailPositions: Float32Array;
  private readonly trailMaxPoints = 18;
  private trailPoints: THREE.Vector3[] = [];

  constructor(scene: THREE.Scene) {
    const geo = new THREE.SphereGeometry(BALL_RADIUS, 24, 24);
    const mat = new THREE.MeshStandardMaterial({
      map: createBallTexture(),
      roughness: 0.34,
      metalness: 0.06,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.castShadow = true;
    this.mesh.position.copy(this.position);
    scene.add(this.mesh);

    // Subtle aerodynamic shot trail for high-speed kicks
    this.trailPositions = new Float32Array(this.trailMaxPoints * 3);
    const trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute('position', new THREE.BufferAttribute(this.trailPositions, 3));
    const trailMat = new THREE.LineBasicMaterial({
      color: 0xf8fafc,
      transparent: true,
      opacity: 0.42,
    });
    this.trailLine = new THREE.Line(trailGeo, trailMat);
    this.trailLine.frustumCulled = false;
    scene.add(this.trailLine);
  }

  public clearTrail(): void {
    this.trailPoints = [];
    this.trailLine.visible = false;
  }

  public placeAt(x: number, z: number): void {
    this.position.set(x, BALL_RADIUS, z);
    this.prevPosition.copy(this.position);
    this.velocity.set(0, 0, 0);
    this.spinY = 0;
    this.topSpin = 0;
    this.mesh.position.copy(this.position);
    this.clearTrail();
  }

  public kick(
    dir: THREE.Vector3,
    speed: number,
    loft: number,
    curveSpin = 0,
    topSpin = 0,
    trailColor = 0xf8fafc
  ): void {
    this.velocity.set(dir.x * speed, loft, dir.z * speed);
    this.spinY = curveSpin;
    this.topSpin = topSpin;
    (this.trailLine.material as THREE.LineBasicMaterial).color.setHex(trailColor);
  }

  public update(dt: number, callbacks: BallUpdateCallbacks = {}): void {
    this.prevPosition.copy(this.position);

    const gravity = -19.5;
    const isAirborne = this.position.y > BALL_RADIUS + 0.015 || this.velocity.y > 0.05;

    if (isAirborne) {
      // Topspin makes finesse shots dip cleanly; backspin gives chip shots gentle hangtime
      const effectiveGravity = gravity - this.topSpin * 2.4;
      this.velocity.y += effectiveGravity * dt;

      // Air drag
      const airDrag = Math.max(0, 1 - 0.16 * dt);
      this.velocity.x *= airDrag;
      this.velocity.z *= airDrag;

      // Magnus curve force perpendicular to horizontal velocity
      if (Math.abs(this.spinY) > 0.01) {
        const magnus = 0.34 * this.spinY;
        const ax = -this.velocity.z * magnus;
        const az = this.velocity.x * magnus;
        this.velocity.x += ax * dt;
        this.velocity.z += az * dt;
        this.spinY *= Math.max(0, 1 - 0.3 * dt);
      }
      this.topSpin *= Math.max(0, 1 - 0.35 * dt);
    } else {
      // Grass rolling friction
      const friction = Math.max(0, 1 - 1.45 * dt);
      this.velocity.x *= friction;
      this.velocity.z *= friction;
      this.spinY *= Math.max(0, 1 - 2.0 * dt);
      this.topSpin = 0;
      if (Math.hypot(this.velocity.x, this.velocity.z) < 0.06) {
        this.velocity.x = 0;
        this.velocity.z = 0;
      }
    }

    // Integrate position
    this.position.addScaledVector(this.velocity, dt);

    // Ground bounce
    if (this.position.y < BALL_RADIUS) {
      this.position.y = BALL_RADIUS;
      if (this.velocity.y < -1.2) {
        callbacks.onBounce?.(Math.abs(this.velocity.y));
        const bounceFactor = this.topSpin < -0.5 ? 0.42 : 0.56;
        const horizDamp = this.topSpin < -0.5 ? 0.72 : 0.88;
        this.velocity.y = -this.velocity.y * bounceFactor;
        this.velocity.x *= horizDamp;
        this.velocity.z *= horizDamp;
      } else {
        this.velocity.y = 0;
      }
    }

    // Goal post, crossbar, and net collisions
    this.handleGoalCollisions(callbacks);

    // Pitch outer wall bounds
    if (this.position.x < PITCH_BOUNDS.minX) {
      this.position.x = PITCH_BOUNDS.minX;
      this.velocity.x = -this.velocity.x * 0.5;
    } else if (this.position.x > PITCH_BOUNDS.maxX) {
      this.position.x = PITCH_BOUNDS.maxX;
      this.velocity.x = -this.velocity.x * 0.5;
    }

    if (this.position.z > PITCH_BOUNDS.maxZ) {
      this.position.z = PITCH_BOUNDS.maxZ;
      this.velocity.z = -this.velocity.z * 0.5;
    } else if (this.position.z < PITCH_BOUNDS.minZ) {
      this.position.z = PITCH_BOUNDS.minZ;
      this.velocity.z = -this.velocity.z * 0.4;
    }

    // Visual rolling & Magnus spin rotation
    const speedXZ = Math.hypot(this.velocity.x, this.velocity.z);
    if (speedXZ > 0.01) {
      const axis = new THREE.Vector3(this.velocity.z, 0, -this.velocity.x).normalize();
      const angle = (speedXZ * dt) / BALL_RADIUS;
      this.mesh.rotateOnWorldAxis(axis, angle);
    }
    if (Math.abs(this.spinY) > 0.05) {
      this.mesh.rotateOnWorldAxis(new THREE.Vector3(0, 1, 0), this.spinY * 8.5 * dt);
    }

    this.mesh.position.copy(this.position);

    // Update subtle shot trail when moving fast
    const totalSpeed = this.velocity.length();
    if (totalSpeed > 11.5) {
      this.trailPoints.push(this.position.clone());
      if (this.trailPoints.length > this.trailMaxPoints) {
        this.trailPoints.shift();
      }
      this.trailLine.visible = this.trailPoints.length > 1;
      for (let i = 0; i < this.trailMaxPoints; i++) {
        const pt = this.trailPoints[Math.min(i, this.trailPoints.length - 1)] ?? this.position;
        this.trailPositions[i * 3] = pt.x;
        this.trailPositions[i * 3 + 1] = pt.y;
        this.trailPositions[i * 3 + 2] = pt.z;
      }
      this.trailLine.geometry.attributes.position.needsUpdate = true;
      (this.trailLine.material as THREE.LineBasicMaterial).opacity = Math.min(
        0.48,
        (totalSpeed - 11.5) * 0.03
      );
    } else if (this.trailPoints.length > 0) {
      this.trailPoints.shift();
      if (this.trailPoints.length <= 1) {
        this.clearTrail();
      } else {
        for (let i = 0; i < this.trailMaxPoints; i++) {
          const pt = this.trailPoints[Math.min(i, this.trailPoints.length - 1)];
          this.trailPositions[i * 3] = pt.x;
          this.trailPositions[i * 3 + 1] = pt.y;
          this.trailPositions[i * 3 + 2] = pt.z;
        }
        this.trailLine.geometry.attributes.position.needsUpdate = true;
      }
    }
  }

  private handleGoalCollisions(callbacks: BallUpdateCallbacks): void {
    const { z, width, height, depth, postRadius } = GOAL_CONFIG;
    const halfW = width / 2;
    const hitDist = BALL_RADIUS + postRadius;

    // Left & Right front posts (vertical cylinders)
    for (const postX of [-halfW, halfW]) {
      if (this.position.y <= height + BALL_RADIUS) {
        const dx = this.position.x - postX;
        const dz = this.position.z - z;
        const dist = Math.hypot(dx, dz);
        if (dist < hitDist && dist > 0.0001) {
          const nx = dx / dist;
          const nz = dz / dist;
          this.position.x = postX + nx * hitDist;
          this.position.z = z + nz * hitDist;
          const dot = this.velocity.x * nx + this.velocity.z * nz;
          if (dot < 0) {
            this.velocity.x -= 1.75 * dot * nx;
            this.velocity.z -= 1.75 * dot * nz;
            callbacks.onPostHit?.();
          }
        }
      }
    }

    // Crossbar (horizontal cylinder along X at y = height, z = GOAL_CONFIG.z)
    if (Math.abs(this.position.x) <= halfW + BALL_RADIUS) {
      const dy = this.position.y - height;
      const dz = this.position.z - z;
      const dist = Math.hypot(dy, dz);
      if (dist < hitDist && dist > 0.0001) {
        const ny = dy / dist;
        const nz = dz / dist;
        this.position.y = height + ny * hitDist;
        this.position.z = z + nz * hitDist;
        const dot = this.velocity.y * ny + this.velocity.z * nz;
        if (dot < 0) {
          this.velocity.y -= 1.75 * dot * ny;
          this.velocity.z -= 1.75 * dot * nz;
          callbacks.onPostHit?.();
        }
      }
    }

    // Inside goal net damping (back, sides, top)
    const insideGoalX = Math.abs(this.position.x) < halfW;
    const insideGoalZ = this.position.z < z && this.position.z > z - depth - 0.5;
    const insideGoalY = this.position.y < height;

    if (insideGoalX && insideGoalZ && insideGoalY) {
      // Back net
      if (this.position.z < z - depth + BALL_RADIUS) {
        this.position.z = z - depth + BALL_RADIUS;
        this.velocity.z = -this.velocity.z * 0.22;
        this.velocity.x *= 0.5;
        this.velocity.y *= 0.5;
      }
      // Side nets
      if (this.position.x < -halfW + BALL_RADIUS) {
        this.position.x = -halfW + BALL_RADIUS;
        this.velocity.x = -this.velocity.x * 0.25;
      } else if (this.position.x > halfW - BALL_RADIUS) {
        this.position.x = halfW - BALL_RADIUS;
        this.velocity.x = -this.velocity.x * 0.25;
      }
      // Top net
      if (this.position.y > height - BALL_RADIUS) {
        this.position.y = height - BALL_RADIUS;
        this.velocity.y = -Math.abs(this.velocity.y) * 0.25;
      }
    }
  }
}
