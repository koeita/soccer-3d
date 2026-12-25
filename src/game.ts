import * as THREE from 'three';
import { SoundManager } from './audio';
import { SoccerBall } from './ball';
import { createPitch, PitchEntities } from './pitch';
import { Player } from './player';
import { BALL_RADIUS, GOAL_CONFIG, KickType, PracticeMode } from './types';

export class SoccerPracticeGame {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private clock = new THREE.Clock();

  private player: Player;
  private ball: SoccerBall;
  private pitch: PitchEntities;
  private sound = new SoundManager();

  private keys = new Set<string>();
  private cameraYaw = 0;
  private cameraDistance = 8.6;
  private cameraPos = new THREE.Vector3(0, 4.8, -1.4);
  private cameraLookAt = new THREE.Vector3(0, 1.3, -12);

  // Gameplay state
  private mode: PracticeMode = 'shoot';
  private keeperEnabled = true;
  private keeperPhase = 0;
  private hasBall = false;
  private kickCooldown = 0;
  private goalScoredThisShot = false;
  private autoResetTimer = 0;

  // Kick charge state
  private chargingType: KickType | null = null;
  private chargeAmount = 0;

  // Score state
  private goals = 0;
  private passes = 0;
  private score = 0;
  private streak = 0;
  private activePassTargetIdx = 0;
  private bannerTimer = 0;

