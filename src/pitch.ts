import * as THREE from 'three';
import { ArticulatedHuman, createFootballer } from './humanoid';
import { GOAL_CONFIG } from './types';

export interface PassTarget {
  group: THREE.Group;
  human: ArticulatedHuman;
  ring: THREE.Mesh;
  position: THREE.Vector3;
  active: boolean;
}

export interface PitchEntities {
  shootTarget: THREE.Mesh;
  shootTargetPos: THREE.Vector3;
  keeperGroup: THREE.Group;
  keeperHuman: ArticulatedHuman;
  passTargets: PassTarget[];
}

function createGrassTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const stripeCount = 8;
  const stripeH = canvas.height / stripeCount;
  for (let i = 0; i < stripeCount; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#2f8a3d' : '#287a35';
    ctx.fillRect(0, i * stripeH, canvas.width, stripeH);
  }

  for (let i = 0; i < 6000; i++) {
    const x = Math.random() * canvas.width;
    const y = Math.random() * canvas.height;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.04)';
    ctx.fillRect(x, y, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 5);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createNetTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);
  ctx.strokeStyle = 'rgba(245, 250, 255, 0.72)';
  ctx.lineWidth = 4;

  const step = 32;
  for (let i = 0; i <= 128; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 128);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(128, i);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(10, 4);
  return tex;
}

function addLine(
  parent: THREE.Object3D,
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  width = 0.12
): void {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const len = Math.hypot(dx, dz);
  const geo = new THREE.PlaneGeometry(len, width);
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.rotation.z = -Math.atan2(dz, dx);
  mesh.position.set((x1 + x2) / 2, 0.015, (z1 + z2) / 2);
  parent.add(mesh);
}

function addRectOutline(
  parent: THREE.Object3D,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number
): void {
  addLine(parent, minX, minZ, maxX, minZ);
  addLine(parent, minX, maxZ, maxX, maxZ);
  addLine(parent, minX, minZ, minX, maxZ);
  addLine(parent, maxX, minZ, maxX, maxZ);
}

function buildGoal(scene: THREE.Scene): void {
  const { z, width, height, depth, postRadius } = GOAL_CONFIG;
  const halfW = width / 2;
  const goalGroup = new THREE.Group();

  const postMat = new THREE.MeshStandardMaterial({
    color: 0xf7f9fc,
    roughness: 0.25,
    metalness: 0.35,
  });

  const postGeo = new THREE.CylinderGeometry(postRadius, postRadius, height, 16);
  const leftPost = new THREE.Mesh(postGeo, postMat);
  leftPost.position.set(-halfW, height / 2, z);
  leftPost.castShadow = true;
  goalGroup.add(leftPost);

  const rightPost = new THREE.Mesh(postGeo, postMat);
  rightPost.position.set(halfW, height / 2, z);
  rightPost.castShadow = true;
  goalGroup.add(rightPost);

  const barGeo = new THREE.CylinderGeometry(postRadius, postRadius, width + postRadius * 2, 16);
  const crossbar = new THREE.Mesh(barGeo, postMat);
  crossbar.rotation.z = Math.PI / 2;
  crossbar.position.set(0, height, z);
  crossbar.castShadow = true;
  goalGroup.add(crossbar);

  const backBarMat = new THREE.MeshStandardMaterial({ color: 0xdbe3ec, roughness: 0.4, metalness: 0.4 });
  const backPostGeo = new THREE.CylinderGeometry(0.05, 0.05, height, 12);
  [-halfW, halfW].forEach((x) => {
    const backPost = new THREE.Mesh(backPostGeo, backBarMat);
    backPost.position.set(x, height / 2, z - depth);
    goalGroup.add(backPost);

    const topDepthGeo = new THREE.CylinderGeometry(0.05, 0.05, depth, 12);
    const topBar = new THREE.Mesh(topDepthGeo, backBarMat);
    topBar.rotation.x = Math.PI / 2;
    topBar.position.set(x, height, z - depth / 2);
    goalGroup.add(topBar);

    const bottomBar = new THREE.Mesh(topDepthGeo, backBarMat);
    bottomBar.rotation.x = Math.PI / 2;
    bottomBar.position.set(x, 0.05, z - depth / 2);
    goalGroup.add(bottomBar);
  });

  const backTop = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.05, width, 12),
    backBarMat
  );
  backTop.rotation.z = Math.PI / 2;
  backTop.position.set(0, height, z - depth);
  goalGroup.add(backTop);

  const netTex = createNetTexture();
  const netMat = new THREE.MeshBasicMaterial({
    map: netTex,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const backNet = new THREE.Mesh(new THREE.PlaneGeometry(width, height), netMat);
  backNet.position.set(0, height / 2, z - depth);
  goalGroup.add(backNet);

  const topNet = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), netMat);
  topNet.rotation.x = Math.PI / 2;
  topNet.position.set(0, height, z - depth / 2);
  goalGroup.add(topNet);

  const sideNetGeo = new THREE.PlaneGeometry(depth, height);
  const leftNet = new THREE.Mesh(sideNetGeo, netMat);
  leftNet.rotation.y = Math.PI / 2;
  leftNet.position.set(-halfW, height / 2, z - depth / 2);
  goalGroup.add(leftNet);

  const rightNet = new THREE.Mesh(sideNetGeo, netMat);
  rightNet.rotation.y = Math.PI / 2;
  rightNet.position.set(halfW, height / 2, z - depth / 2);
  goalGroup.add(rightNet);

  scene.add(goalGroup);
}

