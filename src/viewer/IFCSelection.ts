import * as THREE from 'three';
import { viewerEvents } from './ViewerEvents';

/**
 * IFCSelection - Handles raycasting-based selection of IFC elements
 */
export class IFCSelection {
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private raycaster: THREE.Raycaster;
  private mouse: THREE.Vector2;
  private domElement: HTMLElement;
  
  // Selection state
  private selectedMesh: THREE.Mesh | null = null;
  private selectedExpressID: number | null = null;
  private originalMaterial: THREE.Material | THREE.Material[] | null = null;
  
  // Highlight materials
  private highlightMaterial: THREE.MeshBasicMaterial;
  private hoverMaterial: THREE.MeshBasicMaterial;
  
  // Hover state
  private hoveredMesh: THREE.Mesh | null = null;
  private hoveredOriginalMaterial: THREE.Material | THREE.Material[] | null = null;

  constructor(
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    domElement: HTMLElement
  ) {
    this.scene = scene;
    this.camera = camera;
    this.domElement = domElement;
    
    this.raycaster = new THREE.Raycaster();
    this.mouse = new THREE.Vector2();
    
    // Create highlight material (selected)
    this.highlightMaterial = new THREE.MeshBasicMaterial({
      color: 0x00ff00,
      transparent: true,
      opacity: 0.8,
      side: THREE.DoubleSide,
    });
    
    // Create hover material
    this.hoverMaterial = new THREE.MeshBasicMaterial({
      color: 0x0088ff,
      transparent: true,
      opacity: 0.5,
      side: THREE.DoubleSide,
    });
    
    // Bind event handlers
    this.domElement.addEventListener('click', this.handleClick);
    this.domElement.addEventListener('mousemove', this.handleMouseMove);
  }

  private updateMouse(event: MouseEvent): void {
    const rect = this.domElement.getBoundingClientRect();
    this.mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private handleClick = (event: MouseEvent): void => {
    this.updateMouse(event);
    const intersection = this.performRaycast();
    
    if (intersection) {
      this.select(intersection.object as THREE.Mesh, intersection.point);
    } else {
      this.clearSelection();
    }
  };

  private handleMouseMove = (event: MouseEvent): void => {
    this.updateMouse(event);
    const intersection = this.performRaycast();
    
    if (intersection) {
      const mesh = intersection.object as THREE.Mesh;
      this.hover(mesh, intersection.point);
    } else {
      this.clearHover();
    }
  };

  private performRaycast(): THREE.Intersection | null {
    this.raycaster.setFromCamera(this.mouse, this.camera);
    
    const meshes: THREE.Mesh[] = [];
    this.scene.traverse((child) => {
      if (child instanceof THREE.Mesh && child.visible) {
        meshes.push(child);
      }
    });
    
    const intersections = this.raycaster.intersectObjects(meshes, false);
    
    // Filter out non-IFC objects (like grid, axes helpers)
    for (const intersection of intersections) {
      const mesh = intersection.object as THREE.Mesh;
      // Check if mesh has geometry with expressID or is part of IFC model
      if (mesh.geometry && this.getExpressID(mesh, intersection.faceIndex || 0) !== null) {
        return intersection;
      }
    }
    
    return intersections.length > 0 ? intersections[0] : null;
  }

  private getExpressID(mesh: THREE.Mesh, faceIndex: number): number | null {
    const geometry = mesh.geometry;
    
    if (!geometry) return null;
    
    // Check for expressID attribute (IFC.js specific)
    const expressIDAttr = geometry.getAttribute('expressID');
    if (expressIDAttr) {
      const index = geometry.index;
      if (index) {
        const vertexIndex = index.getX(faceIndex * 3);
        return expressIDAttr.getX(vertexIndex);
      }
      return expressIDAttr.getX(faceIndex * 3);
    }
    
    // Fallback: use mesh uuid hash as mock ID
    return Math.abs(this.hashCode(mesh.uuid)) % 100000;
  }

  private hashCode(str: string): number {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash;
    }
    return hash;
  }

  /**
   * Select an element
   */
  public select(mesh: THREE.Mesh, point: THREE.Vector3): void {
    // Clear previous selection
    this.clearSelection();
    
    // Store original material
    this.selectedMesh = mesh;
    this.originalMaterial = mesh.material;
    
    // Get expressID
    const expressID = this.getExpressID(mesh, 0) || 0;
    this.selectedExpressID = expressID;
    
    // Apply highlight material
    mesh.material = this.highlightMaterial;
    
    // Emit selection event
    viewerEvents.emit('select', { expressID, point });
  }

  /**
   * Clear current selection
   */
  public clearSelection(): void {
    if (this.selectedMesh && this.originalMaterial) {
      this.selectedMesh.material = this.originalMaterial;
    }
    
    this.selectedMesh = null;
    this.selectedExpressID = null;
    this.originalMaterial = null;
  }

  /**
   * Hover over an element
   */
  public hover(mesh: THREE.Mesh, point: THREE.Vector3): void {
    // Don't hover over selected element
    if (mesh === this.selectedMesh) {
      this.clearHover();
      return;
    }
    
    // If already hovering this mesh, skip
    if (mesh === this.hoveredMesh) return;
    
    // Clear previous hover
    this.clearHover();
    
    // Store original material
    this.hoveredMesh = mesh;
    this.hoveredOriginalMaterial = mesh.material;
    
    // Apply hover material
    mesh.material = this.hoverMaterial;
    
    // Get expressID and emit event
    const expressID = this.getExpressID(mesh, 0);
    viewerEvents.emit('hover', { expressID, point });
    
    // Change cursor
    this.domElement.style.cursor = 'pointer';
  }

  /**
   * Clear hover state
   */
  public clearHover(): void {
    if (this.hoveredMesh && this.hoveredOriginalMaterial) {
      // Don't restore material if this is the selected mesh
      if (this.hoveredMesh !== this.selectedMesh) {
        this.hoveredMesh.material = this.hoveredOriginalMaterial;
      }
    }
    
    this.hoveredMesh = null;
    this.hoveredOriginalMaterial = null;
    
    // Reset cursor
    this.domElement.style.cursor = 'default';
    
    // Emit hover clear event
    viewerEvents.emit('hover', { expressID: null });
  }

  /**
   * Get currently selected expressID
   */
  public getSelectedExpressID(): number | null {
    return this.selectedExpressID;
  }

  /**
   * Get currently selected mesh
   */
  public getSelectedMesh(): THREE.Mesh | null {
    return this.selectedMesh;
  }

  /**
   * Dispose of selection system
   */
  public dispose(): void {
    this.domElement.removeEventListener('click', this.handleClick);
    this.domElement.removeEventListener('mousemove', this.handleMouseMove);
    
    this.clearSelection();
    this.clearHover();
    
    this.highlightMaterial.dispose();
    this.hoverMaterial.dispose();
  }
}
