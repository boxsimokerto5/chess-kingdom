import * as THREE from 'three';
import type { PieceColor, PieceType } from '../types/chess';
import type { SharedCartoonMaterials, TeamMaterialSet } from './materials';

export interface CartoonPieceRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  capeGroup?: THREE.Group;
  horseGroup?: THREE.Group;
  horseHead?: THREE.Group;
  horseLegs?: THREE.Group[];
  eyeGroups: THREE.Group[];
  plinthRing: THREE.Mesh;
  contactShadow: THREE.Mesh;
  phaseOffset: number;
  baseScale: number;
}

function enableShadows(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
}

function createPlinth(
  team: TeamMaterialSet,
  radius: number,
  contactTexture: THREE.Texture,
): { plinthGroup: THREE.Group; plinthRing: THREE.Mesh; contactShadow: THREE.Mesh } {
  const plinthGroup = new THREE.Group();

  // Contact shadow disc right at y = 0.004
  const shadowGeo = new THREE.PlaneGeometry(radius * 2.55, radius * 2.55);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: contactTexture,
    transparent: true,
    depthWrite: false,
    opacity: 0.55,
  });
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.005;
  plinthGroup.add(contactShadow);

  // Carved tiered base using LatheGeometry (bottom at y = 0, top at y = 0.16)
  const pts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(radius, 0),
    new THREE.Vector2(radius, 0.05),
    new THREE.Vector2(radius * 0.92, 0.08),
    new THREE.Vector2(radius * 0.94, 0.12),
    new THREE.Vector2(radius * 0.84, 0.16),
    new THREE.Vector2(0, 0.16),
  ];
  const baseGeo = new THREE.LatheGeometry(pts, 28);
  const baseMesh = new THREE.Mesh(baseGeo, team.plinth);
  plinthGroup.add(baseMesh);

  // Metallic gold/bronze collar ring around plinth
  const ringGeo = new THREE.TorusGeometry(radius * 0.9, 0.022, 10, 28);
  const plinthRing = new THREE.Mesh(ringGeo, team.plinthTrim);
  plinthRing.rotation.x = Math.PI / 2;
  plinthRing.position.y = 0.125;
  plinthGroup.add(plinthRing);

  return { plinthGroup, plinthRing, contactShadow };
}

