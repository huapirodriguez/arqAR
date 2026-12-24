import * as THREE from 'three';
import type { HouseType } from '../utils/experiencesHelper';
import { computeGroundingOffset } from '../utils/experiencesHelper';

export interface RoomWaypoint {
  id: string;
  label: string;
  pos: [number, number, number];
  lookAt: [number, number, number];
}

export interface HouseLayerRefs {
  root: THREE.Group;
  roof: THREE.Object3D[];
  furniture: THREE.Object3D[];
  structure: THREE.Object3D[];
  variantA: THREE.Object3D[];
  variantB: THREE.Object3D[];
  waypoints?: RoomWaypoint[];
}

export interface HouseMaterialSet {
  concrete: THREE.MeshStandardMaterial;
  stucco: THREE.MeshStandardMaterial;
  stuccoWarm: THREE.MeshStandardMaterial;
  wood: THREE.MeshStandardMaterial;
  darkMetal: THREE.MeshStandardMaterial;
  stone: THREE.MeshStandardMaterial;
  glass: THREE.MeshPhysicalMaterial;
  water: THREE.MeshStandardMaterial;
  deck: THREE.MeshStandardMaterial;
  interiorFloor: THREE.MeshStandardMaterial;
  sofa: THREE.MeshStandardMaterial;
  fabricAccent: THREE.MeshStandardMaterial;
  foliage: THREE.MeshStandardMaterial;
  grassPad: THREE.MeshStandardMaterial;
  warmGlow: THREE.MeshStandardMaterial;
}

function makeWoodTexture(baseHex: string, grainHex: string): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = grainHex;
  for (let i = 0; i < 16; i++) {
    ctx.globalAlpha = 0.25 + (i % 3) * 0.1;
    ctx.fillRect(0, i * 16, 256, 2);
  }
  for (let i = 0; i < 180; i++) {
    ctx.globalAlpha = 0.08 + ((i * 37) % 10) / 100;
    ctx.fillRect((i * 53) % 256, (i * 19) % 256, 36 + (i % 40), 1.5);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

function makeConcreteTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#c8c6be';
  ctx.fillRect(0, 0, 256, 256);
  // Subtle board-form seams
  ctx.strokeStyle = 'rgba(70,70,65,0.2)';
  ctx.lineWidth = 2;
  for (let y = 0; y < 256; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  for (let i = 0; i < 420; i++) {
    const shade = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(60,60,55,0.07)';
    ctx.fillStyle = shade;
    ctx.fillRect((i * 73) % 256, (i * 41) % 256, 4 + (i % 6), 4 + (i % 5));
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1.5);
  return tex;
}

function createMaterials(isSoftwareGl: boolean): HouseMaterialSet {
  const concreteTex = makeConcreteTexture();
  const cedarTex = makeWoodTexture('#8c552b', '#4e2b14');
  const deckTex = makeWoodTexture('#6f472b', '#3d2413');

  return {
    concrete: new THREE.MeshStandardMaterial({
      color: 0xb5b2aa,
      map: concreteTex,
      roughness: 0.9,
      metalness: 0.04,
    }),
    stucco: new THREE.MeshStandardMaterial({
      color: 0xe6e1d8,
      roughness: 0.92,
      metalness: 0.02,
    }),
    stuccoWarm: new THREE.MeshStandardMaterial({
      color: 0xd1c1ac,
      roughness: 0.92,
      metalness: 0.02,
    }),
    wood: new THREE.MeshStandardMaterial({
      color: 0x9b6236,
      map: cedarTex,
      roughness: 0.74,
      metalness: 0.03,
    }),
    darkMetal: new THREE.MeshStandardMaterial({
      color: 0x1a2029,
      roughness: 0.34,
      metalness: 0.82,
    }),
    stone: new THREE.MeshStandardMaterial({
      color: 0x5f5d57,
      roughness: 0.96,
      metalness: 0.03,
    }),
    glass: new THREE.MeshPhysicalMaterial({
      color: 0x1a2c3b,
      roughness: 0.06,
      metalness: 0.14,
      transparent: true,
      opacity: isSoftwareGl ? 0.3 : 0.26,
      transmission: 0,
      ior: 1.5,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    water: new THREE.MeshStandardMaterial({
      color: 0x17708f,
      roughness: 0.1,
      metalness: 0.25,
      transparent: true,
      opacity: 0.9,
    }),
    deck: new THREE.MeshStandardMaterial({
      color: 0x7c5233,
      map: deckTex,
      roughness: 0.78,
      metalness: 0.02,
    }),
    interiorFloor: new THREE.MeshStandardMaterial({
      color: 0xc8b59c,
      roughness: 0.72,
      metalness: 0.03,
    }),
    sofa: new THREE.MeshStandardMaterial({
      color: 0xbcb3a5,
      roughness: 0.95,
      metalness: 0,
    }),
    fabricAccent: new THREE.MeshStandardMaterial({
      color: 0x355365,
      roughness: 0.9,
      metalness: 0,
    }),
    foliage: new THREE.MeshStandardMaterial({
      color: 0x3d6336,
      roughness: 0.94,
      metalness: 0,
    }),
    grassPad: new THREE.MeshStandardMaterial({
      color: 0x547043,
      roughness: 0.98,
      metalness: 0,
    }),
    warmGlow: new THREE.MeshStandardMaterial({
      color: 0xffe4b8,
      emissive: 0xffb85c,
      emissiveIntensity: 0.75,
      roughness: 0.4,
      metalness: 0,
    }),
  };
}

function addBox(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  castShadow = true,
  receiveShadow = true
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  parent.add(mesh);
  return mesh;
}

function addTreePlanter(parent: THREE.Object3D, x: number, z: number, mats: HouseMaterialSet, scale = 1) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.scale.setScalar(scale);
  addBox(g, 0.72, 0.34, 0.72, 0, 0.17, 0, mats.concrete);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 1.35, 8), mats.wood);
  trunk.position.set(0, 0.95, 0);
  trunk.castShadow = true;
  g.add(trunk);

  const canopy1 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.62, 1), mats.foliage);
  canopy1.position.set(0, 1.85, 0);
  canopy1.scale.set(1.15, 0.85, 1.05);
  canopy1.castShadow = true;
  g.add(canopy1);

  const canopy2 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 1), mats.foliage);
  canopy2.position.set(0.35, 1.62, 0.15);
  canopy2.castShadow = true;
  g.add(canopy2);

  parent.add(g);
}

