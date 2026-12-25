import * as THREE from 'three';
import { SoccerBall } from './ball';
import { ArticulatedHuman, createFootballer } from './humanoid';
import { GOAL_CONFIG } from './types';

type KeeperState = 'ready' | 'diving' | 'recovering';

export class Goalkeeper {
  public readonly human: ArticulatedHuman;
  public readonly group: THREE.Group;
  public readonly position = new THREE.Vector3(0, 0, GOAL_CONFIG.z + 1.25);

  private state: KeeperState = 'ready';
  private stepPhase = 0;
  private diveTimer = 0;
  private diveDuration = 0.62;
  private recoverTimer = 0;
  private saveCooldown = 0;

  private diveStartX = 0;
  private diveTargetX = 0;
  private divePeakY = 0.6;
  private diveDirection = 0; // -1 = dive left (-X), +1 = dive right (+X), 0 = high central jump

  private readonly tmpLeftHand = new THREE.Vector3();
  private readonly tmpRightHand = new THREE.Vector3();
  private readonly tmpTorso = new THREE.Vector3();

  constructor(scene: THREE.Scene) {
    this.human = createFootballer({
      primary: '#eab308',
      secondary: '#a16207',
      shorts: 0x0f172a,
      socks: '#0f172a',
      sockStripe: '#facc15',
      boot: 0x0f172a,
      bootAccent: 0x84cc16,
      skin: 0xe6b58d,
      hair: 0x292524,
      number: '1',
      hasGloves: true,
      gloveColor: 0x84cc16,
    });

    this.group = this.human.root;
    this.group.position.copy(this.position);
    this.group.rotation.y = Math.PI; // Faces +Z (toward shooter)
    scene.add(this.group);
  }

  public setVisible(visible: boolean): void {
    this.group.visible = visible;
  }

  public reset(): void {
    this.state = 'ready';
    this.position.set(0, 0, GOAL_CONFIG.z + 1.25);
    this.group.position.copy(this.position);
    this.group.rotation.y = Math.PI;
    this.diveTimer = 0;
    this.recoverTimer = 0;
    this.saveCooldown = 0;
    this.human.pelvis.rotation.set(0, 0, 0);
  }

  public update(dt: number, ball: SoccerBall, onSave?: () => void): void {
    if (!this.group.visible) return;

    if (this.saveCooldown > 0) {
      this.saveCooldown = Math.max(0, this.saveCooldown - dt);
    }

    if (this.state === 'ready') {
      this.updateReadyState(dt, ball);
      this.checkShotIncoming(ball);
    } else if (this.state === 'diving') {
      this.updateDivingState(dt);
    } else if (this.state === 'recovering') {
      this.updateRecoveringState(dt);
    }

    // Keep goalkeeper's eyes locked onto the ball
    const dx = ball.position.x - this.position.x;
    const dz = ball.position.z - this.position.z;
    const ballYaw = Math.atan2(-dx, -dz);
    let relYaw = ballYaw - this.group.rotation.y;
    while (relYaw > Math.PI) relYaw -= Math.PI * 2;
    while (relYaw < -Math.PI) relYaw += Math.PI * 2;
    this.human.head.rotation.y = THREE.MathUtils.lerp(
      this.human.head.rotation.y,
      THREE.MathUtils.clamp(relYaw, -0.75, 0.75),
      Math.min(1, 10 * dt)
    );
    const ballElev = Math.atan2(ball.position.y - 1.5, Math.max(1, Math.hypot(dx, dz)));
    this.human.head.rotation.x = THREE.MathUtils.lerp(
      this.human.head.rotation.x,
      THREE.MathUtils.clamp(ballElev, -0.35, 0.45),
      Math.min(1, 10 * dt)
    );

    this.group.position.copy(this.position);
    this.checkBallCollision(ball, onSave);
  }

