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

function createJerseyTexture(kit: KitColors): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Base gradient
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, kit.primary);
  grad.addColorStop(1, kit.secondary);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle vertical kit stripes
  ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
  for (let x = 0; x < 512; x += 32) {
    ctx.fillRect(x, 0, 14, 512);
  }

  // Collar trim at top
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 512, 24);

  // Back number (on cylinder UV, +Z back is around u=0.5 / x=256, front -Z is around u=0 / u=1)
  // For LatheGeometry, phi=0 is +X, phi=PI/2 is -Z (front), phi=3PI/2 is +Z (back)
  // u = phi / (2*PI): front = 0.25 (x=128), back = 0.75 (x=384)
  ctx.save();
  ctx.fillStyle = '#f8fafc';
  ctx.font = '900 138px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = 8;
  ctx.fillText(kit.number, 384, 255);
  ctx.restore();

  // Small chest emblem on front-left (near x=156)
  ctx.save();
  ctx.fillStyle = '#facc15';
  ctx.beginPath();
  ctx.arc(158, 150, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.restore();

  // Front sponsor-like subtle band
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.fillRect(88, 226, 80, 10);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createFaceTexture(skinHex: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const c = new THREE.Color(skinHex);
  ctx.fillStyle = `#${c.getHexString()}`;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle cheek warmth & jaw shading
  const shade = ctx.createLinearGradient(0, 0, 0, 256);
  shade.addColorStop(0, 'rgba(255,255,255,0.08)');
  shade.addColorStop(0.65, 'rgba(0,0,0,0.0)');
  shade.addColorStop(1, 'rgba(70,35,20,0.16)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, 256, 256);

  // SphereGeometry UV: -Z (front face) is at u = 0.75 (x = 192)
  const cx = 192;

  // Eyebrows
  ctx.strokeStyle = '#241811';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - 20, 114);
  ctx.quadraticCurveTo(cx - 12, 109, cx - 5, 113);
  ctx.moveTo(cx + 5, 113);
  ctx.quadraticCurveTo(cx + 12, 109, cx + 20, 114);
  ctx.stroke();

  // Eyes (sclera + iris + pupil)
  [-12, 12].forEach((ox) => {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(cx + ox, 124, 6.2, 4.0, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#2c1d14';
    ctx.beginPath();
    ctx.arc(cx + ox, 124, 3.0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#09090b';
    ctx.beginPath();
    ctx.arc(cx + ox, 124, 1.5, 0, Math.PI * 2);
    ctx.fill();
  });

  // Mouth
  ctx.strokeStyle = '#9b5848';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - 9, 154);
  ctx.quadraticCurveTo(cx, 158, cx + 9, 154);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSockTexture(sockColor: string, stripeColor: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = sockColor;
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = stripeColor;
  ctx.fillRect(0, 10, 128, 10);
  ctx.fillRect(0, 26, 128, 8);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createFootballer(kit: KitColors): ArticulatedHuman {
  const root = new THREE.Group();

  const jerseyMat = new THREE.MeshStandardMaterial({
    map: createJerseyTexture(kit),
    roughness: 0.62,
    metalness: 0.04,
  });
  const sleeveMat = new THREE.MeshStandardMaterial({
    color: kit.primary,
    roughness: 0.62,
  });
  const shortsMat = new THREE.MeshStandardMaterial({
    color: kit.shorts,
    roughness: 0.68,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: kit.skin,
    roughness: 0.52,
  });
  const faceMat = new THREE.MeshStandardMaterial({
    map: createFaceTexture(kit.skin),
    roughness: 0.5,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: kit.hair,
    roughness: 0.82,
  });
  const sockMat = new THREE.MeshStandardMaterial({
    map: createSockTexture(kit.socks, kit.sockStripe),
    roughness: 0.72,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: kit.boot,
    roughness: 0.35,
    metalness: 0.12,
  });
  const bootAccentMat = new THREE.MeshStandardMaterial({
    color: kit.bootAccent,
    roughness: 0.35,
  });
  const handMat = kit.hasGloves
    ? new THREE.MeshStandardMaterial({ color: kit.gloveColor ?? 0xa3e635, roughness: 0.45 })
    : skinMat;

  // Pelvis (center of body, height ~0.94m)
  const pelvis = new THREE.Group();
  pelvis.position.set(0, 0.94, 0);
  root.add(pelvis);

  const hipMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.165, 0.12, 8, 16), shortsMat);
  hipMesh.rotation.z = Math.PI / 2;
  hipMesh.scale.set(0.85, 1.0, 0.78);
  hipMesh.castShadow = true;
  pelvis.add(hipMesh);

  // Torso (athletic tapered V-shape using LatheGeometry)
  const torso = new THREE.Group();
  torso.position.set(0, 0.08, 0);
  pelvis.add(torso);

  const torsoProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.16, 0.02),
    new THREE.Vector2(0.155, 0.14), // waist
    new THREE.Vector2(0.185, 0.32), // ribcage
    new THREE.Vector2(0.215, 0.48), // chest / shoulders
    new THREE.Vector2(0.16, 0.55),  // trapezius
    new THREE.Vector2(0.075, 0.57), // neck base
  ];
  const torsoGeo = new THREE.LatheGeometry(torsoProfile, 24);
  // Flatten front-to-back slightly for realistic human chest depth
  torsoGeo.scale(1.06, 1.0, 0.72);
  const torsoMesh = new THREE.Mesh(torsoGeo, jerseyMat);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  torso.add(torsoMesh);

  // Neck
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.068, 0.12, 14), skinMat);
  neck.position.set(0, 0.6, 0);
  neck.castShadow = true;
  torso.add(neck);

  // Head group
  const head = new THREE.Group();
  head.position.set(0, 0.75, 0);
  torso.add(head);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.115, 22, 18), faceMat);
  cranium.scale.set(0.92, 1.12, 1.0);
  cranium.castShadow = true;
  head.add(cranium);

  // Nose
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.045, 8), skinMat);
  nose.rotation.x = -Math.PI / 2.2;
  nose.position.set(0, -0.01, -0.116);
  head.add(nose);

  // Ears
  [-0.105, 0.105].forEach((x) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 10), skinMat);
    ear.scale.set(0.45, 1.2, 0.8);
    ear.position.set(x, -0.005, 0.005);
    head.add(ear);
  });

  // Sculpted athletic hair
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.121, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.58),
    hairMat
  );
  hairCap.scale.set(0.94, 1.1, 1.04);
  hairCap.position.set(0, 0.015, 0.01);
  hairCap.castShadow = true;
  head.add(hairCap);

  const hairFront = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.045, 0.075), hairMat);
  hairFront.position.set(0, 0.095, -0.058);
  hairFront.rotation.x = 0.25;
  head.add(hairFront);

  // Helper to build articulated arm
  const buildArm = (side: -1 | 1): { shoulder: THREE.Group; elbow: THREE.Group } => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.245, 0.48, 0);
    torso.add(shoulder);

    // Shoulder deltoid / sleeve cap
    const deltoid = new THREE.Mesh(new THREE.SphereGeometry(0.068, 14, 12), sleeveMat);
    deltoid.castShadow = true;
    shoulder.add(deltoid);

    // Short sleeve
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.054, 0.18, 14), sleeveMat);
    sleeve.position.set(0, -0.09, 0);
    sleeve.castShadow = true;
    shoulder.add(sleeve);

    // Lower upper-arm (skin)
    const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.047, 0.042, 0.14, 12), skinMat);
    upperArm.position.set(0, -0.23, 0);
    upperArm.castShadow = true;
    shoulder.add(upperArm);

    // Elbow joint
    const elbow = new THREE.Group();
    elbow.position.set(0, -0.29, 0);
    shoulder.add(elbow);

    const elbowJoint = new THREE.Mesh(new THREE.SphereGeometry(0.041, 10, 10), skinMat);
    elbow.add(elbowJoint);

    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.041, 0.032, 0.25, 12), skinMat);
    forearm.position.set(0, -0.13, 0);
    forearm.castShadow = true;
    elbow.add(forearm);

    // Hand or goalkeeper glove
    const handGeo = kit.hasGloves
      ? new THREE.BoxGeometry(0.075, 0.125, 0.055)
      : new THREE.BoxGeometry(0.05, 0.095, 0.032);
    const hand = new THREE.Mesh(handGeo, handMat);
    hand.position.set(0, -0.29, -0.01);
    hand.castShadow = true;
    elbow.add(hand);

    return { shoulder, elbow };
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  // Helper to build articulated leg
  const buildLeg = (side: -1 | 1): { hip: THREE.Group; knee: THREE.Group } => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.11, -0.03, 0);
    pelvis.add(hip);

    // Shorts leg
    const shortLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.078, 0.23, 14), shortsMat);
    shortLeg.position.set(0, -0.11, 0);
    shortLeg.castShadow = true;
    hip.add(shortLeg);

    // Muscular thigh (skin)
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.073, 0.058, 0.24, 14), skinMat);
    thigh.position.set(0, -0.32, 0);
    thigh.castShadow = true;
    hip.add(thigh);

    // Knee joint
    const knee = new THREE.Group();
    knee.position.set(0, -0.44, 0);
    hip.add(knee);

    const kneeCap = new THREE.Mesh(new THREE.SphereGeometry(0.056, 12, 12), skinMat);
    knee.add(kneeCap);

    // Calf + football sock
    const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.04, 0.39, 14), sockMat);
    sock.position.set(0, -0.21, 0);
    sock.castShadow = true;
    knee.add(sock);

    // Football boot (sleek shoe shape)
    const bootGroup = new THREE.Group();
    bootGroup.position.set(0, -0.43, -0.045);
    knee.add(bootGroup);

    const bootUpper = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.072, 0.24), bootMat);
    bootUpper.castShadow = true;
    bootGroup.add(bootUpper);

    const bootToe = new THREE.Mesh(new THREE.SphereGeometry(0.048, 12, 10), bootMat);
    bootToe.scale.set(0.98, 0.72, 1.3);
    bootToe.position.set(0, -0.005, -0.11);
    bootGroup.add(bootToe);

    const bootStripe = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.02, 0.14), bootAccentMat);
    bootStripe.position.set(0, 0.005, -0.01);
    bootGroup.add(bootStripe);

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
