import React, { useRef, useEffect, useState, useCallback } from 'react';
import * as THREE from 'three';
import { useTourStore } from '../state/tourStore';
import { tourSync } from './TourSync';
import { hotspotIcons } from './tourConfig';

interface TourViewerProps {
  className?: string;
  /** Optional: External camera rotation to sync with (from BIM viewer) */
  bimCameraRotation?: { yaw: number; pitch: number };
  /** Optional: Synced rotation from calibration system (takes priority) */
  syncedRotation?: { yaw: number; pitch: number } | null;
  /** Optional: Navigation target - when set, viewer navigates to this rotation */
  navigateTo?: { yaw: number; pitch: number; distance?: number } | null;
  /** Optional: Frame images base URL (e.g., MinIO endpoint) */
  frameBaseUrl?: string;
  /** Optional: Frame sequence config for video-like navigation */
  frameSequence?: {
    /** URL pattern for frames, use {frame} as placeholder (e.g., /frames/frame_{frame}.jpg) */
    urlPattern: string;
    /** Total number of frames in sequence */
    totalFrames: number;
    /** Frame number padding (e.g., 4 for frame_0001.jpg) */
    framePadding?: number;
    /** Playback speed in FPS (default: 10) */
    fps?: number;
  };
  /** Optional: Callback when tour rotation changes */
  onRotationChange?: (yaw: number, pitch: number, distance?: number) => void;
  /** Optional: Callback when frame changes */
  onFrameChange?: (frame: number) => void;
}

/**
 * TourViewer - Virtual tour viewer with 360° panorama display
 * Features:
 * - Displays 360° panorama images using Three.js sphere
 * - Syncs rotation with BIM camera
 * - Supports frame-based navigation from MinIO
 * - Manual mapping points between BIM and tour
 */
