import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

/**
 * Keyboard shortcut configuration
 */
export interface KeyboardShortcut {
  key: string;
  ctrl?: boolean;
  shift?: boolean;
  alt?: boolean;
  action: string;
  description: string;
}

/**
 * Camera movement speeds
 */
export interface MovementConfig {
  panSpeed: number;
  zoomSpeed: number;
  rotateSpeed: number;
  flySpeed: number;
}

/**
 * ViewerControls - Implements OrbitControls with keyboard navigation for BIM models
 * Provides pan, zoom, rotate, and keyboard shortcut functionality
 */
export class ViewerControls {
  public controls: OrbitControls;
  private camera: THREE.PerspectiveCamera;
  private domElement: HTMLElement;
  private keyboardEnabled: boolean = true;
  private activeKeys: Set<string> = new Set();
  private animationFrameId: number | null = null;
  
  // Movement configuration
  private movementConfig: MovementConfig = {
    panSpeed: 0.5,
    zoomSpeed: 2.0,
    rotateSpeed: 0.03,
    flySpeed: 0.5,
  };
  
  // Keyboard shortcuts registry
  private shortcuts: Map<string, () => void> = new Map();
  private shortcutDescriptions: KeyboardShortcut[] = [];
  
  // Event callbacks
  private onShortcutCallback?: (action: string) => void;

  constructor(
    camera: THREE.PerspectiveCamera,
    domElement: HTMLElement
  ) {
    this.camera = camera;
    this.domElement = domElement;
    this.controls = new OrbitControls(camera, domElement);
    
    this.initializeControls();
    this.initializeKeyboardNavigation();
    this.registerDefaultShortcuts();
  }

  private initializeControls(): void {
    // Enable damping for smooth movement
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.05;
    
    // Rotation settings
    this.controls.rotateSpeed = 0.5;
    
    // Zoom settings
    this.controls.enableZoom = true;
    this.controls.zoomSpeed = 1.0;
    this.controls.minDistance = 1;
    this.controls.maxDistance = 500;
    
    // Pan settings
    this.controls.enablePan = true;
    this.controls.panSpeed = 1.0;
    this.controls.screenSpacePanning = true;
    
    // Vertical rotation limits (prevent flipping)
    this.controls.minPolarAngle = 0;
    this.controls.maxPolarAngle = Math.PI * 0.9;
    
    // Set initial target
    this.controls.target.set(0, 0, 0);
  }

  /**
   * Update controls (call this each frame)
   */
  public update(): void {
    this.controls.update();
  }

  /**
   * Set the orbit target point
   */
  public setTarget(target: THREE.Vector3): void {
    this.controls.target.copy(target);
    this.controls.update();
  }

  /**
   * Get the current orbit target
   */
  public getTarget(): THREE.Vector3 {
    return this.controls.target.clone();
  }
  
  /**
   * Set the camera orbit position by spherical coordinates
   * @param yaw Horizontal angle (azimuth) in radians
   * @param pitch Vertical angle (polar) in radians
   * @param distance Distance from target
   */
  public setOrbitPosition(yaw: number, pitch: number, distance?: number): void {
    const target = this.controls.target;
    const currentDistance = distance ?? this.camera.position.distanceTo(target);
    
    // Convert spherical to cartesian
    const x = target.x + currentDistance * Math.cos(pitch) * Math.sin(yaw);
    const y = target.y + currentDistance * Math.sin(pitch);
    const z = target.z + currentDistance * Math.cos(pitch) * Math.cos(yaw);
    
    this.camera.position.set(x, y, z);
    this.camera.lookAt(target);
    this.controls.update();
  }

  /**
   * Enable or disable controls
   */
  public setEnabled(enabled: boolean): void {
    this.controls.enabled = enabled;
  }

  /**
   * Focus on a specific object
   */
  public focusOnObject(object: THREE.Object3D, offset: number = 1.5): void {
    const boundingBox = new THREE.Box3().setFromObject(object);
    const center = boundingBox.getCenter(new THREE.Vector3());
    const size = boundingBox.getSize(new THREE.Vector3());
    
    const maxDim = Math.max(size.x, size.y, size.z);
    const fov = this.camera.fov * (Math.PI / 180);
    const distance = Math.abs(maxDim / Math.sin(fov / 2)) * offset;
    
    this.animateTo(
      new THREE.Vector3(
        center.x + distance * 0.7,
        center.y + distance * 0.5,
        center.z + distance * 0.7
      ),
      center
    );
  }