function addLoungeSet(parent: THREE.Object3D, x: number, y: number, z: number, mats: HouseMaterialSet) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  // L-sofa
  addBox(g, 2.3, 0.36, 0.86, 0, 0.18, -0.45, mats.sofa);
  addBox(g, 2.3, 0.34, 0.18, 0, 0.5, -0.82, mats.sofa);
  addBox(g, 0.82, 0.36, 1.35, -0.74, 0.18, 0.3, mats.sofa);
  // Cushions
  addBox(g, 0.42, 0.24, 0.1, -0.6, 0.48, -0.64, mats.fabricAccent);
  addBox(g, 0.42, 0.24, 0.1, 0.5, 0.48, -0.64, mats.fabricAccent);
  // Coffee table
  addBox(g, 1.15, 0.08, 0.68, 0.25, 0.3, 0.42, mats.wood);
  addBox(g, 0.96, 0.26, 0.5, 0.25, 0.13, 0.42, mats.darkMetal);
  parent.add(g);
}

function addDiningSet(parent: THREE.Object3D, x: number, y: number, z: number, mats: HouseMaterialSet) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  addBox(g, 2.1, 0.09, 1.0, 0, 0.72, 0, mats.wood);
  addBox(g, 0.1, 0.68, 0.75, -0.82, 0.34, 0, mats.darkMetal);
  addBox(g, 0.1, 0.68, 0.75, 0.82, 0.34, 0, mats.darkMetal);
  for (const cx of [-0.65, 0, 0.65]) {
    addBox(g, 0.42, 0.42, 0.42, cx, 0.21, -0.66, mats.fabricAccent);
    addBox(g, 0.42, 0.42, 0.42, cx, 0.21, 0.66, mats.fabricAccent);
  }
  parent.add(g);
}

function addBedSet(parent: THREE.Object3D, x: number, y: number, z: number, mats: HouseMaterialSet) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  addBox(g, 1.9, 0.24, 2.05, 0, 0.12, 0, mats.wood);
  addBox(g, 1.78, 0.22, 1.92, 0, 0.34, 0.04, mats.sofa);
  addBox(g, 1.78, 0.14, 0.65, 0, 0.46, 0.65, mats.fabricAccent);
  addBox(g, 0.68, 0.12, 0.34, -0.44, 0.48, -0.68, mats.stucco);
  addBox(g, 0.68, 0.12, 0.34, 0.44, 0.48, -0.68, mats.stucco);
  addBox(g, 2.1, 0.92, 0.1, 0, 0.52, -1.04, mats.wood);
  parent.add(g);
}

