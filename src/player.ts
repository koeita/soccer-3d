import * as THREE from 'three';
import { ArticulatedHuman, createFootballer } from './humanoid';
import { KickType, PITCH_BOUNDS, ShotStyle } from './types';

export class Player {
  public readonly group = new THREE.Group();
  public readonly position = new THREE.Vector3(0, 0, -10);
  public readonly velocity = new THREE.Vector3();
  public facingAngle = 0; // 0 = facing -Z (toward goal)

  private human: ArticulatedHuman;
  private aimArrow: THREE.Group;

  private runPhase = 0;
  private prevStepSin = 0;
  private idleTime = 0;
  private kickAnimTimer = 0;
  private kickAnimDuration = 0.42;
  private lastKickType: KickType = 'shoot';
  private lastShotStyle: ShotStyle = 'normal';
  private chargeRatio = 0;

  // Dynamic body lean & angular velocity for realistic athletic movement
  private angularVel = 0;
  private currentBank = 0;
  private currentForwardLean = 0;
  private prevSpeed = 0;
  private stepTouchTriggered = false;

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

  public triggerKickAnimation(type: KickType = 'shoot', style: ShotStyle = 'normal'): void {
    this.lastKickType = type;
    this.lastShotStyle = style;
    this.kickAnimDuration =
      type === 'pass'
        ? 0.34
        : style === 'power'
          ? 0.5
          : style === 'chip'
            ? 0.36
            : 0.44;
    this.kickAnimTimer = this.kickAnimDuration;
  }

  public setChargeState(ratio: number): void {
    this.chargeRatio = ratio;
  }

  public consumeDribbleStepPulse(): boolean {
    if (this.stepTouchTriggered) {
      this.stepTouchTriggered = false;
      return true;
    }
    return false;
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
    this.angularVel = 0;
    this.currentBank = 0;
    this.currentForwardLean = 0;
    this.prevSpeed = 0;
    this.group.position.copy(this.position);
    this.group.rotation.y = this.facingAngle;
  }

  public update(
    dt: number,
    moveInputX: number,
    moveInputZ: number,
    cameraYaw: number,
    sprint: boolean,
    lookTarget?: THREE.Vector3
  ): void {
    const inputLen = Math.hypot(moveInputX, moveInputZ);
    const maxSpeed = sprint ? 9.8 : 6.4;
    const prevFacing = this.facingAngle;

    if (inputLen > 0.01) {
      const nx = moveInputX / inputLen;
      const nz = moveInputZ / inputLen;
      const mag = Math.min(1, inputLen);

      const cos = Math.cos(cameraYaw);
      const sin = Math.sin(cameraYaw);
      const worldX = nx * cos + nz * sin;
      const worldZ = -nx * sin + nz * cos;

      const targetVx = worldX * maxSpeed * mag;
      const targetVz = worldZ * maxSpeed * mag;

      // Realistic footwork acceleration / deceleration
      const accel = sprint ? 11.5 : 13.5;
      this.velocity.x = THREE.MathUtils.lerp(this.velocity.x, targetVx, Math.min(1, accel * dt));
      this.velocity.z = THREE.MathUtils.lerp(this.velocity.z, targetVz, Math.min(1, accel * dt));

      const targetAngle = Math.atan2(-worldX, -worldZ);
      let diff = targetAngle - this.facingAngle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.facingAngle += diff * Math.min(1, 11 * dt);
    } else {
      const drag = 10.5;
      this.velocity.x = THREE.MathUtils.lerp(this.velocity.x, 0, Math.min(1, drag * dt));
      this.velocity.z = THREE.MathUtils.lerp(this.velocity.z, 0, Math.min(1, drag * dt));
    }

    let deltaAngle = this.facingAngle - prevFacing;
    while (deltaAngle > Math.PI) deltaAngle -= Math.PI * 2;
    while (deltaAngle < -Math.PI) deltaAngle += Math.PI * 2;
    this.angularVel = dt > 0.0001 ? deltaAngle / dt : 0;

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

    this.updatePose(dt, lookTarget);
  }