  /**
   * Initialize keyboard event listeners
   */
  private initializeKeyboardNavigation(): void {
    // Use window for global keyboard shortcuts
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    
    // Start continuous movement loop
    this.startMovementLoop();
  }

  /**
   * Handle keydown events
   */
  private handleKeyDown = (event: KeyboardEvent): void => {
    if (!this.keyboardEnabled) return;
    
    // Don't process if typing in input fields
    if (this.isInputFocused()) return;
    
    const shortcutKey = this.getShortcutKey(event);
    
    // Check for registered shortcuts first
    const shortcutAction = this.shortcuts.get(shortcutKey);
    if (shortcutAction) {
      event.preventDefault();
      shortcutAction();
      return;
    }
    
    // Track active keys for continuous movement
    this.activeKeys.add(event.key.toLowerCase());
  };

  /**
   * Handle keyup events
   */
  private handleKeyUp = (event: KeyboardEvent): void => {
    this.activeKeys.delete(event.key.toLowerCase());
  };

  /**
   * Check if user is typing in an input field
   */
  private isInputFocused(): boolean {
    const activeElement = document.activeElement;
    return activeElement instanceof HTMLInputElement ||
           activeElement instanceof HTMLTextAreaElement ||
           activeElement?.getAttribute('contenteditable') === 'true';
  }

  /**
   * Generate shortcut key string from event
   */
  private getShortcutKey(event: KeyboardEvent): string {
    const parts: string[] = [];
    if (event.ctrlKey) parts.push('ctrl');
    if (event.shiftKey) parts.push('shift');
    if (event.altKey) parts.push('alt');
    parts.push(event.key.toLowerCase());
    return parts.join('+');
  }

  /**
   * Start movement loop for smooth keyboard navigation
   */
  private startMovementLoop(): void {
    const animate = (): void => {
      this.animationFrameId = requestAnimationFrame(animate);
      this.processActiveKeys();
    };
    animate();
  }

  /**
   * Process currently held keys for continuous movement
   */
  private processActiveKeys(): void {
    if (this.activeKeys.size === 0 || !this.keyboardEnabled) return;
    
    const { panSpeed, zoomSpeed, rotateSpeed } = this.movementConfig;
    
    // Forward vector for camera-relative movement
    const forward = new THREE.Vector3();
    this.camera.getWorldDirection(forward);
    forward.y = 0;
    forward.normalize();
    
    const right = new THREE.Vector3();
    right.crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();
    
    // WASD movement (pan)
    if (this.activeKeys.has('w')) {
      this.panBy(forward.clone().multiplyScalar(panSpeed));
    }
    if (this.activeKeys.has('s')) {
      this.panBy(forward.clone().multiplyScalar(-panSpeed));
    }
    if (this.activeKeys.has('a')) {
      this.panBy(right.clone().multiplyScalar(-panSpeed));
    }
    if (this.activeKeys.has('d')) {
      this.panBy(right.clone().multiplyScalar(panSpeed));
    }
    
    // Arrow keys for rotation
    if (this.activeKeys.has('arrowleft')) {
      this.rotateAzimuth(rotateSpeed);
    }
    if (this.activeKeys.has('arrowright')) {
      this.rotateAzimuth(-rotateSpeed);
    }
    if (this.activeKeys.has('arrowup')) {
      this.rotatePolar(-rotateSpeed);
    }
    if (this.activeKeys.has('arrowdown')) {
      this.rotatePolar(rotateSpeed);
    }
    
    // Q/E for vertical movement
    if (this.activeKeys.has('q')) {
      this.moveVertical(-panSpeed);
    }
    if (this.activeKeys.has('e')) {
      this.moveVertical(panSpeed);
    }
    
    // +/- or R/F for zoom
    if (this.activeKeys.has('r') || this.activeKeys.has('=') || this.activeKeys.has('+')) {
      this.zoomBy(-zoomSpeed);
    }
    if (this.activeKeys.has('f') || this.activeKeys.has('-')) {
      this.zoomBy(zoomSpeed);
    }
    
    this.controls.update();
  }

  /**
   * Pan the camera by offset
   */
  private panBy(offset: THREE.Vector3): void {
    this.camera.position.add(offset);
    this.controls.target.add(offset);
  }

