import * as THREE from 'three';
import type { IFCModelInfo } from '../types/bim';
import { viewerEvents } from './ViewerEvents';
import type { LoadingOptions, LoadingProgress, LoadingError, LoadingResult } from '../types/loading';
import { LoadingState } from '../types/loading';

// Re-export types for convenience
export type { LoadingOptions, LoadingProgress, LoadingError, LoadingResult };
export { LoadingState };

const DEFAULT_OPTIONS: Required<Omit<LoadingOptions, 'onProgress' | 'abortSignal'>> = {
  timeout: 30000,
  retryCount: 3,
  retryDelay: 1000,
  partialRecovery: true,
};

/**
 * IFCModelLoader - Handles loading, disposing, and managing IFC models
 * Features robust error handling, timeout, retry logic, and partial recovery
 */
export class IFCModelLoader {
  private scene: THREE.Scene;
  private loadedModels: Map<number, IFCModelInfo> = new Map();
  private nextModelId: number = 0;
  private isLoading: boolean = false;
  private currentLoadingState: LoadingState = LoadingState.IDLE;
  private loadingErrors: LoadingError[] = [];
  private loadingWarnings: string[] = [];

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  /**
   * Get current loading state
   */
  public getLoadingState(): LoadingState {
    return this.currentLoadingState;
  }

  /**
   * Get loading errors from last operation
   */
  public getLoadingErrors(): LoadingError[] {
    return [...this.loadingErrors];
  }

  /**
   * Load an IFC model with robust error handling
   */
  public async load(
    source: string | File, 
    options: LoadingOptions = {}
  ): Promise<LoadingResult> {
    const opts = { ...DEFAULT_OPTIONS, ...options };
    const startTime = Date.now();
    
    // Reset error tracking
    this.loadingErrors = [];
    this.loadingWarnings = [];
    
    if (this.isLoading) {
      return this.createErrorResult('Already loading a model', startTime);
    }
    
    this.isLoading = true;
    this.currentLoadingState = LoadingState.LOADING;
    
    try {
      // Check for abort signal
      if (opts.abortSignal?.aborted) {
        this.currentLoadingState = LoadingState.CANCELLED;
        return this.createCancelledResult(startTime);
      }
      
      const name = typeof source === 'string' 
        ? source.split('/').pop() || 'model.ifc'
        : source.name;

      // Report progress
      this.reportProgress(opts.onProgress, {
        phase: 'parsing',
        percentage: 10,
        message: 'Starting to parse IFC file...',
      });

      // Load with timeout and retry
      const model = await this.loadWithRetry(source, opts);
      
      if (!model) {
        return this.createErrorResult('Failed to load model after retries', startTime);
      }
      
      // Generate model ID
      const modelId = this.nextModelId++;
      
      // Add to scene
      this.scene.add(model);
      
      // Store model info
      const modelInfo: IFCModelInfo = {
        modelId,
        name,
        path: typeof source === 'string' ? source : source.name,
        mesh: model,
      };
      
      this.loadedModels.set(modelId, modelInfo);
      
      // Determine final state
      const hasErrors = this.loadingErrors.length > 0;
      this.currentLoadingState = hasErrors ? LoadingState.PARTIAL : LoadingState.SUCCESS;
      
      // Report completion
      this.reportProgress(opts.onProgress, {
        phase: 'complete',
        percentage: 100,
        message: hasErrors ? 'Loading completed with some errors' : 'Loading completed successfully',
        errors: this.loadingErrors,
      });
      
      // Emit event
      viewerEvents.emit('modelLoaded', { modelId, name });
      
      // Count elements
      let elementsLoaded = 0;
      model.traverse(() => elementsLoaded++);
      
      return {
        success: true,
        state: this.currentLoadingState,
        modelInfo,
        errors: this.loadingErrors,
        warnings: this.loadingWarnings,
        loadTime: Date.now() - startTime,
        elementsLoaded,
        elementsFailed: this.loadingErrors.filter(e => !e.recoverable).length,
      };
      
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      this.currentLoadingState = LoadingState.ERROR;
      
      this.reportProgress(opts.onProgress, {
        phase: 'error',
        percentage: 0,
        message: `Error loading: ${errorMessage}`,
        errors: [{ message: errorMessage, recoverable: false }],
      });
      
      viewerEvents.emit('error', { 
        message: `Failed to load IFC: ${errorMessage}`, 
        error: error as Error 
      });
      
      return this.createErrorResult(errorMessage, startTime);
    } finally {
      this.isLoading = false;
    }
  }

