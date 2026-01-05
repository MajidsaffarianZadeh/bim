import { create } from 'zustand';
import * as THREE from 'three';

// ============================================
// Saved View Types
// ============================================

export interface SavedView {
  id: string;
  name: string;
  position: THREE.Vector3;
  target: THREE.Vector3;
  zoom: number;
  createdAt: Date;
  thumbnail?: string;
}

interface ViewerState {
  // Selection
  selectedElementId: number | null;
  setSelectedElementId: (id: number | null) => void;
  
  // Camera
  cameraPosition: THREE.Vector3;
  cameraTarget: THREE.Vector3;
  cameraZoom: number;
  setCameraState: (position: THREE.Vector3, target: THREE.Vector3, zoom?: number) => void;
  
  // Model
  loadedModel: THREE.Object3D | null;
  setLoadedModel: (model: THREE.Object3D | null) => void;
  
  // Loading state
  isLoading: boolean;
  setLoading: (loading: boolean) => void;
  
  // Error state
  error: string | null;
  setError: (error: string | null) => void;
  
  // Saved Views
  savedViews: SavedView[];
  saveCurrentView: (name: string, position: THREE.Vector3, target: THREE.Vector3, zoom?: number) => SavedView;
  getSavedView: (id: string) => SavedView | undefined;
  deleteSavedView: (id: string) => void;
  updateSavedView: (id: string, updates: Partial<SavedView>) => void;
  clearAllSavedViews: () => void;
  
  // Clipping Plane
  clippingEnabled: boolean;
  clippingPlaneY: number;
  setClippingEnabled: (enabled: boolean) => void;
  setClippingPlaneY: (y: number) => void;
}

/**
 * Generate unique ID for saved views
 */
function generateViewId(): string {
  return `view_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}

/**
 * Zustand store for managing BIM viewer state
 */
export const useViewerStore = create<ViewerState>((set, get) => ({
  // Selection state
  selectedElementId: null,
  setSelectedElementId: (id) => set({ selectedElementId: id }),
  
  // Camera state
  cameraPosition: new THREE.Vector3(40, 25, 40),
  cameraTarget: new THREE.Vector3(0, 5, 0),
  cameraZoom: 1,
  setCameraState: (position, target, zoom = 1) => set({ 
    cameraPosition: position.clone(), 
    cameraTarget: target.clone(),
    cameraZoom: zoom,
  }),
  
  // Model state
  loadedModel: null,
  setLoadedModel: (model) => set({ loadedModel: model }),
  
  // Loading state
  isLoading: false,
  setLoading: (loading) => set({ isLoading: loading }),
  
  // Error state
  error: null,
  setError: (error) => set({ error }),
  
  // Saved Views
  savedViews: [],
  
  saveCurrentView: (name, position, target, zoom = 1) => {
    const newView: SavedView = {
      id: generateViewId(),
      name,
      position: position.clone(),
      target: target.clone(),
      zoom,
      createdAt: new Date(),
    };
    
    set((state) => ({
      savedViews: [...state.savedViews, newView],
    }));
    
    return newView;
  },
  
  getSavedView: (id) => {
    return get().savedViews.find((v) => v.id === id);
  },
  
  deleteSavedView: (id) => {
    set((state) => ({
      savedViews: state.savedViews.filter((v) => v.id !== id),
    }));
  },
  
  updateSavedView: (id, updates) => {
    set((state) => ({
      savedViews: state.savedViews.map((v) =>
        v.id === id ? { ...v, ...updates } : v
      ),
    }));
  },
  
  clearAllSavedViews: () => {
    set({ savedViews: [] });
  },
  
  // Clipping Plane
  clippingEnabled: false,
  clippingPlaneY: 5,
  setClippingEnabled: (enabled) => set({ clippingEnabled: enabled }),
  setClippingPlaneY: (y) => set({ clippingPlaneY: y }),
}));
