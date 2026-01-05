import * as THREE from 'three';
import { createScene, createCamera, createRenderer, createLighting } from '../utils/three';
import { INITIAL_CAMERA_POSITION, INITIAL_CAMERA_TARGET } from '../tour/tourConfig';

/**
 * Clipping Plane Configuration
 */
export interface ClippingPlaneConfig {
  enabled: boolean;
  plane: THREE.Plane;
  helper?: THREE.PlaneHelper;
}

/**
 * ViewerScene - Manages the Three.js scene for BIM visualization
 */
export class ViewerScene {
  public scene: THREE.Scene;
  public camera: THREE.PerspectiveCamera;
  public renderer: THREE.WebGLRenderer;
  private container: HTMLElement;
  private animationId: number | null = null;
  private renderCallbacks: Set<() => void> = new Set();
  
  // Clipping planes
  private clippingPlanes: THREE.Plane[] = [];
  private clippingPlanesConfig: Map<string, ClippingPlaneConfig> = new Map();
  private planeHelpers: Map<string, THREE.PlaneHelper> = new Map();

  constructor(container: HTMLElement) {
    this.container = container;
    
    // Initialize scene
    this.scene = createScene();
    
    // Initialize camera with initial position from config
    const aspect = container.clientWidth / container.clientHeight;
    this.camera = createCamera(aspect, INITIAL_CAMERA_POSITION, INITIAL_CAMERA_TARGET);
    
    // Initialize renderer with clipping support
    this.renderer = createRenderer(container);
    this.renderer.localClippingEnabled = true;
    
    // Add lighting
    createLighting(this.scene);
    
    // Add grid helper for reference
    const gridHelper = new THREE.GridHelper(100, 100, 0xcccccc, 0xeeeeee);
    this.scene.add(gridHelper);
    
    // Add axes helper
    const axesHelper = new THREE.AxesHelper(10);
    this.scene.add(axesHelper);
    
    // Initialize default clipping planes (disabled by default)
    this.initializeClippingPlanes();
    
    // Handle resize
    window.addEventListener('resize', this.handleResize);
    
    // Start render loop
    this.startRenderLoop();
  }

  /**
   * Initialize default clipping planes
   */
  private initializeClippingPlanes(): void {
    // Horizontal plane (Y-axis) - for floor cuts
    const horizontalPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 10);
    this.clippingPlanesConfig.set('horizontal', {
      enabled: false,
      plane: horizontalPlane,
    });
    