  private updateReadyState(dt: number, ball: SoccerBall): void {
    // Cut down the shooting angle along the line from ball to goal center
    const maxPosX = GOAL_CONFIG.width / 2 - 1.05;
    const desiredX = THREE.MathUtils.clamp(ball.position.x * 0.28, -maxPosX, maxPosX);
    const desiredZ =
      GOAL_CONFIG.z + 1.15 + THREE.MathUtils.clamp((ball.position.z - GOAL_CONFIG.z) * 0.04, 0, 0.9);

    const dx = desiredX - this.position.x;
    const dz = desiredZ - this.position.z;
    const maxSpeed = 4.8;
    const moveX = THREE.MathUtils.clamp(dx * 5.0, -maxSpeed, maxSpeed);
    const moveZ = THREE.MathUtils.clamp(dz * 4.0, -2.5, 2.5);

    this.position.x += moveX * dt;
    this.position.z += moveZ * dt;

    // Face toward the ball
    const toBallX = ball.position.x - this.position.x;
    const toBallZ = ball.position.z - this.position.z;
    const targetYaw = Math.atan2(-toBallX, -toBallZ);
    let diff = targetYaw - this.group.rotation.y;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.group.rotation.y += diff * Math.min(1, 8 * dt);

    // Side-step athletic ready stance
    const moveSpeed = Math.abs(moveX);
    this.stepPhase += dt * (3.5 + moveSpeed * 2.2);
    const step = Math.sin(this.stepPhase);
    const stepAmp = Math.min(1, 0.25 + moveSpeed * 0.22);

    const h = this.human;
    const r = Math.min(1, 12 * dt);

    h.pelvis.position.y = THREE.MathUtils.lerp(h.pelvis.position.y, 0.85 + Math.abs(step) * 0.03 * stepAmp, r);
    h.pelvis.rotation.z = THREE.MathUtils.lerp(h.pelvis.rotation.z, 0, r);
    h.pelvis.rotation.x = THREE.MathUtils.lerp(h.pelvis.rotation.x, 0, r);

    h.torso.rotation.x = THREE.MathUtils.lerp(h.torso.rotation.x, -0.2, r);
    h.torso.rotation.y = THREE.MathUtils.lerp(h.torso.rotation.y, 0, r);

    h.leftHip.rotation.x = THREE.MathUtils.lerp(h.leftHip.rotation.x, 0.28 + step * 0.16 * stepAmp, r);
    h.rightHip.rotation.x = THREE.MathUtils.lerp(h.rightHip.rotation.x, 0.28 - step * 0.16 * stepAmp, r);
    h.leftHip.rotation.z = THREE.MathUtils.lerp(h.leftHip.rotation.z, -0.14, r);
    h.rightHip.rotation.z = THREE.MathUtils.lerp(h.rightHip.rotation.z, 0.14, r);
    h.leftKnee.rotation.x = THREE.MathUtils.lerp(h.leftKnee.rotation.x, -0.48, r);
    h.rightKnee.rotation.x = THREE.MathUtils.lerp(h.rightKnee.rotation.x, -0.48, r);

    h.leftShoulder.rotation.x = THREE.MathUtils.lerp(h.leftShoulder.rotation.x, 0.62, r);
    h.rightShoulder.rotation.x = THREE.MathUtils.lerp(h.rightShoulder.rotation.x, 0.62, r);
    h.leftShoulder.rotation.z = THREE.MathUtils.lerp(h.leftShoulder.rotation.z, -0.55 - Math.abs(step) * 0.08, r);
    h.rightShoulder.rotation.z = THREE.MathUtils.lerp(h.rightShoulder.rotation.z, 0.55 + Math.abs(step) * 0.08, r);
    h.leftElbow.rotation.x = THREE.MathUtils.lerp(h.leftElbow.rotation.x, 0.78, r);
    h.rightElbow.rotation.x = THREE.MathUtils.lerp(h.rightElbow.rotation.x, 0.78, r);
  }

