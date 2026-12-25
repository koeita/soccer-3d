import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { SoundManager } from './audio';
import { SoccerBall } from './ball';
import { Goalkeeper } from './keeper';
import { createPitch, PitchEntities } from './pitch';
import { Player } from './player';
import { BALL_RADIUS, GOAL_CONFIG, KickType, PracticeMode, ShotStyle } from './types';

export class SoccerPracticeGame {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private clock = new THREE.Clock();

  private player: Player;
  private ball: SoccerBall;
  private keeper: Goalkeeper;
  private pitch: PitchEntities;
  private sound = new SoundManager();

  private keys = new Set<string>();
  private cameraYaw = 0;
  private cameraDistance = 8.6;
  private cameraPos = new THREE.Vector3(0, 4.8, -1.4);
  private cameraLookAt = new THREE.Vector3(0, 1.3, -12);
  private cameraShake = 0;
  private dribblePushOffset = 0;

  // Touch / Mobile input state
  private joyInputX = 0;
  private joyInputZ = 0;
  private joySprint = false;
  private joyPointerId: number | null = null;
  private camTouchId: number | null = null;
  private camLastX = 0;
  private touchKickPointerId: number | null = null;

  // Gameplay state
  private mode: PracticeMode = 'shoot';
  private keeperEnabled = true;
  private hasBall = false;
  private kickCooldown = 0;
  private goalScoredThisShot = false;
  private autoResetTimer = 0;