  /**
   * Load with retry logic
   */
  private async loadWithRetry(
    source: string | File,
    opts: Required<Omit<LoadingOptions, 'onProgress' | 'abortSignal'>> & LoadingOptions
  ): Promise<THREE.Group | null> {
    let lastError: Error | null = null;
    
    for (let attempt = 0; attempt <= opts.retryCount; attempt++) {
      try {
        // Check abort signal before each attempt
        if (opts.abortSignal?.aborted) {
          return null;
        }
        
        // Report retry attempt
        if (attempt > 0) {
          this.loadingWarnings.push(`Retry attempt ${attempt} of ${opts.retryCount}`);
          opts.onProgress?.({
            phase: 'parsing',
            percentage: 20,
            message: `Retry attempt ${attempt} of ${opts.retryCount}...`,
          });
        }
        
        // Attempt to load with timeout
        const model = await this.loadWithTimeout(source, opts.timeout, opts);
        return model;
        
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));
        
        // Don't retry on abort
        if (opts.abortSignal?.aborted) {
          return null;
        }
        
        // Wait before retry
        if (attempt < opts.retryCount) {
          await this.delay(opts.retryDelay * (attempt + 1)); // Exponential backoff
        }
      }
    }
    
    if (lastError) {
      this.loadingErrors.push({
        message: `Loading failed after ${opts.retryCount} attempts: ${lastError.message}`,
        recoverable: false,
      });
    }
    
    return null;
  }

  /**
   * Load with timeout wrapper
   */
  private async loadWithTimeout(
    source: string | File,
    timeout: number,
    opts: LoadingOptions
  ): Promise<THREE.Group> {
    return new Promise<THREE.Group>((resolve, reject) => {
      const timeoutId = setTimeout(() => {
        reject(new Error(`Loading took longer than ${timeout / 1000} seconds`));
      }, timeout);
      
      // Handle abort signal
      const abortHandler = () => {
        clearTimeout(timeoutId);
        reject(new Error('Loading cancelled'));
      };
      opts.abortSignal?.addEventListener('abort', abortHandler);
      
      this.performLoad(source, opts)
        .then((model) => {
          clearTimeout(timeoutId);
          opts.abortSignal?.removeEventListener('abort', abortHandler);
          resolve(model);
        })
        .catch((error) => {
          clearTimeout(timeoutId);
          opts.abortSignal?.removeEventListener('abort', abortHandler);
          reject(error);
        });
    });
  }

  /**
   * Actual loading implementation with partial recovery
   */
  private async performLoad(
    source: string | File,
    opts: LoadingOptions
  ): Promise<THREE.Group> {
    // Report geometry phase
    this.reportProgress(opts.onProgress, {
      phase: 'geometry',
      percentage: 40,
      message: 'Building geometry...',
    });
    
    // Simulate loading delay
    await this.delay(800);
    
    // Report materials phase
    this.reportProgress(opts.onProgress, {
      phase: 'materials',
      percentage: 70,
      message: 'Applying materials...',
    });
    
    // Create mock building with partial recovery
    const model = this.createMockBuildingWithRecovery(opts);
    
    await this.delay(500);
    
    return model;
  }

  /**
   * Create mock building with partial failure recovery
   */
  private createMockBuildingWithRecovery(opts: LoadingOptions): THREE.Group {
    const building = new THREE.Group();
    building.name = 'MockIFCBuilding';
    
    const buildingComponents = [
      { name: 'floors', create: () => this.createFloors() },
      { name: 'walls', create: () => this.createWalls() },
      { name: 'windows', create: () => this.createWindows() },
      { name: 'doors', create: () => this.createDoors() },
      { name: 'columns', create: () => this.createColumns() },
      { name: 'roof', create: () => this.createRoof() },
    ];
    
    let loadedCount = 0;
    const totalCount = buildingComponents.length;
    
    for (const component of buildingComponents) {
      try {
        const elements = component.create();
        elements.forEach(el => building.add(el));
        loadedCount++;
        
        // Report progress
        const percentage = 70 + (loadedCount / totalCount) * 25;
        this.reportProgress(opts.onProgress, {
          phase: 'geometry',
          percentage,
          message: `Loading ${component.name}...`,
          elementsLoaded: loadedCount,
          totalElements: totalCount,
        });
        
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : String(error);
        
        this.loadingErrors.push({
          elementType: component.name,
          message: `Error loading ${component.name}: ${errorMsg}`,
          recoverable: opts.partialRecovery !== false,
        });
        
        if (!opts.partialRecovery) {
          throw error;
        }
        
        // Continue with other components
        this.loadingWarnings.push(`${component.name} failed to load, continuing with other elements`);
      }
    }
    
    return building;
  }

  /**
   * Report progress to callback
   */
  private reportProgress(
    callback: ((progress: LoadingProgress) => void) | undefined,
    progress: LoadingProgress
  ): void {
    if (callback) {
      callback(progress);
    }
    viewerEvents.emit('loadingProgress', progress);
  }

  /**
   * Helper delay function
   */
  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Create error result
   */
  private createErrorResult(message: string, startTime: number): LoadingResult {
    this.loadingErrors.push({ message, recoverable: false });
    return {
      success: false,
      state: LoadingState.ERROR,
      errors: this.loadingErrors,
      warnings: this.loadingWarnings,
      loadTime: Date.now() - startTime,
      elementsLoaded: 0,
      elementsFailed: 1,
    };
  }

  /**
   * Create cancelled result
   */
  private createCancelledResult(startTime: number): LoadingResult {
    return {
      success: false,
      state: LoadingState.CANCELLED,
      errors: [],
      warnings: ['Loading cancelled by user'],
      loadTime: Date.now() - startTime,
      elementsLoaded: 0,
      elementsFailed: 0,
    };
  }

  // ==================== Building Component Creators ====================

  private createFloors(): THREE.Mesh[] {
    const floors: THREE.Mesh[] = [];
    const floorMaterial = new THREE.MeshStandardMaterial({ 
      color: 0xaaaaaa, roughness: 0.9 
    });
    
    const buildingWidth = 30;
    const buildingDepth = 20;
    const floorHeight = 3.5;
    const numFloors = 3;
    
    for (let floor = 0; floor <= numFloors; floor++) {
      const slabGeometry = new THREE.BoxGeometry(buildingWidth, 0.3, buildingDepth);
      const slab = new THREE.Mesh(slabGeometry, floorMaterial);
      slab.position.set(0, floor * floorHeight, 0);
      slab.name = `IfcSlab_Floor${floor}`;
      slab.userData = { expressID: 1000 + floor, type: 'IfcSlab' };
      floors.push(slab);
    }
    
    return floors;
  }

  private createWalls(): THREE.Mesh[] {
    const walls: THREE.Mesh[] = [];
    const wallMaterial = new THREE.MeshStandardMaterial({ 
      color: 0xdddddd, roughness: 0.8 
    });
    
    const buildingWidth = 30;
    const buildingDepth = 20;
    const floorHeight = 3.5;
    const numFloors = 3;
    
    for (let floor = 0; floor < numFloors; floor++) {
      const y = floor * floorHeight + floorHeight / 2 + 0.15;
      
      // Front, Back, Left, Right walls
      const wallConfigs = [
        { w: buildingWidth, h: floorHeight - 0.3, d: 0.3, x: 0, z: buildingDepth / 2, name: 'Front' },
        { w: buildingWidth, h: floorHeight - 0.3, d: 0.3, x: 0, z: -buildingDepth / 2, name: 'Back' },
        { w: 0.3, h: floorHeight - 0.3, d: buildingDepth, x: -buildingWidth / 2, z: 0, name: 'Left' },
        { w: 0.3, h: floorHeight - 0.3, d: buildingDepth, x: buildingWidth / 2, z: 0, name: 'Right' },
      ];
      
      wallConfigs.forEach((cfg, idx) => {
        const geometry = new THREE.BoxGeometry(cfg.w, cfg.h, cfg.d);
        const wall = new THREE.Mesh(geometry, wallMaterial);
        wall.position.set(cfg.x, y, cfg.z);
        wall.name = `IfcWall_Floor${floor}_${cfg.name}`;
        wall.userData = { expressID: 2000 + floor * 10 + idx, type: 'IfcWall' };
        walls.push(wall);
      });
    }
    
    return walls;
  }

  private createWindows(): THREE.Mesh[] {
    const windows: THREE.Mesh[] = [];
    const windowMaterial = new THREE.MeshStandardMaterial({ 
      color: 0x87ceeb, transparent: true, opacity: 0.5, roughness: 0.1 
    });
    
    const buildingDepth = 20;
    const floorHeight = 3.5;
    const numFloors = 3;
    
    for (let floor = 0; floor < numFloors; floor++) {
      const y = floor * floorHeight + floorHeight / 2 + 0.65;
      
      for (let i = -2; i <= 2; i++) {
        const windowGeometry = new THREE.BoxGeometry(2, 1.5, 0.1);
        const windowMesh = new THREE.Mesh(windowGeometry, windowMaterial);
        windowMesh.position.set(i * 5, y, buildingDepth / 2 + 0.2);
        windowMesh.name = `IfcWindow_Floor${floor}_${i + 3}`;
        windowMesh.userData = { expressID: 3000 + floor * 10 + i + 3, type: 'IfcWindow' };
        windows.push(windowMesh);
      }
    }
    
    return windows;
  }

  private createDoors(): THREE.Mesh[] {
    const doors: THREE.Mesh[] = [];
    const doorMaterial = new THREE.MeshStandardMaterial({ 
      color: 0x8b4513, roughness: 0.6 
    });
    
    const buildingDepth = 20;
    
    const doorGeometry = new THREE.BoxGeometry(1.5, 2.5, 0.1);
    const door = new THREE.Mesh(doorGeometry, doorMaterial);
    door.position.set(0, 1.4, buildingDepth / 2 + 0.2);
    door.name = 'IfcDoor_Entrance';
    door.userData = { expressID: 4000, type: 'IfcDoor' };
    doors.push(door);
    
    return doors;
  }

  private createColumns(): THREE.Mesh[] {
    const columns: THREE.Mesh[] = [];
    const columnMaterial = new THREE.MeshStandardMaterial({ 
      color: 0x888888, roughness: 0.5 
    });
    
    const buildingWidth = 30;
    const buildingDepth = 20;
    const floorHeight = 3.5;
    const numFloors = 3;
    
    const columnPositions = [
      [-buildingWidth / 2 + 2, buildingDepth / 2 - 2],
      [buildingWidth / 2 - 2, buildingDepth / 2 - 2],
      [-buildingWidth / 2 + 2, -buildingDepth / 2 + 2],
      [buildingWidth / 2 - 2, -buildingDepth / 2 + 2],
      [0, 0],
    ];
    
    columnPositions.forEach((pos, index) => {
      const columnGeometry = new THREE.CylinderGeometry(0.4, 0.4, numFloors * floorHeight + 0.3, 16);
      const column = new THREE.Mesh(columnGeometry, columnMaterial);
      column.position.set(pos[0], (numFloors * floorHeight) / 2 + 0.15, pos[1]);
      column.name = `IfcColumn_${index}`;
      column.userData = { expressID: 5000 + index, type: 'IfcColumn' };
      columns.push(column);
    });
    
    return columns;
  }

  private createRoof(): THREE.Mesh[] {
    const roofs: THREE.Mesh[] = [];
    const roofMaterial = new THREE.MeshStandardMaterial({ color: 0x555555 });
    
    const buildingWidth = 30;
    const buildingDepth = 20;
    const floorHeight = 3.5;
    const numFloors = 3;
    
    const roofGeometry = new THREE.BoxGeometry(buildingWidth + 1, 0.5, buildingDepth + 1);
    const roof = new THREE.Mesh(roofGeometry, roofMaterial);
    roof.position.set(0, numFloors * floorHeight + 0.55, 0);
    roof.name = 'IfcRoof';
    roof.userData = { expressID: 6000, type: 'IfcRoof' };
    roofs.push(roof);
    
    return roofs;
  }

  /**
   * Creates a mock building structure for POC demonstration
   */
  private createMockBuilding(): THREE.Group {
    const building = new THREE.Group();
    building.name = 'MockIFCBuilding';

    // Materials
    const wallMaterial = new THREE.MeshStandardMaterial({ 
      color: 0xdddddd,
      roughness: 0.8,
    });
    const floorMaterial = new THREE.MeshStandardMaterial({ 
      color: 0xaaaaaa,
      roughness: 0.9,
    });
    const windowMaterial = new THREE.MeshStandardMaterial({ 
      color: 0x87ceeb,
      transparent: true,
      opacity: 0.5,
      roughness: 0.1,
    });
    const doorMaterial = new THREE.MeshStandardMaterial({ 
      color: 0x8b4513,
      roughness: 0.6,
    });
    const columnMaterial = new THREE.MeshStandardMaterial({ 
      color: 0x888888,
      roughness: 0.5,
    });

    // Building dimensions
    const buildingWidth = 30;
    const buildingDepth = 20;
    const floorHeight = 3.5;
    const numFloors = 3;

    // Create floors
    for (let floor = 0; floor <= numFloors; floor++) {
      const y = floor * floorHeight;
      
      // Floor slab
      const slabGeometry = new THREE.BoxGeometry(buildingWidth, 0.3, buildingDepth);
      const slab = new THREE.Mesh(slabGeometry, floorMaterial);
      slab.position.set(0, y, 0);
      slab.name = `IfcSlab_Floor${floor}`;
      slab.userData = { expressID: 1000 + floor, type: 'IfcSlab' };
      building.add(slab);
    }

    // Create walls for each floor
    for (let floor = 0; floor < numFloors; floor++) {
      const y = floor * floorHeight + floorHeight / 2 + 0.15;
      
      // Front wall
      const frontWall = this.createWall(buildingWidth, floorHeight - 0.3, 0.3, wallMaterial);
      frontWall.position.set(0, y, buildingDepth / 2);
      frontWall.name = `IfcWall_Floor${floor}_Front`;
      frontWall.userData = { expressID: 2000 + floor * 10, type: 'IfcWall' };
      building.add(frontWall);

      // Back wall
      const backWall = this.createWall(buildingWidth, floorHeight - 0.3, 0.3, wallMaterial);
      backWall.position.set(0, y, -buildingDepth / 2);
      backWall.name = `IfcWall_Floor${floor}_Back`;
      backWall.userData = { expressID: 2001 + floor * 10, type: 'IfcWall' };
      building.add(backWall);

      // Left wall
      const leftWall = this.createWall(0.3, floorHeight - 0.3, buildingDepth, wallMaterial);
      leftWall.position.set(-buildingWidth / 2, y, 0);
      leftWall.name = `IfcWall_Floor${floor}_Left`;
      leftWall.userData = { expressID: 2002 + floor * 10, type: 'IfcWall' };
      building.add(leftWall);

      // Right wall
      const rightWall = this.createWall(0.3, floorHeight - 0.3, buildingDepth, wallMaterial);
      rightWall.position.set(buildingWidth / 2, y, 0);
      rightWall.name = `IfcWall_Floor${floor}_Right`;
      rightWall.userData = { expressID: 2003 + floor * 10, type: 'IfcWall' };
      building.add(rightWall);

      // Windows on front wall
      for (let i = -2; i <= 2; i++) {
        const windowGeometry = new THREE.BoxGeometry(2, 1.5, 0.1);
        const windowMesh = new THREE.Mesh(windowGeometry, windowMaterial);
        windowMesh.position.set(i * 5, y + 0.5, buildingDepth / 2 + 0.2);
        windowMesh.name = `IfcWindow_Floor${floor}_${i + 3}`;
        windowMesh.userData = { expressID: 3000 + floor * 10 + i + 3, type: 'IfcWindow' };
        building.add(windowMesh);
      }

      // Door on ground floor
      if (floor === 0) {
        const doorGeometry = new THREE.BoxGeometry(1.5, 2.5, 0.1);
        const door = new THREE.Mesh(doorGeometry, doorMaterial);
        door.position.set(0, 1.4, buildingDepth / 2 + 0.2);
        door.name = 'IfcDoor_Entrance';
        door.userData = { expressID: 4000, type: 'IfcDoor' };
        building.add(door);
      }
    }

    // Add columns
    const columnPositions = [
      [-buildingWidth / 2 + 2, buildingDepth / 2 - 2],
      [buildingWidth / 2 - 2, buildingDepth / 2 - 2],
      [-buildingWidth / 2 + 2, -buildingDepth / 2 + 2],
      [buildingWidth / 2 - 2, -buildingDepth / 2 + 2],
      [0, 0], // Center column
    ];

    columnPositions.forEach((pos, index) => {
      const columnGeometry = new THREE.CylinderGeometry(0.4, 0.4, numFloors * floorHeight + 0.3, 16);
      const column = new THREE.Mesh(columnGeometry, columnMaterial);
      column.position.set(pos[0], (numFloors * floorHeight) / 2 + 0.15, pos[1]);
      column.name = `IfcColumn_${index}`;
      column.userData = { expressID: 5000 + index, type: 'IfcColumn' };
      building.add(column);
    });

    // Add roof
    const roofGeometry = new THREE.BoxGeometry(buildingWidth + 1, 0.5, buildingDepth + 1);
    const roofMaterial = new THREE.MeshStandardMaterial({ color: 0x555555 });
    const roof = new THREE.Mesh(roofGeometry, roofMaterial);
    roof.position.set(0, numFloors * floorHeight + 0.55, 0);
    roof.name = 'IfcRoof';
    roof.userData = { expressID: 6000, type: 'IfcRoof' };
    building.add(roof);

    return building;
  }

  private createWall(width: number, height: number, depth: number, material: THREE.Material): THREE.Mesh {
    const geometry = new THREE.BoxGeometry(width, height, depth);
    return new THREE.Mesh(geometry, material);
  }

  /**
   * Dispose of a specific model with comprehensive memory cleanup
   */
  public dispose(modelId: number): boolean {
    const modelInfo = this.loadedModels.get(modelId);
    
    if (!modelInfo) {
      console.warn(`Model ${modelId} not found`);
      return false;
    }
    
    try {
      // Remove from scene first
      this.scene.remove(modelInfo.mesh);
      
      // Comprehensive cleanup
      this.disposeObject3D(modelInfo.mesh);
      
      // Remove from map
      this.loadedModels.delete(modelId);
      
      // Emit event
      viewerEvents.emit('modelUnloaded', { modelId });
      
      // Force garbage collection hint
      this.requestGarbageCollection();
      
      return true;
    } catch (error) {
      console.error(`Error disposing model ${modelId}:`, error);
      return false;
    }
  }

  /**
   * Recursively dispose of all Three.js resources
   */
  private disposeObject3D(object: THREE.Object3D): void {
    // First, recurse to children
    while (object.children.length > 0) {
      this.disposeObject3D(object.children[0]);
      object.remove(object.children[0]);
    }
    
    // Dispose geometry
    if (object instanceof THREE.Mesh) {
      if (object.geometry) {
        object.geometry.dispose();
      }
      
      // Dispose materials
      if (object.material) {
        this.disposeMaterial(object.material);
      }
    }
    
    // Dispose line geometry
    if (object instanceof THREE.Line) {
      if (object.geometry) {
        object.geometry.dispose();
      }
      if (object.material) {
        this.disposeMaterial(object.material);
      }
    }
    
    // Dispose points
    if (object instanceof THREE.Points) {
      if (object.geometry) {
        object.geometry.dispose();
      }
      if (object.material) {
        this.disposeMaterial(object.material);
      }
    }
    
    // Clear any custom data
    object.userData = {};
    
    // Remove from parent if still attached
    if (object.parent) {
      object.parent.remove(object);
    }
  }

  /**
   * Dispose material and associated textures
   */
  private disposeMaterial(material: THREE.Material | THREE.Material[]): void {
    const materials = Array.isArray(material) ? material : [material];
    
    materials.forEach((mat) => {
      // Dispose textures if present
      if (mat instanceof THREE.MeshStandardMaterial || 
          mat instanceof THREE.MeshBasicMaterial ||
          mat instanceof THREE.MeshPhongMaterial) {
        
        const textureMat = mat as THREE.MeshStandardMaterial;
        
        if (textureMat.map) textureMat.map.dispose();
        if (textureMat.normalMap) textureMat.normalMap.dispose();
        if (textureMat.roughnessMap) textureMat.roughnessMap.dispose();
        if (textureMat.metalnessMap) textureMat.metalnessMap.dispose();
        if (textureMat.aoMap) textureMat.aoMap.dispose();
        if (textureMat.emissiveMap) textureMat.emissiveMap.dispose();
        if (textureMat.alphaMap) textureMat.alphaMap.dispose();
        if (textureMat.envMap) textureMat.envMap.dispose();
        if (textureMat.lightMap) textureMat.lightMap.dispose();
        if (textureMat.bumpMap) textureMat.bumpMap.dispose();
        if (textureMat.displacementMap) textureMat.displacementMap.dispose();
      }
      
      mat.dispose();
    });
  }

  /**
   * Request garbage collection (hint to browser)
   */
  private requestGarbageCollection(): void {
    // Force release references
    if (typeof window !== 'undefined' && 'gc' in window) {
      try {
        (window as unknown as { gc: () => void }).gc();
      } catch {
        // GC not available in normal mode
      }
    }
  }

  /**
   * Dispose of all loaded models with memory cleanup
   */
  public disposeAll(): void {
    const modelIds = Array.from(this.loadedModels.keys());
    
    modelIds.forEach((id) => this.dispose(id));
    
    // Clear the map completely
    this.loadedModels.clear();
    
    // Reset state
    this.loadingErrors = [];
    this.loadingWarnings = [];
    this.currentLoadingState = LoadingState.IDLE;
    
    // Request garbage collection
    this.requestGarbageCollection();
  }

  /**
   * Get memory usage estimate for loaded models
   */
  public getMemoryUsage(): { geometryCount: number; materialCount: number; textureCount: number } {
    let geometryCount = 0;
    let materialCount = 0;
    let textureCount = 0;
    
    this.loadedModels.forEach((modelInfo) => {
      modelInfo.mesh.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          if (object.geometry) geometryCount++;
          if (object.material) {
            const materials = Array.isArray(object.material) 
              ? object.material 
              : [object.material];
            materialCount += materials.length;
            
            materials.forEach((mat) => {
              if (mat instanceof THREE.MeshStandardMaterial) {
                if (mat.map) textureCount++;
                if (mat.normalMap) textureCount++;
                if (mat.roughnessMap) textureCount++;
                if (mat.metalnessMap) textureCount++;
              }
            });
          }
        }
      });
    });
    
    return { geometryCount, materialCount, textureCount };
  }

  /**
   * Reload a model with memory cleanup
   */
  public async reload(modelId: number, options?: LoadingOptions): Promise<LoadingResult> {
    const modelInfo = this.loadedModels.get(modelId);
    
    if (!modelInfo) {
      return this.createErrorResult(`Model ${modelId} not found`, Date.now());
    }
    
    const path = modelInfo.path;
    this.dispose(modelId);
    
    return this.load(path, options);
  }

  /**
   * Get all loaded models
   */
  public getLoadedModels(): IFCModelInfo[] {
    return Array.from(this.loadedModels.values());
  }

  /**
   * Get a specific model
   */
  public getModel(modelId: number): IFCModelInfo | undefined {
    return this.loadedModels.get(modelId);
  }

  /**
   * Check if currently loading
   */
  public getIsLoading(): boolean {
    return this.isLoading;
  }
}
