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
  passTargets: PassTarget[];
}

function createGrassTextures(): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = 512;
  colorCanvas.height = 512;
  const ctx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 512;
  bumpCanvas.height = 512;
  const bctx = bumpCanvas.getContext('2d')!;

  const stripeCount = 8;
  const stripeH = colorCanvas.height / stripeCount;
  for (let i = 0; i < stripeCount; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#2b7d36' : '#236b2d';
    ctx.fillRect(0, i * stripeH, colorCanvas.width, stripeH);
  }

  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 512, 512);

  // Fine blades & turf variation
  for (let i = 0; i < 14000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const bright = Math.random() > 0.5;
    ctx.fillStyle = bright ? 'rgba(140, 210, 110, 0.06)' : 'rgba(10, 35, 12, 0.07)';
    ctx.fillRect(x, y, 2, 3);

    const bv = bright ? 165 : 95;
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(x, y, 2, 2);
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(5, 6);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(10, 12);

  return { map, bumpMap };
}

function createCrowdStandTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, 512, 256);

  const colors = ['#2563eb', '#dc2626', '#f8fafc', '#facc15', '#334155', '#0ea5e9', '#94a3b8'];
  for (let row = 0; row < 16; row++) {
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fillRect(0, row * 16, 512, 3);
    for (let col = 0; col < 64; col++) {
      ctx.fillStyle = colors[(row * 13 + col * 7) % colors.length];
      ctx.fillRect(col * 8 + 1, row * 16 + 4, 6, 10);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(4, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createAdBoardTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 1024, 0);
  grad.addColorStop(0, '#0f172a');
  grad.addColorStop(0.5, '#1e3a8a');
  grad.addColorStop(1, '#0f172a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 128);

  ctx.fillStyle = '#10b981';
  ctx.fillRect(0, 0, 1024, 10);
  ctx.fillRect(0, 118, 1024, 10);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '900 44px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SOCCER 3D  •  TRAINING ARENA  •  PRO PRACTICE', 512, 64);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createNetTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);
  ctx.strokeStyle = 'rgba(245, 250, 255, 0.78)';
  ctx.lineWidth = 3.5;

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
  tex.repeat.set(12, 5);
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
  const mat = new THREE.MeshBasicMaterial({ color: 0xf8fafc, side: THREE.DoubleSide });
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
    color: 0xffffff,
    roughness: 0.2,
    metalness: 0.45,
  });

  const postGeo = new THREE.CylinderGeometry(postRadius, postRadius, height, 20);
  const leftPost = new THREE.Mesh(postGeo, postMat);
  leftPost.position.set(-halfW, height / 2, z);
  leftPost.castShadow = true;
  goalGroup.add(leftPost);

  const rightPost = new THREE.Mesh(postGeo, postMat);
  rightPost.position.set(halfW, height / 2, z);
  rightPost.castShadow = true;
  goalGroup.add(rightPost);

  const barGeo = new THREE.CylinderGeometry(postRadius, postRadius, width + postRadius * 2, 20);
  const crossbar = new THREE.Mesh(barGeo, postMat);
  crossbar.rotation.z = Math.PI / 2;
  crossbar.position.set(0, height, z);
  crossbar.castShadow = true;
  goalGroup.add(crossbar);

  const backBarMat = new THREE.MeshStandardMaterial({ color: 0xdbe3ec, roughness: 0.35, metalness: 0.5 });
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