export function addBathroomFixtures(
  parent: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  mats: {
    wood: THREE.Material;
    darkMetal: THREE.Material;
    stucco: THREE.Material;
    glass: THREE.Material;
    concrete: THREE.Material;
    warmGlow: THREE.Material;
  }
) {
  const g = new THREE.Group();
  g.position.set(x, y, z);

  // Ceramic tile floor pad
  const tileMat = new THREE.MeshStandardMaterial({ color: 0xbfc5c9, roughness: 0.35, metalness: 0.05 });
  const porcelainMat = new THREE.MeshStandardMaterial({ color: 0xf4f5f6, roughness: 0.16, metalness: 0.04 });
  const mirrorMat = new THREE.MeshStandardMaterial({ color: 0xdce6ee, roughness: 0.05, metalness: 0.92 });
  const showerTileMat = new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.48, metalness: 0.06 });

  addBox(g, 2.4, 0.04, 2.2, 0, 0.02, 0, tileMat, false, true);

  // Floating wood vanity + porcelain basin + dark faucet + mirror + LED bar
  addBox(g, 1.05, 0.48, 0.48, -0.55, 0.62, -0.78, mats.wood);
  addBox(g, 1.08, 0.06, 0.5, -0.55, 0.89, -0.78, porcelainMat);
  addBox(g, 0.46, 0.12, 0.34, -0.55, 0.98, -0.78, porcelainMat);
  addBox(g, 0.04, 0.2, 0.04, -0.55, 1.06, -0.94, mats.darkMetal);
  addBox(g, 0.04, 0.04, 0.14, -0.55, 1.14, -0.88, mats.darkMetal);
  addBox(g, 0.96, 0.88, 0.04, -0.55, 1.62, -1.0, mirrorMat, false, false);
  addBox(g, 0.92, 0.05, 0.06, -0.55, 2.1, -0.97, mats.warmGlow, false, false);

  // Modern toilet (tank + bowl + seat)
  addBox(g, 0.38, 0.42, 0.18, 0.15, 0.62, -0.9, porcelainMat);
  addBox(g, 0.38, 0.38, 0.48, 0.15, 0.21, -0.58, porcelainMat);
  addBox(g, 0.4, 0.05, 0.5, 0.15, 0.42, -0.58, mats.stucco);

  // Walk-in glass shower enclosure + dark frame + showerhead
  addBox(g, 0.86, 0.06, 1.1, 0.72, 0.05, 0.15, showerTileMat, false, true);
  addBox(g, 0.04, 2.1, 1.1, 0.28, 1.08, 0.15, mats.glass, false, false);
  addBox(g, 0.05, 2.1, 0.05, 0.28, 1.08, 0.7, mats.darkMetal);
  addBox(g, 0.05, 0.05, 1.12, 0.28, 2.12, 0.15, mats.darkMetal);
  addBox(g, 0.05, 0.05, 0.26, 0.92, 2.02, -0.22, mats.darkMetal);
  addBox(g, 0.2, 0.04, 0.2, 0.76, 1.98, -0.22, mats.darkMetal);

  parent.add(g);
}