  private updatePose(dt: number, lookTarget?: THREE.Vector3): void {
    const h = this.human;
    const speed = Math.hypot(this.velocity.x, this.velocity.z);
    const accelScalar = dt > 0.0001 ? (speed - this.prevSpeed) / dt : 0;
    this.prevSpeed = speed;

    const lerpRate = Math.min(1, 14 * dt);
    this.idleTime += dt;

    // Natural head tracking toward ball / goal
    if (lookTarget) {
      const dx = lookTarget.x - this.position.x;
      const dz = lookTarget.z - this.position.z;
      const worldYaw = Math.atan2(-dx, -dz);
      let relYaw = worldYaw - this.facingAngle;
      while (relYaw > Math.PI) relYaw -= Math.PI * 2;
      while (relYaw < -Math.PI) relYaw += Math.PI * 2;
      const clampedHeadYaw = THREE.MathUtils.clamp(relYaw, -0.68, 0.68);
      h.head.rotation.y = THREE.MathUtils.lerp(h.head.rotation.y, clampedHeadYaw, Math.min(1, 8 * dt));
    }

    // 1) Kick animations (instep power shot vs inside pass)
    if (this.kickAnimTimer > 0) {
      this.kickAnimTimer = Math.max(0, this.kickAnimTimer - dt);
      const t = 1 - this.kickAnimTimer / this.kickAnimDuration;

      if (this.lastKickType === 'shoot') {
        // Style-specific shot biomechanics (normal / power / finesse / chip)
        const isPower = this.lastShotStyle === 'power';
        const isFinesse = this.lastShotStyle === 'finesse';
        const isChip = this.lastShotStyle === 'chip';
        const amp = isPower ? 1.18 : isChip ? 0.65 : 1.0;

        let rightHipX: number;
        let rightKneeX: number;
        let torsoLeanZ: number;
        let torsoTwistY: number;
        let pelvisY: number;

        if (t < 0.28) {
          const k = t / 0.28;
          rightHipX = THREE.MathUtils.lerp(-0.1, -1.05 * amp, k);
          rightKneeX = THREE.MathUtils.lerp(-0.2, -1.42 * amp, k);
          torsoLeanZ = THREE.MathUtils.lerp(0, (isFinesse ? 0.22 : 0.14) * amp, k);
          torsoTwistY = THREE.MathUtils.lerp(0, (isFinesse ? -0.5 : -0.38) * amp, k);
          pelvisY = THREE.MathUtils.lerp(0.93, isPower ? 0.84 : 0.87, k);
        } else if (t < 0.56) {
          const k = (t - 0.28) / 0.28;
          const ease = 1 - Math.pow(1 - k, 2.4);
          rightHipX = THREE.MathUtils.lerp(-1.05 * amp, (isChip ? 0.72 : 1.32) * amp, ease);
          rightKneeX = THREE.MathUtils.lerp(-1.42 * amp, isChip ? -0.32 : -0.06, ease);
          torsoLeanZ = THREE.MathUtils.lerp(0.14 * amp, (isFinesse ? 0.36 : 0.28) * amp, ease);
          torsoTwistY = THREE.MathUtils.lerp(-0.38 * amp, (isFinesse ? 0.55 : 0.44) * amp, ease);
          pelvisY = 0.89 + Math.sin(k * Math.PI) * (isPower ? 0.09 : 0.06);
        } else {
          const k = (t - 0.56) / 0.44;
          rightHipX = THREE.MathUtils.lerp((isChip ? 0.72 : 1.32) * amp, 0.12, k);
          rightKneeX = THREE.MathUtils.lerp(isChip ? -0.32 : -0.06, -0.22, k);
          torsoLeanZ = THREE.MathUtils.lerp((isFinesse ? 0.36 : 0.28) * amp, 0, k);
          torsoTwistY = THREE.MathUtils.lerp((isFinesse ? 0.55 : 0.44) * amp, 0, k);
          pelvisY = THREE.MathUtils.lerp(0.92, 0.93, k);
        }

        h.rightHip.rotation.x = rightHipX;
        h.rightHip.rotation.z = isFinesse ? 0.22 : 0.08;
        h.rightHip.rotation.y = isFinesse ? -0.35 : 0;
        h.rightKnee.rotation.x = rightKneeX;

        // Planted support leg (left)
        h.leftHip.rotation.x = -0.24;
        h.leftHip.rotation.z = -0.08;
        h.leftKnee.rotation.x = -0.34;

        // Counter-balance arms (left arm flares out to stabilize power/finesse strike)
        h.leftShoulder.rotation.x = isChip ? 0.4 : 0.72 * amp;
        h.leftShoulder.rotation.z = isChip ? -0.35 : -0.68;
        h.leftElbow.rotation.x = 0.65;
        h.rightShoulder.rotation.x = -0.62 * amp;
        h.rightShoulder.rotation.z = 0.32;
        h.rightElbow.rotation.x = 0.48;

        h.torso.rotation.x = isChip ? 0.08 : isPower ? -0.2 : -0.14;
        h.torso.rotation.y = torsoTwistY;
        h.pelvis.rotation.z = torsoLeanZ;
        h.pelvis.rotation.y = torsoTwistY * 0.45;
        h.pelvis.position.y = pelvisY;
      } else {
        // Inside-foot pass: open right hip outward and push smoothly through ball
        const swing = Math.sin(t * Math.PI);
        const strike = t < 0.35 ? -0.45 * (t / 0.35) : THREE.MathUtils.lerp(-0.45, 0.68, (t - 0.35) / 0.65);
        h.rightHip.rotation.x = strike;
        h.rightHip.rotation.y = -0.58 * swing; // Turn foot outward for inside-of-foot contact
        h.rightHip.rotation.z = 0.18 * swing;
        h.rightKnee.rotation.x = -0.28 * (1 - swing * 0.5);

        h.leftHip.rotation.x = -0.14;
        h.leftKnee.rotation.x = -0.24;

        h.leftShoulder.rotation.x = 0.35;
        h.leftShoulder.rotation.z = -0.35;
        h.leftElbow.rotation.x = 0.55;
        h.rightShoulder.rotation.x = -0.25;
        h.rightShoulder.rotation.z = 0.22;
        h.rightElbow.rotation.x = 0.45;

        h.torso.rotation.x = -0.1;
        h.torso.rotation.y = 0.22 * swing;
        h.pelvis.rotation.z = 0.06 * swing;
        h.pelvis.position.y = 0.91;
      }
      return;
    }

    // 2) Running / Dribbling / Sprinting
    if (speed > 0.25) {
      const intensity = Math.min(1, speed / 9.5);
      this.runPhase += dt * (5.8 + speed * 1.28);

      const stride = Math.sin(this.runPhase);
      const strideOpp = Math.sin(this.runPhase + Math.PI);

      // Detect footstep zero-crossing for realistic dribble touch impulse
      if (this.prevStepSin <= 0 && stride > 0) {
        this.stepTouchTriggered = true;
      }
      this.prevStepSin = stride;

      // Dynamic banking into turns + acceleration forward lean
      const targetBank = THREE.MathUtils.clamp(this.angularVel * speed * 0.011, -0.24, 0.24);
      const targetForwardLean = THREE.MathUtils.clamp(
        -(0.08 + intensity * 0.18 + accelScalar * 0.012),
        -0.34,
        0.04
      );
      this.currentBank = THREE.MathUtils.lerp(this.currentBank, targetBank, Math.min(1, 9 * dt));
      this.currentForwardLean = THREE.MathUtils.lerp(this.currentForwardLean, targetForwardLean, Math.min(1, 9 * dt));

      // Hip swing + subtle charge wind-up bias if charging a shot on the run
      const hipAmp = 0.44 + intensity * 0.52;
      h.leftHip.rotation.x = stride * hipAmp;
      h.rightHip.rotation.x = strideOpp * hipAmp - this.chargeRatio * 0.35;
      h.leftHip.rotation.y = 0;
      h.rightHip.rotation.y = 0;
      h.leftHip.rotation.z = THREE.MathUtils.lerp(h.leftHip.rotation.z, -0.04, lerpRate);
      h.rightHip.rotation.z = THREE.MathUtils.lerp(h.rightHip.rotation.z, 0.04, lerpRate);

      // Phase-shifted knee flexion (high heel lift on sprint)
      const leftKneeBend = Math.max(0, -Math.cos(this.runPhase - 0.38)) * (0.7 + intensity * 0.78);
      const rightKneeBend =
        Math.max(0, -Math.cos(this.runPhase + Math.PI - 0.38)) * (0.7 + intensity * 0.78) +
        this.chargeRatio * 0.32;
      h.leftKnee.rotation.x = -leftKneeBend;
      h.rightKnee.rotation.x = -rightKneeBend;

      // Natural opposing arm drive with bent elbows
      const armAmp = 0.38 + intensity * 0.52;
      h.leftShoulder.rotation.x = strideOpp * armAmp;
      h.rightShoulder.rotation.x = stride * armAmp;
      h.leftShoulder.rotation.z = THREE.MathUtils.lerp(h.leftShoulder.rotation.z, -0.14 - intensity * 0.08, lerpRate);
      h.rightShoulder.rotation.z = THREE.MathUtils.lerp(h.rightShoulder.rotation.z, 0.14 + intensity * 0.08, lerpRate);

      const elbowFlex = 0.62 + intensity * 0.62;
      h.leftElbow.rotation.x = elbowFlex + Math.max(0, strideOpp) * 0.38;
      h.rightElbow.rotation.x = elbowFlex + Math.max(0, stride) * 0.38;

      // Pelvis counter-rotation, banking, and realistic stride bounce
      h.pelvis.rotation.z = this.currentBank + stride * 0.035;
      h.pelvis.rotation.y = -stride * (0.07 + intensity * 0.06);
      h.torso.rotation.x = this.currentForwardLean;
      h.torso.rotation.y = stride * (0.14 + intensity * 0.11);
      h.pelvis.position.y =
        0.92 - this.chargeRatio * 0.05 + Math.abs(Math.cos(this.runPhase)) * (0.032 + intensity * 0.045);
    } else {
      // 3) Idle / Charging stance
      this.currentBank = THREE.MathUtils.lerp(this.currentBank, 0, lerpRate);
      const breath = Math.sin(this.idleTime * 2.4);
      const c = this.chargeRatio;

      h.pelvis.position.y = THREE.MathUtils.lerp(h.pelvis.position.y, 0.93 - c * 0.07 + breath * 0.008, lerpRate);
      h.pelvis.rotation.z = THREE.MathUtils.lerp(h.pelvis.rotation.z, c * 0.1, lerpRate);
      h.pelvis.rotation.y = THREE.MathUtils.lerp(h.pelvis.rotation.y, -c * 0.22, lerpRate);

      h.torso.rotation.x = THREE.MathUtils.lerp(h.torso.rotation.x, -0.05 - c * 0.1, lerpRate);
      h.torso.rotation.y = THREE.MathUtils.lerp(h.torso.rotation.y, -c * 0.28, lerpRate);

      h.leftHip.rotation.x = THREE.MathUtils.lerp(h.leftHip.rotation.x, 0.09 - c * 0.1, lerpRate);
      h.rightHip.rotation.x = THREE.MathUtils.lerp(h.rightHip.rotation.x, -0.07 - c * 0.65, lerpRate);
      h.leftHip.rotation.y = THREE.MathUtils.lerp(h.leftHip.rotation.y, 0, lerpRate);
      h.rightHip.rotation.y = THREE.MathUtils.lerp(h.rightHip.rotation.y, 0, lerpRate);
      h.leftHip.rotation.z = THREE.MathUtils.lerp(h.leftHip.rotation.z, -0.06, lerpRate);
      h.rightHip.rotation.z = THREE.MathUtils.lerp(h.rightHip.rotation.z, 0.06, lerpRate);

      h.leftKnee.rotation.x = THREE.MathUtils.lerp(h.leftKnee.rotation.x, -0.15 - c * 0.16, lerpRate);
      h.rightKnee.rotation.x = THREE.MathUtils.lerp(h.rightKnee.rotation.x, -0.12 - c * 0.85, lerpRate);

      h.leftShoulder.rotation.x = THREE.MathUtils.lerp(h.leftShoulder.rotation.x, 0.06 + c * 0.48, lerpRate);
      h.rightShoulder.rotation.x = THREE.MathUtils.lerp(h.rightShoulder.rotation.x, 0.06 - c * 0.38, lerpRate);
      h.leftShoulder.rotation.z = THREE.MathUtils.lerp(h.leftShoulder.rotation.z, -0.14 - c * 0.35 - breath * 0.015, lerpRate);
      h.rightShoulder.rotation.z = THREE.MathUtils.lerp(h.rightShoulder.rotation.z, 0.14 + c * 0.15 + breath * 0.015, lerpRate);
      h.leftElbow.rotation.x = THREE.MathUtils.lerp(h.leftElbow.rotation.x, 0.35 + c * 0.35, lerpRate);
      h.rightElbow.rotation.x = THREE.MathUtils.lerp(h.rightElbow.rotation.x, 0.35 + c * 0.2, lerpRate);
    }
  }
}