    // Vertical plane (X-axis) - for section cuts
    const verticalPlaneX = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 15);
    this.clippingPlanesConfig.set('vertical-x', {
      enabled: false,
      plane: verticalPlaneX,
    });
    
    // Vertical plane (Z-axis) - for section cuts
    const verticalPlaneZ = new THREE.Plane(new THREE.Vector3(0, 0, -1), 10);
    this.clippingPlanesConfig.set('vertical-z', {
      enabled: false,
      plane: verticalPlaneZ,
    });
  }

  /**
   * Enable or disable a clipping plane
   */
  public setClippingPlaneEnabled(planeId: string, enabled: boolean, showHelper: boolean = false): void {
    const config = this.clippingPlanesConfig.get(planeId);
    if (!config) {
      console.warn(`Clipping plane "${planeId}" not found`);
      return;
    }
    
    config.enabled = enabled;
    this.updateClippingPlanes();
    
    // Handle helper visibility
    if (showHelper && enabled) {
      this.showPlaneHelper(planeId, config.plane);
    } else {
      this.hidePlaneHelper(planeId);
    }
  }

  /**
   * Set clipping plane position
   */
  public setClippingPlanePosition(planeId: string, constant: number): void {
    const config = this.clippingPlanesConfig.get(planeId);
    if (!config) {
      console.warn(`Clipping plane "${planeId}" not found`);
      return;
    }
    
    config.plane.constant = constant;
    
    // Update helper if visible
    const helper = this.planeHelpers.get(planeId);
    if (helper) {
      helper.updateMatrixWorld();
    }
  }

  /**
   * Set clipping plane normal direction
   */
  public setClippingPlaneNormal(planeId: string, normal: THREE.Vector3): void {
    const config = this.clippingPlanesConfig.get(planeId);
    if (!config) return;
    
    config.plane.normal.copy(normal).normalize();
  }

  /**
   * Update active clipping planes on renderer
   */
  private updateClippingPlanes(): void {
    this.clippingPlanes = [];
    
    this.clippingPlanesConfig.forEach((config) => {
      if (config.enabled) {
        this.clippingPlanes.push(config.plane);
      }
    });
    
    // Apply to all materials in scene
    this.scene.traverse((object) => {
      if (object instanceof THREE.Mesh && object.material) {
        const materials = Array.isArray(object.material) 
          ? object.material 
          : [object.material];
        
        materials.forEach((material) => {
          material.clippingPlanes = this.clippingPlanes.length > 0 
            ? this.clippingPlanes 
            : null;
          material.needsUpdate = true;
        });
      }
    });
  }

  /**
   * Show plane helper for visualization
   */
  private showPlaneHelper(planeId: string, plane: THREE.Plane): void {
    // Remove existing helper
    this.hidePlaneHelper(planeId);
    
    // Create new helper
    const helper = new THREE.PlaneHelper(plane, 50, 0xff0000);
    this.scene.add(helper);
    this.planeHelpers.set(planeId, helper);
  }

  /**
   * Hide plane helper
   */
  private hidePlaneHelper(planeId: string): void {
    const helper = this.planeHelpers.get(planeId);
    if (helper) {
      this.scene.remove(helper);
      helper.dispose();
      this.planeHelpers.delete(planeId);
    }
  }

  /**
   * Toggle clipping plane
   */
  public toggleClippingPlane(planeId: string, showHelper: boolean = false): boolean {
    const config = this.clippingPlanesConfig.get(planeId);
    if (!config) return false;
    
    const newState = !config.enabled;
    this.setClippingPlaneEnabled(planeId, newState, showHelper);
    return newState;
  }

  /**
   * Disable all clipping planes
   */
  public disableAllClippingPlanes(): void {
    this.clippingPlanesConfig.forEach((config, id) => {
      config.enabled = false;
      this.hidePlaneHelper(id);
    });
    this.updateClippingPlanes();
  }

  /**
   * Get clipping plane state
   */
  public getClippingPlaneState(planeId: string): ClippingPlaneConfig | undefined {
    return this.clippingPlanesConfig.get(planeId);
  }

  /**
   * Add custom clipping plane
   */
  public addClippingPlane(id: string, normal: THREE.Vector3, constant: number): void {
    const plane = new THREE.Plane(normal.normalize(), constant);
    this.clippingPlanesConfig.set(id, {
      enabled: false,
      plane,
    });
  }

  private handleResize = (): void => {
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;

    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  };

  private startRenderLoop(): void {
    const animate = (): void => {
      this.animationId = requestAnimationFrame(animate);
      
      // Execute render callbacks (for controls, animations, etc.)
      this.renderCallbacks.forEach((callback) => callback());
      
      this.renderer.render(this.scene, this.camera);
    };
    animate();
  }

  /**
   * Add a callback to be executed each frame
   */
  public addRenderCallback(callback: () => void): void {
    this.renderCallbacks.add(callback);
  }

  /**
   * Remove a render callback
   */
  public removeRenderCallback(callback: () => void): void {
    this.renderCallbacks.delete(callback);
  }

  /**
   * Add an object to the scene
   */
  public add(object: THREE.Object3D): void {
    this.scene.add(object);
  }

  /**
   * Remove an object from the scene
   */
  public remove(object: THREE.Object3D): void {
    this.scene.remove(object);
  }

  /**
   * Get the DOM element
   */
  public getDomElement(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  /**
   * Force resize update
   */
  public resize(): void {
    this.handleResize();
  }

  /**
   * Dispose of all resources
   */
  public dispose(): void {
    window.removeEventListener('resize', this.handleResize);
    
    if (this.animationId !== null) {
      cancelAnimationFrame(this.animationId);
    }
    
    this.renderCallbacks.clear();
    this.renderer.dispose();
    
    if (this.container.contains(this.renderer.domElement)) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