function buildNordeltaHouse(root: THREE.Group, mats: HouseMaterialSet): HouseLayerRefs {
  const structure = new THREE.Group();
  structure.name = 'structure';
  const roof = new THREE.Group();
  roof.name = 'roof';
  const furniture = new THREE.Group();
  furniture.name = 'furniture';
  const variantA = new THREE.Group();
  variantA.name = 'variantA';
  const variantB = new THREE.Group();
  variantB.name = 'variantB';

  // Ground plinth + timber deck + pool
  addBox(structure, 10.6, 0.26, 7.6, 0, 0.13, -0.4, mats.concrete, true, true);
  addBox(structure, 9.6, 0.12, 3.3, 0, 0.18, 4.9, mats.deck, false, true);
  addBox(structure, 6.2, 0.06, 2.35, -1.1, 0.22, 5.1, mats.water, false, true);
  // Pool coping border
  addBox(structure, 6.55, 0.12, 0.22, -1.1, 0.23, 3.88, mats.concrete, false, true);
  addBox(structure, 6.55, 0.12, 0.22, -1.1, 0.23, 6.32, mats.concrete, false, true);

  // Ground floor walls (open front glass gallery)
  addBox(structure, 9.8, 0.08, 6.8, 0, 0.29, -0.4, mats.interiorFloor, false, true);
  addBox(structure, 9.8, 2.95, 0.28, 0, 1.8, -3.72, mats.stucco); // back wall
  addBox(structure, 0.28, 2.95, 6.8, -4.76, 1.8, -0.4, mats.stone); // left feature wall
  addBox(structure, 0.28, 2.95, 6.8, 4.76, 1.8, -0.4, mats.stucco); // right wall
  addBox(structure, 0.24, 2.95, 4.4, 0.9, 1.8, -1.6, mats.stuccoWarm); // interior divider

  // Structural columns & mullions on front
  for (const cx of [-4.5, -1.5, 1.5, 4.5]) {
    addBox(structure, 0.18, 2.95, 0.18, cx, 1.8, 2.88, mats.darkMetal);
  }
  addBox(structure, 9.4, 2.75, 0.07, 0, 1.72, 2.85, mats.glass, false, false);
  // Horizontal window frames
  addBox(structure, 9.5, 0.1, 0.18, 0, 3.12, 2.86, mats.darkMetal);
  addBox(structure, 9.5, 0.1, 0.18, 0, 0.34, 2.86, mats.darkMetal);

  // Warm interior ceiling glow strip
  addBox(structure, 6.8, 0.05, 0.22, -1.0, 3.15, 2.15, mats.warmGlow, false, false);

  // First-floor slab (cantilevered concrete volume)
  addBox(structure, 10.9, 0.34, 7.6, 0.2, 3.42, 0.0, mats.concrete);
  // Upper floor rooms
  addBox(structure, 7.4, 0.08, 6.0, -0.8, 3.63, -0.5, mats.interiorFloor, false, true);
  addBox(structure, 7.4, 2.75, 0.26, -0.8, 5.0, -3.45, mats.concrete);
  addBox(structure, 0.26, 2.75, 6.0, -4.38, 5.0, -0.5, mats.concrete);
  addBox(structure, 0.26, 2.75, 6.0, 2.82, 5.0, -0.5, mats.concrete);
  // Upper front glass curtain wall + wooden brise-soleil
  addBox(structure, 7.0, 2.55, 0.07, -0.8, 4.92, 2.4, mats.glass, false, false);
  addBox(structure, 7.2, 0.12, 0.18, -0.8, 6.24, 2.42, mats.darkMetal);
  for (let i = 0; i < 6; i++) {
    addBox(structure, 0.08, 2.55, 0.32, 1.3 + i * 0.24, 4.92, 2.56, mats.wood);
  }
  // Glass balcony guardrail on right terrace
  addBox(structure, 2.9, 0.95, 0.06, 4.2, 4.06, 3.35, mats.glass, false, false);
  addBox(structure, 2.95, 0.08, 0.1, 4.2, 4.55, 3.35, mats.darkMetal);

  // Roof group (hideable to reveal floorplan)
  addBox(roof, 8.6, 0.36, 7.1, -0.8, 6.52, -0.2, mats.concrete);
  addBox(roof, 8.75, 0.14, 7.25, -0.8, 6.72, -0.2, mats.darkMetal);
  // Skylight frame
  addBox(roof, 2.8, 0.18, 1.6, -1.6, 6.84, -0.8, mats.darkMetal);
  addBox(roof, 2.55, 0.08, 1.38, -1.6, 6.91, -0.8, mats.glass, false, false);

  // Variant A: Modern dark louver pergola over upper terrace
  for (let i = 0; i < 8; i++) {
    addBox(variantA, 0.1, 0.18, 3.8, 2.95 + i * 0.34, 6.3, 1.0, mats.darkMetal);
  }
  addBox(variantA, 0.16, 2.75, 0.16, 5.38, 4.92, 2.8, mats.darkMetal);
  addBox(variantA, 2.9, 0.16, 0.16, 4.1, 6.3, 2.8, mats.darkMetal);

  // Variant B: Warm cedar wrap pergola + lower deck canopy
  for (let i = 0; i < 7; i++) {
    addBox(variantB, 0.14, 0.22, 4.2, 2.95 + i * 0.38, 6.32, 1.1, mats.wood);
  }
  addBox(variantB, 0.2, 2.75, 0.2, 5.38, 4.92, 2.8, mats.wood);
  // Front cedar slat screen on lower left
  for (let i = 0; i < 5; i++) {
    addBox(variantB, 0.1, 2.9, 0.26, -4.3 + i * 0.26, 1.78, 3.1, mats.wood);
  }

  // Furniture (visible through glass & dramatically revealed when hiding roof)
  addLoungeSet(furniture, -2.1, 0.32, 0.2, mats);
  addDiningSet(furniture, 2.8, 0.32, -0.2, mats);
  // Kitchen island + cooktop + counter
  addBox(furniture, 2.5, 0.9, 0.85, 2.8, 0.77, -2.4, mats.concrete);
  addBox(furniture, 0.85, 0.04, 0.55, 2.3, 1.24, -2.4, mats.darkMetal);
  addBox(furniture, 0.55, 0.04, 0.42, 3.35, 1.24, -2.4, mats.stucco);
  addBox(furniture, 2.9, 0.9, 0.62, 2.8, 0.77, -3.3, mats.wood);
  // Dedicated ground-floor bathroom corner (side partition wall leaving front doorway wide open)
  addBox(structure, 0.16, 2.9, 2.35, -1.95, 1.78, -2.55, mats.stuccoWarm);
  addBathroomFixtures(furniture, -3.35, 0.33, -2.55, mats);
  // Pool loungers
  for (const lx of [2.9, 3.85]) {
    addBox(furniture, 0.65, 0.24, 1.75, lx, 0.35, 5.0, mats.wood);
    addBox(furniture, 0.6, 0.08, 1.7, lx, 0.5, 5.0, mats.stucco);
  }
  // Upper bedroom beds + upper suite bathroom
  addBedSet(furniture, -2.2, 3.67, -1.2, mats);
  addBedSet(furniture, 1.1, 3.67, -1.2, mats);
  // Architectural planters
  addTreePlanter(structure, -5.0, 3.9, mats, 0.95);
  addTreePlanter(structure, 5.1, 5.8, mats, 0.85);

  root.add(structure, roof, furniture, variantA, variantB);
  const waypoints: RoomWaypoint[] = [
    { id: 'living', label: 'Living', pos: [-0.3, 1.98, 2.35], lookAt: [-2.2, 1.25, -0.4] },
    { id: 'cocina', label: 'Cocina', pos: [2.6, 1.98, 0.95], lookAt: [2.8, 1.15, -2.6] },
    { id: 'bano', label: 'Baño', pos: [-3.35, 1.92, -0.2], lookAt: [-3.35, 1.28, -2.8] },
    { id: 'dorm', label: 'Dormitorio', pos: [-0.8, 5.32, 1.7], lookAt: [-2.0, 4.35, -1.4] },
  ];
  return {
    root,
    roof: [roof],
    furniture: [furniture],
    structure: [structure],
    variantA: [variantA],
    variantB: [variantB],
    waypoints,
  };
}

