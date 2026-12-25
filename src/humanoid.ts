import * as THREE from 'three';

export interface KitColors {
  primary: string;
  secondary: string;
  shorts: number;
  socks: string;
  sockStripe: string;
  boot: number;
  bootAccent: number;
  skin: number;
  hair: number;
  number: string;
  hasGloves?: boolean;
  gloveColor?: number;
}

export interface ArticulatedHuman {
  root: THREE.Group;
  pelvis: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  leftShoulder: THREE.Group;
  leftElbow: THREE.Group;
  rightShoulder: THREE.Group;
  rightElbow: THREE.Group;
  leftHip: THREE.Group;
  leftKnee: THREE.Group;
  rightHip: THREE.Group;
  rightKnee: THREE.Group;
}

function createFabricBumpTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle fabric weave
  for (let y = 0; y < 256; y += 4) {
    for (let x = 0; x < 256; x += 4) {
      const v = (x + y) % 8 === 0 ? 142 : 114;
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(x, y, 2, 2);
    }
  }

  // Soft cloth fold creases
  for (let i = 0; i < 12; i++) {
    const grad = ctx.createLinearGradient(0, i * 22, 256, i * 22 + 18);
    grad.addColorStop(0, 'rgba(255,255,255,0.0)');
    grad.addColorStop(0.5, 'rgba(255,255,255,0.12)');
    grad.addColorStop(1, 'rgba(0,0,0,0.1)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, i * 22, 256, 16);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

const sharedFabricBump = createFabricBumpTexture();

function createJerseyTexture(kit: KitColors): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, kit.primary);
  grad.addColorStop(0.7, kit.secondary);
  grad.addColorStop(1, kit.secondary);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Athletic jersey mesh panels & subtle vertical pinstripes
  ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
  for (let x = 0; x < 512; x += 24) {
    ctx.fillRect(x, 0, 8, 512);
  }

  // Collar trim
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 512, 22);
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.fillRect(0, 22, 512, 6);

  // Subtle torso shading (pectoral & abdominal depth)
  const chestShade = ctx.createRadialGradient(128, 170, 12, 128, 170, 110);
  chestShade.addColorStop(0, 'rgba(255,255,255,0.12)');
  chestShade.addColorStop(1, 'rgba(0,0,0,0.14)');
  ctx.fillStyle = chestShade;
  ctx.fillRect(40, 60, 180, 260);

  // Back number (u = 0.75 -> x = 384)
  ctx.save();
  ctx.fillStyle = '#f8fafc';
  ctx.font = '900 144px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 10;
  ctx.fillText(kit.number, 384, 255);
  ctx.restore();

  // Front crest emblem (u = 0.25 -> x = 128, left chest -> x = 160)
  ctx.save();
  ctx.fillStyle = '#facc15';
  ctx.beginPath();
  ctx.arc(160, 146, 17, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3.5;
  ctx.stroke();
  ctx.restore();

  // Sponsor mark on front
  ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
  ctx.font = '800 22px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SOCCER 3D', 128, 228);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createFaceTexture(skinHex: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const c = new THREE.Color(skinHex);
  ctx.fillStyle = `#${c.getHexString()}`;
  ctx.fillRect(0, 0, 512, 512);

  // Realistic skin subsurface-like tonal variation
  const faceGrad = ctx.createLinearGradient(0, 60, 0, 470);
  faceGrad.addColorStop(0, 'rgba(255, 235, 220, 0.12)');
  faceGrad.addColorStop(0.5, 'rgba(210, 120, 95, 0.08)');
  faceGrad.addColorStop(1, 'rgba(75, 42, 28, 0.22)');
  ctx.fillStyle = faceGrad;
  ctx.fillRect(0, 0, 512, 512);

  // Front face center on SphereGeometry UV is u = 0.75 (x = 384)
  const cx = 384;

  // Subtle cheekbone & eye socket shading
  [-28, 28].forEach((ox) => {
    const socket = ctx.createRadialGradient(cx + ox, 248, 4, cx + ox, 248, 24);
    socket.addColorStop(0, 'rgba(70, 35, 20, 0.18)');
    socket.addColorStop(1, 'rgba(70, 35, 20, 0.0)');
    ctx.fillStyle = socket;
    ctx.fillRect(cx + ox - 26, 220, 52, 52);
  });

  // Eyebrows
  ctx.strokeStyle = '#231710';
  ctx.lineWidth = 6.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - 42, 224);
  ctx.quadraticCurveTo(cx - 26, 214, cx - 10, 222);
  ctx.moveTo(cx + 10, 222);
  ctx.quadraticCurveTo(cx + 26, 214, cx + 42, 224);
  ctx.stroke();

  // Detailed eyes
  [-24, 24].forEach((ox) => {
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.ellipse(cx + ox, 246, 12, 7.2, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#3b2416';
    ctx.beginPath();
    ctx.arc(cx + ox, 246, 5.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#09090b';
    ctx.beginPath();
    ctx.arc(cx + ox, 246, 3.0, 0, Math.PI * 2);
    ctx.fill();

    // Eye specular highlight
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx + ox - 2, 244, 1.4, 0, Math.PI * 2);
    ctx.fill();

    // Upper lash line
    ctx.strokeStyle = '#1c120c';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(cx + ox, 248, 12, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();
  });

  // Nose bridge shading
  ctx.strokeStyle = 'rgba(110, 62, 42, 0.28)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(cx - 5, 250);
  ctx.lineTo(cx - 7, 282);
  ctx.moveTo(cx + 5, 250);
  ctx.lineTo(cx + 7, 282);
  ctx.stroke();

  // Natural lips
  ctx.fillStyle = 'rgba(165, 92, 78, 0.55)';
  ctx.beginPath();
  ctx.ellipse(cx, 314, 18, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(115, 58, 48, 0.65)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(cx - 17, 314);
  ctx.quadraticCurveTo(cx, 318, cx + 17, 314);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSockTexture(sockColor: string, stripeColor: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = sockColor;
  ctx.fillRect(0, 0, 128, 256);
  ctx.fillStyle = stripeColor;
  ctx.fillRect(0, 18, 128, 14);
  ctx.fillRect(0, 40, 128, 10);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createMuscularLimbGeometry(
  profile: Array<[number, number]>,
  segments = 20
): THREE.LatheGeometry {
  const pts = profile.map(([r, y]) => new THREE.Vector2(r, y));
  return new THREE.LatheGeometry(pts, segments);
}

export function createFootballer(kit: KitColors): ArticulatedHuman {
  const root = new THREE.Group();

  const jerseyMat = new THREE.MeshStandardMaterial({
    map: createJerseyTexture(kit),
    bumpMap: sharedFabricBump,
    bumpScale: 0.008,
    roughness: 0.66,
    metalness: 0.03,
  });
  const sleeveMat = new THREE.MeshStandardMaterial({
    color: kit.primary,
    bumpMap: sharedFabricBump,
    bumpScale: 0.006,
    roughness: 0.66,
  });
  const shortsMat = new THREE.MeshStandardMaterial({
    color: kit.shorts,
    bumpMap: sharedFabricBump,
    bumpScale: 0.006,
    roughness: 0.72,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: kit.skin,
    roughness: 0.48,
    metalness: 0.02,
  });
  const faceMat = new THREE.MeshStandardMaterial({
    map: createFaceTexture(kit.skin),
    roughness: 0.46,
    metalness: 0.02,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: kit.hair,
    roughness: 0.78,
  });
  const sockMat = new THREE.MeshStandardMaterial({
    map: createSockTexture(kit.socks, kit.sockStripe),
    bumpMap: sharedFabricBump,
    bumpScale: 0.005,
    roughness: 0.76,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: kit.boot,
    roughness: 0.28,
    metalness: 0.18,
  });
  const bootAccentMat = new THREE.MeshStandardMaterial({
    color: kit.bootAccent,
    roughness: 0.25,
    metalness: 0.2,
  });
  const soleMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.5,
  });
  const handMat = kit.hasGloves
    ? new THREE.MeshStandardMaterial({
        color: kit.gloveColor ?? 0xa3e635,
        roughness: 0.42,
        metalness: 0.05,
      })
    : skinMat;

  // Pelvis (center height ~0.95m)
  const pelvis = new THREE.Group();
  pelvis.position.set(0, 0.95, 0);
  root.add(pelvis);

  const hipGeo = createMuscularLimbGeometry([
    [0.01, -0.09],
    [0.145, -0.06],
    [0.175, 0.0],
    [0.165, 0.08],
    [0.01, 0.11],
  ], 24);
  hipGeo.scale(1.12, 1.0, 0.76);
  const hipMesh = new THREE.Mesh(hipGeo, shortsMat);
  hipMesh.castShadow = true;
  pelvis.add(hipMesh);

  // Torso (anatomical chest, lats, tapered waist)
  const torso = new THREE.Group();
  torso.position.set(0, 0.08, 0);
  pelvis.add(torso);

  const torsoGeo = createMuscularLimbGeometry([
    [0.01, 0.0],
    [0.16, 0.02],
    [0.15, 0.12],  // waist
    [0.172, 0.24], // obliques
    [0.198, 0.36], // lower chest / lats
    [0.222, 0.48], // broad chest & shoulders
    [0.185, 0.54], // trapezius slope
    [0.072, 0.57], // neck base
  ], 28);
  torsoGeo.scale(1.08, 1.0, 0.70);
  const torsoMesh = new THREE.Mesh(torsoGeo, jerseyMat);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  torso.add(torsoMesh);

  // Muscular neck
  const neckGeo = createMuscularLimbGeometry([
    [0.074, 0.0],
    [0.06, 0.04],
    [0.056, 0.1],
    [0.059, 0.13],
  ], 18);
  const neck = new THREE.Mesh(neckGeo, skinMat);
  neck.position.set(0, 0.55, 0);
  neck.castShadow = true;
  torso.add(neck);

  // Head group
  const head = new THREE.Group();
  head.position.set(0, 0.755, -0.005);
  torso.add(head);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.112, 28, 24), faceMat);
  cranium.scale.set(0.90, 1.13, 1.0);
  cranium.castShadow = true;
  head.add(cranium);

  // Sculpted jaw/chin
  const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.068, 16, 14), skinMat);
  jaw.scale.set(0.92, 0.85, 0.95);
  jaw.position.set(0, -0.068, -0.026);
  head.add(jaw);

  // Sculpted nose
  const nose = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.026, 6, 10), skinMat);
  nose.rotation.x = 0.25;
  nose.position.set(0, -0.012, -0.106);
  head.add(nose);

  // Ears
  [-0.101, 0.101].forEach((x) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.024, 12, 12), skinMat);
    ear.scale.set(0.42, 1.25, 0.78);
    ear.position.set(x, -0.006, 0.005);
    head.add(ear);
  });

  // Layered realistic hair volume
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.118, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairMat
  );
  hairCap.scale.set(0.93, 1.12, 1.04);
  hairCap.position.set(0, 0.018, 0.012);
  hairCap.castShadow = true;
  head.add(hairCap);

  const hairCrown = new THREE.Mesh(new THREE.SphereGeometry(0.088, 16, 12), hairMat);
  hairCrown.scale.set(1.05, 0.52, 1.25);
  hairCrown.position.set(0, 0.108, -0.012);
  hairCrown.rotation.x = 0.12;
  head.add(hairCrown);

  // Build articulated muscular arm
  const buildArm = (side: -1 | 1): { shoulder: THREE.Group; elbow: THREE.Group } => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.245, 0.48, 0);
    torso.add(shoulder);

    // Deltoid shoulder muscle
    const deltoid = new THREE.Mesh(new THREE.SphereGeometry(0.068, 16, 14), sleeveMat);
    deltoid.scale.set(0.95, 1.08, 0.95);
    deltoid.castShadow = true;
    shoulder.add(deltoid);

    // Fitted sleeve
    const sleeveGeo = createMuscularLimbGeometry([
      [0.056, -0.17],
      [0.061, -0.08],
      [0.065, 0.0],
    ], 16);
    const sleeve = new THREE.Mesh(sleeveGeo, sleeveMat);
    sleeve.castShadow = true;
    shoulder.add(sleeve);

    // Bicep / tricep contour
    const upperArmGeo = createMuscularLimbGeometry([
      [0.042, -0.29],
      [0.051, -0.22],
      [0.048, -0.15],
    ], 16);
    const upperArm = new THREE.Mesh(upperArmGeo, skinMat);
    upperArm.castShadow = true;
    shoulder.add(upperArm);

    // Elbow joint
    const elbow = new THREE.Group();
    elbow.position.set(0, -0.295, 0);
    shoulder.add(elbow);

    const elbowJoint = new THREE.Mesh(new THREE.SphereGeometry(0.041, 12, 12), skinMat);
    elbow.add(elbowJoint);

    // Tapered forearm
    const forearmGeo = createMuscularLimbGeometry([
      [0.030, -0.25],
      [0.037, -0.15],
      [0.044, -0.04],
      [0.040, 0.0],
    ], 16);
    const forearm = new THREE.Mesh(forearmGeo, skinMat);
    forearm.castShadow = true;
    elbow.add(forearm);

    // Wrist & Hand / Goalkeeper Glove
    const handGroup = new THREE.Group();
    handGroup.position.set(0, -0.28, -0.008);
    elbow.add(handGroup);

    if (kit.hasGloves) {
      const palm = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.065, 8, 12), handMat);
      palm.scale.set(0.95, 1.0, 0.65);
      palm.castShadow = true;
      handGroup.add(palm);

      const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.015, 0.032, 6, 8), handMat);
      thumb.position.set(-side * 0.038, 0.008, -0.012);
      thumb.rotation.z = side * 0.55;
      handGroup.add(thumb);
    } else {
      const palm = new THREE.Mesh(new THREE.CapsuleGeometry(0.026, 0.048, 8, 10), handMat);
      palm.scale.set(0.92, 1.0, 0.58);
      palm.castShadow = true;
      handGroup.add(palm);

      const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.022, 6, 8), handMat);
      thumb.position.set(-side * 0.024, 0.01, -0.01);
      thumb.rotation.z = side * 0.5;
      handGroup.add(thumb);
    }

    return { shoulder, elbow };
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  // Build articulated muscular leg
  const buildLeg = (side: -1 | 1): { hip: THREE.Group; knee: THREE.Group } => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.112, -0.03, 0);
    pelvis.add(hip);

    // Shorts leg
    const shortsLegGeo = createMuscularLimbGeometry([
      [0.082, -0.22],
      [0.088, -0.10],
      [0.092, 0.0],
    ], 18);
    const shortLeg = new THREE.Mesh(shortsLegGeo, shortsMat);
    shortLeg.castShadow = true;
    hip.add(shortLeg);

    // Muscular quadriceps / hamstring thigh
    const thighGeo = createMuscularLimbGeometry([
      [0.056, -0.44],
      [0.068, -0.34],
      [0.078, -0.24],
      [0.076, -0.18],
    ], 18);
    const thigh = new THREE.Mesh(thighGeo, skinMat);
    thigh.castShadow = true;
    hip.add(thigh);

    // Knee joint
    const knee = new THREE.Group();
    knee.position.set(0, -0.445, 0);
    hip.add(knee);

    const kneeCap = new THREE.Mesh(new THREE.SphereGeometry(0.055, 14, 14), skinMat);
    kneeCap.scale.set(0.95, 1.0, 1.05);
    knee.add(kneeCap);

    // Sculpted calf muscle + football sock
    const calfGeo = createMuscularLimbGeometry([
      [0.037, -0.40], // ankle
      [0.044, -0.29], // lower calf
      [0.061, -0.16], // gastrocnemius bulge
      [0.057, -0.06], // upper calf
      [0.052, 0.0],
    ], 18);
    const sock = new THREE.Mesh(calfGeo, sockMat);
    sock.castShadow = true;
    knee.add(sock);

    // Sleek sculpted football boot
    const bootGroup = new THREE.Group();
    bootGroup.position.set(0, -0.435, -0.05);
    knee.add(bootGroup);

    const bootBody = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.145, 10, 14), bootMat);
    bootBody.rotation.x = Math.PI / 2;
    bootBody.scale.set(1.06, 1.0, 0.78);
    bootBody.castShadow = true;
    bootGroup.add(bootBody);

    const bootSole = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.14, 8, 12), soleMat);
    bootSole.rotation.x = Math.PI / 2;
    bootSole.scale.set(1.04, 1.0, 0.25);
    bootSole.position.set(0, -0.028, 0);
    bootGroup.add(bootSole);

    const bootAccent = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.06, 8, 12), bootAccentMat);
    bootAccent.rotation.x = Math.PI / 2;
    bootAccent.scale.set(1.08, 1.0, 0.35);
    bootAccent.position.set(0, 0.004, -0.01);
    bootGroup.add(bootAccent);

    return { hip, knee };
  };

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  return {
    root,
    pelvis,
    torso,
    head,
    leftShoulder: leftArm.shoulder,
    leftElbow: leftArm.elbow,
    rightShoulder: rightArm.shoulder,
    rightElbow: rightArm.elbow,
    leftHip: leftLeg.hip,
    leftKnee: leftLeg.knee,
    rightHip: rightLeg.hip,
    rightKnee: rightLeg.knee,
  };
}
