import type { CameraState, TourHotspot } from '../types/bim';
import { ViewerCamera } from '../viewer/ViewerCamera';
import { useTourStore } from '../state/tourStore';
import { useViewerStore } from '../state/viewerStore';
import { CAMERA_ANIMATION_DURATION } from './tourConfig';

/**
 * Sync source type - where the camera state comes from
 */
export type SyncSource = 
  | { type: 'hotspot'; hotspotId: string }
  | { type: 'savedView'; viewId: string }
  | { type: 'cameraState'; state: CameraState };

/**
 * Sync result with detailed information
 */
export interface SyncResult {
  success: boolean;
  source: SyncSource;
  duration: number;
  error?: string;
}

/**
 * Linked view configuration - connects hotspot to a saved view
 */
export interface LinkedView {
  hotspotId: string;
  savedViewId: string;
}

/**
 * TourSync - Handles synchronization between virtual tour hotspots and BIM camera
 * Supports linking hotspots to Saved Views for consistent camera states
 */
export class TourSync {
  private viewerCamera: ViewerCamera | null = null;
  private animationDuration: number = CAMERA_ANIMATION_DURATION;
  private linkedViews: Map<string, string> = new Map(); // hotspotId -> savedViewId

  /**
   * Set the viewer camera to control
   */
  public setViewerCamera(camera: ViewerCamera): void {
    this.viewerCamera = camera;
  }

  /**
   * Set animation duration in milliseconds
   */
  public setAnimationDuration(duration: number): void {
    this.animationDuration = duration;
  }

  /**
   * Link a hotspot to a saved view
   * When syncing to this hotspot, it will use the saved view's camera state
   */
  public linkHotspotToSavedView(hotspotId: string, savedViewId: string): boolean {
    // Verify saved view exists
    const savedView = useViewerStore.getState().getSavedView(savedViewId);
    if (!savedView) {
      console.warn(`TourSync: Saved view "${savedViewId}" not found`);
      return false;
    }
    
    // Verify hotspot exists
    const hotspot = useTourStore.getState().getHotspot(hotspotId);
    if (!hotspot) {
      console.warn(`TourSync: Hotspot "${hotspotId}" not found`);
      return false;
    }
    
    this.linkedViews.set(hotspotId, savedViewId);
    return true;
  }

  /**
   * Unlink a hotspot from its saved view
   */
  public unlinkHotspotFromSavedView(hotspotId: string): void {
    this.linkedViews.delete(hotspotId);
  }

  /**
   * Get the saved view ID linked to a hotspot
   */
  public getLinkedSavedViewId(hotspotId: string): string | undefined {
    return this.linkedViews.get(hotspotId);
  }

  /**
   * Get all linked views
   */
  public getAllLinkedViews(): LinkedView[] {
    const result: LinkedView[] = [];
    this.linkedViews.forEach((savedViewId, hotspotId) => {
      result.push({ hotspotId, savedViewId });
    });
    return result;
  }

  /**
   * Sync camera to a saved view by ID
   */
  public async syncToSavedView(viewId: string): Promise<SyncResult> {
    const startTime = Date.now();
    const source: SyncSource = { type: 'savedView', viewId };
    
    if (!this.viewerCamera) {
      return { 
        success: false, 
        source, 
        duration: 0, 
        error: 'No viewer camera set' 
      };
    }

    // Get saved view from store
    const savedView = useViewerStore.getState().getSavedView(viewId);
    
    if (!savedView) {
      return { 
        success: false, 
        source, 
        duration: Date.now() - startTime, 
        error: `Saved view "${viewId}" not found` 
      };
    }

    useTourStore.getState().setSyncing(true);

    try {
      await this.viewerCamera.animateTo(
        savedView.position,
        savedView.target,
        this.animationDuration
      );

      return { 
        success: true, 
        source, 
        duration: Date.now() - startTime 
      };
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      return { 
        success: false, 
        source, 
        duration: Date.now() - startTime, 
        error: errorMsg 
      };
    } finally {
      useTourStore.getState().setSyncing(false);
    }
  }

  /**
   * Sync camera to a hotspot by ID
   * Will use linked saved view if available, otherwise uses hotspot's own camera state
   */
  public async syncToHotspot(hotspotId: string): Promise<SyncResult> {
    const startTime = Date.now();
    
    if (!this.viewerCamera) {
      return { 
        success: false, 
        source: { type: 'hotspot', hotspotId }, 
        duration: 0, 
        error: 'No viewer camera set' 
      };
    }

    // Check if hotspot is linked to a saved view
    const linkedViewId = this.linkedViews.get(hotspotId);
    if (linkedViewId) {
      // Use the saved view instead
      const result = await this.syncToSavedView(linkedViewId);
      // Update current hotspot ID even when using saved view
      useTourStore.getState().setCurrentHotspotId(hotspotId);
      return {
        ...result,
        source: { type: 'hotspot', hotspotId }, // Report as hotspot sync
      };
    }

    // Get hotspot from store
    const hotspot = useTourStore.getState().getHotspot(hotspotId);
    
    if (!hotspot) {
      return { 
        success: false, 
        source: { type: 'hotspot', hotspotId }, 
        duration: Date.now() - startTime, 
        error: `Hotspot "${hotspotId}" not found` 
      };
    }

    // Set syncing state
    useTourStore.getState().setSyncing(true);
    useTourStore.getState().setCurrentHotspotId(hotspotId);

    try {
      // Animate camera to hotspot position
      await this.viewerCamera.animateTo(
        hotspot.linkedCameraState.position,
        hotspot.linkedCameraState.target,
        this.animationDuration
      );

      return { 
        success: true, 
        source: { type: 'hotspot', hotspotId }, 
        duration: Date.now() - startTime 
      };
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      return { 
        success: false, 
        source: { type: 'hotspot', hotspotId }, 
        duration: Date.now() - startTime, 
        error: errorMsg 
      };
    } finally {
      useTourStore.getState().setSyncing(false);
    }
  }