function buildCedrosDuplex(root: THREE.Group, mats: HouseMaterialSet): HouseLayerRefs {
  const structure = new THREE.Group();
  const roof = new THREE.Group();
  const furniture = new THREE.Group();
  const variantA = new THREE.Group();
  const variantB = new THREE.Group();

  // Base terrace
  addBox(structure, 9.2, 0.22, 7.8, 0, 0.11, 0.2, mats.concrete);
  addBox(structure, 8.8, 0.09, 2.6, 0, 0.18, 4.9, mats.stone);

  // Twin volumes (left unit + right unit)
  for (const side of [-1, 1]) {
    const cx = side * 2.15;
    addBox(structure, 4.1, 0.08, 6.2, cx, 0.26, -0.2, mats.interiorFloor, false, true);
    addBox(structure, 4.1, 2.85, 0.24, cx, 1.72, -3.22, mats.stuccoWarm);
    addBox(structure, 0.24, 2.85, 6.2, cx + side * 1.93, 1.72, -0.2, side < 0 ? mats.stone : mats.stucco);
    // Front glass door
    addBox(structure, 3.3, 2.5, 0.06, cx, 1.56, 2.82, mats.glass, false, false);
    addBox(structure, 0.14, 2.68, 0.14, cx - 1.65, 1.62, 2.85, mats.darkMetal);
    addBox(structure, 0.14, 2.68, 0.14, cx + 1.65, 1.62, 2.85, mats.darkMetal);
    // Upper box volume
    addBox(structure, 4.2, 0.28, 6.6, cx, 3.28, 0.0, mats.concrete);
    addBox(structure, 4.0, 2.55, 0.24, cx, 4.7, -3.15, mats.stucco);
    addBox(structure, 0.24, 2.55, 5.8, cx + side * 1.9, 4.7, -0.35, mats.wood);
    addBox(structure, 3.4, 2.2, 0.06, cx, 4.55, 2.35, mats.glass, false, false);
    // Furniture per unit
    addLoungeSet(furniture, cx, 0.3, 0.4, mats);
    addBedSet(furniture, cx, 3.46, -1.0, mats);
  }
  // Center party wall
  addBox(structure, 0.26, 5.75, 6.3, 0, 3.12, -0.2, mats.concrete);

  // Sloped shed roofs in roof group
  const leftRoof = addBox(roof, 4.65, 0.28, 7.2, -2.2, 6.22, -0.1, mats.darkMetal);
  leftRoof.rotation.z = 0.09;
  const rightRoof = addBox(roof, 4.65, 0.28, 7.2, 2.2, 6.22, -0.1, mats.darkMetal);
  rightRoof.rotation.z = -0.09;

  // Variant A: Timber balcony fins
  for (let i = 0; i < 8; i++) {
    addBox(variantA, 0.08, 1.05, 0.14, -3.8 + i * 0.45, 3.95, 3.18, mats.wood);
    addBox(variantA, 0.08, 1.05, 0.14, 0.65 + i * 0.45, 3.95, 3.18, mats.wood);
  }

  // Variant B: Entry steel canopy
  addBox(variantB, 8.8, 0.14, 1.5, 0, 3.2, 3.85, mats.darkMetal);
  addBox(variantB, 0.14, 2.95, 0.14, -4.2, 1.65, 4.5, mats.darkMetal);
  addBox(variantB, 0.14, 2.95, 0.14, 4.2, 1.65, 4.5, mats.darkMetal);

  addTreePlanter(structure, -4.6, 4.3, mats, 0.9);
  addTreePlanter(structure, 4.6, 4.3, mats, 0.9);

  root.add(structure, roof, furniture, variantA, variantB);
  return { root, roof: [roof], furniture: [furniture], structure: [structure], variantA: [variantA], variantB: [variantB] };
}

