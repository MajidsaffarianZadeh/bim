import { create } from 'zustand';
import type { TourHotspot, CameraState } from '../types/bim';
import { tourHotspots } from '../tour/tourConfig';

interface TourState {
  // Current hotspot
  currentHotspotId: string | null;
  setCurrentHotspotId: (id: string | null) => void;
  
  // Hotspots list
  hotspots: TourHotspot[];
  setHotspots: (hotspots: TourHotspot[]) => void;
  addHotspot: (hotspot: TourHotspot) => void;
  removeHotspot: (id: string) => void;
  
  // Sync state
  isSyncing: boolean;
  setSyncing: (syncing: boolean) => void;
  
  // Get hotspot by ID
  getHotspot: (id: string) => TourHotspot | undefined;
  
  // Get camera state for hotspot
  getCameraStateForHotspot: (id: string) => CameraState | null;
}

/**
 * Zustand store for managing virtual tour state
 */
export const useTourStore = create<TourState>((set, get) => ({
  // Current hotspot - default to first hotspot
  currentHotspotId: tourHotspots.length > 0 ? tourHotspots[0].id : null,
  setCurrentHotspotId: (id) => set({ currentHotspotId: id }),
  
  // Hotspots - loaded from tourConfig
  hotspots: tourHotspots,
  setHotspots: (hotspots) => set({ hotspots }),
  addHotspot: (hotspot) => set((state) => ({ 
    hotspots: [...state.hotspots, hotspot] 
  })),
  removeHotspot: (id) => set((state) => ({
    hotspots: state.hotspots.filter((h) => h.id !== id),
  })),
  
  // Sync state
  isSyncing: false,
  setSyncing: (syncing) => set({ isSyncing: syncing }),
  
  // Get hotspot by ID
  getHotspot: (id) => get().hotspots.find((h) => h.id === id),
  
  // Get camera state for hotspot
  getCameraStateForHotspot: (id) => {
    const hotspot = get().hotspots.find((h) => h.id === id);
    return hotspot?.linkedCameraState || null;
  },
}));
