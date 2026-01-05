import * as THREE from 'three';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/**
 * Calibration Point - A mapping between BIM orientation and Tour orientation
 */
export interface CalibrationPoint {
  id: string;
  name: string;
  /** BIM camera direction as spherical coordinates */
  bimOrientation: {
    yaw: number;   // horizontal angle (radians)
    pitch: number; // vertical angle (radians)
    distance?: number; // zoom distance
  };
  /** Tour camera direction as spherical coordinates */
  tourOrientation: {
    yaw: number;
    pitch: number;
    distance?: number; // zoom distance
  };
  /** Calculated offset: tour - bim */
  offset: {
    yaw: number;
    pitch: number;
  };
  /** Associated hotspot ID (optional) */
  hotspotId?: string;
  /** Creation timestamp */
  createdAt: number;
}

/**
 * Calibration Store State
 */
interface CalibrationState {
  // List of calibration points
  calibrationPoints: CalibrationPoint[];
  
  // Active calibration point ID
  activeCalibrationId: string | null;
  
  // Whether delta sync is enabled
  isSyncEnabled: boolean;
  
  // Current BIM orientation (updated in real-time)
  currentBimOrientation: { yaw: number; pitch: number; distance?: number };
  
  // Current Tour orientation
  currentTourOrientation: { yaw: number; pitch: number; distance?: number };
  
  // Base orientations for delta calculation
  baseBimOrientation: { yaw: number; pitch: number; distance?: number } | null;
  baseTourOrientation: { yaw: number; pitch: number; distance?: number } | null;
  
  // Sync direction: 'bim-to-tour' or 'tour-to-bim' or 'bidirectional'
  syncDirection: 'bim-to-tour' | 'tour-to-bim' | 'bidirectional';
  
  // Actions
  addCalibrationPoint: (point: Omit<CalibrationPoint, 'id' | 'offset' | 'createdAt'>) => CalibrationPoint;
  removeCalibrationPoint: (id: string) => void;
  setActiveCalibration: (id: string | null) => void;
  setSyncEnabled: (enabled: boolean) => void;
  setSyncDirection: (direction: 'bim-to-tour' | 'tour-to-bim' | 'bidirectional') => void;
  updateBimOrientation: (yaw: number, pitch: number, distance?: number) => void;
  updateTourOrientation: (yaw: number, pitch: number, distance?: number) => void;
  
  // Start calibration from current positions
  captureCalibrationPoint: (name: string, hotspotId?: string) => CalibrationPoint;
  
  // Calculate synced tour orientation based on BIM delta
  getSyncedTourOrientation: () => { yaw: number; pitch: number; distance?: number } | null;
  
  // Calculate synced BIM orientation based on Tour delta
  getSyncedBimOrientation: () => { yaw: number; pitch: number; distance?: number } | null;
  
  // Go to a calibration point's saved orientations
  goToCalibrationPoint: (id: string) => CalibrationPoint | null;
  
  // Clear all calibration points
  clearAllCalibrations: () => void;
}

/**
 * Convert BIM camera position/target to spherical orientation
 */
export function bimCameraToSpherical(
  position: THREE.Vector3,
  target: THREE.Vector3
): { yaw: number; pitch: number } {
  const direction = new THREE.Vector3().subVectors(target, position).normalize();
  
  // Yaw: horizontal angle from Z axis (atan2 gives angle in XZ plane)
  const yaw = Math.atan2(direction.x, direction.z);
  
  // Pitch: vertical angle (asin of Y component)
  const pitch = Math.asin(Math.max(-1, Math.min(1, direction.y)));
  
  return { yaw, pitch };
}

/**
 * Normalize angle to [-PI, PI] range
 */
export function normalizeAngle(angle: number): number {
  while (angle > Math.PI) angle -= 2 * Math.PI;
  while (angle < -Math.PI) angle += 2 * Math.PI;
  return angle;
}

/**
 * Calculate angular difference (shortest path)
 */