function buildPatagoniaRefuge(root: THREE.Group, mats: HouseMaterialSet): HouseLayerRefs {
  const structure = new THREE.Group();
  const roof = new THREE.Group();
  const furniture = new THREE.Group();
  const variantA = new THREE.Group();
  const variantB = new THREE.Group();

  // Elevated stone plinth & cantilevered timber deck
  addBox(structure, 9.6, 0.42, 6.2, 0, 0.21, -0.5, mats.stone);
  addBox(structure, 10.6, 0.18, 3.4, 0, 0.36, 3.9, mats.deck);

  // Interior floor
  addBox(structure, 8.9, 0.08, 5.4, 0, 0.46, -0.5, mats.interiorFloor, false, true);
  // Blackened steel + stone envelope
  addBox(structure, 9.2, 3.05, 0.32, 0, 1.98, -3.15, mats.stone);
  addBox(structure, 0.3, 3.05, 5.6, -4.45, 1.98, -0.5, mats.darkMetal);
  addBox(structure, 0.3, 3.05, 5.6, 4.45, 1.98, -0.5, mats.darkMetal);
  // Dramatic panoramic glass wall
  addBox(structure, 8.5, 2.85, 0.07, 0, 1.92, 2.18, mats.glass, false, false);
  for (const mx of [-2.8, 0, 2.8]) {
    addBox(structure, 0.12, 2.95, 0.16, mx, 1.94, 2.2, mats.darkMetal);
  }
  // Stone fireplace chimney
  addBox(structure, 1.15, 5.1, 0.95, -2.9, 2.8, -2.6, mats.stone);
  addBox(structure, 0.72, 0.42, 0.12, -2.9, 1.0, -2.08, mats.warmGlow, false, false);

  // Asymmetric alpine pitched roof
  const mainSlope = addBox(roof, 11.4, 0.28, 7.6, 0, 3.92, -0.1, mats.darkMetal);
  mainSlope.rotation.x = -0.14;
  // Cedar soffit underneath
  const soffit = addBox(roof, 11.1, 0.1, 7.3, 0, 3.74, -0.1, mats.wood);
  soffit.rotation.x = -0.14;

  // Furniture
  addLoungeSet(furniture, -1.6, 0.5, -0.2, mats);
  addDiningSet(furniture, 2.4, 0.5, -0.6, mats);
  // Outdoor firepit
  const pit = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.72, 0.28, 12), mats.stone);
  pit.position.set(1.2, 0.58, 4.1);
  pit.castShadow = true;
  furniture.add(pit);
  const ember = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.08, 10), mats.warmGlow);
  ember.position.set(1.2, 0.72, 4.1);
  furniture.add(ember);

  // Variant A: Cedar facade screen on side wing
  for (let i = 0; i < 6; i++) {
    addBox(variantA, 0.1, 2.9, 0.24, 3.1 + i * 0.25, 1.92, 2.38, mats.wood);
  }
  // Variant B: Timber deck windbreak pergola
  for (let i = 0; i < 6; i++) {
    addBox(variantB, 0.14, 0.18, 2.8, -3.5 + i * 0.85, 3.22, 3.6, mats.darkMetal);
  }
  addBox(variantB, 0.16, 2.8, 0.16, -3.5, 1.82, 4.85, mats.darkMetal);
  addBox(variantB, 0.16, 2.8, 0.16, 0.75, 1.82, 4.85, mats.darkMetal);

  addTreePlanter(structure, -4.9, 3.8, mats, 1.15);

  root.add(structure, roof, furniture, variantA, variantB);
  return { root, roof: [roof], furniture: [furniture], structure: [structure], variantA: [variantA], variantB: [variantB] };
}