  private checkShotIncoming(ball: SoccerBall): void {
    // Only react to fast shots heading toward goal
    if (ball.velocity.z > -6.5) return;
    if (ball.position.z < this.position.z) return;

    const eta = (this.position.z - ball.position.z) / ball.velocity.z;
    if (eta < 0.04 || eta > 0.78) return;

    // Predict intercept X and Y at goalkeeper's Z plane
    const gravity = -19.5;
    const predX = ball.position.x + ball.velocity.x * eta;
    const predY = Math.max(0.22, ball.position.y + ball.velocity.y * eta + 0.5 * gravity * eta * eta);

    const halfW = GOAL_CONFIG.width / 2;
    if (Math.abs(predX) > halfW + 0.65 || predY > GOAL_CONFIG.height + 0.55) return;

    const lateralDist = predX - this.position.x;

    // Decide whether to dive laterally or jump centrally
    if (Math.abs(lateralDist) > 0.65 || predY > 1.65) {
      this.state = 'diving';
      this.diveTimer = 0;
      this.diveStartX = this.position.x;

      // Realistic max dive reach (~2.55m) so top-corner / well-placed shots can still beat the keeper!
      const maxReach = 2.55;
      const clampedOffset = THREE.MathUtils.clamp(lateralDist, -maxReach, maxReach);
      this.diveTargetX = THREE.MathUtils.clamp(this.diveStartX + clampedOffset, -halfW + 0.35, halfW - 0.35);

      if (Math.abs(lateralDist) <= 0.65) {
        this.diveDirection = 0; // Vertical jump save
        this.divePeakY = THREE.MathUtils.clamp(predY - 1.35, 0.25, 0.85);
        this.diveDuration = 0.56;
      } else {
        this.diveDirection = Math.sign(lateralDist);
        this.divePeakY = THREE.MathUtils.clamp(predY * 0.42, 0.22, 0.92);
        this.diveDuration = 0.64;
      }
    }
  }

  private updateDivingState(dt: number): void {
    this.diveTimer += dt;
    const t = Math.min(1, this.diveTimer / this.diveDuration);
    const easeOut = 1 - Math.pow(1 - t, 2.2);
    const arc = Math.sin(t * Math.PI);

    this.position.x = THREE.MathUtils.lerp(this.diveStartX, this.diveTargetX, easeOut);

    const h = this.human;

    if (this.diveDirection === 0) {
      // High central jump save
      h.pelvis.position.y = 0.94 + arc * this.divePeakY;
      h.pelvis.rotation.z = 0;
      h.torso.rotation.x = -0.05;
      h.leftHip.rotation.x = -0.15 * arc;
      h.rightHip.rotation.x = -0.15 * arc;
      h.leftKnee.rotation.x = -0.35 * arc;
      h.rightKnee.rotation.x = -0.35 * arc;
      // Stretch both arms straight overhead
      h.leftShoulder.rotation.x = THREE.MathUtils.lerp(0.6, 2.85, Math.min(1, t * 2.5));
      h.rightShoulder.rotation.x = THREE.MathUtils.lerp(0.6, 2.85, Math.min(1, t * 2.5));
      h.leftShoulder.rotation.z = -0.18;
      h.rightShoulder.rotation.z = 0.18;
      h.leftElbow.rotation.x = 0.1;
      h.rightElbow.rotation.x = 0.1;
    } else {
      // Dramatic full-stretch lateral dive!
      // Keeper faces +Z (rotation.y = PI), so local +X is world -X.
      // Diving toward world +X (diveDirection = +1) tilts pelvis toward local -X -> rotation.z > 0.
      const tiltSign = this.diveDirection;
      const tiltTarget = tiltSign * 1.32;
      const stretch = Math.min(1, t * 2.4);

      // Height arcs through the air then lands low on the turf
      const landY = 0.34;
      h.pelvis.position.y = THREE.MathUtils.lerp(0.86, landY, easeOut) + arc * this.divePeakY;
      h.pelvis.rotation.z = THREE.MathUtils.lerp(0, tiltTarget, stretch);
      h.torso.rotation.x = -0.06;

      // Full-stretch arms reaching out toward the ball!
      h.leftShoulder.rotation.x = THREE.MathUtils.lerp(0.6, 2.95, stretch);
      h.rightShoulder.rotation.x = THREE.MathUtils.lerp(0.6, 2.95, stretch);
      h.leftShoulder.rotation.z = -0.12;
      h.rightShoulder.rotation.z = 0.12;
      h.leftElbow.rotation.x = 0.08;
      h.rightElbow.rotation.x = 0.08;

      // Legs extend dynamically in mid-air
      h.leftHip.rotation.x = -0.12;
      h.rightHip.rotation.x = 0.15;
      h.leftKnee.rotation.x = -0.25;
      h.rightKnee.rotation.x = -0.42;
    }

    if (t >= 1) {
      this.state = 'recovering';
      this.recoverTimer = 0;
    }
  }