export function angleDifference(a: number, b: number): number {
  return normalizeAngle(a - b);
}

/**
 * Zustand store for calibration system with persistence
 */
export const useCalibrationStore = create<CalibrationState>()(
  persist(
    (set, get) => ({
      // Initial state
      calibrationPoints: [],
      activeCalibrationId: null,
      isSyncEnabled: false,
      syncDirection: 'tour-to-bim', // Default: Tour controls BIM
      currentBimOrientation: { yaw: 0, pitch: 0, distance: 50 },
      currentTourOrientation: { yaw: 0, pitch: 0, distance: 0 },
      baseBimOrientation: null,
      baseTourOrientation: null,
      
      // Add a calibration point
      addCalibrationPoint: (point) => {
        const offset = {
          yaw: normalizeAngle(point.tourOrientation.yaw - point.bimOrientation.yaw),
          pitch: point.tourOrientation.pitch - point.bimOrientation.pitch,
        };
        
        const newPoint: CalibrationPoint = {
          ...point,
          id: `cal_${Date.now()}`,
          offset,
          createdAt: Date.now(),
        };
        
        set((state) => ({
          calibrationPoints: [...state.calibrationPoints, newPoint],
        }));
        
        return newPoint;
      },
      
      // Remove a calibration point
      removeCalibrationPoint: (id) => {
        set((state) => ({
          calibrationPoints: state.calibrationPoints.filter((p) => p.id !== id),
          activeCalibrationId: state.activeCalibrationId === id ? null : state.activeCalibrationId,
        }));
      },
      
      // Set active calibration point
      setActiveCalibration: (id) => {
        const state = get();
        const point = state.calibrationPoints.find((p) => p.id === id);
        
        if (point) {
          set({
            activeCalibrationId: id,
            baseBimOrientation: { ...point.bimOrientation },
            baseTourOrientation: { ...point.tourOrientation },
          });
        } else {
          set({
            activeCalibrationId: null,
            baseBimOrientation: null,
            baseTourOrientation: null,
          });
        }
      },
      
      // Toggle sync
      setSyncEnabled: (enabled) => {
        const state = get();
        
        if (enabled && !state.baseBimOrientation) {
          // If enabling sync without a calibration point, use current orientations as base
          set({
            isSyncEnabled: true,
            baseBimOrientation: { ...state.currentBimOrientation },
            baseTourOrientation: { ...state.currentTourOrientation },
          });
        } else if (enabled && state.baseBimOrientation && state.baseTourOrientation) {
          // If sync is already enabled with base orientations, just set enabled flag
          set({ isSyncEnabled: enabled });
        } else if (!enabled) {
          // Disabling sync
          set({ isSyncEnabled: false });
        }
      },
      
      // Set sync direction
      setSyncDirection: (direction) => {
        set({ syncDirection: direction });
      },
      
      // Update BIM orientation
      updateBimOrientation: (yaw, pitch, distance) => {
        set({ currentBimOrientation: { yaw, pitch, distance } });
      },
      
      // Update Tour orientation
      updateTourOrientation: (yaw, pitch, distance) => {
        set({ currentTourOrientation: { yaw, pitch, distance } });
      },
      
      // Capture current positions as calibration point
      captureCalibrationPoint: (name, hotspotId) => {
        const state = get();
        
        return get().addCalibrationPoint({
          name,
          bimOrientation: { ...state.currentBimOrientation },
          tourOrientation: { ...state.currentTourOrientation },
          hotspotId,
        });
      },
      
      // Calculate synced tour orientation based on BIM delta
      getSyncedTourOrientation: () => {
        const state = get();
        
        if (!state.isSyncEnabled || !state.baseBimOrientation || !state.baseTourOrientation) {
          return null;
        }
        
        // Calculate delta from base BIM orientation
        const deltaYaw = angleDifference(
          state.currentBimOrientation.yaw,
          state.baseBimOrientation.yaw
        );
        const deltaPitch = state.currentBimOrientation.pitch - state.baseBimOrientation.pitch;
        const deltaDistance = (state.currentBimOrientation.distance || 0) - (state.baseBimOrientation.distance || 0);
        
        // Apply delta to base tour orientation
        const syncedYaw = normalizeAngle(state.baseTourOrientation.yaw + deltaYaw);
        const syncedPitch = Math.max(
          -Math.PI / 2 + 0.1,
          Math.min(Math.PI / 2 - 0.1, state.baseTourOrientation.pitch + deltaPitch)
        );
        const syncedDistance = (state.baseTourOrientation.distance || 0) + deltaDistance;
        
        return { yaw: syncedYaw, pitch: syncedPitch, distance: syncedDistance };
      },
      
      // Calculate synced BIM orientation based on Tour delta
      getSyncedBimOrientation: () => {
        const state = get();
        
        if (!state.isSyncEnabled || !state.baseBimOrientation || !state.baseTourOrientation) {
          return null;
        }
        
        // Calculate delta from base Tour orientation
        const deltaYaw = angleDifference(
          state.currentTourOrientation.yaw,
          state.baseTourOrientation.yaw
        );
        const deltaPitch = state.currentTourOrientation.pitch - state.baseTourOrientation.pitch;
        const deltaDistance = (state.currentTourOrientation.distance || 0) - (state.baseTourOrientation.distance || 0);
        
        // Apply delta to base BIM orientation
        const syncedYaw = normalizeAngle(state.baseBimOrientation.yaw + deltaYaw);
        const syncedPitch = Math.max(
          -Math.PI / 2 + 0.1,
          Math.min(Math.PI / 2 - 0.1, state.baseBimOrientation.pitch + deltaPitch)
        );
        const syncedDistance = (state.baseBimOrientation.distance || 50) + deltaDistance;
        
        return { yaw: syncedYaw, pitch: syncedPitch, distance: syncedDistance };
      },
      
      // Go to a calibration point's saved orientations
      goToCalibrationPoint: (id) => {
        const state = get();
        const point = state.calibrationPoints.find((p) => p.id === id);
        
        if (point) {
          // Set this as the active calibration and update base orientations
          set({
            activeCalibrationId: id,
            baseBimOrientation: { ...point.bimOrientation },
            baseTourOrientation: { ...point.tourOrientation },
            // Also update current orientations to trigger navigation
            currentBimOrientation: { ...point.bimOrientation },
            currentTourOrientation: { ...point.tourOrientation },
          });
          return point;
        }
        return null;
      },
      
      // Clear all
      clearAllCalibrations: () => {
        set({
          calibrationPoints: [],
          activeCalibrationId: null,
          baseBimOrientation: null,
          baseTourOrientation: null,
        });
      },
    }),
    {
      name: 'bim-calibration-storage',
      partialize: (state) => ({
        calibrationPoints: state.calibrationPoints,
      }),
    }
  )
);

/**
 * Helper class for real-time calibration sync
 */
export class CalibrationSync {
  private static instance: CalibrationSync;
  
  private constructor() {}
  
  static getInstance(): CalibrationSync {
    if (!CalibrationSync.instance) {
      CalibrationSync.instance = new CalibrationSync();
    }
    return CalibrationSync.instance;
  }
  
  /**
   * Update BIM camera orientation from Three.js camera
   */
  updateFromBimCamera(camera: THREE.Camera, target: THREE.Vector3): void {
    const orientation = bimCameraToSpherical(camera.position, target);
    useCalibrationStore.getState().updateBimOrientation(orientation.yaw, orientation.pitch);
  }
  
  /**
   * Update Tour orientation
   */
  updateFromTour(yaw: number, pitch: number): void {
    useCalibrationStore.getState().updateTourOrientation(yaw, pitch);
  }
  
  /**
   * Get the synced tour orientation to apply
   */
  getSyncedOrientation(): { yaw: number; pitch: number } | null {
    return useCalibrationStore.getState().getSyncedTourOrientation();
  }
}

export const calibrationSync = CalibrationSync.getInstance();