function buildStadium(scene: THREE.Scene): void {
  const standTex = createCrowdStandTexture();
  const standMat = new THREE.MeshStandardMaterial({
    map: standTex,
    roughness: 0.85,
    metalness: 0.05,
  });
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.45, metalness: 0.3 });
  const adTex = createAdBoardTexture();
  const adMat = new THREE.MeshStandardMaterial({ map: adTex, roughness: 0.45, metalness: 0.1 });

  // Perimeter LED ad boards
  const backAd = new THREE.Mesh(new THREE.BoxGeometry(58, 1.15, 0.35), adMat);
  backAd.position.set(0, 0.58, GOAL_CONFIG.z - 5.5);
  scene.add(backAd);

  [-28.5, 28.5].forEach((x) => {
    const sideAd = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.15, 66), adMat);
    sideAd.position.set(x, 0.58, -4);
    scene.add(sideAd);
  });

  // North Stand (behind goal)
  const northStand = new THREE.Mesh(new THREE.BoxGeometry(72, 11, 14), standMat);
  northStand.position.set(0, 5.2, GOAL_CONFIG.z - 15);
  northStand.rotation.x = 0.28;
  scene.add(northStand);

  const northRoof = new THREE.Mesh(new THREE.BoxGeometry(74, 0.7, 16), roofMat);
  northRoof.position.set(0, 14.5, GOAL_CONFIG.z - 15.5);
  northRoof.rotation.x = 0.08;
  scene.add(northRoof);

  // East & West Stands
  [-38, 38].forEach((x) => {
    const sign = Math.sign(x);
    const sideStand = new THREE.Mesh(new THREE.BoxGeometry(14, 10, 76), standMat);
    sideStand.position.set(x, 4.8, -4);
    sideStand.rotation.z = sign * 0.26;
    scene.add(sideStand);

    const sideRoof = new THREE.Mesh(new THREE.BoxGeometry(15, 0.7, 78), roofMat);
    sideRoof.position.set(x, 13.8, -4);
    sideRoof.rotation.z = sign * 0.06;
    scene.add(sideRoof);
  });

  // 4 Stadium Floodlight Towers
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.5, metalness: 0.6 });
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xfffbeb });
  const towerPositions: Array<[number, number]> = [
    [-34, GOAL_CONFIG.z - 10],
    [34, GOAL_CONFIG.z - 10],
    [-34, 28],
    [34, 28],
  ];

  for (const [tx, tz] of towerPositions) {
    const tower = new THREE.Group();
    tower.position.set(tx, 0, tz);

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.75, 26, 12), poleMat);
    pole.position.y = 13;
    tower.add(pole);

    const head = new THREE.Mesh(new THREE.BoxGeometry(4.6, 2.6, 0.8), concreteMat);
    head.position.set(0, 26, 0);
    head.lookAt(0, 0, -10);
    tower.add(head);

    const lights = new THREE.Mesh(new THREE.PlaneGeometry(4.1, 2.1), lampMat);
    lights.position.set(0, 0, 0.42);
    head.add(lights);

    scene.add(tower);
  }

  // Corner flags
  const flagPoleMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.4 });
  const flagClothMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    roughness: 0.6,
    side: THREE.DoubleSide,
  });
  [
    [-24, GOAL_CONFIG.z],
    [24, GOAL_CONFIG.z],
  ].forEach(([fx, fz]) => {
    const flagPole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.5, 8), flagPoleMat);
    flagPole.position.set(fx, 0.75, fz);
    scene.add(flagPole);

    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.28), flagClothMat);
    cloth.position.set(fx + 0.22, 1.34, fz);
    scene.add(cloth);
  });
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
  // Surrounding stadium turf apron
  const apron = new THREE.Mesh(
    new THREE.PlaneGeometry(160, 160),
    new THREE.MeshStandardMaterial({ color: 0x1e5628, roughness: 0.96 })
  );
  apron.rotation.x = -Math.PI / 2;
  apron.position.y = -0.02;
  apron.receiveShadow = true;
  scene.add(apron);

  // Main pitch grass with bump map
  const { map: grassMap, bumpMap: grassBump } = createGrassTextures();
  const fieldGeo = new THREE.PlaneGeometry(76, 86);
  const fieldMat = new THREE.MeshStandardMaterial({
    map: grassMap,
    bumpMap: grassBump,
    bumpScale: 0.04,
    roughness: 0.9,
    metalness: 0.0,
  });
  const field = new THREE.Mesh(fieldGeo, fieldMat);
  field.rotation.x = -Math.PI / 2;
  field.receiveShadow = true;
  scene.add(field);

  // Pitch markings
  const lines = new THREE.Group();
  addRectOutline(lines, -24, 24, GOAL_CONFIG.z, 22);
  addRectOutline(lines, -16, 16, GOAL_CONFIG.z, GOAL_CONFIG.z + 16.5);
  addRectOutline(lines, -7.5, 7.5, GOAL_CONFIG.z, GOAL_CONFIG.z + 5.5);

  // Penalty spot
  const spot = new THREE.Mesh(
    new THREE.CircleGeometry(0.22, 16),
    new THREE.MeshBasicMaterial({ color: 0xf8fafc })
  );
  spot.rotation.x = -Math.PI / 2;
  spot.position.set(0, 0.018, GOAL_CONFIG.z + 11);
  lines.add(spot);

  // Penalty arc
  const penArc = new THREE.Mesh(
    new THREE.RingGeometry(9.03, 9.15, 36, 1, -Math.PI * 0.8, Math.PI * 0.6),
    new THREE.MeshBasicMaterial({ color: 0xf8fafc, side: THREE.DoubleSide })
  );
  penArc.rotation.x = -Math.PI / 2;
  penArc.position.set(0, 0.016, GOAL_CONFIG.z + 11);
  lines.add(penArc);

  // Center circle
  const centerCircle = new THREE.Mesh(
    new THREE.RingGeometry(6.88, 7.0, 48),
    new THREE.MeshBasicMaterial({ color: 0xf8fafc, side: THREE.DoubleSide })
  );
  centerCircle.rotation.x = -Math.PI / 2;
  centerCircle.position.set(0, 0.016, 22);
  lines.add(centerCircle);

  scene.add(lines);

  buildGoal(scene);
  buildStadium(scene);

  const shootTargetGeo = new THREE.TorusGeometry(0.55, 0.085, 14, 32);
  const shootTargetMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xca8a04,
    emissiveIntensity: 0.5,
    roughness: 0.25,
  });
  const shootTarget = new THREE.Mesh(shootTargetGeo, shootTargetMat);
  const shootTargetPos = new THREE.Vector3(2.2, 1.65, GOAL_CONFIG.z - 0.18);
  shootTarget.position.copy(shootTargetPos);
  scene.add(shootTarget);

  const passTargets = buildPassTargets(scene);

  return {
    shootTarget,
    shootTargetPos,
    passTargets,
  };
}
