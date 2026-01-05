import * as THREE from 'three';

/**
 * Creates a basic Three.js scene with lighting suitable for BIM models
 */
export function createScene(): THREE.Scene {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xf0f0f0);
  return scene;
}

/**
 * Creates lighting setup for architectural visualization
 */
export function createLighting(scene: THREE.Scene): void {
  // Ambient light for base illumination
  const ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
  scene.add(ambientLight);

  // Directional light for shadows and depth
  const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
  directionalLight.position.set(50, 100, 50);
  directionalLight.castShadow = true;
  directionalLight.shadow.mapSize.width = 2048;
  directionalLight.shadow.mapSize.height = 2048;
  scene.add(directionalLight);

  // Hemisphere light for natural look
  const hemisphereLight = new THREE.HemisphereLight(0xffffff, 0x444444, 0.4);
  hemisphereLight.position.set(0, 200, 0);
  scene.add(hemisphereLight);
}

/**
 * Creates a perspective camera suitable for BIM viewing
 * Initial position can be customized in tourConfig.ts
 */
export function createCamera(
  aspect: number,
  position?: THREE.Vector3,
  target?: THREE.Vector3
): THREE.PerspectiveCamera {
  const camera = new THREE.PerspectiveCamera(45, aspect, 0.1, 1000);
  
  // Use provided position or default
  if (position) {
    camera.position.copy(position);
  } else {
    camera.position.set(40, 25, 40);
  }
  
  // Look at target or origin
  camera.lookAt(target || new THREE.Vector3(0, 5, 0));
  
  return camera;
}

/**
 * Creates a WebGL renderer with proper settings
 */
export function createRenderer(container: HTMLElement): THREE.WebGLRenderer {
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
    logarithmicDepthBuffer: true,
  });
  renderer.setPixelRatio(window.devicePixelRatio);
  renderer.setSize(container.clientWidth, container.clientHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);
  return renderer;
}

/**
 * Disposes of Three.js resources
 */
export function disposeObject(object: THREE.Object3D): void {
  object.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      if (child.geometry) {
        child.geometry.dispose();
      }
      if (child.material) {
        if (Array.isArray(child.material)) {
          child.material.forEach((mat) => mat.dispose());
        } else {
          child.material.dispose();
        }
      }
    }
  });
}

/**
 * Fits camera to view an object
 */
export function fitCameraToObject(
  camera: THREE.PerspectiveCamera,
  object: THREE.Object3D,
  offset: number = 1.5
): void {
  const boundingBox = new THREE.Box3().setFromObject(object);
  const center = boundingBox.getCenter(new THREE.Vector3());
  const size = boundingBox.getSize(new THREE.Vector3());

  const maxDim = Math.max(size.x, size.y, size.z);
  const fov = camera.fov * (Math.PI / 180);
  const distance = Math.abs(maxDim / Math.sin(fov / 2)) * offset;

  camera.position.set(
    center.x + distance,
    center.y + distance / 2,
    center.z + distance
  );
  camera.lookAt(center);
}