function buildQuinchoPavilion(root: THREE.Group, mats: HouseMaterialSet): HouseLayerRefs {
  const structure = new THREE.Group();
  const roof = new THREE.Group();
  const furniture = new THREE.Group();
  const variantA = new THREE.Group();
  const variantB = new THREE.Group();

  // Wide travertine/concrete deck + pool
  addBox(structure, 10.6, 0.2, 8.2, 0, 0.1, 0.2, mats.concrete);
  addBox(structure, 7.6, 0.08, 3.0, -0.4, 0.21, 2.4, mats.water, false, true);
  addBox(structure, 10.4, 0.08, 1.8, 0, 0.18, 0.1, mats.deck, false, true);

  // Back BBQ/parrilla wall + side shelter wall
  addBox(structure, 9.8, 2.85, 0.36, 0, 1.6, -3.55, mats.concrete);
  addBox(structure, 0.34, 2.85, 4.0, -4.75, 1.6, -1.7, mats.stone);
  // Grill stainless accent & counter
  addBox(structure, 2.2, 1.4, 0.22, -2.5, 1.55, -3.28, mats.darkMetal);
  addBox(structure, 5.2, 0.92, 0.76, -1.6, 0.66, -2.92, mats.concrete);

  // Steel slender columns
  for (const cx of [-4.6, 0, 4.6]) {
    addBox(structure, 0.16, 2.85, 0.16, cx, 1.62, 0.25, mats.darkMetal);
  }
  addBox(structure, 4.8, 0.06, 0.18, -1.6, 2.95, -2.8, mats.warmGlow, false, false);

  // Cantilevered floating roof
  addBox(roof, 11.4, 0.3, 5.6, 0, 3.16, -1.35, mats.concrete);
  addBox(roof, 11.55, 0.1, 5.75, 0, 3.33, -1.35, mats.darkMetal);
  // Cedar underside slats
  for (let i = 0; i < 8; i++) {
    addBox(roof, 10.6, 0.06, 0.32, 0, 2.98, -3.2 + i * 0.54, mats.wood);
  }

  // Furniture
  addDiningSet(furniture, 2.0, 0.2, -1.65, mats);
  for (const lx of [-2.8, -1.65, -0.5]) {
    addBox(furniture, 0.62, 0.22, 1.7, lx, 0.3, 4.25, mats.wood);
    addBox(furniture, 0.56, 0.08, 1.62, lx, 0.44, 4.25, mats.sofa);
  }

  // Variant A: Glass enclosure slider
  addBox(variantA, 9.2, 2.75, 0.06, 0, 1.58, 0.15, mats.glass, false, false);
  // Variant B: Timber louvered sunshade along right flank
  for (let i = 0; i < 7; i++) {
    addBox(variantB, 0.1, 2.82, 0.26, 4.78, 1.6, -3.2 + i * 0.54, mats.wood);
  }

  addTreePlanter(structure, 4.5, 3.6, mats, 0.9);
  addTreePlanter(structure, -4.6, 3.6, mats, 0.85);

  root.add(structure, roof, furniture, variantA, variantB);
  return { root, roof: [roof], furniture: [furniture], structure: [structure], variantA: [variantA], variantB: [variantB] };
}