function createCartoonFace(
  team: TeamMaterialSet,
  mats: SharedCartoonMaterials,
  headRadius: number,
  options: {
    hasBeard?: boolean;
    hasEyelashes?: boolean;
    hasGlasses?: boolean;
    hasVisor?: boolean;
    friendlySmile?: boolean;
  } = {},
): THREE.Group {
  const head = new THREE.Group();

  // Main rounded cartoon head
  const skull = new THREE.Mesh(
    new THREE.SphereGeometry(headRadius, 24, 20),
    team.skin,
  );
  skull.scale.set(1.04, 0.96, 1.0);
  head.add(skull);

  // Cute round nose
  const nose = new THREE.Mesh(
    new THREE.SphereGeometry(headRadius * 0.19, 12, 10),
    team.cheek,
  );
  nose.position.set(0, -headRadius * 0.06, headRadius * 0.96);
  head.add(nose);

  // Rosy cheeks
  [-1, 1].forEach((side) => {
    const cheek = new THREE.Mesh(
      new THREE.SphereGeometry(headRadius * 0.2, 12, 10),
      team.cheek,
    );
    cheek.scale.set(1.1, 0.7, 0.5);
    cheek.position.set(side * headRadius * 0.58, -headRadius * 0.16, headRadius * 0.78);
    head.add(cheek);
  });

  // Expressive glossy cartoon eyes
  const eyeGroups: THREE.Group[] = [];
  [-1, 1].forEach((side) => {
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(side * headRadius * 0.34, headRadius * 0.1, headRadius * 0.84);

    const sclera = new THREE.Mesh(
      new THREE.SphereGeometry(headRadius * 0.2, 14, 12),
      mats.eyeWhite,
    );
    sclera.scale.set(0.95, 1.15, 0.65);
    eyeGroup.add(sclera);

    const pupil = new THREE.Mesh(
      new THREE.SphereGeometry(headRadius * 0.115, 12, 10),
      mats.eyePupil,
    );
    pupil.position.set(-side * 0.01, 0, headRadius * 0.1);
    eyeGroup.add(pupil);

    // Specular catchlight dot
    const catchlight = new THREE.Mesh(
      new THREE.SphereGeometry(headRadius * 0.04, 8, 8),
      mats.eyeWhite,
    );
    catchlight.position.set(headRadius * 0.04, headRadius * 0.05, headRadius * 0.18);
    eyeGroup.add(catchlight);

    // Eyebrow
    const brow = new THREE.Mesh(
      new THREE.CapsuleGeometry(headRadius * 0.045, headRadius * 0.2, 4, 8),
      team.hair,
    );
    brow.rotation.z = Math.PI / 2 + side * (options.hasVisor ? -0.18 : 0.1);
    brow.position.set(0, headRadius * 0.26, headRadius * 0.08);
    eyeGroup.add(brow);

    if (options.hasEyelashes) {
      const lash = new THREE.Mesh(
        new THREE.CapsuleGeometry(headRadius * 0.025, headRadius * 0.12, 4, 6),
        mats.eyePupil,
      );
      lash.rotation.z = side * -0.7;
      lash.position.set(side * headRadius * 0.17, headRadius * 0.13, headRadius * 0.08);
      eyeGroup.add(lash);
    }

    head.add(eyeGroup);
    eyeGroups.push(eyeGroup);
  });
  head.userData.eyeGroups = eyeGroups;

  if (options.hasGlasses) {
    [-1, 1].forEach((side) => {
      const rim = new THREE.Mesh(
        new THREE.TorusGeometry(headRadius * 0.23, headRadius * 0.028, 8, 18),
        team.crownGold,
      );
      rim.position.set(side * headRadius * 0.34, headRadius * 0.1, headRadius * 0.96);
      head.add(rim);
    });
    const bridge = new THREE.Mesh(
      new THREE.CylinderGeometry(headRadius * 0.02, headRadius * 0.02, headRadius * 0.22, 8),
      team.crownGold,
    );
    bridge.rotation.z = Math.PI / 2;
    bridge.position.set(0, headRadius * 0.1, headRadius * 0.96);
    head.add(bridge);
  }

  if (options.hasBeard) {
    // Fluffy royal beard & mustache
    const beard = new THREE.Mesh(
      new THREE.ConeGeometry(headRadius * 0.72, headRadius * 0.85, 14),
      team.hair,
    );
    beard.rotation.x = Math.PI;
    beard.scale.set(1.0, 1.0, 0.65);
    beard.position.set(0, -headRadius * 0.66, headRadius * 0.42);
    head.add(beard);

    [-1, 1].forEach((side) => {
      const stache = new THREE.Mesh(
        new THREE.CapsuleGeometry(headRadius * 0.12, headRadius * 0.28, 6, 10),
        team.hair,
      );
      stache.rotation.z = Math.PI / 2 - side * 0.22;
      stache.position.set(side * headRadius * 0.24, -headRadius * 0.24, headRadius * 0.9);
      head.add(stache);
    });
  } else if (options.friendlySmile) {
    const smile = new THREE.Mesh(
      new THREE.TorusGeometry(headRadius * 0.18, headRadius * 0.032, 8, 14, Math.PI),
      team.cheek,
    );
    smile.rotation.x = Math.PI;
    smile.position.set(0, -headRadius * 0.24, headRadius * 0.9);
    head.add(smile);
  }

  return head;
}

function createStarShape(outerR: number, innerR: number, points = 5): THREE.Shape {
  const shape = new THREE.Shape();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return shape;
}

function createStandardFeet(
  team: TeamMaterialSet,
  hipWidth: number,
  legHeight: number,
): { leftLeg: THREE.Group; rightLeg: THREE.Group } {
  const makeLeg = (x: number) => {
    const leg = new THREE.Group();
    leg.position.set(x, 0.16 + legHeight, 0);

    const boot = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.075, 0.08, 6, 10),
      team.robeSecondary,
    );
    boot.rotation.x = Math.PI / 2;
    boot.position.set(0, -legHeight + 0.06, 0.03);
    leg.add(boot);

    return leg;
  };
  return { leftLeg: makeLeg(-hipWidth), rightLeg: makeLeg(hipWidth) };
}

