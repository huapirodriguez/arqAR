import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import type { FloorplanSpec } from '../utils/floorplanSpec';
import { computeGroundingOffset } from '../utils/experiencesHelper';
import { addBathroomFixtures, type HouseLayerRefs, type RoomWaypoint } from './buildHouseModel';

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

export function buildFloorplanModel(spec: FloorplanSpec, isSoftwareGl: boolean): HouseLayerRefs {
  const root = new THREE.Group();
  root.name = 'house_floorplan';

  const structure = new THREE.Group();
  structure.name = 'ESTRUCTURA';
  const roof = new THREE.Group();
  roof.name = 'TECHO';
  const furniture = new THREE.Group();
  furniture.name = 'MUEBLE';
  const variantA = new THREE.Group();
  variantA.name = 'OPCION_A';
  const variantB = new THREE.Group();
  variantB.name = 'OPCION_B';

  const wallHex =
    spec.facade === 'hormigon' ? 0xb5b2aa : spec.facade === 'madera' ? 0x8f5b34 : 0xe6e1d8;
  const upperHex =
    spec.facade === 'hormigon' ? 0x9fa1a0 : spec.facade === 'madera' ? 0xd8d1c5 : 0xcfc9bf;

  const wallMat = new THREE.MeshStandardMaterial({ color: wallHex, roughness: 0.9, metalness: 0.03 });
  const upperMat = new THREE.MeshStandardMaterial({ color: upperHex, roughness: 0.88, metalness: 0.04 });
  const slabMat = new THREE.MeshStandardMaterial({ color: 0xb7b3aa, roughness: 0.92, metalness: 0.02 });
  const roofMat = new THREE.MeshStandardMaterial({
    color: spec.roofType === 'chapa' ? 0x262d38 : 0xa5a198,
    roughness: spec.roofType === 'chapa' ? 0.42 : 0.9,
    metalness: spec.roofType === 'chapa' ? 0.65 : 0.04,
  });
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x1a2029, roughness: 0.34, metalness: 0.8 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x8c562c, roughness: 0.74, metalness: 0.03 });
  const floorMat = new THREE.MeshStandardMaterial({ color: 0xcab89f, roughness: 0.75, metalness: 0.02 });
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x167394,
    roughness: 0.1,
    metalness: 0.25,
    transparent: true,
    opacity: 0.9,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x1d3142,
    roughness: 0.06,
    metalness: 0.12,
    transparent: true,
    opacity: isSoftwareGl ? 0.3 : 0.26,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const sofaMat = new THREE.MeshStandardMaterial({ color: 0xc7c0b4, roughness: 0.94 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0x355365, roughness: 0.9 });
  const warmGlow = new THREE.MeshStandardMaterial({
    color: 0xffe4b8,
    emissive: 0xffb85c,
    emissiveIntensity: 0.72,
    roughness: 0.4,
  });

  const h = Math.max(2.4, Math.min(3.8, spec.wallHeight || 2.8));
  const t = 0.2; // wall thickness
  const waypoints: RoomWaypoint[] = [];

  for (const r of spec.rooms) {
    const cx = r.x + r.w / 2;
    const cz = r.y + r.d / 2;

    if (r.type === 'pileta') {
      // Deck surround + recessed water surface
      addBox(structure, r.w + 0.8, 0.18, r.d + 0.8, cx, 0.09, cz, woodMat, false, true);
      addBox(structure, r.w, 0.06, r.d, cx, 0.2, cz, waterMat, false, true);
      addBox(furniture, 0.6, 0.2, 1.5, cx + r.w / 2 - 0.5, 0.28, cz + r.d / 2 + 0.1, sofaMat);
      continue;
    }

    if (r.type === 'galeria') {
      // Open covered pavilion / gallery
      addBox(structure, r.w, 0.18, r.d, cx, 0.09, cz, woodMat, false, true);
      for (const px of [r.x + 0.14, r.x + r.w - 0.14]) {
        for (const pz of [r.y + 0.14, r.y + r.d - 0.14]) {
          addBox(structure, 0.16, h, 0.16, px, 0.18 + h / 2, pz, darkMetal);
        }
      }
      if (spec.roofType !== 'abierto') {
        addBox(roof, r.w + 0.4, 0.22, r.d + 0.4, cx, 0.18 + h + 0.1, cz, roofMat);
      }
      // Outdoor table in gallery
      addBox(furniture, Math.min(2.2, r.w * 0.55), 0.1, Math.min(1.0, r.d * 0.45), cx, 0.9, cz, woodMat);
      addBox(furniture, 0.12, 0.72, 0.7, cx - 0.6, 0.54, cz, darkMetal);
      addBox(furniture, 0.12, 0.72, 0.7, cx + 0.6, 0.54, cz, darkMetal);
      // Variant A/B pergola slats
      for (let sx = r.x + 0.4; sx < r.x + r.w - 0.3; sx += 0.55) {
        addBox(variantA, 0.08, 0.14, r.d, sx, 0.18 + h - 0.05, cz, woodMat);
      }
      for (let sz = r.y + 0.35; sz < r.y + r.d - 0.25; sz += 0.5) {
        addBox(variantB, r.w, 0.12, 0.08, cx, 0.18 + h - 0.05, sz, darkMetal);
      }
      continue;
    }

    // Enclosed room (living, dormitorio, cocina, bano)
    addBox(structure, r.w + 0.15, 0.24, r.d + 0.15, cx, 0.12, cz, slabMat, true, true);
    addBox(structure, r.w - 0.08, 0.06, r.d - 0.08, cx, 0.27, cz, floorMat, false, true);

    // Back wall solid, side walls solid, front wall panoramic glazing with dark frame
    addBox(structure, r.w, h, t, cx, 0.24 + h / 2, r.y + t / 2, wallMat);
    addBox(structure, t, h, r.d, r.x + t / 2, 0.24 + h / 2, cz, wallMat);
    addBox(structure, t, h, r.d, r.x + r.w - t / 2, 0.24 + h / 2, cz, wallMat);

    // Front opening with glass + top/bottom mullions
    addBox(structure, r.w - t * 2, h - 0.2, 0.06, cx, 0.24 + h / 2, r.y + r.d - 0.08, glassMat, false, false);
    addBox(structure, r.w, 0.12, 0.18, cx, 0.24 + h - 0.06, r.y + r.d - 0.08, darkMetal);
    addBox(structure, r.w, 0.08, 0.18, cx, 0.28, r.y + r.d - 0.08, darkMetal);
    addBox(structure, 0.12, h, 0.16, r.x + r.w / 2, 0.24 + h / 2, r.y + r.d - 0.08, darkMetal);

    // Room-specific furniture + eye-level walk waypoint
    if (r.type === 'living') {
      addBox(furniture, Math.min(2.2, r.w * 0.5), 0.38, 0.85, cx - 0.3, 0.48, cz - 0.4, sofaMat);
      addBox(furniture, Math.min(1.2, r.w * 0.28), 0.1, 0.65, cx - 0.3, 0.56, cz + 0.55, woodMat);
      addBox(furniture, 0.45, 0.22, 0.14, cx - 0.7, 0.74, cz - 0.55, accentMat);
      waypoints.push({
        id: r.id,
        label: 'Living',
        pos: [cx, 1.92, r.y + r.d - 0.65],
        lookAt: [cx - 0.2, 1.1, cz - 0.4],
      });
    } else if (r.type === 'dormitorio') {
      addBox(furniture, Math.min(1.8, r.w * 0.55), 0.26, Math.min(1.9, r.d * 0.65), cx, 0.42, cz - 0.1, woodMat);
      addBox(furniture, Math.min(1.68, r.w * 0.5), 0.22, Math.min(1.75, r.d * 0.6), cx, 0.62, cz - 0.08, sofaMat);
      addBox(furniture, Math.min(1.68, r.w * 0.5), 0.12, 0.55, cx, 0.75, cz + 0.4, accentMat);
      waypoints.push({
        id: r.id,
        label: 'Dorm.',
        pos: [cx, 1.92, r.y + r.d - 0.55],
        lookAt: [cx, 1.0, cz - 0.2],
      });
    } else if (r.type === 'cocina') {
      addBox(furniture, r.w - 0.6, 0.9, 0.7, cx, 0.72, r.y + 0.62, slabMat);
      addBox(furniture, Math.min(1.6, r.w * 0.55), 0.92, 0.65, cx, 0.72, cz + 0.4, darkMetal);
      waypoints.push({
        id: r.id,
        label: 'Cocina',
        pos: [cx, 1.92, r.y + r.d - 0.5],
        lookAt: [cx, 1.15, r.y + 0.6],
      });
    } else if (r.type === 'bano') {
      addBathroomFixtures(furniture, cx, 0.3, cz, {
        wood: woodMat,
        darkMetal,
        stucco: sofaMat,
        glass: glassMat,
        concrete: slabMat,
        warmGlow,
      });
      waypoints.push({
        id: r.id,
        label: 'Baño',
        pos: [cx, 1.92, r.y + r.d - 0.35],
        lookAt: [cx, 1.25, r.y + 0.3],
      });
    }

    // Second floor automatic volume over covered rooms
    if (spec.floors === 2) {
      const yBase = 0.24 + h;
      const uh = h * 0.92;
      addBox(structure, r.w + 0.35, 0.26, r.d + 0.35, cx, yBase + 0.13, cz, slabMat);
      addBox(structure, r.w, uh, t, cx, yBase + 0.26 + uh / 2, r.y + t / 2, upperMat);
      addBox(structure, t, uh, r.d, r.x + t / 2, yBase + 0.26 + uh / 2, cz, upperMat);
      addBox(structure, t, uh, r.d, r.x + r.w - t / 2, yBase + 0.26 + uh / 2, cz, upperMat);
      addBox(structure, r.w - t * 2, uh - 0.2, 0.06, cx, yBase + 0.26 + uh / 2, r.y + r.d - 0.08, glassMat, false, false);
      addBox(structure, r.w, 0.12, 0.18, cx, yBase + 0.26 + uh - 0.06, r.y + r.d - 0.08, darkMetal);

      if (spec.roofType !== 'abierto') {
        const cap = addBox(roof, r.w + 0.55, 0.28, r.d + 0.55, cx, yBase + 0.26 + uh + 0.14, cz, roofMat);
        if (spec.roofType === 'chapa') {
          cap.rotation.x = -0.1;
          cap.position.y += 0.1;
        }
      }
    } else if (spec.roofType !== 'abierto') {
      const cap = addBox(roof, r.w + 0.55, 0.28, r.d + 0.55, cx, 0.24 + h + 0.14, cz, roofMat);
      if (spec.roofType === 'chapa') {
        cap.rotation.x = -0.1;
        cap.position.y += 0.1;
      }
    }
  }

  root.add(structure, roof, furniture, variantA, variantB);

  // Center X/Z and snap bounds.min.y onto Y = 0
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const off = computeGroundingOffset({
    minX: box.min.x,
    maxX: box.max.x,
    minY: box.min.y,
    minZ: box.min.z,
    maxZ: box.max.z,
  });
  for (const child of root.children) {
    child.position.x += off.x;
    child.position.y += off.y;
    child.position.z += off.z;
  }

  const shiftedWaypoints = waypoints.map((wp) => ({
    ...wp,
    pos: [wp.pos[0] + off.x, wp.pos[1] + off.y, wp.pos[2] + off.z] as [number, number, number],
    lookAt: [wp.lookAt[0] + off.x, wp.lookAt[1] + off.y, wp.lookAt[2] + off.z] as [number, number, number],
  }));

  for (const o of variantB.children) o.visible = false;
  return {
    root,
    roof: [roof],
    furniture: [furniture],
    structure: [structure],
    variantA: [variantA],
    variantB: [variantB],
    waypoints: shiftedWaypoints,
  };
}

export async function exportModelToGlbFile(root: THREE.Object3D, fileName: string): Promise<void> {
  const exporter = new GLTFExporter();
  return new Promise((resolve, reject) => {
    exporter.parse(
      root,
      (result) => {
        if (result instanceof ArrayBuffer) {
          const blob = new Blob([result], { type: 'model/gltf-binary' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = fileName.endsWith('.glb') ? fileName : `${fileName}.glb`;
          a.click();
          URL.revokeObjectURL(url);
          resolve();
        } else {
          reject(new Error('Expected binary GLB output'));
        }
      },
      (err) => reject(err),
      { binary: true }
    );
  });
}
