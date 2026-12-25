import * as THREE from 'three';

export interface TeamMaterialSet {
  plinth: THREE.MeshStandardMaterial;
  plinthTrim: THREE.MeshStandardMaterial;
  robePrimary: THREE.MeshStandardMaterial;
  robeSecondary: THREE.MeshStandardMaterial;
  armorMetal: THREE.MeshPhysicalMaterial;
  crownGold: THREE.MeshPhysicalMaterial;
  cape: THREE.MeshStandardMaterial;
  capeTrim: THREE.MeshStandardMaterial;
  gem: THREE.MeshPhysicalMaterial;
  skin: THREE.MeshStandardMaterial;
  cheek: THREE.MeshStandardMaterial;
  hair: THREE.MeshStandardMaterial;
  horseBody: THREE.MeshStandardMaterial;
  horseMane: THREE.MeshStandardMaterial;
  wood: THREE.MeshStandardMaterial;
  steelBlade: THREE.MeshPhysicalMaterial;
}

export interface SharedCartoonMaterials {
  white: TeamMaterialSet;
  black: TeamMaterialSet;
  eyeWhite: THREE.MeshStandardMaterial;
  eyePupil: THREE.MeshStandardMaterial;
  dispose: () => void;
}

function createTeamSet(isWhite: boolean): TeamMaterialSet {
  if (isWhite) {
    // Kerajaan Cahaya: Ivory, Royal Azure Blue, Polished Gold, Warm Peach Skin
    return {
      plinth: new THREE.MeshStandardMaterial({
        color: 0xf4ecd8,
        roughness: 0.42,
        metalness: 0.05,
      }),
      plinthTrim: new THREE.MeshStandardMaterial({
        color: 0xd9a838,
        roughness: 0.24,
        metalness: 0.85,
      }),
      robePrimary: new THREE.MeshStandardMaterial({
        color: 0x2458b8,
        roughness: 0.72,
        metalness: 0.05,
      }),
      robeSecondary: new THREE.MeshStandardMaterial({
        color: 0xeaf0fa,
        roughness: 0.65,
        metalness: 0.05,
      }),
      armorMetal: new THREE.MeshPhysicalMaterial({
        color: 0xd9e4f2,
        roughness: 0.22,
        metalness: 0.9,
        clearcoat: 0.5,
      }),
      crownGold: new THREE.MeshPhysicalMaterial({
        color: 0xffc940,
        roughness: 0.18,
        metalness: 0.94,
        clearcoat: 0.8,
      }),
      cape: new THREE.MeshStandardMaterial({
        color: 0x1d4696,
        roughness: 0.82,
        metalness: 0.02,
        side: THREE.DoubleSide,
      }),
      capeTrim: new THREE.MeshStandardMaterial({
        color: 0xfaf6ee,
        roughness: 0.9,
        metalness: 0.0,
      }),
      gem: new THREE.MeshPhysicalMaterial({
        color: 0x22d3ee,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.35,
        roughness: 0.1,
        metalness: 0.1,
        clearcoat: 1.0,
      }),
      skin: new THREE.MeshStandardMaterial({
        color: 0xffcfb3,
        roughness: 0.65,
        metalness: 0.02,
      }),
      cheek: new THREE.MeshStandardMaterial({
        color: 0xff8c82,
        roughness: 0.7,
        metalness: 0.0,
      }),
      hair: new THREE.MeshStandardMaterial({
        color: 0xe8edf5,
        roughness: 0.68,
        metalness: 0.05,
      }),
      horseBody: new THREE.MeshStandardMaterial({
        color: 0xf5f2eb,
        roughness: 0.52,
        metalness: 0.04,
      }),
      horseMane: new THREE.MeshStandardMaterial({
        color: 0xd4a448,
        roughness: 0.62,
        metalness: 0.08,
      }),
      wood: new THREE.MeshStandardMaterial({
        color: 0x9b6434,
        roughness: 0.72,
        metalness: 0.04,
      }),
      steelBlade: new THREE.MeshPhysicalMaterial({
        color: 0xe6eef8,
        roughness: 0.16,
        metalness: 0.95,
        clearcoat: 0.6,
      }),
    };
  }

  // Kerajaan Obsidian: Charcoal Obsidian Plinth, Crimson & Plum Velvet, Copper-Gold & Dark Steel
  return {
    plinth: new THREE.MeshStandardMaterial({
      color: 0x242834,
      roughness: 0.44,
      metalness: 0.12,
    }),
    plinthTrim: new THREE.MeshStandardMaterial({
      color: 0xc97b36,
      roughness: 0.25,
      metalness: 0.85,
    }),
    robePrimary: new THREE.MeshStandardMaterial({
      color: 0x9c1c34,
      roughness: 0.72,
      metalness: 0.05,
    }),
    robeSecondary: new THREE.MeshStandardMaterial({
      color: 0x2c243b,
      roughness: 0.68,
      metalness: 0.06,
    }),
    armorMetal: new THREE.MeshPhysicalMaterial({
      color: 0x454d61,
      roughness: 0.24,
      metalness: 0.9,
      clearcoat: 0.45,
    }),
    crownGold: new THREE.MeshPhysicalMaterial({
      color: 0xe89b38,
      roughness: 0.2,
      metalness: 0.92,
      clearcoat: 0.75,
    }),
    cape: new THREE.MeshStandardMaterial({
      color: 0x6b1224,
      roughness: 0.82,
      metalness: 0.02,
      side: THREE.DoubleSide,
    }),
    capeTrim: new THREE.MeshStandardMaterial({
      color: 0x3b354a,
      roughness: 0.88,
      metalness: 0.02,
    }),
    gem: new THREE.MeshPhysicalMaterial({
      color: 0xf43f5e,
      emissive: 0xe11d48,
      emissiveIntensity: 0.4,
      roughness: 0.1,
      metalness: 0.1,
      clearcoat: 1.0,
    }),
    skin: new THREE.MeshStandardMaterial({
      color: 0xe8b094,
      roughness: 0.65,
      metalness: 0.02,
    }),
    cheek: new THREE.MeshStandardMaterial({
      color: 0xe86f68,
      roughness: 0.7,
      metalness: 0.0,
    }),
    hair: new THREE.MeshStandardMaterial({
      color: 0x262230,
      roughness: 0.65,
      metalness: 0.08,
    }),
    horseBody: new THREE.MeshStandardMaterial({
      color: 0x332d3d,
      roughness: 0.5,
      metalness: 0.08,
    }),
    horseMane: new THREE.MeshStandardMaterial({
      color: 0xa62038,
      roughness: 0.6,
      metalness: 0.06,
    }),
    wood: new THREE.MeshStandardMaterial({
      color: 0x5c361c,
      roughness: 0.74,
      metalness: 0.04,
    }),
    steelBlade: new THREE.MeshPhysicalMaterial({
      color: 0x9aa6bd,
      roughness: 0.18,
      metalness: 0.94,
      clearcoat: 0.5,
    }),
  };
}

export function createSharedCartoonMaterials(): SharedCartoonMaterials {
  const white = createTeamSet(true);
  const black = createTeamSet(false);
  const eyeWhite = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.2,
    metalness: 0.0,
  });
  const eyePupil = new THREE.MeshStandardMaterial({
    color: 0x161925,
    roughness: 0.1,
    metalness: 0.1,
  });

  return {
    white,
    black,
    eyeWhite,
    eyePupil,
    dispose: () => {
      Object.values(white).forEach((m) => m.dispose());
      Object.values(black).forEach((m) => m.dispose());
      eyeWhite.dispose();
      eyePupil.dispose();
    },
  };
}
