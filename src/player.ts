import * as THREE from 'three';
import { PITCH_BOUNDS } from './types';

export class Player {
  public readonly group = new THREE.Group();
  public readonly position = new THREE.Vector3(0, 0, -10);
  public readonly velocity = new THREE.Vector3();
  public facingAngle = 0; // 0 = facing -Z (toward goal)

  private leftLeg: THREE.Mesh;
  private rightLeg: THREE.Mesh;
  private leftArm: THREE.Mesh;
  private rightArm: THREE.Mesh;
  private aimArrow: THREE.Group;

  private runPhase = 0;
  private kickAnimTimer = 0;

  constructor(scene: THREE.Scene) {
    const jerseyMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.55 });
    const shortsMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.65 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xf2c6a0, roughness: 0.6 });
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x1e1b18, roughness: 0.8 });
    const bootMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.4 });
    const sockMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.7 });

    // Torso
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.7, 0.3), jerseyMat);
    torso.position.y = 1.15;
    torso.castShadow = true;
    this.group.add(torso);

    // Shorts
    const shorts = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.3, 0.28), shortsMat);
    shorts.position.y = 0.68;
    shorts.castShadow = true;
    this.group.add(shorts);

    // Head + hair
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 16, 16), skinMat);
    head.position.y = 1.74;
    head.castShadow = true;
    this.group.add(head);

    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.215, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
      hairMat
    );
    hair.position.y = 1.77;
    this.group.add(hair);

    // Legs (pivot at hip)
    const legGeo = new THREE.CylinderGeometry(0.085, 0.072, 0.64, 10);
    legGeo.translate(0, -0.32, 0);

    this.leftLeg = new THREE.Mesh(legGeo, sockMat);
    this.leftLeg.position.set(-0.14, 0.64, 0);
    this.leftLeg.castShadow = true;
    const leftBoot = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.26), bootMat);
    leftBoot.position.set(0, -0.6, -0.05);
    this.leftLeg.add(leftBoot);
    this.group.add(this.leftLeg);

    this.rightLeg = new THREE.Mesh(legGeo, sockMat);
    this.rightLeg.position.set(0.14, 0.64, 0);
    this.rightLeg.castShadow = true;
    const rightBoot = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.26), bootMat);
    rightBoot.position.set(0, -0.6, -0.05);
    this.rightLeg.add(rightBoot);
    this.group.add(this.rightLeg);

    // Arms (pivot at shoulder)
    const armGeo = new THREE.CylinderGeometry(0.068, 0.06, 0.56, 10);
    armGeo.translate(0, -0.26, 0);

    this.leftArm = new THREE.Mesh(armGeo, jerseyMat);
    this.leftArm.position.set(-0.35, 1.44, 0);
    this.leftArm.castShadow = true;
    this.group.add(this.leftArm);

    this.rightArm = new THREE.Mesh(armGeo, jerseyMat);
    this.rightArm.position.set(0.35, 1.44, 0);
    this.rightArm.castShadow = true;
    this.group.add(this.rightArm);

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
    this.kickAnimTimer = 0.28;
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

      // Convert camera-relative input into world space
      const cos = Math.cos(cameraYaw);
      const sin = Math.sin(cameraYaw);
      const worldX = nx * cos + nz * sin;
      const worldZ = -nx * sin + nz * cos;

      const targetVx = worldX * maxSpeed;
      const targetVz = worldZ * maxSpeed;

      const accel = 14;
      this.velocity.x = THREE.MathUtils.lerp(this.velocity.x, targetVx, Math.min(1, accel * dt));
      this.velocity.z = THREE.MathUtils.lerp(this.velocity.z, targetVz, Math.min(1, accel * dt));

      // Smoothly rotate facing angle toward movement direction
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

    // Limb animation
    const speed = Math.hypot(this.velocity.x, this.velocity.z);
    if (this.kickAnimTimer > 0) {
      this.kickAnimTimer = Math.max(0, this.kickAnimTimer - dt);
      const t = 1 - this.kickAnimTimer / 0.28;
      const swing = Math.sin(t * Math.PI) * 1.15;
      this.rightLeg.rotation.x = swing;
      this.leftLeg.rotation.x = -swing * 0.3;
      this.leftArm.rotation.x = swing * 0.5;
      this.rightArm.rotation.x = -swing * 0.4;
    } else if (speed > 0.25) {
      this.runPhase += dt * (4.5 + speed * 1.15);
      const swing = Math.sin(this.runPhase) * Math.min(0.85, speed * 0.1);
      this.leftLeg.rotation.x = swing;
      this.rightLeg.rotation.x = -swing;
      this.leftArm.rotation.x = -swing * 0.75;
      this.rightArm.rotation.x = swing * 0.75;
    } else {
      this.leftLeg.rotation.x = THREE.MathUtils.lerp(this.leftLeg.rotation.x, 0, 10 * dt);
      this.rightLeg.rotation.x = THREE.MathUtils.lerp(this.rightLeg.rotation.x, 0, 10 * dt);
      this.leftArm.rotation.x = THREE.MathUtils.lerp(this.leftArm.rotation.x, 0, 10 * dt);
      this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, 0, 10 * dt);
    }
  }
}