  // DOM elements
  private btnModeShoot: HTMLButtonElement;
  private btnModePass: HTMLButtonElement;
  private btnKeeper: HTMLButtonElement;
  private btnResetBall: HTMLButtonElement;
  private btnMute: HTMLButtonElement;
  private statPrimaryLabel: HTMLElement;
  private statPrimaryValue: HTMLElement;
  private statScore: HTMLElement;
  private statStreak: HTMLElement;
  private powerLabel: HTMLElement;
  private powerPercent: HTMLElement;
  private powerFill: HTMLElement;
  private bannerEl: HTMLElement;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x7cc4f8);
    this.scene.fog = new THREE.Fog(0x7cc4f8, 55, 130);

    this.camera = new THREE.PerspectiveCamera(
      55,
      window.innerWidth / window.innerHeight,
      0.1,
      200
    );

    this.setupLights();

    this.pitch = createPitch(this.scene);
    this.player = new Player(this.scene);
    this.ball = new SoccerBall(this.scene);

    // Bind HUD elements
    this.btnModeShoot = document.getElementById('btn-mode-shoot') as HTMLButtonElement;
    this.btnModePass = document.getElementById('btn-mode-pass') as HTMLButtonElement;
    this.btnKeeper = document.getElementById('btn-keeper') as HTMLButtonElement;
    this.btnResetBall = document.getElementById('btn-reset-ball') as HTMLButtonElement;
    this.btnMute = document.getElementById('btn-mute') as HTMLButtonElement;
    this.statPrimaryLabel = document.getElementById('stat-primary-label')!;
    this.statPrimaryValue = document.getElementById('stat-primary-value')!;
    this.statScore = document.getElementById('stat-score')!;
    this.statStreak = document.getElementById('stat-streak')!;
    this.powerLabel = document.getElementById('power-label')!;
    this.powerPercent = document.getElementById('power-percent')!;
    this.powerFill = document.getElementById('power-fill')!;
    this.bannerEl = document.getElementById('banner')!;

    this.bindEvents();
    this.setMode('shoot');
    this.resetBallToPlayer();
    this.animate();
  }

  private setupLights(): void {
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x166534, 0.85);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfffbeb, 1.35);
    sun.position.set(22, 36, 18);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 5;
    sun.shadow.camera.far = 110;
    const d = 36;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0005;
    this.scene.add(sun);
  }

  private bindEvents(): void {
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });

    window.addEventListener('keydown', (e) => {
      const code = e.code;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
        e.preventDefault();
      }
      this.keys.add(code);

      if (code === 'Space' && !e.repeat) {
        this.startCharge('shoot');
      } else if (code === 'KeyF' && !e.repeat) {
        this.startCharge('pass');
      } else if (code === 'KeyR' && !e.repeat) {
        this.resetBallToPlayer();
      } else if (code === 'KeyC' && !e.repeat) {
        this.cameraYaw = 0;
      }
    });

    window.addEventListener('keyup', (e) => {
      const code = e.code;
      this.keys.delete(code);

      if (code === 'Space' && this.chargingType === 'shoot') {
        this.releaseKick();
      } else if (code === 'KeyF' && this.chargingType === 'pass') {
        this.releaseKick();
      }
    });

    // Mouse controls: Left click = shoot, Right click = pass, Wheel = zoom
    const canvas = this.renderer.domElement;
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    canvas.addEventListener('mousedown', (e) => {
      if (e.button === 0) {
        this.startCharge('shoot');
      } else if (e.button === 2) {
        this.startCharge('pass');
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0 && this.chargingType === 'shoot') {
        this.releaseKick();
      } else if (e.button === 2 && this.chargingType === 'pass') {
        this.releaseKick();
      }
    });

    canvas.addEventListener(
      'wheel',
      (e) => {
        this.cameraDistance = THREE.MathUtils.clamp(
          this.cameraDistance + e.deltaY * 0.005,
          5.5,
          14.0
        );
      },
      { passive: true }
    );

    // HUD buttons
    this.btnModeShoot.addEventListener('click', () => this.setMode('shoot'));
    this.btnModePass.addEventListener('click', () => this.setMode('pass'));

    this.btnKeeper.addEventListener('click', () => {
      this.keeperEnabled = !this.keeperEnabled;
      this.pitch.keeperGroup.visible = this.mode === 'shoot' && this.keeperEnabled;
      this.btnKeeper.textContent = this.keeperEnabled ? 'GK: ON' : 'GK: OFF';
      this.btnKeeper.classList.toggle('active', this.keeperEnabled);
    });

    this.btnResetBall.addEventListener('click', () => this.resetBallToPlayer());

    this.btnMute.addEventListener('click', () => {
      this.sound.muted = !this.sound.muted;
      this.btnMute.textContent = this.sound.muted ? '🔇 OFF' : '🔊 ON';
    });
  }

  private setMode(mode: PracticeMode): void {
    this.mode = mode;
    this.btnModeShoot.classList.toggle('active', mode === 'shoot');
    this.btnModePass.classList.toggle('active', mode === 'pass');

    const isShoot = mode === 'shoot';
    this.pitch.shootTarget.visible = isShoot;
    this.pitch.keeperGroup.visible = isShoot && this.keeperEnabled;
    this.btnKeeper.style.display = isShoot ? 'inline-block' : 'none';

    this.pitch.passTargets.forEach((t) => {
      t.group.visible = !isShoot;
    });

    this.statPrimaryLabel.textContent = isShoot ? 'GOALS' : 'PASSES';
    this.streak = 0;

    if (isShoot) {
      this.randomizeShootTarget();
    } else {
      this.pickNextPassTarget(-1);
    }

    this.player.reset();
    this.cameraYaw = 0;
    this.resetBallToPlayer();
    this.updateScoreUI();
  }

  private randomizeShootTarget(): void {
    const halfW = GOAL_CONFIG.width / 2 - 0.85;
    const x = THREE.MathUtils.randFloat(-halfW, halfW);
    const y = THREE.MathUtils.randFloat(0.65, GOAL_CONFIG.height - 0.65);
    this.pitch.shootTargetPos.set(x, y, GOAL_CONFIG.z - 0.18);
    this.pitch.shootTarget.position.copy(this.pitch.shootTargetPos);
  }

  private pickNextPassTarget(excludeIdx: number): void {
    const count = this.pitch.passTargets.length;
    let next = Math.floor(Math.random() * count);
    if (count > 1 && next === excludeIdx) {
      next = (next + 1) % count;
    }
    this.activePassTargetIdx = next;

    this.pitch.passTargets.forEach((t, i) => {
      t.active = i === next;
      const mat = t.ring.material as THREE.MeshBasicMaterial;
      if (t.active) {
        mat.color.setHex(0xfacc15);
        mat.opacity = 0.9;
      } else {
        mat.color.setHex(0x38bdf8);
        mat.opacity = 0.2;
      }
    });
  }

  private resetBallToPlayer(): void {
    const fwd = this.player.getForwardVector();
    this.ball.placeAt(
      this.player.position.x + fwd.x * 0.9,
      this.player.position.z + fwd.z * 0.9
    );
    this.hasBall = true;
    this.goalScoredThisShot = false;
    this.autoResetTimer = 0;
    this.kickCooldown = 0;
  }

  private startCharge(type: KickType): void {
    const dist = this.getPlayerBallDistance();
    if (!this.hasBall && dist > 2.2) return;
    this.chargingType = type;
    this.chargeAmount = 0.08;
    this.powerLabel.textContent = type === 'shoot' ? 'SHOOT POWER' : 'PASS POWER';
  }

  private releaseKick(): void {
    if (!this.chargingType) return;
    const type = this.chargingType;
    const power = THREE.MathUtils.clamp(this.chargeAmount, 0.1, 1.0);
    this.chargingType = null;
    this.chargeAmount = 0;
    this.updatePowerUI(0);

    const dist = this.getPlayerBallDistance();
    if (!this.hasBall && dist > 2.4) return;

    const dir = this.player.getForwardVector();
    const strafeLeft = this.keys.has('KeyA') || this.keys.has('ArrowLeft');
    const strafeRight = this.keys.has('KeyD') || this.keys.has('ArrowRight');
    const curveSpin = (strafeLeft ? 1 : 0) - (strafeRight ? 1 : 0);

    if (type === 'shoot') {
      const speed = 15 + power * 21;
      const loft = 2.4 + power * 7.8;
      this.ball.kick(dir, speed, loft, curveSpin * (0.8 + power * 1.4));
    } else {
      const speed = 11 + power * 14;
      const loft = 0.5 + power * 1.3;
      this.ball.kick(dir, speed, loft, curveSpin * 0.4);
    }

    this.hasBall = false;
    this.kickCooldown = 0.28;
    this.goalScoredThisShot = false;
    this.player.triggerKickAnimation();
    this.sound.playKick(power);
  }

  private getPlayerBallDistance(): number {
    return Math.hypot(
      this.ball.position.x - this.player.position.x,
      this.ball.position.z - this.player.position.z
    );
  }

  private showBanner(text: string, variant: 'normal' | 'bonus' | 'warn' = 'normal'): void {
    this.bannerEl.textContent = text;
    this.bannerEl.className = 'banner';
    if (variant !== 'normal') {
      this.bannerEl.classList.add(variant);
    }
    this.bannerTimer = 1.5;
  }

  private updateScoreUI(): void {
    this.statPrimaryValue.textContent = String(this.mode === 'shoot' ? this.goals : this.passes);
    this.statScore.textContent = String(this.score);
    this.statStreak.textContent = String(this.streak);
  }

  private updatePowerUI(ratio: number): void {
    const pct = Math.round(ratio * 100);
    this.powerPercent.textContent = `${pct}%`;
    this.powerFill.style.width = `${pct}%`;
  }

  private updateKeeper(dt: number): void {
    if (this.mode !== 'shoot' || !this.keeperEnabled) return;
    this.keeperPhase += dt * 1.75;
    const maxOffset = GOAL_CONFIG.width / 2 - 0.9;
    const keeperX = Math.sin(this.keeperPhase) * maxOffset;
    this.pitch.keeperGroup.position.x = keeperX;

    // Subtle side-step & ready stance animation
    const step = Math.sin(this.keeperPhase * 4);
    const kh = this.pitch.keeperHuman;
    kh.pelvis.position.y = 0.85 + Math.abs(step) * 0.03;
    kh.leftHip.rotation.x = 0.22 + step * 0.14;
    kh.rightHip.rotation.x = 0.22 - step * 0.14;
    kh.leftShoulder.rotation.z = -0.58 - Math.abs(step) * 0.1;
    kh.rightShoulder.rotation.z = 0.58 + Math.abs(step) * 0.1;

    // Simple keeper save collision
    const kx = this.pitch.keeperGroup.position.x;
    const kz = this.pitch.keeperGroup.position.z;
    const dx = this.ball.position.x - kx;
    const dz = this.ball.position.z - kz;
    if (
      Math.abs(dx) < 0.72 &&
      Math.abs(dz) < 0.45 &&
      this.ball.position.y < 2.05 &&
      this.ball.velocity.z < -2
    ) {
      this.ball.velocity.z = Math.abs(this.ball.velocity.z) * 0.45 + 3.5;
      this.ball.velocity.x += (dx >= 0 ? 1 : -1) * 4.0;
      this.ball.velocity.y = Math.max(2.0, this.ball.velocity.y * 0.5);
      this.streak = 0;
      this.updateScoreUI();
      this.sound.playBounce(12);
      this.showBanner('SAVED!', 'warn');
    }
  }

  private checkShootModeGoal(): void {
    if (this.mode !== 'shoot' || this.goalScoredThisShot) return;

    const prevZ = this.ball.prevPosition.z;
    const currZ = this.ball.position.z;
    const goalZ = GOAL_CONFIG.z;

    if (prevZ >= goalZ && currZ < goalZ) {
      const t = (goalZ - prevZ) / (currZ - prevZ || -0.0001);
      const crossX = THREE.MathUtils.lerp(this.ball.prevPosition.x, this.ball.position.x, t);
      const crossY = THREE.MathUtils.lerp(this.ball.prevPosition.y, this.ball.position.y, t);

      const insideX = Math.abs(crossX) < GOAL_CONFIG.width / 2 - BALL_RADIUS * 0.5;
      const insideY = crossY < GOAL_CONFIG.height - BALL_RADIUS * 0.5;

      if (insideX && insideY) {
        this.goalScoredThisShot = true;
        this.goals += 1;
        this.streak += 1;

        const targetDist = Math.hypot(
          crossX - this.pitch.shootTargetPos.x,
          crossY - this.pitch.shootTargetPos.y
        );

        if (targetDist < 0.85) {
          this.score += 300;
          this.sound.playGoal(true);
          this.showBanner('TARGET GOAL! +300', 'bonus');
        } else {
          this.score += 100;
          this.sound.playGoal(false);
          this.showBanner('GOAL! +100', 'normal');
        }

        this.randomizeShootTarget();
        this.updateScoreUI();
        this.autoResetTimer = 1.45;
      }
    }
  }

  private checkPassModeTarget(): void {
    if (this.mode !== 'pass' || this.hasBall || this.kickCooldown > 0.1) return;

    const target = this.pitch.passTargets[this.activePassTargetIdx];
    if (!target) return;

    const dist = Math.hypot(
      this.ball.position.x - target.position.x,
      this.ball.position.z - target.position.z
    );

    if (dist < 1.55 && this.ball.position.y < 1.8) {
      this.passes += 1;
      this.streak += 1;
      this.score += 100 + Math.min(200, (this.streak - 1) * 25);
      this.sound.playPassSuccess();
      this.showBanner(`NICE PASS! (${this.streak}連続)`, 'bonus');
      this.updateScoreUI();

      // Return pass back toward the player so practice flows continuously
      const returnDir = new THREE.Vector3(
        this.player.position.x - target.position.x,
        0,
        this.player.position.z - target.position.z
      );
      const returnDist = returnDir.length();
      if (returnDist > 0.01) {
        returnDir.divideScalar(returnDist);
        const returnSpeed = THREE.MathUtils.clamp(returnDist * 0.95, 9, 18);
        this.ball.kick(returnDir, returnSpeed, 0.7, 0);
      }

      this.kickCooldown = 0.35;
      this.pickNextPassTarget(this.activePassTargetIdx);
    }
  }

  private updateCamera(dt: number): void {
    if (this.keys.has('KeyQ')) this.cameraYaw += 1.8 * dt;
    if (this.keys.has('KeyE')) this.cameraYaw -= 1.8 * dt;

    const camOffsetX = Math.sin(this.cameraYaw) * this.cameraDistance;
    const camOffsetZ = Math.cos(this.cameraYaw) * this.cameraDistance;

    const desiredPos = new THREE.Vector3(
      this.player.position.x + camOffsetX,
      4.4 + (this.cameraDistance - 8.6) * 0.35,
      this.player.position.z + camOffsetZ
    );

    const lookAheadX = -Math.sin(this.cameraYaw) * 4.5;
    const lookAheadZ = -Math.cos(this.cameraYaw) * 4.5;
    const desiredLook = new THREE.Vector3(
      this.player.position.x + lookAheadX,
      1.35,
      this.player.position.z + lookAheadZ
    );

    const smooth = Math.min(1, 7.5 * dt);
    this.cameraPos.lerp(desiredPos, smooth);
    this.cameraLookAt.lerp(desiredLook, smooth);

    this.camera.position.copy(this.cameraPos);
    this.camera.lookAt(this.cameraLookAt);
  }

  private animate = (): void => {
    requestAnimationFrame(this.animate);
    const dt = Math.min(this.clock.getDelta(), 0.05);

    // Input vector
    let moveX = 0;
    let moveZ = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveZ -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveZ += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;
    const sprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');

    this.player.update(dt, moveX, moveZ, this.cameraYaw, sprint);

    // Kick charge update
    if (this.chargingType) {
      this.chargeAmount = Math.min(1, this.chargeAmount + dt * 1.15);
      this.updatePowerUI(this.chargeAmount);
    }

    if (this.kickCooldown > 0) {
      this.kickCooldown = Math.max(0, this.kickCooldown - dt);
    }

    // Dribble pickup & ball update
    const playerBallDist = this.getPlayerBallDistance();
    if (!this.hasBall && this.kickCooldown <= 0 && playerBallDist < 1.35 && this.ball.position.y < 1.1) {
      this.hasBall = true;
    }

    if (this.hasBall) {
      const fwd = this.player.getForwardVector();
      const targetX = this.player.position.x + fwd.x * 0.82;
      const targetZ = this.player.position.z + fwd.z * 0.82;

      this.ball.prevPosition.copy(this.ball.position);
      this.ball.position.x = THREE.MathUtils.lerp(this.ball.position.x, targetX, Math.min(1, 18 * dt));
      this.ball.position.z = THREE.MathUtils.lerp(this.ball.position.z, targetZ, Math.min(1, 18 * dt));
      this.ball.position.y = BALL_RADIUS;
      this.ball.velocity.copy(this.player.velocity);
      this.ball.mesh.position.copy(this.ball.position);

      const moveSpeed = Math.hypot(this.player.velocity.x, this.player.velocity.z);
      if (moveSpeed > 0.05) {
        const axis = new THREE.Vector3(this.player.velocity.z, 0, -this.player.velocity.x).normalize();
        this.ball.mesh.rotateOnWorldAxis(axis, (moveSpeed * dt) / BALL_RADIUS);
      }
    } else {
      this.ball.update(dt, {
        onBounce: (spd) => this.sound.playBounce(spd),
        onPostHit: () => {
          this.sound.playPostHit();
          this.showBanner('POST!', 'warn');
        },
      });
    }

    this.player.setAimVisible(this.hasBall || playerBallDist < 2.2, this.chargeAmount);

    // Animate shoot target ring subtly
    if (this.pitch.shootTarget.visible) {
      this.pitch.shootTarget.rotation.z += dt * 1.4;
    }

    // Animate active pass target ring pulse and face teammates toward player
    if (this.mode === 'pass') {
      const nowSec = performance.now() * 0.001;
      for (const target of this.pitch.passTargets) {
        const dx = this.player.position.x - target.position.x;
        const dz = this.player.position.z - target.position.z;
        target.human.root.rotation.y = Math.atan2(-dx, -dz);

        if (target.active) {
          const pulse = 1 + Math.sin(nowSec * 6) * 0.08;
          target.ring.scale.set(pulse, pulse, 1);
          // Call for the ball with subtle ready bounce & waving arm
          target.human.pelvis.position.y = 0.92 + Math.abs(Math.sin(nowSec * 5)) * 0.03;
          target.human.rightShoulder.rotation.x = 2.2 + Math.sin(nowSec * 8) * 0.25;
          target.human.rightElbow.rotation.x = 0.4;
        } else {
          target.human.pelvis.position.y = 0.92;
          target.human.rightShoulder.rotation.x = 0.05;
          target.human.rightElbow.rotation.x = 0.3;
        }
      }
    }

    this.updateKeeper(dt);
    this.checkShootModeGoal();
    this.checkPassModeTarget();

    // Auto reset ball after goal
    if (this.autoResetTimer > 0) {
      this.autoResetTimer -= dt;
      if (this.autoResetTimer <= 0) {
        this.resetBallToPlayer();
      }
    }

    // Banner hide timer
    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) {
        this.bannerEl.classList.add('hidden');
      }
    }

    this.updateCamera(dt);
    this.renderer.render(this.scene, this.camera);
  };
}