export function buildHouseModel(houseType: HouseType, isSoftwareGl: boolean): HouseLayerRefs {
  const mats = createMaterials(isSoftwareGl);
  const root = new THREE.Group();
  root.name = `house_${houseType}`;

  let refs: HouseLayerRefs;
  switch (houseType) {
    case 'cedros':
      refs = buildCedrosDuplex(root, mats);
      break;
    case 'patagonia':
      refs = buildPatagoniaRefuge(root, mats);
      break;
    case 'quincho':
      refs = buildQuinchoPavilion(root, mats);
      break;
    case 'nordelta':
    default:
      refs = buildNordeltaHouse(root, mats);
      break;
  }

  // Exact grounding: center X/Z and snap bounds.min.y onto Y = 0
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const offset = computeGroundingOffset({
    minX: box.min.x,
    maxX: box.max.x,
    minY: box.min.y,
    minZ: box.min.z,
    maxZ: box.max.z,
  });
  for (const child of root.children) {
    child.position.x += offset.x;
    child.position.y += offset.y;
    child.position.z += offset.z;
  }

  // Shift waypoints by exact same grounding offset so eye-level walk views land precisely inside rooms
  if (refs.waypoints) {
    refs.waypoints = refs.waypoints.map((wp) => ({
      ...wp,
      pos: [wp.pos[0] + offset.x, wp.pos[1] + offset.y, wp.pos[2] + offset.z],
      lookAt: [wp.lookAt[0] + offset.x, wp.lookAt[1] + offset.y, wp.lookAt[2] + offset.z],
    }));
  } else {
    refs.waypoints = [
      { id: 'living', label: 'Interior', pos: [0, 1.85, 2.2], lookAt: [0, 1.4, -1.2] },
    ];
  }

  // Default variant A visible, variant B hidden
  for (const o of refs.variantB) o.visible = false;
  return refs;
}

export function bindImportedGlbLayers(root: THREE.Object3D): HouseLayerRefs {
  const roof: THREE.Object3D[] = [];
  const furniture: THREE.Object3D[] = [];
  const structure: THREE.Object3D[] = [];
  const variantA: THREE.Object3D[] = [];
  const variantB: THREE.Object3D[] = [];

  root.traverse((node) => {
    const n = node.name.toLowerCase();
    if (/roof|techo|cubierta|losa_sup/.test(n)) roof.push(node);
    else if (/furn|mueble|sofa|bed|cama|table|mesa|chair|silla|kitchen|cocina/.test(n)) furniture.push(node);
    else if (/struct|estructura|column|columna|beam|viga|slab|wall|muro/.test(n)) structure.push(node);
    else if (/variant_?a|opcion_?a/.test(n)) variantA.push(node);
    else if (/variant_?b|opcion_?b/.test(n)) variantB.push(node);
  });

  const group = root instanceof THREE.Group ? root : new THREE.Group().add(root);
  return { root: group, roof, furniture, structure, variantA, variantB };
}

export function disposeObject3D(root: THREE.Object3D) {
  const seenGeoms = new Set<THREE.BufferGeometry>();
  const seenMats = new Set<THREE.Material>();
  const seenTexs = new Set<THREE.Texture>();

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && !seenGeoms.has(mesh.geometry)) {
      seenGeoms.add(mesh.geometry);
      mesh.geometry.dispose();
    }
    const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
    for (const mat of mats) {
      if (seenMats.has(mat)) continue;
      seenMats.add(mat);
      const record = mat as unknown as Record<string, unknown>;
      for (const key of Object.keys(record)) {
        const val = record[key];
        if (val && typeof val === 'object' && 'isTexture' in val && (val as THREE.Texture).isTexture) {
          const tex = val as THREE.Texture;
          if (!seenTexs.has(tex)) {
            seenTexs.add(tex);
            tex.dispose();
          }
        }
      }
      mat.dispose();
    }
  });
}