  /**
   * Move camera vertically
   */
  private moveVertical(amount: number): void {
    const offset = new THREE.Vector3(0, amount, 0);
    this.camera.position.add(offset);
    this.controls.target.add(offset);
  }

  /**
   * Zoom by changing camera distance
   */
  private zoomBy(amount: number): void {
    const direction = new THREE.Vector3()
      .subVectors(this.camera.position, this.controls.target)
      .normalize();
    this.camera.position.add(direction.multiplyScalar(amount));
  }

  /**
   * Rotate around vertical axis (azimuth)
   */
  private rotateAzimuth(angle: number): void {
    const offset = new THREE.Vector3()
      .subVectors(this.camera.position, this.controls.target);
    
    const spherical = new THREE.Spherical().setFromVector3(offset);
    spherical.theta += angle;
    
    offset.setFromSpherical(spherical);
    this.camera.position.copy(this.controls.target).add(offset);
  }

  /**
   * Rotate polar angle (elevation)
   */
  private rotatePolar(angle: number): void {
    const offset = new THREE.Vector3()
      .subVectors(this.camera.position, this.controls.target);
    
    const spherical = new THREE.Spherical().setFromVector3(offset);
    spherical.phi = Math.max(0.1, Math.min(Math.PI - 0.1, spherical.phi + angle));
    
    offset.setFromSpherical(spherical);
    this.camera.position.copy(this.controls.target).add(offset);
  }

  /**
   * Register default keyboard shortcuts
   */
  private registerDefaultShortcuts(): void {
    // View presets
    this.registerShortcut('1', () => this.setViewPreset('front'), 'Front View');
    this.registerShortcut('2', () => this.setViewPreset('back'), 'Back View');
    this.registerShortcut('3', () => this.setViewPreset('left'), 'Left View');
    this.registerShortcut('4', () => this.setViewPreset('right'), 'Right View');
    this.registerShortcut('5', () => this.setViewPreset('top'), 'Top View');
    this.registerShortcut('6', () => this.setViewPreset('bottom'), 'Bottom View');
    this.registerShortcut('7', () => this.setViewPreset('iso'), 'Isometric View');
    
    // Reset and home
    this.registerShortcut('h', () => this.reset(), 'Home');
    this.registerShortcut('escape', () => this.clearSelection(), 'Clear Selection');
    
    // Zoom controls
    this.registerShortcut('z', () => this.zoomToFit(), 'Zoom to Fit');
    
    // Focus mode
    this.registerShortcut('ctrl+f', () => this.toggleFlyMode(), 'Fly Mode');
    
    // Speed controls
    this.registerShortcut('shift+1', () => this.setMovementSpeed(0.25), 'Slow Speed');
    this.registerShortcut('shift+2', () => this.setMovementSpeed(0.5), 'Normal Speed');
    this.registerShortcut('shift+3', () => this.setMovementSpeed(1.0), 'Fast Speed');
    this.registerShortcut('shift+4', () => this.setMovementSpeed(2.0), 'Very Fast Speed');
  }

  /**
   * Register a keyboard shortcut
   */
  public registerShortcut(
    key: string, 
    action: () => void, 
    description: string
  ): void {
    const normalizedKey = key.toLowerCase();
    this.shortcuts.set(normalizedKey, action);
    
    // Parse key for description
    const parts = normalizedKey.split('+');
    const shortcut: KeyboardShortcut = {
      key: parts[parts.length - 1],
      ctrl: parts.includes('ctrl'),
      shift: parts.includes('shift'),
      alt: parts.includes('alt'),
      action: normalizedKey,
      description,
    };
    
    this.shortcutDescriptions.push(shortcut);
  }

  /**
   * Remove a keyboard shortcut
   */
  public removeShortcut(key: string): void {
    const normalizedKey = key.toLowerCase();
    this.shortcuts.delete(normalizedKey);
    this.shortcutDescriptions = this.shortcutDescriptions.filter(
      s => s.action !== normalizedKey
    );
  }

  /**
   * Get all registered shortcuts
   */
  public getShortcuts(): KeyboardShortcut[] {
    return [...this.shortcutDescriptions];
  }

  /**
   * Set movement speed multiplier
   */
  public setMovementSpeed(multiplier: number): void {
    this.movementConfig.panSpeed = 0.5 * multiplier;
    this.movementConfig.zoomSpeed = 2.0 * multiplier;
    this.movementConfig.rotateSpeed = 0.03 * multiplier;
  }