export const TourViewer: React.FC<TourViewerProps> = ({ 
  className, 
  bimCameraRotation,
  syncedRotation,
  navigateTo,
  frameBaseUrl,
  frameSequence,
  onRotationChange,
  onFrameChange
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sphereRef = useRef<THREE.Mesh | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  
  // State to track if scene is initialized
  const [sceneReady, setSceneReady] = useState<boolean>(false);
  
  // State for current frame in frame-based navigation
  const [currentFrame, setCurrentFrame] = useState<number>(0);
  const [totalFrames, setTotalFrames] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [panoramaLoaded, setPanoramaLoaded] = useState<boolean>(false);
  const [frameMode, setFrameMode] = useState<boolean>(false);
  const textureLoaderRef = useRef<THREE.TextureLoader>(new THREE.TextureLoader());
  const framesCacheRef = useRef<Map<number, THREE.Texture>>(new Map());
  
  // Rotation state (yaw = horizontal, pitch = vertical, distance = zoom level)
  const [rotation, setRotation] = useState<{ yaw: number; pitch: number; distance: number }>({ yaw: 0, pitch: 0, distance: 0 });
  const isDraggingRef = useRef<boolean>(false);
  const lastMouseRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  
  const { hotspots, currentHotspotId, isSyncing } = useTourStore();
  const currentHotspot = hotspots.find((h) => h.id === currentHotspotId);
  
  // Initialize Three.js scene for panorama
  useEffect(() => {
    if (!containerRef.current) return;
    
    const container = containerRef.current;
    const width = container.clientWidth || 400;
    const height = container.clientHeight || 300;
    
    // Create scene
    const scene = new THREE.Scene();
    sceneRef.current = scene;
    
    // Create camera (inside the sphere looking out)
    const camera = new THREE.PerspectiveCamera(75, width / height, 0.1, 1100);
    camera.position.set(0, 0, 0.1); // Slightly offset to avoid being exactly at center
    camera.lookAt(0, 0, -1); // Look forward into the sphere
    cameraRef.current = camera;
    
    // Create renderer
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(0x1a1a2e, 1);
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;
    
    // Create sphere geometry for panorama (inverted so we see inside)
    const sphereGeometry = new THREE.SphereGeometry(500, 60, 40);
    sphereGeometry.scale(-1, 1, 1); // Invert to see from inside
    
    // Create a test gradient material to verify rendering works
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const gradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
      gradient.addColorStop(0, '#4a90a4');
      gradient.addColorStop(1, '#1a1a2e');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = 'white';
      ctx.font = '24px Arial';
      ctx.textAlign = 'center';
      ctx.fillText('Loading 360° View...', canvas.width / 2, canvas.height / 2);
    }
    
    const initialTexture = new THREE.CanvasTexture(canvas);
    const initialMaterial = new THREE.MeshBasicMaterial({
      map: initialTexture,
      side: THREE.DoubleSide, // Show from both sides
    });
    
    const sphere = new THREE.Mesh(sphereGeometry, initialMaterial);
    scene.add(sphere);
    sphereRef.current = sphere;
    
    // Mark scene as ready
    setSceneReady(true);
    
    // Report initial rotation to parent
    onRotationChange?.(0, 0, 0);
    
    // Animation loop
    const animate = () => {
      animationFrameRef.current = requestAnimationFrame(animate);
      renderer.render(scene, camera);
    };
    animate();
    
    // Handle resize
    const handleResize = () => {
      const newWidth = container.clientWidth;
      const newHeight = container.clientHeight || 300;
      camera.aspect = newWidth / newHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(newWidth, newHeight);
    };
    window.addEventListener('resize', handleResize);
    
    return () => {
      window.removeEventListener('resize', handleResize);
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
      renderer.dispose();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
      setSceneReady(false);
    };
  }, []);
  
  // Load panorama image when hotspot changes AND scene is ready
  useEffect(() => {
    if (!sceneReady || !sphereRef.current) {
      return;
    }
    
    // If no hotspot or no panorama URL, show placeholder
    if (!currentHotspot?.panoramaUrl) {
      createPlaceholderTexture();
      setPanoramaLoaded(false);
      return;
    }
    
    // Build URL - use frameBaseUrl if provided, otherwise use direct URL
    const imageUrl = frameBaseUrl 
      ? `${frameBaseUrl}${currentHotspot.panoramaUrl}`
      : currentHotspot.panoramaUrl;
    
    // Load image manually first to handle errors better
    const img = new Image();
    img.crossOrigin = 'anonymous';
    
    img.onload = () => {
      const texture = new THREE.Texture(img);
      texture.needsUpdate = true;
      texture.colorSpace = THREE.SRGBColorSpace;
      
      const material = new THREE.MeshBasicMaterial({
        map: texture,
        side: THREE.DoubleSide, // Use DoubleSide to ensure visibility
      });
      
      if (sphereRef.current) {
        // Dispose old material if exists
        const oldMaterial = sphereRef.current.material as THREE.MeshBasicMaterial;
        if (oldMaterial.map) {
          oldMaterial.map.dispose();
        }
        oldMaterial.dispose();
        
        sphereRef.current.material = material;
      }
      setPanoramaLoaded(true);
    };
    
    img.onerror = (error) => {
      console.error('TourViewer: Failed to load image:', imageUrl, error);
      // Show placeholder on error
      createPlaceholderTexture();
      setPanoramaLoaded(false);
    };
    
    // Start loading
    img.src = imageUrl;
    
  }, [sceneReady, currentHotspot?.panoramaUrl, frameBaseUrl]);
  
  // Create a placeholder texture with gradient
  const createPlaceholderTexture = useCallback(() => {
    if (!sphereRef.current) return;
    
    // Create a canvas with a gradient
    const canvas = document.createElement('canvas');
    canvas.width = 2048;
    canvas.height = 1024;
    const ctx = canvas.getContext('2d');
    
    if (ctx) {
      // Create gradient background
      const gradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
      gradient.addColorStop(0, '#1a237e');  // Dark blue at top
      gradient.addColorStop(0.5, '#4a90a4'); // Teal in middle
      gradient.addColorStop(1, '#1a1a2e');  // Dark at bottom
      
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      
      // Add some grid lines for reference
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
      ctx.lineWidth = 1;
      
      // Vertical lines every 45 degrees (8 lines)
      for (let i = 0; i < 8; i++) {
        const x = (canvas.width / 8) * i;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, canvas.height);
        ctx.stroke();
      }
      
      // Horizontal lines
      for (let i = 0; i < 4; i++) {
        const y = (canvas.height / 4) * i;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(canvas.width, y);
        ctx.stroke();
      }
      
      // Add text
      ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
      ctx.font = '48px Arial';
      ctx.textAlign = 'center';
      ctx.fillText('360° Panorama Placeholder', canvas.width / 2, canvas.height / 2);
      ctx.font = '24px Arial';
      ctx.fillText('Place panorama images in public/tour/', canvas.width / 2, canvas.height / 2 + 50);
    }
    
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    
    const material = new THREE.MeshBasicMaterial({
      map: texture,
      side: THREE.BackSide,
    });
    
    if (sphereRef.current) {
      const oldMaterial = sphereRef.current.material as THREE.MeshBasicMaterial;
      if (oldMaterial.map) {
        oldMaterial.map.dispose();
      }
      oldMaterial.dispose();
      sphereRef.current.material = material;
    }
  }, []);
  
  // Initialize frame sequence mode
  useEffect(() => {
    if (frameSequence && frameSequence.totalFrames > 0) {
      setFrameMode(true);
      setTotalFrames(frameSequence.totalFrames);
      setCurrentFrame(0);
      framesCacheRef.current.clear();
      
      // Preload first few frames
      const preloadCount = Math.min(10, frameSequence.totalFrames);
      for (let i = 0; i < preloadCount; i++) {
        preloadFrame(i);
      }
    } else {
      setFrameMode(false);
      setTotalFrames(0);
    }
  }, [frameSequence]);
  
  // Helper to build frame URL from pattern
  const getFrameUrl = useCallback((frameIndex: number): string => {
    if (!frameSequence) return '';
    const padding = frameSequence.framePadding || 4;
    const frameNum = String(frameIndex).padStart(padding, '0');
    const url = frameSequence.urlPattern.replace('{frame}', frameNum);
    return frameBaseUrl ? `${frameBaseUrl}${url}` : url;
  }, [frameSequence, frameBaseUrl]);
  
  // Preload a frame into cache
  const preloadFrame = useCallback((frameIndex: number) => {
    if (!frameSequence || framesCacheRef.current.has(frameIndex)) return;
    
    const url = getFrameUrl(frameIndex);
    textureLoaderRef.current.load(
      url,
      (texture) => {
        texture.colorSpace = THREE.SRGBColorSpace;
        framesCacheRef.current.set(frameIndex, texture);
      },
      undefined,
      () => {
        console.warn(`Failed to preload frame ${frameIndex}`);
      }
    );
  }, [frameSequence, getFrameUrl]);
  
  // Load and display current frame
  useEffect(() => {
    if (!frameMode || !sphereRef.current) return;
    
    // Check cache first
    const cachedTexture = framesCacheRef.current.get(currentFrame);
    if (cachedTexture) {
      const material = new THREE.MeshBasicMaterial({
        map: cachedTexture,
        side: THREE.BackSide,
      });
      sphereRef.current.material = material;
      setPanoramaLoaded(true);
    } else {
      // Load the frame
      const url = getFrameUrl(currentFrame);
      textureLoaderRef.current.load(
        url,
        (texture) => {
          texture.colorSpace = THREE.SRGBColorSpace;
          framesCacheRef.current.set(currentFrame, texture);
          const material = new THREE.MeshBasicMaterial({
            map: texture,
            side: THREE.BackSide,
          });
          if (sphereRef.current) {
            sphereRef.current.material = material;
          }
          setPanoramaLoaded(true);
        },
        undefined,
        () => {
          console.warn(`Failed to load frame ${currentFrame}`);
        }
      );
    }
    
    // Preload next frames
    for (let i = 1; i <= 5; i++) {
      const nextFrame = currentFrame + i;
      if (nextFrame < totalFrames) {
        preloadFrame(nextFrame);
      }
    }
    
    // Notify parent of frame change
    onFrameChange?.(currentFrame);
  }, [currentFrame, frameMode, getFrameUrl, preloadFrame, totalFrames, onFrameChange]);
  
  // Sync rotation with BIM camera when provided (only when sync is not enabled)
  useEffect(() => {
    if (bimCameraRotation && cameraRef.current && !syncedRotation) {
      // Only use raw BIM rotation when calibration sync is not active
      // This is just for display, not for actual sync
    }
  }, [bimCameraRotation, syncedRotation]);
  
  // Apply synced rotation from calibration system (takes priority)
  useEffect(() => {
    if (syncedRotation && cameraRef.current) {
      setRotation({ yaw: syncedRotation.yaw, pitch: syncedRotation.pitch, distance: rotation.distance });
      applyCameraRotation(syncedRotation.yaw, syncedRotation.pitch);
    }
  }, [syncedRotation]);
  
  // Apply navigateTo for explicit navigation (e.g., from calibration point selection)
  useEffect(() => {
    if (navigateTo && cameraRef.current) {
      setRotation({ yaw: navigateTo.yaw, pitch: navigateTo.pitch, distance: navigateTo.distance ?? 0 });
      applyCameraRotation(navigateTo.yaw, navigateTo.pitch);
    }
  }, [navigateTo]);
  
  // Apply camera rotation without triggering callback (used by sync)
  const applyCameraRotation = useCallback((yaw: number, pitch: number) => {
    if (!cameraRef.current) return;
    
    // Clamp pitch to prevent flipping
    const clampedPitch = Math.max(-Math.PI / 2 + 0.1, Math.min(Math.PI / 2 - 0.1, pitch));
    
    // Convert spherical to cartesian for camera look direction
    const x = Math.cos(clampedPitch) * Math.sin(yaw);
    const y = Math.sin(clampedPitch);
    const z = Math.cos(clampedPitch) * Math.cos(yaw);
    
    cameraRef.current.lookAt(new THREE.Vector3(x, y, z));
  }, []);
  
  // Update camera rotation (from user interaction)
  const updateCameraRotation = useCallback((yaw: number, pitch: number, distance?: number) => {
    applyCameraRotation(yaw, pitch);
    
    // Notify parent of rotation change (only for user interactions)
    // distance is zoom level (0 for default)
    onRotationChange?.(yaw, pitch, distance || 0);
  }, [applyCameraRotation, onRotationChange]);
  
  // Mouse/touch handlers for panorama rotation
  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    // Disable manual rotation when sync is active
    if (syncedRotation) return;
    isDraggingRef.current = true;
    lastMouseRef.current = { x: e.clientX, y: e.clientY };
  }, [syncedRotation]);
  
  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    if (!isDraggingRef.current || syncedRotation) return;
    
    const deltaX = e.clientX - lastMouseRef.current.x;
    const deltaY = e.clientY - lastMouseRef.current.y;
    lastMouseRef.current = { x: e.clientX, y: e.clientY };
    
    const sensitivity = 0.005;
    const newYaw = rotation.yaw - deltaX * sensitivity;
    const newPitch = rotation.pitch + deltaY * sensitivity;
    
    setRotation({ yaw: newYaw, pitch: newPitch, distance: rotation.distance });
    updateCameraRotation(newYaw, newPitch);
  }, [rotation, updateCameraRotation]);
  
  const handleMouseUp = useCallback(() => {
    isDraggingRef.current = false;
  }, []);
  
  // Touch handlers
  const handleTouchStart = useCallback((e: React.TouchEvent) => {
    // Disable manual rotation when sync is active
    if (syncedRotation) return;
    if (e.touches.length === 1) {
      isDraggingRef.current = true;
      lastMouseRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    }
  }, [syncedRotation]);
  
  const handleTouchMove = useCallback((e: React.TouchEvent) => {
    if (!isDraggingRef.current || e.touches.length !== 1 || syncedRotation) return;
    
    const deltaX = e.touches[0].clientX - lastMouseRef.current.x;
    const deltaY = e.touches[0].clientY - lastMouseRef.current.y;
    lastMouseRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    
    const sensitivity = 0.005;
    const newYaw = rotation.yaw - deltaX * sensitivity;
    const newPitch = rotation.pitch + deltaY * sensitivity;
    
    setRotation({ yaw: newYaw, pitch: newPitch, distance: rotation.distance });
    updateCameraRotation(newYaw, newPitch);
  }, [rotation, updateCameraRotation]);
  
  // Hotspot click handler
  const handleHotspotClick = async (hotspotId: string) => {
    if (isSyncing) return;
    await tourSync.syncToHotspot(hotspotId);
    // Reset rotation when changing hotspot
    setRotation({ yaw: 0, pitch: 0, distance: 0 });
    updateCameraRotation(0, 0);
  };
  
  // Frame navigation handlers
  const handlePrevFrame = useCallback(() => {
    setCurrentFrame((prev) => Math.max(0, prev - 1));
  }, []);
  
  const handleNextFrame = useCallback(() => {
    setCurrentFrame((prev) => Math.min(totalFrames - 1, prev + 1));
  }, [totalFrames]);
  
  const handlePlayPause = useCallback(() => {
    setIsPlaying((prev) => !prev);
  }, []);
  
  // Auto-play frames
  useEffect(() => {
    if (!isPlaying || totalFrames === 0) return;
    
    const fps = frameSequence?.fps || 10;
    const interval = setInterval(() => {
      setCurrentFrame((prev) => {
        if (prev >= totalFrames - 1) {
          setIsPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 1000 / fps);
    
    return () => clearInterval(interval);
  }, [isPlaying, totalFrames, frameSequence?.fps]);
  
  const getIcon = (id: string) => hotspotIcons[id] || '📍';
  
  // Handle mouse wheel for zoom
  const handleMouseWheel = useCallback((e: React.WheelEvent) => {
    e.preventDefault();
    
    // Don't zoom if sync is active
    if (syncedRotation) return;
    
    // Simple zoom: track distance
    const zoomFactor = e.deltaY > 0 ? 1 : -1; // -1 for zoom in, 1 for zoom out
    const newZoom = Math.max(0, rotation.distance || 0) + zoomFactor * 5;
    
    // Report zoom to parent
    updateCameraRotation(rotation.yaw, rotation.pitch, newZoom);
  }, [rotation, syncedRotation, updateCameraRotation]);

  return (
    <div className={`tour-viewer ${className || ''}`} style={styles.container}>
      {/* Header */}
      <div style={styles.header}>
        <h3 style={styles.title}>🎥 Virtual Tour</h3>
        {isSyncing && <span style={styles.syncingBadge}>Syncing...</span>}
      </div>

      {/* 360 Panorama View */}
      <div 
        ref={containerRef}
        style={styles.panoramaContainer}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onWheel={handleMouseWheel}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleMouseUp}
      >
        {!currentHotspot && !frameMode && (
          <div style={styles.overlayMessage}>
            <span style={styles.overlayIcon}>📍</span>
            <p>Select a hotspot to view</p>
          </div>
        )}
        {frameMode && !panoramaLoaded && (
          <div style={styles.overlayMessage}>
            <span style={styles.overlayIcon}>🎬</span>
            <p>Loading frame {currentFrame + 1}...</p>
          </div>
        )}
        {currentHotspot && !frameMode && !panoramaLoaded && (
          <div style={styles.overlayMessage}>
            <span style={styles.overlayIcon}>⏳</span>
            <p>Loading panorama...</p>
            <p style={styles.overlaySubtext}>
              Place images in public/tour/ folder
            </p>
          </div>
        )}
        {(currentHotspot || frameMode) && panoramaLoaded && (
          <div style={styles.rotationHint}>
            Drag to look around
          </div>
        )}
      </div>
      
      {/* Frame Navigation (for MinIO-based frame sequences) */}
      {frameMode && totalFrames > 0 && (
        <div style={styles.frameNavigation}>
          <button onClick={handlePrevFrame} style={styles.navButton} disabled={currentFrame === 0}>
            ◀◀
          </button>
          <button onClick={() => setCurrentFrame((prev) => Math.max(0, prev - 1))} style={styles.navButton} disabled={currentFrame === 0}>
            ◀
          </button>
          <button onClick={handlePlayPause} style={{...styles.navButton, ...styles.playButton}}>
            {isPlaying ? '⏸' : '▶'}
          </button>
          <button onClick={() => setCurrentFrame((prev) => Math.min(totalFrames - 1, prev + 1))} style={styles.navButton} disabled={currentFrame >= totalFrames - 1}>
            ▶
          </button>
          <button onClick={() => setCurrentFrame(totalFrames - 1)} style={styles.navButton} disabled={currentFrame >= totalFrames - 1}>
            ▶▶
          </button>
          <input
            type="range"
            min={0}
            max={totalFrames - 1}
            value={currentFrame}
            onChange={(e) => setCurrentFrame(Number(e.target.value))}
            style={styles.frameSlider}
          />
          <span style={styles.frameCounter}>
            {currentFrame + 1} / {totalFrames}
          </span>
        </div>
      )}

      {/* Hotspots List */}
      <div style={styles.hotspotsList}>
        <h4 style={styles.listTitle}>Tour Points</h4>
        <div style={styles.hotspotsGrid}>
          {hotspots.map((hotspot) => (
            <button
              key={hotspot.id}
              style={{
                ...styles.hotspotButton,
                ...(hotspot.id === currentHotspotId ? styles.hotspotActive : {}),
              }}
              onClick={() => handleHotspotClick(hotspot.id)}
              disabled={isSyncing}
            >
              <span style={styles.hotspotIcon}>{getIcon(hotspot.id)}</span>
              <span style={styles.hotspotName}>{hotspot.name}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Instructions */}
      <div style={styles.instructions}>
        <p style={styles.instructionText}>
          💡 Click hotspot to sync BIM camera • Drag panorama to look around
        </p>
      </div>
    </div>
  );
};

const styles: Record<string, React.CSSProperties> = {
  container: {
    display: 'flex',
    flexDirection: 'column',
    height: '100%',
    backgroundColor: '#1a1a2e',
    color: '#fff',
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '12px 16px',
    borderBottom: '1px solid rgba(255,255,255,0.1)',
  },
  title: {
    margin: 0,
    fontSize: '16px',
    fontWeight: 600,
  },
  syncingBadge: {
    padding: '4px 10px',
    fontSize: '12px',
    backgroundColor: 'rgba(255,193,7,0.2)',
    color: '#ffc107',
    borderRadius: '12px',
  },
  panoramaContainer: {
    flex: 1,
    minHeight: '250px',
    position: 'relative',
    cursor: 'grab',
    overflow: 'hidden',
    backgroundColor: '#0f0f1a',
    margin: '8px',
    borderRadius: '8px',
    border: '1px solid rgba(255,255,255,0.1)',
  },
  overlayMessage: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    transform: 'translate(-50%, -50%)',
    textAlign: 'center',
    color: 'rgba(255,255,255,0.6)',
    zIndex: 10,
    pointerEvents: 'none',
  },
  overlayIcon: {
    fontSize: '36px',
    display: 'block',
    marginBottom: '8px',
  },
  overlaySubtext: {
    fontSize: '11px',
    color: 'rgba(255,255,255,0.4)',
    marginTop: '4px',
  },
  rotationHint: {
    position: 'absolute',
    bottom: '8px',
    left: '50%',
    transform: 'translateX(-50%)',
    padding: '4px 12px',
    backgroundColor: 'rgba(0,0,0,0.5)',
    borderRadius: '12px',
    fontSize: '11px',
    color: 'rgba(255,255,255,0.7)',
    zIndex: 10,
    pointerEvents: 'none',
  },
  frameNavigation: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '8px',
    padding: '8px',
    borderBottom: '1px solid rgba(255,255,255,0.1)',
  },
  navButton: {
    width: '32px',
    height: '32px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.1)',
    border: 'none',
    borderRadius: '4px',
    color: '#fff',
    cursor: 'pointer',
    fontSize: '12px',
  },
  playButton: {
    width: '40px',
    height: '40px',
    backgroundColor: 'rgba(74, 144, 164, 0.5)',
    borderRadius: '50%',
    fontSize: '14px',
  },
  frameSlider: {
    flex: 1,
    maxWidth: '120px',
    height: '4px',
    appearance: 'none',
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderRadius: '2px',
    cursor: 'pointer',
  },
  frameCounter: {
    fontSize: '12px',
    color: 'rgba(255,255,255,0.7)',
    minWidth: '60px',
    textAlign: 'center',
  },
  hotspotsList: {
    padding: '12px 16px',
    borderTop: '1px solid rgba(255,255,255,0.1)',
  },
  listTitle: {
    margin: '0 0 10px 0',
    fontSize: '12px',
    fontWeight: 500,
    color: 'rgba(255,255,255,0.5)',
    textTransform: 'uppercase',
    letterSpacing: '0.5px',
  },
  hotspotsGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(2, 1fr)',
    gap: '6px',
  },
  hotspotButton: {
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    padding: '10px',
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: 'rgba(255,255,255,0.1)',
    borderRadius: '6px',
    color: '#fff',
    cursor: 'pointer',
    transition: 'all 0.15s',
    textAlign: 'left',
    fontSize: '12px',
  },
  hotspotActive: {
    backgroundColor: 'rgba(74, 144, 164, 0.3)',
    borderColor: '#4a90a4',
  },
  hotspotIcon: {
    fontSize: '16px',
  },
  hotspotName: {
    fontSize: '12px',
    fontWeight: 500,
  },
  instructions: {
    padding: '10px 16px',
    borderTop: '1px solid rgba(255,255,255,0.1)',
    backgroundColor: 'rgba(255,255,255,0.02)',
  },
  instructionText: {
    margin: 0,
    fontSize: '11px',
    color: 'rgba(255,255,255,0.4)',
    textAlign: 'center',
  },
};

export default TourViewer;