  // Kick charge state
  private chargingType: KickType | null = null;
  private chargeAmount = 0;
  private shotStyle: ShotStyle = 'normal';
  private activeShotStyle: ShotStyle = 'normal';
  private lastFiredShotStyle: ShotStyle = 'normal';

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
  private shotStyleBar: HTMLElement;
  private shotButtons: HTMLButtonElement[];
  private btnTouchShoot: HTMLButtonElement | null;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0xc7dff5, 0.0042);

    this.camera = new THREE.PerspectiveCamera(
      55,
      window.innerWidth / window.innerHeight,
      0.1,
      300
    );

    this.setupSkyAndLights();

    this.pitch = createPitch(this.scene);
    this.player = new Player(this.scene);
    this.keeper = new Goalkeeper(this.scene);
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
    this.shotStyleBar = document.getElementById('shot-style-bar')!;
    this.shotButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('.shot-btn'));
    this.btnTouchShoot = document.getElementById('btn-touch-shoot') as HTMLButtonElement | null;

    this.bindEvents();
    this.setShotStyle('normal');
    this.setMode('shoot');
    this.resetBallToPlayer();
    this.animate();
  }

  private setupSkyAndLights(): void {
    // Physically-based atmospheric sky + IBL environment map
    const sky = new Sky();
    sky.scale.setScalar(450);
    this.scene.add(sky);

    const skyUniforms = sky.material.uniforms;
    skyUniforms['turbidity'].value = 4.5;
    skyUniforms['rayleigh'].value = 1.6;
    skyUniforms['mieCoefficient'].value = 0.004;
    skyUniforms['mieDirectionalG'].value = 0.82;

    const sunPos = new THREE.Vector3();
    const phi = THREE.MathUtils.degToRad(90 - 34); // Golden afternoon sun elevation
    const theta = THREE.MathUtils.degToRad(145);
    sunPos.setFromSphericalCoords(1, phi, theta);
    skyUniforms['sunPosition'].value.copy(sunPos);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const skyEnvScene = new THREE.Scene();
    skyEnvScene.add(sky.clone());
    this.scene.environment = pmrem.fromScene(skyEnvScene, 0.04).texture;
    this.scene.environmentIntensity = 0.65;
    pmrem.dispose();

    const hemi = new THREE.HemisphereLight(0xe0f2fe, 0x1a472a, 0.72);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff5e4, 1.85);
    sun.position.copy(sunPos).multiplyScalar(60);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 5;
    sun.shadow.camera.far = 140;
    const d = 38;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0004;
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
      } else if (code === 'KeyZ' && !e.repeat) {
        this.startCharge('shoot', 'finesse');
      } else if (code === 'KeyX' && !e.repeat) {
        this.startCharge('shoot', 'power');
      } else if (code === 'KeyV' && !e.repeat) {
        this.startCharge('shoot', 'chip');
      } else if (code === 'Digit1' && !e.repeat) {
        this.setShotStyle('normal');
      } else if (code === 'Digit2' && !e.repeat) {
        this.setShotStyle('finesse');
      } else if (code === 'Digit3' && !e.repeat) {
        this.setShotStyle('power');
      } else if (code === 'Digit4' && !e.repeat) {
        this.setShotStyle('chip');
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

      if (['Space', 'KeyZ', 'KeyX', 'KeyV'].includes(code) && this.chargingType === 'shoot') {
        this.releaseKick();
      } else if (code === 'KeyF' && this.chargingType === 'pass') {
        this.releaseKick();
      }
    });

    // Mouse controls: Left click = shoot, Right click = pass, Wheel = zoom
    const canvas = this.renderer.domElement;
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse') return;
      if (e.button === 0) {
        this.startCharge('shoot');
      } else if (e.button === 2) {
        this.startCharge('pass');
      }
    });

    window.addEventListener('pointerup', (e) => {
      if (e.pointerType !== 'mouse') return;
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
      this.keeper.setVisible(this.mode === 'shoot' && this.keeperEnabled);
      this.btnKeeper.textContent = this.keeperEnabled ? 'GK: ON' : 'GK: OFF';
      this.btnKeeper.classList.toggle('active', this.keeperEnabled);
    });

    this.btnResetBall.addEventListener('click', () => this.resetBallToPlayer());

    this.btnMute.addEventListener('click', () => {
      this.sound.muted = !this.sound.muted;
      this.btnMute.textContent = this.sound.muted ? '🔇 OFF' : '🔊 ON';
    });

    this.shotButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const style = btn.dataset.style as ShotStyle | undefined;
        if (style) this.setShotStyle(style);
      });
    });

    this.bindTouchControls(canvas);
  }

  private bindTouchControls(canvas: HTMLCanvasElement): void {
    const joyZone = document.getElementById('joystick-zone');
    const joyBase = document.getElementById('joystick-base');
    const joyKnob = document.getElementById('joystick-knob');
    const btnTouchShoot = document.getElementById('btn-touch-shoot');
    const btnTouchPass = document.getElementById('btn-touch-pass');

    if (joyZone && joyBase && joyKnob) {
      const maxRadius = 42;

      const updateJoystick = (clientX: number, clientY: number) => {
        const rect = joyBase.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const dx = clientX - cx;
        const dy = clientY - cy;
        const dist = Math.hypot(dx, dy);
        const clamped = Math.min(dist, maxRadius);
        const angle = Math.atan2(dy, dx);
        const kx = Math.cos(angle) * clamped;
        const ky = Math.sin(angle) * clamped;

        joyKnob.style.transform = `translate(${kx}px, ${ky}px)`;
        this.joyInputX = kx / maxRadius;
        this.joyInputZ = ky / maxRadius;
        this.joySprint = clamped >= maxRadius * 0.82;
      };

      const resetJoystick = () => {
        this.joyPointerId = null;
        this.joyInputX = 0;
        this.joyInputZ = 0;
        this.joySprint = false;
        joyKnob.style.transform = 'translate(0px, 0px)';
      };

      joyZone.addEventListener('pointerdown', (e) => {
        if (this.joyPointerId !== null) return;
        e.preventDefault();
        e.stopPropagation();
        this.joyPointerId = e.pointerId;
        joyZone.setPointerCapture(e.pointerId);
        updateJoystick(e.clientX, e.clientY);
      });

      joyZone.addEventListener('pointermove', (e) => {
        if (e.pointerId !== this.joyPointerId) return;
        e.preventDefault();
        updateJoystick(e.clientX, e.clientY);
      });

      joyZone.addEventListener('pointerup', (e) => {
        if (e.pointerId !== this.joyPointerId) return;
        resetJoystick();
      });

      joyZone.addEventListener('pointercancel', (e) => {
        if (e.pointerId !== this.joyPointerId) return;
        resetJoystick();
      });
    }

    const bindKickButton = (btn: HTMLElement | null, type: KickType) => {
      if (!btn) return;

      const release = (e: PointerEvent) => {
        if (e.pointerId !== this.touchKickPointerId) return;
        this.touchKickPointerId = null;
        btn.classList.remove('pressed');
        if (this.chargingType === type) {
          this.releaseKick();
        }
      };

      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.touchKickPointerId = e.pointerId;
        btn.setPointerCapture(e.pointerId);
        btn.classList.add('pressed');
        this.startCharge(type);
      });
      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointercancel', release);
    };

    bindKickButton(btnTouchShoot, 'shoot');
    bindKickButton(btnTouchPass, 'pass');

    // Swipe on canvas to rotate camera on touch devices
    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch') return;
      if (this.camTouchId !== null) return;
      this.camTouchId = e.pointerId;
      this.camLastX = e.clientX;
    });

    window.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.camTouchId) return;
      const dx = e.clientX - this.camLastX;
      this.camLastX = e.clientX;
      this.cameraYaw -= dx * 0.008;
    });

    const endCamTouch = (e: PointerEvent) => {
      if (e.pointerId !== this.camTouchId) return;
      this.camTouchId = null;
    };
    window.addEventListener('pointerup', endCamTouch);
    window.addEventListener('pointercancel', endCamTouch);
  }

  private setMode(mode: PracticeMode): void {
    this.mode = mode;
    this.btnModeShoot.classList.toggle('active', mode === 'shoot');
    this.btnModePass.classList.toggle('active', mode === 'pass');

    const isShoot = mode === 'shoot';
    this.pitch.shootTarget.visible = isShoot;
    this.keeper.setVisible(isShoot && this.keeperEnabled);
    this.keeper.reset();
    this.btnKeeper.style.display = isShoot ? 'inline-block' : 'none';
    this.shotStyleBar.style.display = isShoot ? 'flex' : 'none';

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

  private setShotStyle(style: ShotStyle): void {
    this.shotStyle = style;
    this.shotButtons.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.style === style);
    });

    if (this.btnTouchShoot) {
      this.btnTouchShoot.classList.remove('style-finesse', 'style-power', 'style-chip');
      if (style === 'finesse') {
        this.btnTouchShoot.classList.add('style-finesse');
        this.btnTouchShoot.textContent = 'CURVE';
      } else if (style === 'power') {
        this.btnTouchShoot.classList.add('style-power');
        this.btnTouchShoot.textContent = 'POWER';
      } else if (style === 'chip') {
        this.btnTouchShoot.classList.add('style-chip');
        this.btnTouchShoot.textContent = 'CHIP';
      } else {
        this.btnTouchShoot.textContent = 'SHOOT';
      }
    }
  }

  private startCharge(type: KickType, styleOverride?: ShotStyle): void {
    const dist = this.getPlayerBallDistance();
    if (!this.hasBall && dist > 2.2) return;
    this.chargingType = type;
    this.chargeAmount = 0.08;
    this.activeShotStyle = styleOverride ?? this.shotStyle;

    if (type === 'pass') {
      this.powerLabel.textContent = 'PASS POWER';
    } else {
      const labels: Record<ShotStyle, string> = {
        normal: 'SHOOT POWER',
        finesse: 'CONTROL CURVE',
        power: 'POWER SHOT',
        chip: 'CHIP / LOOP',
      };
      this.powerLabel.textContent = labels[this.activeShotStyle];
    }
  }

  private releaseKick(): void {
    if (!this.chargingType) return;
    const type = this.chargingType;
    const style = this.activeShotStyle;
    const power = THREE.MathUtils.clamp(this.chargeAmount, 0.1, 1.0);
    this.chargingType = null;
    this.chargeAmount = 0;
    this.updatePowerUI(0);

    const dist = this.getPlayerBallDistance();
    if (!this.hasBall && dist > 2.4) return;

    const dir = this.player.getForwardVector();
    const strafeLeft = this.keys.has('KeyA') || this.keys.has('ArrowLeft');
    const strafeRight = this.keys.has('KeyD') || this.keys.has('ArrowRight');
    const keyCurve = (strafeLeft ? 1 : 0) - (strafeRight ? 1 : 0);
    const manualCurve = keyCurve !== 0 ? keyCurve : -this.joyInputX;

    if (type === 'shoot') {
      this.lastFiredShotStyle = style;

      if (style === 'finesse') {
        // Control / Finesse shot: strong Magnus curve + dipping topspin toward far post
        const autoCurlDir = Math.abs(manualCurve) > 0.15 ? Math.sign(manualCurve) : this.player.position.x >= 0 ? 1 : -1;
        const speed = 15 + power * 15.5;
        const loft = 3.4 + power * 6.4;
        const spin = autoCurlDir * (2.2 + power * 1.9);
        this.ball.kick(dir, speed, loft, spin, 1.35, 0x22d3ee);
      } else if (style === 'power') {
        // Power shot: blistering low-driven rocket
        const speed = 22 + power * 21;
        const loft = 1.4 + power * 4.9;
        const spin = manualCurve * 0.65;
        this.ball.kick(dir, speed, loft, spin, 0.55, 0xf97316);
      } else if (style === 'chip') {
        // Chip / Loop shot: high arc over keeper with backspin
        const speed = 10.5 + power * 9.5;
        const loft = 7.8 + power * 6.4;
        const spin = manualCurve * 0.5;
        this.ball.kick(dir, speed, loft, spin, -1.8, 0x7dd3fc);
      } else {
        // Standard balanced shot
        const speed = 15.5 + power * 20;
        const loft = 2.4 + power * 7.6;
        this.ball.kick(dir, speed, loft, manualCurve * (0.9 + power * 1.3), 0.35, 0xf8fafc);
      }
    } else {
      const speed = 11 + power * 14;
      const loft = 0.5 + power * 1.3;
      this.ball.kick(dir, speed, loft, manualCurve * 0.4, 0, 0xf8fafc);
    }

    this.hasBall = false;
    this.kickCooldown = 0.28;
    this.goalScoredThisShot = false;
    this.player.setChargeState(0);
    this.player.triggerKickAnimation(type, style);
    this.sound.playKick(power, type === 'shoot' ? style : 'normal');
    if (type === 'shoot') {
      const shakeBase = style === 'power' ? 0.22 : style === 'chip' ? 0.04 : 0.09;
      this.cameraShake = Math.max(this.cameraShake, shakeBase + power * (style === 'power' ? 0.22 : 0.1));
    }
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
    this.keeper.update(dt, this.ball, () => {
      this.streak = 0;
      this.updateScoreUI();
      this.sound.playBounce(14);
      this.cameraShake = 0.22;
      this.showBanner('SUPER SAVE!', 'warn');
    });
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
          const styleBonus = this.lastFiredShotStyle === 'normal' ? 100 : 150;
          const styleBanner: Record<ShotStyle, string> = {
            normal: 'GOAL! +100',
            finesse: 'CONTROL GOAL! +150',
            power: 'POWER SHOT GOAL! +150',
            chip: 'CHIP GOAL! +150',
          };
          this.score += styleBonus;
          this.sound.playGoal(this.lastFiredShotStyle !== 'normal');
          this.showBanner(
            styleBanner[this.lastFiredShotStyle],
            this.lastFiredShotStyle === 'normal' ? 'normal' : 'bonus'
          );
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

  private updateCamera(dt: number, sprint: boolean): void {
    if (this.keys.has('KeyQ')) this.cameraYaw += 1.8 * dt;
    if (this.keys.has('KeyE')) this.cameraYaw -= 1.8 * dt;

    // Dynamic FOV boost when sprinting
    const playerSpeed = Math.hypot(this.player.velocity.x, this.player.velocity.z);
    const targetFov = sprint && playerSpeed > 6.5 ? 60 : 55;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, 6 * dt));
      this.camera.updateProjectionMatrix();
    }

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

    // Subtly track the ball in flight after a kick so shots feel cinematic
    if (!this.hasBall && this.ball.velocity.length() > 4.0) {
      desiredLook.lerp(this.ball.position, 0.38);
    }

    const smooth = Math.min(1, 7.5 * dt);
    this.cameraPos.lerp(desiredPos, smooth);
    this.cameraLookAt.lerp(desiredLook, smooth);

    this.camera.position.copy(this.cameraPos);

    if (this.cameraShake > 0.001) {
      this.camera.position.x += (Math.random() - 0.5) * this.cameraShake;
      this.camera.position.y += (Math.random() - 0.5) * this.cameraShake;
      this.cameraShake = Math.max(0, this.cameraShake - dt * 1.4);
    }

    this.camera.lookAt(this.cameraLookAt);
  }

  private animate = (): void => {
    requestAnimationFrame(this.animate);
    const dt = Math.min(this.clock.getDelta(), 0.05);

    // Input vector (keyboard + mobile virtual joystick)
    let moveX = this.joyInputX;
    let moveZ = this.joyInputZ;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveZ -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveZ += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;
    const sprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.joySprint;

    // Determine player gaze target (goal in shoot mode, active teammate in pass mode, or ball when chasing)
    const lookTarget = !this.hasBall
      ? this.ball.position
      : this.mode === 'pass'
        ? this.pitch.passTargets[this.activePassTargetIdx]?.position
        : new THREE.Vector3(0, 1.2, GOAL_CONFIG.z);

    this.player.setChargeState(this.chargingType ? this.chargeAmount : 0);
    this.player.update(dt, moveX, moveZ, this.cameraYaw, sprint, lookTarget);

    // Kick charge update (power shot charges slightly slower for heavy feel)
    if (this.chargingType) {
      const chargeRate =
        this.chargingType === 'shoot' && this.activeShotStyle === 'power' ? 0.85 : 1.15;
      this.chargeAmount = Math.min(1, this.chargeAmount + dt * chargeRate);
      this.updatePowerUI(this.chargeAmount);
    }

    if (this.kickCooldown > 0) {
      this.kickCooldown = Math.max(0, this.kickCooldown - dt);
    }

    // Dribble pickup & realistic footstep-driven ball push
    const playerBallDist = this.getPlayerBallDistance();
    if (!this.hasBall && this.kickCooldown <= 0 && playerBallDist < 1.35 && this.ball.position.y < 1.1) {
      this.hasBall = true;
      this.ball.clearTrail();
    }

    if (this.hasBall) {
      const fwd = this.player.getForwardVector();
      const moveSpeed = Math.hypot(this.player.velocity.x, this.player.velocity.z);

      // Push ball slightly ahead on each running footstep for realistic dribbling cadence
      if (this.player.consumeDribbleStepPulse() && moveSpeed > 1.2) {
        this.dribblePushOffset = Math.min(0.65, 0.22 + moveSpeed * 0.045);
        this.sound.playBounce(2.2);
      }
      this.dribblePushOffset = THREE.MathUtils.lerp(this.dribblePushOffset, 0, Math.min(1, 5.5 * dt));

      const leadDist = 0.78 + this.dribblePushOffset;
      const targetX = this.player.position.x + fwd.x * leadDist;
      const targetZ = this.player.position.z + fwd.z * leadDist;

      this.ball.prevPosition.copy(this.ball.position);
      this.ball.position.x = THREE.MathUtils.lerp(this.ball.position.x, targetX, Math.min(1, 14 * dt));
      this.ball.position.z = THREE.MathUtils.lerp(this.ball.position.z, targetZ, Math.min(1, 14 * dt));
      this.ball.position.y = BALL_RADIUS;
      this.ball.velocity.copy(this.player.velocity);
      this.ball.mesh.position.copy(this.ball.position);

      const rollDx = this.ball.position.x - this.ball.prevPosition.x;
      const rollDz = this.ball.position.z - this.ball.prevPosition.z;
      const rollDist = Math.hypot(rollDx, rollDz);
      if (rollDist > 0.001) {
        const axis = new THREE.Vector3(rollDz, 0, -rollDx).normalize();
        this.ball.mesh.rotateOnWorldAxis(axis, rollDist / BALL_RADIUS);
      }
    } else {
      this.ball.update(dt, {
        onBounce: (spd) => this.sound.playBounce(spd),
        onPostHit: () => {
          this.sound.playPostHit();
          this.cameraShake = 0.24;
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

    this.updateCamera(dt, sprint);
    this.renderer.render(this.scene, this.camera);
  };
}
