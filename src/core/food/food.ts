import * as THREE from 'three';

export interface Food {
  id: number;
  mesh: THREE.Mesh;
  position: { x: number; y: number };
  energy: number;
  isConsumed: boolean;
}

// Shared resources for food meshes
const sharedGeometry = new THREE.SphereGeometry(0.3, 8, 6);
const sharedMaterial = new THREE.MeshStandardMaterial({
  color: 0x00ff00,
  emissive: 0x002200,
  emissiveIntensity: 0.2,
  roughness: 0.7,
});

let nextId = 0;

export function createFood(
  scene: THREE.Scene, 
  position: { x: number; y: number },
  energy: number
): Food {
  // Create mesh using shared resources
  const mesh = new THREE.Mesh(sharedGeometry, sharedMaterial);
  mesh.position.set(position.x, position.y, 0);
  mesh.frustumCulled = true; // Enable frustum culling
  scene.add(mesh);
  
  return {
    id: nextId++,
    mesh,
    position,
    energy,
    isConsumed: false,
  };
}

export function removeFood(food: Food, scene: THREE.Scene): void {
  if (!food.isConsumed) {
    food.isConsumed = true;
    scene.remove(food.mesh);
  }
}

export function consumeFood(food: Food, scene: THREE.Scene): void {
  removeFood(food, scene);
}

// Clean up shared resources when done
export function disposeSharedResources(): void {
  sharedGeometry.dispose();
  sharedMaterial.dispose();
}