  private updateRecoveringState(dt: number): void {
    this.recoverTimer += dt;
    const duration = 0.72;
    const t = Math.min(1, this.recoverTimer / duration);
    const r = Math.min(1, 6.5 * dt);

    const h = this.human;
    // Push off turf briefly then rise smoothly back into crouch
    const pushPhase = t < 0.4 ? Math.sin((t / 0.4) * Math.PI) : 0;
    h.pelvis.position.y = THREE.MathUtils.lerp(h.pelvis.position.y, 0.85, r);
    h.pelvis.rotation.z = THREE.MathUtils.lerp(h.pelvis.rotation.z, 0, r);
    h.torso.rotation.x = THREE.MathUtils.lerp(h.torso.rotation.x, -0.22 - pushPhase * 0.25, r);
    h.leftShoulder.rotation.x = THREE.MathUtils.lerp(h.leftShoulder.rotation.x, 0.62 + pushPhase * 0.4, r);
    h.rightShoulder.rotation.x = THREE.MathUtils.lerp(h.rightShoulder.rotation.x, 0.62 + pushPhase * 0.4, r);
    h.leftShoulder.rotation.z = THREE.MathUtils.lerp(h.leftShoulder.rotation.z, -0.55, r);
    h.rightShoulder.rotation.z = THREE.MathUtils.lerp(h.rightShoulder.rotation.z, 0.55, r);
    h.leftElbow.rotation.x = THREE.MathUtils.lerp(h.leftElbow.rotation.x, 0.78 - pushPhase * 0.3, r);
    h.rightElbow.rotation.x = THREE.MathUtils.lerp(h.rightElbow.rotation.x, 0.78 - pushPhase * 0.3, r);
    h.leftHip.rotation.x = THREE.MathUtils.lerp(h.leftHip.rotation.x, 0.28 + pushPhase * 0.35, r);
    h.rightHip.rotation.x = THREE.MathUtils.lerp(h.rightHip.rotation.x, 0.28 + pushPhase * 0.2, r);
    h.leftKnee.rotation.x = THREE.MathUtils.lerp(h.leftKnee.rotation.x, -0.48 - pushPhase * 0.45, r);
    h.rightKnee.rotation.x = THREE.MathUtils.lerp(h.rightKnee.rotation.x, -0.48 - pushPhase * 0.35, r);

    if (t >= 1) {
      this.state = 'ready';
    }
  }

  private checkBallCollision(ball: SoccerBall, onSave?: () => void): void {
    if (this.saveCooldown > 0 || ball.velocity.z >= -1.5) return;

    this.group.updateWorldMatrix(true, true);
    this.human.torso.getWorldPosition(this.tmpTorso);
    this.tmpTorso.y += 0.22;

    this.human.leftElbow.getWorldPosition(this.tmpLeftHand);
    this.human.rightElbow.getWorldPosition(this.tmpRightHand);

    const bp = ball.position;
    const hitTorso = bp.distanceTo(this.tmpTorso) < 0.66;
    const hitLeftArm = bp.distanceTo(this.tmpLeftHand) < 0.62;
    const hitRightArm = bp.distanceTo(this.tmpRightHand) < 0.62;

    if (hitTorso || hitLeftArm || hitRightArm) {
      this.saveCooldown = 0.45;
      // Parry the ball realistically outward & forward
      const deflectDirX = bp.x >= this.position.x ? 1 : -1;
      const incomingSpeed = Math.hypot(ball.velocity.x, ball.velocity.z);
      ball.velocity.z = Math.max(4.5, Math.abs(ball.velocity.z) * 0.42);
      ball.velocity.x = deflectDirX * (3.5 + incomingSpeed * 0.22);
      ball.velocity.y = Math.max(2.6, Math.abs(ball.velocity.y) * 0.45 + 1.8);
      ball.spinY *= 0.3;
      onSave?.();
    }
  }
}