function createArm(
  team: TeamMaterialSet,
  shoulderPos: [number, number, number],
  armLen: number,
  armRadius: number,
  hasPauldron = false,
): THREE.Group {
  const arm = new THREE.Group();
  arm.position.set(...shoulderPos);

  if (hasPauldron) {
    const pauldron = new THREE.Mesh(
      new THREE.SphereGeometry(armRadius * 1.55, 14, 12),
      team.armorMetal,
    );
    pauldron.scale.set(1.1, 0.85, 1.1);
    arm.add(pauldron);
  }

  const sleeve = new THREE.Mesh(
    new THREE.CapsuleGeometry(armRadius, armLen, 6, 10),
    team.robePrimary,
  );
  sleeve.position.y = -armLen * 0.5;
  arm.add(sleeve);

  const hand = new THREE.Mesh(
    new THREE.SphereGeometry(armRadius * 1.05, 12, 10),
    team.skin,
  );
  hand.position.y = -armLen - armRadius * 0.35;
  arm.add(hand);

  return arm;
}

export function buildCartoonChessPiece(
  type: PieceType,
  color: PieceColor,
  mats: SharedCartoonMaterials,
  contactTexture: THREE.Texture,
  phaseOffset: number,
): CartoonPieceRig {
  const team = color === 'w' ? mats.white : mats.black;
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const plinthRadius =
    type === 'k' || type === 'q'
      ? 0.39
      : type === 'p'
        ? 0.32
        : 0.36;

  const { plinthGroup, plinthRing, contactShadow } = createPlinth(
    team,
    plinthRadius,
    contactTexture,
  );
  root.add(plinthGroup);

  let headGroup = new THREE.Group();
  let leftArm = new THREE.Group();
  let rightArm = new THREE.Group();
  let leftLeg = new THREE.Group();
  let rightLeg = new THREE.Group();
  let capeGroup: THREE.Group | undefined;
  let horseGroup: THREE.Group | undefined;
  let horseHead: THREE.Group | undefined;
  let horseLegs: THREE.Group[] | undefined;

  if (type === 'k') {
    // === RAJA (KING): Royal Cloak, Jeweled Crown, Fluffy Beard, Golden Scepter ===
    const legs = createStandardFeet(team, 0.11, 0.16);
    leftLeg = legs.leftLeg;
    rightLeg = legs.rightLeg;
    bodyPivot.add(leftLeg, rightLeg);

    // Royal tunic torso (Lathe profile)
    const torsoPts = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.24, 0),
      new THREE.Vector2(0.25, 0.18),
      new THREE.Vector2(0.21, 0.45),
      new THREE.Vector2(0.14, 0.56),
      new THREE.Vector2(0, 0.56),
    ];
    const torso = new THREE.Mesh(
      new THREE.LatheGeometry(torsoPts, 20),
      team.robePrimary,
    );
    torso.position.y = 0.22;
    bodyPivot.add(torso);

    // Gold belt & buckle
    const belt = new THREE.Mesh(
      new THREE.TorusGeometry(0.23, 0.032, 10, 24),
      team.crownGold,
    );
    belt.rotation.x = Math.PI / 2;
    belt.position.y = 0.43;
    bodyPivot.add(belt);

    const buckle = new THREE.Mesh(
      new THREE.BoxGeometry(0.09, 0.08, 0.04),
      team.gem,
    );
    buckle.position.set(0, 0.43, 0.24);
    bodyPivot.add(buckle);

    // Ermine fur collar
    const collar = new THREE.Mesh(
      new THREE.TorusGeometry(0.18, 0.055, 10, 20),
      team.capeTrim,
    );
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.74;
    bodyPivot.add(collar);

    // Royal Velvet Cape
    capeGroup = new THREE.Group();
    capeGroup.position.set(0, 0.73, -0.14);
    const capeGeo = new THREE.CylinderGeometry(0.16, 0.34, 0.56, 16, 1, true, Math.PI * 0.65, Math.PI * 0.7);
    const capeMesh = new THREE.Mesh(capeGeo, team.cape);
    capeMesh.position.y = -0.28;
    capeMesh.rotation.x = 0.12;
    capeGroup.add(capeMesh);
    bodyPivot.add(capeGroup);

    // Head + Beard + Royal Crown
    headGroup = createCartoonFace(team, mats, 0.23, { hasBeard: true });
    headGroup.position.set(0, 0.97, 0);
    bodyPivot.add(headGroup);

    // Crown Base
    const crownBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.21, 0.18, 0.13, 18),
      team.crownGold,
    );
    crownBand.position.y = 0.21;
    headGroup.add(crownBand);

    // Velvet crown dome
    const crownCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.175, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2),
      team.cape,
    );
    crownCap.position.y = 0.26;
    headGroup.add(crownCap);

    // 6 Crown spikes with jewels
    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * Math.PI * 2;
      const spike = new THREE.Mesh(
        new THREE.ConeGeometry(0.042, 0.11, 8),
        team.crownGold,
      );
      spike.position.set(Math.cos(angle) * 0.18, 0.31, Math.sin(angle) * 0.18);
      headGroup.add(spike);

      const jewel = new THREE.Mesh(
        new THREE.SphereGeometry(0.025, 8, 8),
        team.gem,
      );
      jewel.position.set(Math.cos(angle) * 0.205, 0.21, Math.sin(angle) * 0.205);
      headGroup.add(jewel);
    }

    // Royal Cross Finial
    const crossV = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 0.14, 0.04),
      team.crownGold,
    );
    crossV.position.y = 0.47;
    const crossH = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.04, 0.04),
      team.crownGold,
    );
    crossH.position.y = 0.49;
    headGroup.add(crossV, crossH);

    // Arms & Royal Scepter
    leftArm = createArm(team, [-0.26, 0.69, 0], 0.2, 0.058, true);
    rightArm = createArm(team, [0.26, 0.69, 0], 0.2, 0.058, true);

    const scepterGroup = new THREE.Group();
    scepterGroup.position.set(0, -0.23, 0.05);
    scepterGroup.rotation.x = Math.PI * 0.35;
    const rod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.018, 0.56, 10),
      team.crownGold,
    );
    rod.position.y = 0.2;
    const orb = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.068, 1),
      team.gem,
    );
    orb.position.y = 0.5;
    scepterGroup.add(rod, orb);
    rightArm.add(scepterGroup);
    bodyPivot.add(leftArm, rightArm);
  } else if (type === 'q') {
    // === RATU (QUEEN): Ballgown, Princess Tiara, Braided Hair, Star Wand ===
    const legs = createStandardFeet(team, 0.09, 0.14);
    leftLeg = legs.leftLeg;
    rightLeg = legs.rightLeg;
    bodyPivot.add(leftLeg, rightLeg);

    // Flared royal gown
    const gownPts = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.3, 0),
      new THREE.Vector2(0.28, 0.06),
      new THREE.Vector2(0.22, 0.28),
      new THREE.Vector2(0.14, 0.42),
      new THREE.Vector2(0.18, 0.54),
      new THREE.Vector2(0, 0.54),
    ];
    const gown = new THREE.Mesh(
      new THREE.LatheGeometry(gownPts, 24),
      team.robePrimary,
    );
    gown.position.y = 0.18;
    bodyPivot.add(gown);

    // Gold hem trim
    const hemRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.295, 0.024, 8, 24),
      team.crownGold,
    );
    hemRing.rotation.x = Math.PI / 2;
    hemRing.position.y = 0.2;
    bodyPivot.add(hemRing);

    // Regal Collar & Capelet
    const sash = new THREE.Mesh(
      new THREE.TorusGeometry(0.165, 0.03, 8, 20),
      team.robeSecondary,
    );
    sash.rotation.x = Math.PI / 2;
    sash.position.y = 0.58;
    bodyPivot.add(sash);

    capeGroup = new THREE.Group();
    capeGroup.position.set(0, 0.68, -0.11);
    const capeGeo = new THREE.CylinderGeometry(0.13, 0.29, 0.5, 14, 1, true, Math.PI * 0.7, Math.PI * 0.6);
    const capeMesh = new THREE.Mesh(capeGeo, team.cape);
    capeMesh.position.y = -0.25;
    capeMesh.rotation.x = 0.14;
    capeGroup.add(capeMesh);
    bodyPivot.add(capeGroup);

    // Head + Hair + Princess Tiara
    headGroup = createCartoonFace(team, mats, 0.21, {
      hasEyelashes: true,
      friendlySmile: true,
    });
    headGroup.position.set(0, 0.91, 0);
    bodyPivot.add(headGroup);

    // Hair buns & back hair
    const hairBack = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 18, 16),
      team.hair,
    );
    hairBack.position.set(0, 0.03, -0.05);
    headGroup.add(hairBack);

    const hairBun = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 14, 12),
      team.hair,
    );
    hairBun.position.set(0, 0.2, -0.15);
    headGroup.add(hairBun);

    // Jeweled Tiara
    const tiaraRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.175, 0.024, 10, 22),
      team.crownGold,
    );
    tiaraRing.rotation.x = Math.PI / 2;
    tiaraRing.position.y = 0.17;
    headGroup.add(tiaraRing);

    for (let i = -2; i <= 2; i++) {
      const ang = i * 0.38;
      const h = 0.11 - Math.abs(i) * 0.022;
      const peak = new THREE.Mesh(
        new THREE.ConeGeometry(0.03, h, 8),
        team.crownGold,
      );
      peak.position.set(Math.sin(ang) * 0.17, 0.21 + h * 0.35, Math.cos(ang) * 0.17);
      headGroup.add(peak);
    }
    const centerGem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.05, 0),
      team.gem,
    );
    centerGem.position.set(0, 0.26, 0.185);
    headGroup.add(centerGem);

    // Arms & Magic Star Wand
    leftArm = createArm(team, [-0.22, 0.66, 0], 0.18, 0.05);
    rightArm = createArm(team, [0.22, 0.66, 0], 0.18, 0.05);

    const wandGroup = new THREE.Group();
    wandGroup.position.set(0, -0.2, 0.04);
    wandGroup.rotation.x = Math.PI * 0.32;
    const wandStick = new THREE.Mesh(
      new THREE.CylinderGeometry(0.016, 0.014, 0.48, 8),
      team.crownGold,
    );
    wandStick.position.y = 0.18;
    const starGeo = new THREE.ExtrudeGeometry(createStarShape(0.085, 0.038, 5), {
      depth: 0.024,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.006,
      bevelSegments: 2,
    });
    starGeo.center();
    const starMesh = new THREE.Mesh(starGeo, team.gem);
    starMesh.position.y = 0.45;
    wandGroup.add(wandStick, starMesh);
    rightArm.add(wandGroup);
    bodyPivot.add(leftArm, rightArm);
  } else if (type === 'r') {
    // === BENTENG (ROOK): Heavy Castle Guard with Turret Helmet, Shield & Broadsword ===
    const legs = createStandardFeet(team, 0.12, 0.14);
    leftLeg = legs.leftLeg;
    rightLeg = legs.rightLeg;
    bodyPivot.add(leftLeg, rightLeg);

    // Chunky armored torso
    const armorBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.26, 0.42, 16),
      team.armorMetal,
    );
    armorBody.position.y = 0.45;
    bodyPivot.add(armorBody);

    // Royal crest chestplate band
    const tabard = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.32, 0.32),
      team.robePrimary,
    );
    tabard.position.set(0, 0.42, 0.08);
    bodyPivot.add(tabard);

    // Head + Crenellated Castle Tower Helmet
    headGroup = createCartoonFace(team, mats, 0.21, { hasVisor: true });
    headGroup.position.set(0, 0.82, 0);
    bodyPivot.add(headGroup);

    const helm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.23, 0.22, 0.22, 18),
      team.armorMetal,
    );
    helm.position.y = 0.16;
    headGroup.add(helm);

    const helmRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.225, 0.025, 8, 20),
      team.crownGold,
    );
    helmRim.rotation.x = Math.PI / 2;
    helmRim.position.y = 0.08;
    headGroup.add(helmRim);

    // 4 Castle Battlement Merlons on helmet!
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const merlon = new THREE.Mesh(
        new THREE.BoxGeometry(0.11, 0.11, 0.09),
        team.armorMetal,
      );
      merlon.position.set(Math.cos(ang) * 0.17, 0.31, Math.sin(ang) * 0.17);
      merlon.rotation.y = -ang;
      headGroup.add(merlon);
    }

    // Heavy Pauldron Arms + Shield + Broadsword
    leftArm = createArm(team, [-0.27, 0.62, 0], 0.18, 0.062, true);
    rightArm = createArm(team, [0.27, 0.62, 0], 0.18, 0.062, true);

    // Kite Shield on Left Arm
    const shieldShape = new THREE.Shape();
    shieldShape.moveTo(-0.13, 0.16);
    shieldShape.lineTo(0.13, 0.16);
    shieldShape.lineTo(0.12, -0.04);
    shieldShape.lineTo(0, -0.2);
    shieldShape.lineTo(-0.12, -0.04);
    shieldShape.closePath();
    const shieldGeo = new THREE.ExtrudeGeometry(shieldShape, {
      depth: 0.03,
      bevelEnabled: true,
      bevelSize: 0.01,
      bevelThickness: 0.01,
    });
    shieldGeo.center();
    const shield = new THREE.Mesh(shieldGeo, team.robePrimary);
    shield.position.set(-0.08, -0.12, 0.1);
    shield.rotation.y = -Math.PI * 0.25;
    const shieldBoss = new THREE.Mesh(
      new THREE.SphereGeometry(0.045, 10, 10),
      team.crownGold,
    );
    shieldBoss.position.z = 0.025;
    shield.add(shieldBoss);
    leftArm.add(shield);

    // Broadsword on Right Arm
    const swordGroup = new THREE.Group();
    swordGroup.position.set(0, -0.21, 0.04);
    swordGroup.rotation.x = Math.PI * 0.36;
    const hilt = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.03, 0.03),
      team.crownGold,
    );
    const blade = new THREE.Mesh(
      new THREE.BoxGeometry(0.055, 0.38, 0.018),
      team.steelBlade,
    );
    blade.position.y = 0.2;
    swordGroup.add(hilt, blade);
    rightArm.add(swordGroup);
    bodyPivot.add(leftArm, rightArm);
  } else if (type === 'b') {
    // === MENTERI (BISHOP): Royal Wizard / Cleric with Mitre Hat, Spectacles & Crystal Staff ===
    const legs = createStandardFeet(team, 0.09, 0.14);
    leftLeg = legs.leftLeg;
    rightLeg = legs.rightLeg;
    bodyPivot.add(leftLeg, rightLeg);

    // Flowing scholar robe
    const robePts = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.24, 0),
      new THREE.Vector2(0.21, 0.24),
      new THREE.Vector2(0.17, 0.48),
      new THREE.Vector2(0.12, 0.56),
      new THREE.Vector2(0, 0.56),
    ];
    const robe = new THREE.Mesh(
      new THREE.LatheGeometry(robePts, 20),
      team.robePrimary,
    );
    robe.position.y = 0.2;
    bodyPivot.add(robe);

    // Embroidered stole sash
    const stole = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.44, 0.34),
      team.crownGold,
    );
    stole.position.set(0, 0.46, 0.03);
    bodyPivot.add(stole);

    // Head with round golden spectacles + Tall Mitre / Wizard Hat
    headGroup = createCartoonFace(team, mats, 0.2, {
      hasGlasses: true,
      friendlySmile: true,
    });
    headGroup.position.set(0, 0.9, 0);
    bodyPivot.add(headGroup);

    // Hat Brim + Mitre Cone
    const hatBrim = new THREE.Mesh(
      new THREE.TorusGeometry(0.2, 0.035, 10, 22),
      team.crownGold,
    );
    hatBrim.rotation.x = Math.PI / 2;
    hatBrim.position.y = 0.14;
    headGroup.add(hatBrim);

    const mitre = new THREE.Mesh(
      new THREE.ConeGeometry(0.19, 0.38, 16),
      team.robePrimary,
    );
    mitre.scale.set(0.95, 1, 1.15);
    mitre.position.set(0, 0.34, -0.02);
    mitre.rotation.x = -0.08;
    headGroup.add(mitre);

    const hatGem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.05, 0),
      team.gem,
    );
    hatGem.position.set(0, 0.23, 0.17);
    headGroup.add(hatGem);

    // Arms & Arcane Crystal Staff
    leftArm = createArm(team, [-0.21, 0.66, 0], 0.18, 0.05);
    rightArm = createArm(team, [0.21, 0.66, 0], 0.18, 0.05);

    const staffGroup = new THREE.Group();
    staffGroup.position.set(0, -0.21, 0.05);
    staffGroup.rotation.x = Math.PI * 0.25;
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.018, 0.68, 10),
      team.wood,
    );
    shaft.position.y = 0.2;
    const cradle = new THREE.Mesh(
      new THREE.TorusGeometry(0.065, 0.015, 8, 16, Math.PI * 1.4),
      team.crownGold,
    );
    cradle.position.y = 0.56;
    cradle.rotation.z = -Math.PI * 0.2;
    const crystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.055, 0),
      team.gem,
    );
    crystal.position.y = 0.56;
    staffGroup.add(shaft, cradle, crystal);
    rightArm.add(staffGroup);
    bodyPivot.add(leftArm, rightArm);
  } else if (type === 'n') {
    // === KUDA (KNIGHT): Cute Cartoon Warhorse + Plumed Paladin Rider with Lance ===
    horseGroup = new THREE.Group();
    horseGroup.position.y = 0.16;
    bodyPivot.add(horseGroup);

    // Chunky Horse Body
    const barrel = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.16, 0.28, 10, 16),
      team.horseBody,
    );
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.28, 0);
    horseGroup.add(barrel);

    // Saddle Blanket
    const saddle = new THREE.Mesh(
      new THREE.BoxGeometry(0.33, 0.14, 0.24),
      team.robePrimary,
    );
    saddle.position.set(0, 0.36, -0.02);
    horseGroup.add(saddle);

    // 4 Articulated Horse Legs
    horseLegs = [];
    const legOffsets: [number, number, number][] = [
      [-0.1, 0.2, 0.15],
      [0.1, 0.2, 0.15],
      [-0.1, 0.2, -0.15],
      [0.1, 0.2, -0.15],
    ];
    legOffsets.forEach(([lx, ly, lz]) => {
      const hLeg = new THREE.Group();
      hLeg.position.set(lx, ly, lz);
      const shin = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.042, 0.12, 6, 8),
        team.horseBody,
      );
      shin.position.y = -0.09;
      const hoof = new THREE.Mesh(
        new THREE.CylinderGeometry(0.046, 0.05, 0.045, 10),
        team.armorMetal,
      );
      hoof.position.y = -0.17;
      hLeg.add(shin, hoof);
      horseGroup!.add(hLeg);
      horseLegs!.push(hLeg);
    });

    // Horse Neck & Expressive Cartoon Head
    horseHead = new THREE.Group();
    horseHead.position.set(0, 0.36, 0.18);

    const neck = new THREE.Mesh(
      new THREE.CylinderGeometry(0.095, 0.13, 0.24, 12),
      team.horseBody,
    );
    neck.rotation.x = 0.38;
    neck.position.set(0, 0.11, 0.05);
    horseHead.add(neck);

    const skull = new THREE.Mesh(
      new THREE.SphereGeometry(0.13, 14, 12),
      team.horseBody,
    );
    skull.position.set(0, 0.24, 0.11);
    horseHead.add(skull);

    const muzzle = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.075, 0.1, 8, 12),
      team.horseBody,
    );
    muzzle.rotation.x = Math.PI * 0.42;
    muzzle.position.set(0, 0.2, 0.22);
    horseHead.add(muzzle);

    // Horse Ears & Mane
    [-1, 1].forEach((side) => {
      const ear = new THREE.Mesh(
        new THREE.ConeGeometry(0.035, 0.09, 8),
        team.horseBody,
      );
      ear.position.set(side * 0.07, 0.36, 0.08);
      horseHead!.add(ear);

      const hEye = new THREE.Mesh(
        new THREE.SphereGeometry(0.032, 10, 8),
        mats.eyeWhite,
      );
      hEye.position.set(side * 0.095, 0.27, 0.16);
      const hPupil = new THREE.Mesh(
        new THREE.SphereGeometry(0.02, 8, 8),
        mats.eyePupil,
      );
      hPupil.position.set(side * 0.11, 0.27, 0.175);
      horseHead!.add(hEye, hPupil);
    });

    for (let m = 0; m < 4; m++) {
      const tuft = new THREE.Mesh(
        new THREE.SphereGeometry(0.045, 8, 8),
        team.horseMane,
      );
      tuft.position.set(0, 0.34 - m * 0.06, 0.03 - m * 0.03);
      horseHead.add(tuft);
    }
    horseGroup.add(horseHead);

    // Horse Tail
    const tail = new THREE.Mesh(
      new THREE.ConeGeometry(0.055, 0.22, 8),
      team.horseMane,
    );
    tail.rotation.x = 0.5;
    tail.position.set(0, 0.25, -0.28);
    horseGroup.add(tail);

    // Cute Paladin Rider on Horseback!
    const riderTorso = new THREE.Mesh(
      new THREE.CylinderGeometry(0.13, 0.15, 0.24, 14),
      team.armorMetal,
    );
    riderTorso.position.set(0, 0.56, -0.02);
    horseGroup.add(riderTorso);

    headGroup = createCartoonFace(team, mats, 0.16, { hasVisor: true });
    headGroup.position.set(0, 0.77, -0.02);
    horseGroup.add(headGroup);

    // Plumed Knight Helmet
    const kHelm = new THREE.Mesh(
      new THREE.SphereGeometry(0.175, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.65),
      team.armorMetal,
    );
    kHelm.position.y = 0.02;
    headGroup.add(kHelm);

    const plume = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.045, 0.14, 6, 10),
      team.robePrimary,
    );
    plume.rotation.x = -0.6;
    plume.position.set(0, 0.21, -0.04);
    headGroup.add(plume);

    leftArm = createArm(team, [-0.17, 0.64, -0.02], 0.14, 0.042, true);
    rightArm = createArm(team, [0.17, 0.64, -0.02], 0.14, 0.042, true);

    // Jousting Lance
    const lance = new THREE.Mesh(
      new THREE.ConeGeometry(0.038, 0.58, 10),
      team.crownGold,
    );
    lance.position.set(0, -0.14, 0.18);
    lance.rotation.x = Math.PI * 0.35;
    rightArm.add(lance);

    horseGroup.add(leftArm, rightArm);
  } else {
    // === PION (PAWN): Cute Royal Squire with Kettle Helmet, Mini Shield & Toy Spear ===
    const legs = createStandardFeet(team, 0.08, 0.11);
    leftLeg = legs.leftLeg;
    rightLeg = legs.rightLeg;
    bodyPivot.add(leftLeg, rightLeg);

    const tunic = new THREE.Mesh(
      new THREE.CylinderGeometry(0.15, 0.19, 0.28, 16),
      team.robePrimary,
    );
    tunic.position.y = 0.36;
    bodyPivot.add(tunic);

    const belt = new THREE.Mesh(
      new THREE.TorusGeometry(0.17, 0.022, 8, 18),
      team.wood,
    );
    belt.rotation.x = Math.PI / 2;
    belt.position.y = 0.34;
    bodyPivot.add(belt);

    headGroup = createCartoonFace(team, mats, 0.19, { friendlySmile: true });
    headGroup.position.set(0, 0.64, 0);
    bodyPivot.add(headGroup);

    // Cute Kettle Helmet
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.2, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.52),
      team.armorMetal,
    );
    dome.position.y = 0.04;
    headGroup.add(dome);

    const brim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.25, 0.03, 18),
      team.crownGold,
    );
    brim.position.y = 0.05;
    headGroup.add(brim);

    leftArm = createArm(team, [-0.19, 0.46, 0], 0.13, 0.044);
    rightArm = createArm(team, [0.19, 0.46, 0], 0.13, 0.044);

    // Round Buckler Shield
    const buckler = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.11, 0.028, 16),
      team.robePrimary,
    );
    buckler.rotation.x = Math.PI / 2;
    buckler.rotation.z = 0.4;
    buckler.position.set(-0.04, -0.1, 0.07);
    const bucklerRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.11, 0.015, 8, 16),
      team.crownGold,
    );
    bucklerRim.rotation.x = Math.PI / 2;
    buckler.add(bucklerRim);
    leftArm.add(buckler);

    // Cute Spear
    const spearGroup = new THREE.Group();
    spearGroup.position.set(0, -0.15, 0.04);
    spearGroup.rotation.x = Math.PI * 0.25;
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.014, 0.45, 8),
      team.wood,
    );
    pole.position.y = 0.15;
    const tip = new THREE.Mesh(
      new THREE.ConeGeometry(0.032, 0.09, 8),
      team.steelBlade,
    );
    tip.position.y = 0.41;
    spearGroup.add(pole, tip);
    rightArm.add(spearGroup);
    bodyPivot.add(leftArm, rightArm);
  }

  // Face opponent side: White faces -Z (toward rank 8), Black faces +Z (toward rank 1)
  bodyPivot.rotation.y = color === 'w' ? Math.PI : 0;

  enableShadows(root);

  return {
    root,
    bodyPivot,
    headGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    capeGroup,
    horseGroup,
    horseHead,
    horseLegs,
    eyeGroups: (headGroup.userData.eyeGroups as THREE.Group[]) ?? [],
    plinthRing,
    contactShadow,
    phaseOffset,
    baseScale: 1,
  };
}
