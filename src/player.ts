import * as THREE from 'three';
import { ArticulatedHuman, createFootballer } from './humanoid';
import { PITCH_BOUNDS } from './types';

export class Player {
  public readonly group = new THREE.Group();
  public readonly position = new THREE.Vector3(0, 0, -10);
  public readonly velocity = new THREE.Vector3();
  public facingAngle = 0; // 0 = facing -Z (toward goal)

  private human: ArticulatedHuman;
  private aimArrow: THREE.Group;

  private runPhase = 0;
  private idleTime = 0;
  private kickAnimTimer = 0;

  constructor(scene: THREE.Scene) {
    this.human = createFootballer({
      primary: '#2563eb',
      secondary: '#1e3a8a',
      shorts: 0xf8fafc,
      socks: '#1d4ed8',
      sockStripe: '#ffffff',
      boot: 0x0f172a,
      bootAccent: 0x38bdf8,
      skin: 0xf0c29e,
      hair: 0x1c1917,
      number: '10',
    });
    this.group.add(this.human.root);

    // Ground aim indicator arrow (points toward -Z in local space)
    this.aimArrow = new THREE.Group();
    const shaftMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
    });
    const shaft = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 2.2), shaftMat);
    shaft.rotation.x = -Math.PI / 2;
    shaft.position.set(0, 0.03, -2.0);
    this.aimArrow.add(shaft);

    const headShape = new THREE.ConeGeometry(0.28, 0.55, 3);
    const arrowHead = new THREE.Mesh(headShape, shaftMat);
    arrowHead.rotation.x = -Math.PI / 2;
    arrowHead.position.set(0, 0.04, -3.35);
    this.aimArrow.add(arrowHead);

    this.group.add(this.aimArrow);
    this.group.position.copy(this.position);
    scene.add(this.group);
  }

  public getForwardVector(out = new THREE.Vector3()): THREE.Vector3 {
    return out.set(-Math.sin(this.facingAngle), 0, -Math.cos(this.facingAngle));
  }

  public triggerKickAnimation(): void {
    this.kickAnimTimer = 0.34;
  }

  public setAimVisible(visible: boolean, powerRatio = 0): void {
    this.aimArrow.visible = visible;
    if (visible) {
      const scaleZ = 0.8 + powerRatio * 1.4;
      this.aimArrow.scale.set(1, 1, scaleZ);
    }
  }

  public reset(): void {
    this.position.set(0, 0, -10);
    this.velocity.set(0, 0, 0);
    this.facingAngle = 0;
    this.group.position.copy(this.position);
    this.group.rotation.y = this.facingAngle;
  }

  public update(
    dt: number,
    moveInputX: number,
    moveInputZ: number,
    cameraYaw: number,
    sprint: boolean
  ): void {
    const inputLen = Math.hypot(moveInputX, moveInputZ);
    const maxSpeed = sprint ? 9.6 : 6.4;

    if (inputLen > 0.01) {
      const nx = moveInputX / inputLen;
      const nz = moveInputZ / inputLen;

      const cos = Math.cos(cameraYaw);
      const sin = Math.sin(cameraYaw);
      const worldX = nx * cos + nz * sin;
      const worldZ = -nx * sin + nz * cos;

      const targetVx = worldX * maxSpeed;
      const targetVz = worldZ * maxSpeed;

      const accel = 14;
      this.velocity.x = THREE.MathUtils.lerp(this.velocity.x, targetVx, Math.min(1, accel * dt));
      this.velocity.z = THREE.MathUtils.lerp(this.velocity.z, targetVz, Math.min(1, accel * dt));

      const targetAngle = Math.atan2(-worldX, -worldZ);
      let diff = targetAngle - this.facingAngle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.facingAngle += diff * Math.min(1, 12 * dt);
    } else {
      const drag = 12;
      this.velocity.x = THREE.MathUtils.lerp(this.velocity.x, 0, Math.min(1, drag * dt));
      this.velocity.z = THREE.MathUtils.lerp(this.velocity.z, 0, Math.min(1, drag * dt));
    }

    this.position.x = THREE.MathUtils.clamp(
      this.position.x + this.velocity.x * dt,
      PITCH_BOUNDS.minX + 1,
      PITCH_BOUNDS.maxX - 1
    );
    this.position.z = THREE.MathUtils.clamp(
      this.position.z + this.velocity.z * dt,
      PITCH_BOUNDS.minZ + 4.5,
      PITCH_BOUNDS.maxZ - 1
    );

    this.group.position.copy(this.position);
    this.group.rotation.y = this.facingAngle;

    this.updatePose(dt);
  }

  private updatePose(dt: number): void {
    const h = this.human;
    const speed = Math.hypot(this.velocity.x, this.velocity.z);
    const lerpRate = Math.min(1, 14 * dt);
    this.idleTime += dt;

    if (this.kickAnimTimer > 0) {
      this.kickAnimTimer = Math.max(0, this.kickAnimTimer - dt);
      const t = 1 - this.kickAnimTimer / 0.34; // 0 -> 1

      // Wind-up (0..0.32) -> strike & follow-through (0.32..1)
      let rightHipX: number;
      let rightKneeX: number;
      if (t < 0.32) {
        const k = t / 0.32;
        rightHipX = THREE.MathUtils.lerp(0, -0.85, k);
        rightKneeX = THREE.MathUtils.lerp(0, -1.25, k);
      } else {
        const k = (t - 0.32) / 0.68;
        const follow = Math.sin(k * Math.PI);
        rightHipX = THREE.MathUtils.lerp(-0.85, 1.15, Math.min(1, k * 1.9)) * (1 - k * 0.35);
        rightKneeX = -0.25 * (1 - follow);
      }

      h.rightHip.rotation.x = rightHipX;
      h.rightKnee.rotation.x = rightKneeX;
      h.leftHip.rotation.x = -0.18;
      h.leftKnee.rotation.x = -0.28;

      // Athletic counter-balance with arms & torso twist
      h.leftShoulder.rotation.x = 0.65;
      h.leftShoulder.rotation.z = -0.35;
      h.leftElbow.rotation.x = 0.75;
      h.rightShoulder.rotation.x = -0.55;
      h.rightShoulder.rotation.z = 0.25;
      h.rightElbow.rotation.x = 0.55;

      h.torso.rotation.x = -0.12;
      h.torso.rotation.y = (t < 0.32 ? -0.28 : 0.32);
      h.pelvis.position.y = 0.91;
      return;
    }

    if (speed > 0.25) {
      const intensity = Math.min(1, speed / 9.2);
      this.runPhase += dt * (5.5 + speed * 1.25);

      const stride = Math.sin(this.runPhase);
      const strideOpp = Math.sin(this.runPhase + Math.PI);

      // Hip swing
      const hipAmp = 0.42 + intensity * 0.48;
      h.leftHip.rotation.x = stride * hipAmp;
      h.rightHip.rotation.x = strideOpp * hipAmp;

      // Realistic knee bend (bends backward during recovery phase)
      const leftKneeBend = Math.max(0, -Math.cos(this.runPhase - 0.35)) * (0.65 + intensity * 0.65);
      const rightKneeBend = Math.max(0, -Math.cos(this.runPhase + Math.PI - 0.35)) * (0.65 + intensity * 0.65);
      h.leftKnee.rotation.x = -leftKneeBend;
      h.rightKnee.rotation.x = -rightKneeBend;

      // Arms swing opposite to legs with bent elbows
      const armAmp = 0.35 + intensity * 0.45;
      h.leftShoulder.rotation.x = strideOpp * armAmp;
      h.rightShoulder.rotation.x = stride * armAmp;
      h.leftShoulder.rotation.z = THREE.MathUtils.lerp(h.leftShoulder.rotation.z, -0.12, lerpRate);
      h.rightShoulder.rotation.z = THREE.MathUtils.lerp(h.rightShoulder.rotation.z, 0.12, lerpRate);

      const elbowFlex = 0.55 + intensity * 0.55;
      h.leftElbow.rotation.x = elbowFlex + Math.max(0, strideOpp) * 0.35;
      h.rightElbow.rotation.x = elbowFlex + Math.max(0, stride) * 0.35;

      // Forward athletic lean, counter-rotation, and subtle vertical bounce
      h.torso.rotation.x = THREE.MathUtils.lerp(h.torso.rotation.x, -(0.08 + intensity * 0.16), lerpRate);
      h.torso.rotation.y = stride * (0.08 + intensity * 0.08);
      h.pelvis.position.y = 0.92 + Math.abs(Math.cos(this.runPhase)) * (0.03 + intensity * 0.035);
    } else {
      // Relaxed athletic ready stance with subtle breathing
      const breath = Math.sin(this.idleTime * 2.4);
      h.pelvis.position.y = THREE.MathUtils.lerp(h.pelvis.position.y, 0.92 + breath * 0.008, lerpRate);
      h.torso.rotation.x = THREE.MathUtils.lerp(h.torso.rotation.x, -0.05, lerpRate);
      h.torso.rotation.y = THREE.MathUtils.lerp(h.torso.rotation.y, 0, lerpRate);

      h.leftHip.rotation.x = THREE.MathUtils.lerp(h.leftHip.rotation.x, 0.08, lerpRate);
      h.rightHip.rotation.x = THREE.MathUtils.lerp(h.rightHip.rotation.x, -0.06, lerpRate);
      h.leftKnee.rotation.x = THREE.MathUtils.lerp(h.leftKnee.rotation.x, -0.14, lerpRate);
      h.rightKnee.rotation.x = THREE.MathUtils.lerp(h.rightKnee.rotation.x, -0.12, lerpRate);

      h.leftShoulder.rotation.x = THREE.MathUtils.lerp(h.leftShoulder.rotation.x, 0.05, lerpRate);
      h.rightShoulder.rotation.x = THREE.MathUtils.lerp(h.rightShoulder.rotation.x, 0.05, lerpRate);
      h.leftShoulder.rotation.z = THREE.MathUtils.lerp(h.leftShoulder.rotation.z, -0.14 - breath * 0.02, lerpRate);
      h.rightShoulder.rotation.z = THREE.MathUtils.lerp(h.rightShoulder.rotation.z, 0.14 + breath * 0.02, lerpRate);
      h.leftElbow.rotation.x = THREE.MathUtils.lerp(h.leftElbow.rotation.x, 0.35, lerpRate);
      h.rightElbow.rotation.x = THREE.MathUtils.lerp(h.rightElbow.rotation.x, 0.35, lerpRate);
    }
  }
}
