import React, { useRef, useState, useCallback, useEffect } from 'react';
import * as THREE from 'three';
import { ViewerCanvas, ViewerCanvasRef } from '../viewer/ViewerCanvas';
import { Toolbar } from '../ui/Toolbar';
import { TourViewer } from '../tour/TourViewer';
import { tourSync } from '../tour/TourSync';
import { useViewerStore } from '../state/viewerStore';
import { useCalibrationStore, bimCameraToSpherical } from '../tour/CalibrationSystem';
import { CalibrationPanel } from '../tour/CalibrationPanel';

/**
 * Main App Component - BIM Viewer Application
 */
export const App: React.FC = () => {
  const viewerRef = useRef<ViewerCanvasRef>(null);
  const [showProperties, setShowProperties] = useState(true);
  const isLoading = useViewerStore((state) => state.isLoading);
  const selectedElementId = useViewerStore((state) => state.selectedElementId);
  
  // BIM camera rotation state for syncing with TourViewer
  const [bimCameraRotation, setBimCameraRotation] = useState<{ yaw: number; pitch: number; distance?: number }>({ yaw: 0, pitch: 0, distance: 50 });
  const rotationUpdateRef = useRef<number | null>(null);
  
  // Calibration system - use individual selectors to avoid stale closures
  const isSyncEnabled = useCalibrationStore((state) => state.isSyncEnabled);
  const syncDirection = useCalibrationStore((state) => state.syncDirection);
  const updateBimOrientation = useCalibrationStore((state) => state.updateBimOrientation);
  const updateTourOrientation = useCalibrationStore((state) => state.updateTourOrientation);
  
  // Synced tour rotation (from calibration system)
  const [syncedTourRotation, setSyncedTourRotation] = useState<{ yaw: number; pitch: number; distance?: number } | null>(null);
  
  // Synced BIM rotation (reverse sync)
  const [syncedBimRotation, setSyncedBimRotation] = useState<{ yaw: number; pitch: number; distance?: number } | null>(null);
  
  // Navigation targets (for going to saved calibration points)
  const [tourNavigateTo, setTourNavigateTo] = useState<{ yaw: number; pitch: number; distance?: number } | null>(null);

  // Handle viewer ready
  const handleViewerReady = useCallback((ref: ViewerCanvasRef) => {
    // Set the viewer camera for tour sync
    if (ref.camera) {
      tourSync.setViewerCamera(ref.camera);
    }
    
    // Store reference for polling
    const viewerData = ref;
    
    // Start polling BIM camera rotation for sync with TourViewer
    const updateCameraRotation = () => {
      if (viewerData?.camera && viewerData?.controls) {
        const camera = viewerData.camera.camera;
        const controls = viewerData.controls;
        
        if (camera && controls) {
          // For OrbitControls, the camera orbits around a target
          // We need to calculate the angle from camera position relative to target
          const target = controls.getTarget();
          const position = camera.position;
          
          // Calculate relative position (camera relative to target)
          const dx = position.x - target.x;
          const dy = position.y - target.y;
          const dz = position.z - target.z;
          
          // Yaw: horizontal angle (azimuth) - angle in XZ plane from Z axis
          const yaw = Math.atan2(dx, dz);
          
          // Pitch: vertical angle (polar) - angle from horizontal plane
          const horizontalDist = Math.sqrt(dx * dx + dz * dz);
          const pitch = Math.atan2(dy, horizontalDist);
          
          // Distance/zoom from camera
          const distance = Math.sqrt(dx * dx + dy * dy + dz * dz);
          
          setBimCameraRotation({ yaw, pitch, distance });
          
          // Update calibration system - use store directly to avoid stale closures
          const store = useCalibrationStore.getState();
          store.updateBimOrientation(yaw, pitch, distance);
          
          // Get synced tour rotation if sync is enabled (BIM → Tour)
          const synced = store.getSyncedTourOrientation();
          setSyncedTourRotation(synced);
        }
      }
      rotationUpdateRef.current = requestAnimationFrame(updateCameraRotation);
    };
    updateCameraRotation();
  }, []);
  
  // Cleanup rotation update on unmount
  useEffect(() => {
    return () => {
      if (rotationUpdateRef.current) {
        cancelAnimationFrame(rotationUpdateRef.current);
      }
    };
  }, []);
  
  // Separate effect to update synced rotation when sync is enabled
  // This runs even before BIM viewer is ready
  useEffect(() => {
    if (!isSyncEnabled) {
      setSyncedTourRotation(null);
      setSyncedBimRotation(null);
      return;
    }
    
    // Poll for synced rotation based on direction
    const pollSync = () => {
      const store = useCalibrationStore.getState();
      
      // Get appropriate synced rotation based on direction
      if (store.syncDirection === 'tour-to-bim') {
        // Tour controls BIM
        const synced = store.getSyncedBimOrientation();
        setSyncedBimRotation(synced);
        setSyncedTourRotation(null);
      } else {
        // BIM controls Tour (default)
        const synced = store.getSyncedTourOrientation();
        setSyncedTourRotation(synced);
        setSyncedBimRotation(null);
      }
    };
    
    const intervalId = setInterval(pollSync, 50); // 20 FPS polling
    pollSync(); // Initial call
    
    return () => clearInterval(intervalId);
  }, [isSyncEnabled, syncDirection]);
  
  // Apply synced rotation to BIM viewer when Tour-to-BIM sync is active
  useEffect(() => {
    if (!syncedBimRotation || !viewerRef.current?.controls) return;
    
    // Apply the synced rotation to BIM viewer
    viewerRef.current.controls.setOrbitPosition(
      syncedBimRotation.yaw,
      syncedBimRotation.pitch,
      syncedBimRotation.distance
    );
  }, [syncedBimRotation]);
  
  // Handle rotation change from TourViewer
  const handleTourRotationChange = useCallback((yaw: number, pitch: number, distance?: number) => {
    // Update calibration system with tour orientation
    useCalibrationStore.getState().updateTourOrientation(yaw, pitch, distance);
  }, []);
  
  // Navigate Tour viewer to a specific rotation (from calibration point)
  const handleNavigateTour = useCallback((yaw: number, pitch: number, distance?: number) => {
    setTourNavigateTo({ yaw, pitch, distance });
    // Clear navigateTo after a short delay so it can be triggered again
    setTimeout(() => setTourNavigateTo(null), 100);
  }, []);
  
  // Navigate BIM viewer to a specific rotation (from calibration point)
  const handleNavigateBim = useCallback((yaw: number, pitch: number, distance?: number) => {
    if (viewerRef.current?.controls) {
      viewerRef.current.controls.setOrbitPosition(yaw, pitch, distance);
    }
  }, []);

  // Handle model load
  const handleLoadModel = useCallback(async (file: File) => {
    if (viewerRef.current) {
      await viewerRef.current.loadModel(file);
    }
  }, []);

  // Handle focus model
  const handleFocusModel = useCallback(() => {
    viewerRef.current?.focusOnModel();
  }, []);

  // Handle reset camera
  const handleResetCamera = useCallback(() => {
    viewerRef.current?.resetCamera();
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        // Clear selection on Escape
        useViewerStore.getState().setSelectedElementId(null);
      }
      if (e.key === 'f' || e.key === 'F') {
        // Focus on model
        handleFocusModel();
      }
      if (e.key === 'h' || e.key === 'H') {
        // Toggle properties panel
        setShowProperties((prev) => !prev);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleFocusModel]);

  return (
    <div style={styles.app}>
      {/* Toolbar */}
      <Toolbar
        onLoadModel={handleLoadModel}
        onFocusModel={handleFocusModel}
        onResetCamera={handleResetCamera}
      />

      {/* Main Content - Split View 50/50 */}
      <div style={styles.main}>
        <div style={{ display: 'flex', width: '100%', height: '100%' }}>
          {/* Left Panel - 360 Tour */}
          <div style={{ flex: 1, position: 'relative', borderRight: '2px solid #333' }}>
            <TourViewer 
              bimCameraRotation={bimCameraRotation}
              syncedRotation={syncDirection === 'bim-to-tour' && isSyncEnabled ? syncedTourRotation : null}
              navigateTo={tourNavigateTo}
              onRotationChange={handleTourRotationChange}
            />
          </div>
          
          {/* Right Panel - BIM Viewer */}
          <div style={{ flex: 1, position: 'relative', backgroundColor: '#1a1a1a' }}>
            <ViewerCanvas
              ref={viewerRef}
              onReady={handleViewerReady}
            />
            
            {/* BIM Loading Overlay */}
            {isLoading && (
              <div style={{
                position: 'absolute',
                inset: 0,
                backgroundColor: 'rgba(0,0,0,0.7)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                zIndex: 20,
              }}>
                <div style={{ textAlign: 'center', color: 'white' }}>
                  <div style={{ fontSize: 24, marginBottom: 8 }}>⏳</div>
                  <p>Loading Model...</p>
                </div>
              </div>
            )}
            
            {/* BIM Welcome */}
            {!isLoading && !useViewerStore.getState().loadedModel && (
              <div style={{
                position: 'absolute',
                inset: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: 'rgba(0,0,0,0.5)',
              }}>
                <div style={{ textAlign: 'center', color: '#fff' }}>
                  <div style={{ fontSize: 48, marginBottom: 16 }}>🏗️</div>
                  <h3 style={{ margin: 0, marginBottom: 8 }}>BIM Viewer</h3>
                  <p style={{ margin: 0, color: '#aaa', fontSize: 14 }}>
                    Click "Open IFC" to load a model
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
        
        {/* Calibration Panel - Bottom Center */}
        <div style={{
          position: 'absolute',
          bottom: 20,
          left: '50%',
          transform: 'translateX(-50%)',
          zIndex: 100,
        }}>
          <CalibrationPanel 
            onNavigateTour={handleNavigateTour}
            onNavigateBim={handleNavigateBim}
          />
        </div>
      </div>

      {/* Status Bar */}
      <div style={styles.statusBar}>
        <span style={styles.statusItem}>
          {selectedElementId ? `Selected: Element #${selectedElementId}` : 'No selection'}
        </span>
        <span style={styles.statusItem}>
          {useViewerStore.getState().loadedModel ? '✓ Model loaded' : 'No model'}
        </span>
      </div>
    </div>
  );
};

const styles: Record<string, React.CSSProperties> = {
  app: {
    display: 'flex',
    flexDirection: 'column',
    height: '100vh',
    width: '100vw',
    overflow: 'hidden',
    backgroundColor: '#f0f0f0',
  },
  main: {
    flex: 1,
    overflow: 'hidden',
  },
  leftPanel: {
    width: '100%',
    height: '100%',
    position: 'relative',
  },
  rightPanel: {
    width: '100%',
    height: '100%',
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden',
  },
  viewerContainer: {
    width: '100%',
    height: '100%',
    position: 'relative',
    backgroundColor: '#e5e5e5',
  },
  floatingProperties: {
    position: 'absolute',
    top: '16px',
    right: '16px',
    width: '300px',
    maxHeight: 'calc(100% - 32px)',
    borderRadius: '12px',
    overflow: 'hidden',
    boxShadow: '0 4px 20px rgba(0,0,0,0.15)',
    zIndex: 100,
  },
  loadingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.9)',
    zIndex: 200,
  },
  loadingContent: {
    textAlign: 'center',
  },
  spinner: {
    fontSize: '48px',
    marginBottom: '16px',
    animation: 'spin 1s linear infinite',
  },
  loadingText: {
    fontSize: '16px',
    color: '#666',
  },
  welcomeOverlay: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    transform: 'translate(-50%, -50%)',
    textAlign: 'center',
    pointerEvents: 'none',
    zIndex: 50,
  },
  welcomeContent: {
    backgroundColor: 'rgba(255,255,255,0.95)',
    padding: '32px',
    borderRadius: '16px',
    boxShadow: '0 4px 20px rgba(0,0,0,0.1)',
  },
  welcomeTitle: {
    margin: '0 0 12px 0',
    fontSize: '24px',
    color: '#333',
  },
  welcomeText: {
    margin: '0 0 20px 0',
    fontSize: '14px',
    color: '#666',
    maxWidth: '350px',
  },
  shortcuts: {
    display: 'flex',
    gap: '16px',
    justifyContent: 'center',
    flexWrap: 'wrap',
  },
  shortcut: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    fontSize: '12px',
    color: '#888',
  },
  kbd: {
    display: 'inline-block',
    padding: '4px 8px',
    backgroundColor: '#f5f5f5',
    border: '1px solid #ddd',
    borderRadius: '4px',
    fontSize: '12px',
    fontFamily: 'monospace',
    color: '#333',
  },
  statusBar: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    height: '24px',
    padding: '0 16px',
    backgroundColor: '#2c3e50',
    borderTop: '1px solid #1a252f',
    fontSize: '12px',
    color: 'rgba(255,255,255,0.7)',
  },
  statusItem: {
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
  },
};

export default App;