function buildKeeper(): { group: THREE.Group; human: ArticulatedHuman } {
  const human = createFootballer({
    primary: '#eab308',
    secondary: '#ca8a04',
    shorts: 0x111827,
    socks: '#111827',
    sockStripe: '#facc15',
    boot: 0x111827,
    bootAccent: 0xa3e635,
    skin: 0xe6b58d,
    hair: 0x292524,
    number: '1',
    hasGloves: true,
    gloveColor: 0x84cc16,
  });

  // Keeper faces +Z (toward the shooter)
  human.root.rotation.y = Math.PI;
  human.root.position.set(0, 0, GOAL_CONFIG.z + 1.1);

  // Ready crouch pose
  human.pelvis.position.y = 0.86;
  human.torso.rotation.x = -0.18;
  human.leftHip.rotation.x = 0.25;
  human.rightHip.rotation.x = 0.25;
  human.leftKnee.rotation.x = -0.45;
  human.rightKnee.rotation.x = -0.45;
  human.leftShoulder.rotation.x = 0.55;
  human.rightShoulder.rotation.x = 0.55;
  human.leftShoulder.rotation.z = -0.6;
  human.rightShoulder.rotation.z = 0.6;
  human.leftElbow.rotation.x = 0.7;
  human.rightElbow.rotation.x = 0.7;

  return { group: human.root, human };
}

function buildPassTargets(scene: THREE.Scene): PassTarget[] {
  const specs: Array<{ x: number; z: number; num: string; hair: number }> = [
    { x: -11, z: -18, num: '7', hair: 0x1c1917 },
    { x: 11, z: -18, num: '11', hair: 0x451a03 },
    { x: -14, z: -6, num: '8', hair: 0x27272a },
    { x: 14, z: -6, num: '9', hair: 0x3b2314 },
    { x: 0, z: -21, num: '14', hair: 0x18181b },
    { x: -8, z: 4, num: '17', hair: 0x292524 },
    { x: 8, z: 4, num: '20', hair: 0x1e1b18 },
  ];

  const targets: PassTarget[] = [];

  for (const s of specs) {
    const group = new THREE.Group();
    group.position.set(s.x, 0, s.z);

    const human = createFootballer({
      primary: '#dc2626',
      secondary: '#991b1b',
      shorts: 0x0f172a,
      socks: '#b91c1c',
      sockStripe: '#ffffff',
      boot: 0xf8fafc,
      bootAccent: 0xef4444,
      skin: 0xedb992,
      hair: s.hair,
      number: s.num,
    });
    group.add(human.root);

    // Ground highlight ring
    const ringGeo = new THREE.RingGeometry(1.1, 1.45, 32);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.25,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.025;
    group.add(ring);

    group.visible = false;
    scene.add(group);

    targets.push({
      group,
      human,
      ring,
      position: new THREE.Vector3(s.x, 0, s.z),
      active: false,
    });
  }

  return targets;
}

export function createPitch(scene: THREE.Scene): PitchEntities {
  const grassTex = createGrassTexture();
  const fieldGeo = new THREE.PlaneGeometry(76, 86);
  const fieldMat = new THREE.MeshStandardMaterial({
    map: grassTex,
    roughness: 0.92,
    metalness: 0.0,
  });
  const field = new THREE.Mesh(fieldGeo, fieldMat);
  field.rotation.x = -Math.PI / 2;
  field.receiveShadow = true;
  scene.add(field);

  const lines = new THREE.Group();
  addRectOutline(lines, -24, 24, GOAL_CONFIG.z, 22);
  addRectOutline(lines, -16, 16, GOAL_CONFIG.z, GOAL_CONFIG.z + 16.5);
  addRectOutline(lines, -7.5, 7.5, GOAL_CONFIG.z, GOAL_CONFIG.z + 5.5);

  const spot = new THREE.Mesh(
    new THREE.CircleGeometry(0.22, 16),
    new THREE.MeshBasicMaterial({ color: 0xffffff })
  );
  spot.rotation.x = -Math.PI / 2;
  spot.position.set(0, 0.018, GOAL_CONFIG.z + 11);
  lines.add(spot);

  const centerCircle = new THREE.Mesh(
    new THREE.RingGeometry(6.88, 7.0, 48),
    new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide })
  );
  centerCircle.rotation.x = -Math.PI / 2;
  centerCircle.position.set(0, 0.016, 22);
  lines.add(centerCircle);

  scene.add(lines);

  const boardMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.5 });
  const backBoard = new THREE.Mesh(new THREE.BoxGeometry(58, 1.1, 0.4), boardMat);
  backBoard.position.set(0, 0.55, GOAL_CONFIG.z - 5.5);
  scene.add(backBoard);

  const backAccent = new THREE.Mesh(new THREE.BoxGeometry(58, 0.25, 0.45), accentMat);
  backAccent.position.set(0, 1.15, GOAL_CONFIG.z - 5.5);
  scene.add(backAccent);

  [-28, 28].forEach((x) => {
    const sideBoard = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.1, 64), boardMat);
    sideBoard.position.set(x, 0.55, -4);
    scene.add(sideBoard);
  });

  buildGoal(scene);

  const shootTargetGeo = new THREE.TorusGeometry(0.55, 0.085, 14, 32);
  const shootTargetMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xca8a04,
    emissiveIntensity: 0.45,
    roughness: 0.3,
  });
  const shootTarget = new THREE.Mesh(shootTargetGeo, shootTargetMat);
  const shootTargetPos = new THREE.Vector3(2.2, 1.65, GOAL_CONFIG.z - 0.18);
  shootTarget.position.copy(shootTargetPos);
  scene.add(shootTarget);

  const keeper = buildKeeper();
  scene.add(keeper.group);

  const passTargets = buildPassTargets(scene);

  return {
    shootTarget,
    shootTargetPos,
    keeperGroup: keeper.group,
    keeperHuman: keeper.human,
    passTargets,
  };
}