  /**
   * Sync camera to a camera state directly
   */
  public async syncToCameraState(state: CameraState): Promise<SyncResult> {
    const startTime = Date.now();
    const source: SyncSource = { type: 'cameraState', state };
    
    if (!this.viewerCamera) {
      return { 
        success: false, 
        source, 
        duration: 0, 
        error: 'No viewer camera set' 
      };
    }

    useTourStore.getState().setSyncing(true);

    try {
      await this.viewerCamera.animateTo(
        state.position,
        state.target,
        this.animationDuration
      );
      return { 
        success: true, 
        source, 
        duration: Date.now() - startTime 
      };
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      return { 
        success: false, 
        source, 
        duration: Date.now() - startTime, 
        error: errorMsg 
      };
    } finally {
      useTourStore.getState().setSyncing(false);
    }
  }

  /**
   * Sync from any source type
   */
  public async sync(source: SyncSource): Promise<SyncResult> {
    switch (source.type) {
      case 'hotspot':
        return this.syncToHotspot(source.hotspotId);
      case 'savedView':
        return this.syncToSavedView(source.viewId);
      case 'cameraState':
        return this.syncToCameraState(source.state);
      default:
        return {
          success: false,
          source,
          duration: 0,
          error: 'Unknown sync source type',
        };
    }
  }

  /**
   * Get current camera state from viewer
   */
  public getCurrentCameraState(): CameraState | null {
    if (!this.viewerCamera) {
      return null;
    }

    return {
      position: this.viewerCamera.getPosition(),
      target: this.viewerCamera.getLookAt(),
    };
  }

  /**
   * Create a new hotspot at current camera position
   */
  public createHotspotAtCurrentPosition(id: string, name: string): TourHotspot | null {
    const cameraState = this.getCurrentCameraState();
    
    if (!cameraState) {
      return null;
    }

    const hotspot: TourHotspot = {
      id,
      name,
      linkedCameraState: {
        position: cameraState.position.clone(),
        target: cameraState.target.clone(),
      },
    };

    useTourStore.getState().addHotspot(hotspot);
    
    return hotspot;
  }

  /**
   * Create a hotspot linked to an existing saved view
   */
  public createHotspotFromSavedView(
    hotspotId: string, 
    hotspotName: string, 
    savedViewId: string
  ): TourHotspot | null {
    const savedView = useViewerStore.getState().getSavedView(savedViewId);
    
    if (!savedView) {
      console.warn(`TourSync: Saved view "${savedViewId}" not found`);
      return null;
    }

    const hotspot: TourHotspot = {
      id: hotspotId,
      name: hotspotName,
      panoramaUrl: undefined, // Can be set later
      linkedCameraState: {
        position: savedView.position.clone(),
        target: savedView.target.clone(),
      },
    };

    useTourStore.getState().addHotspot(hotspot);
    
    // Automatically link the hotspot to the saved view
    this.linkHotspotToSavedView(hotspotId, savedViewId);
    
    return hotspot;
  }

  /**
   * Update a hotspot's camera state from its linked saved view
   * Useful when the saved view has been modified
   */
  public updateHotspotFromLinkedView(hotspotId: string): boolean {
    const linkedViewId = this.linkedViews.get(hotspotId);
    if (!linkedViewId) {
      return false;
    }

    const savedView = useViewerStore.getState().getSavedView(linkedViewId);
    if (!savedView) {
      // Saved view was deleted, unlink
      this.unlinkHotspotFromSavedView(hotspotId);
      return false;
    }

    const hotspot = useTourStore.getState().getHotspot(hotspotId);
    if (!hotspot) {
      return false;
    }

    // Update hotspot's camera state - use addHotspot with same ID to update
    const updatedHotspot: TourHotspot = {
      ...hotspot,
      linkedCameraState: {
        position: savedView.position.clone(),
        target: savedView.target.clone(),
      },
    };
    useTourStore.getState().removeHotspot(hotspotId);
    useTourStore.getState().addHotspot(updatedHotspot);

    return true;
  }

  /**
   * Stop current camera animation
   */
  public stopSync(): void {
    if (this.viewerCamera) {
      this.viewerCamera.stopAnimation();
    }
    useTourStore.getState().setSyncing(false);
  }

  /**
   * Save linked views configuration
   */
  public exportLinkedViews(): LinkedView[] {
    return this.getAllLinkedViews();
  }

  /**
   * Load linked views configuration
   */
  public importLinkedViews(links: LinkedView[]): void {
    this.linkedViews.clear();
    links.forEach((link) => {
      this.linkedViews.set(link.hotspotId, link.savedViewId);
    });
  }
}

// Singleton instance
export const tourSync = new TourSync();