  /**
   * Enable/disable keyboard navigation
   */
  public setKeyboardEnabled(enabled: boolean): void {
    this.keyboardEnabled = enabled;
    if (!enabled) {
      this.activeKeys.clear();
    }
  }

  /**
   * Check if keyboard is enabled
   */
  public isKeyboardEnabled(): boolean {
    return this.keyboardEnabled;
  }

  /**
   * Set callback for shortcut actions
   */
  public onShortcut(callback: (action: string) => void): void {
    this.onShortcutCallback = callback;
  }

  /**
   * Set view preset
   */
  public setViewPreset(
    preset: 'front' | 'back' | 'left' | 'right' | 'top' | 'bottom' | 'iso'
  ): void {
    const distance = this.camera.position.distanceTo(this.controls.target);
    const target = this.controls.target.clone();
    
    const positions: Record<string, THREE.Vector3> = {
      front: new THREE.Vector3(0, 0, distance),
      back: new THREE.Vector3(0, 0, -distance),
      left: new THREE.Vector3(-distance, 0, 0),
      right: new THREE.Vector3(distance, 0, 0),
      top: new THREE.Vector3(0, distance, 0),
      bottom: new THREE.Vector3(0, -distance, 0),
      iso: new THREE.Vector3(distance * 0.577, distance * 0.577, distance * 0.577),
    };
    
    const newPosition = positions[preset]?.add(target);
    if (newPosition) {
      this.animateTo(newPosition, target);
    }
  }

  /**
   * Animate camera to new position
   */
  public animateTo(
    position: THREE.Vector3, 
    target?: THREE.Vector3, 
    duration: number = 500
  ): void {
    const startPos = this.camera.position.clone();
    const startTarget = this.controls.target.clone();
    const endTarget = target || this.controls.target.clone();
    const startTime = Date.now();
    
    const animate = (): void => {
      const elapsed = Date.now() - startTime;
      const progress = Math.min(elapsed / duration, 1);
      
      // Ease out cubic
      const eased = 1 - Math.pow(1 - progress, 3);
      
      this.camera.position.lerpVectors(startPos, position, eased);
      this.controls.target.lerpVectors(startTarget, endTarget, eased);
      this.controls.update();
      
      if (progress < 1) {
        requestAnimationFrame(animate);
      }
    };
    
    animate();
  }

  /**
   * Zoom to fit all objects
   */
  public zoomToFit(): void {
    // Emit event for external handling
    this.onShortcutCallback?.('zoomToFit');
  }

  /**
   * Clear selection
   */
  private clearSelection(): void {
    this.onShortcutCallback?.('clearSelection');
  }

  /**
   * Toggle fly mode
   */
  private toggleFlyMode(): void {
    this.onShortcutCallback?.('toggleFlyMode');
  }

  /**
   * Reset controls to default position
   */
  public reset(): void {
    this.controls.target.set(0, 0, 0);
    this.animateTo(new THREE.Vector3(20, 20, 20), new THREE.Vector3(0, 0, 0));
  }

  /**
   * Save current state
   */
  public saveState(): void {
    this.controls.saveState();
  }

  /**
   * Restore saved state
   */
  public restoreState(): void {
    this.controls.reset();
  }

  /**
   * Get current camera state for saving
   */
  public getCameraState(): { position: THREE.Vector3; target: THREE.Vector3 } {
    return {
      position: this.camera.position.clone(),
      target: this.controls.target.clone(),
    };
  }

  /**
   * Restore camera state
   */
  public restoreCameraState(
    state: { position: THREE.Vector3; target: THREE.Vector3 },
    animate: boolean = true
  ): void {
    if (animate) {
      this.animateTo(state.position, state.target);
    } else {
      this.camera.position.copy(state.position);
      this.controls.target.copy(state.target);
      this.controls.update();
    }
  }

  /**
   * Dispose controls and cleanup event listeners
   */
  public dispose(): void {
    // Remove keyboard listeners
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    
    // Stop animation loop
    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
    }
    
    // Clear shortcuts
    this.shortcuts.clear();
    this.shortcutDescriptions = [];
    this.activeKeys.clear();
    
    // Dispose OrbitControls
    this.controls.dispose();
  }
}
