import React, { useRef, useEffect, useCallback, forwardRef, useImperativeHandle } from 'react';
import { ViewerScene } from './ViewerScene';
import { ViewerControls } from './ViewerControls';
import { ViewerCamera } from './ViewerCamera';
import { IFCModelLoader } from './IFCModelLoader';
import { IFCSelection } from './IFCSelection';
import { viewerEvents } from './ViewerEvents';
import { useViewerStore } from '../state/viewerStore';
import type { IFCModelInfo } from '../types/bim';

export interface ViewerCanvasRef {
  scene: ViewerScene | null;
  camera: ViewerCamera | null;
  controls: ViewerControls | null;
  modelLoader: IFCModelLoader | null;
  selection: IFCSelection | null;
  loadModel: (source: string | File) => Promise<void>;
  focusOnModel: () => void;
  resetCamera: () => void;
}

interface ViewerCanvasProps {
  className?: string;
  onReady?: (ref: ViewerCanvasRef) => void;
}

/**
 * ViewerCanvas - React component that initializes and manages the 3D BIM viewer
 */
export const ViewerCanvas = forwardRef<ViewerCanvasRef, ViewerCanvasProps>(
  ({ className, onReady }, ref) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const viewerSceneRef = useRef<ViewerScene | null>(null);
    const viewerCameraRef = useRef<ViewerCamera | null>(null);
    const viewerControlsRef = useRef<ViewerControls | null>(null);
    const modelLoaderRef = useRef<IFCModelLoader | null>(null);
    const selectionRef = useRef<IFCSelection | null>(null);
    
    const { setSelectedElementId, setLoadedModel, setLoading } = useViewerStore();

    // Initialize viewer
    useEffect(() => {
      if (!containerRef.current) return;

      const container = containerRef.current;
      
      // Create viewer scene
      const viewerScene = new ViewerScene(container);
      viewerSceneRef.current = viewerScene;

      // Create camera controller
      const viewerCamera = new ViewerCamera(viewerScene.camera);
      viewerCameraRef.current = viewerCamera;

      // Create orbit controls
      const viewerControls = new ViewerControls(
        viewerScene.camera,
        viewerScene.getDomElement()
      );
      viewerControlsRef.current = viewerControls;

      // Create model loader
      const modelLoader = new IFCModelLoader(viewerScene.scene);
      modelLoaderRef.current = modelLoader;

      // Create selection handler
      const selection = new IFCSelection(
        viewerScene.scene,
        viewerScene.camera,
        viewerScene.getDomElement()
      );
      selectionRef.current = selection;

      // Add update callbacks to render loop
      viewerScene.addRenderCallback(() => {
        viewerControls.update();
        viewerCamera.update();
      });

      // Subscribe to selection events
      const unsubscribeSelect = viewerEvents.on('select', ({ expressID }) => {
        setSelectedElementId(expressID);
      });

      // Notify ready
      if (onReady) {
        onReady({
          scene: viewerScene,
          camera: viewerCamera,
          controls: viewerControls,
          modelLoader,
          selection,
          loadModel: async (source) => {
            setLoading(true);
            try {
              const result = await modelLoader.load(source);
              if (result.success && result.modelInfo) {
                const modelInfo = result.modelInfo as IFCModelInfo;
                setLoadedModel(modelInfo.mesh);
                viewerControls.focusOnObject(modelInfo.mesh);
              }
            } finally {
              setLoading(false);
            }
          },
          focusOnModel: () => {
            const models = modelLoader.getLoadedModels();
            if (models.length > 0) {
              viewerControls.focusOnObject(models[0].mesh);
            }
          },
          resetCamera: () => viewerControls.reset(),
        });
      }

      // Cleanup
      return () => {
        unsubscribeSelect();
        selection.dispose();
        viewerControls.dispose();
        modelLoader.disposeAll();
        viewerScene.dispose();
        viewerEvents.dispose();
      };
    }, [onReady, setSelectedElementId, setLoadedModel, setLoading]);

    // Load model function
    const loadModel = useCallback(async (source: string | File) => {
      if (!modelLoaderRef.current || !viewerControlsRef.current) return;
      
      setLoading(true);
      try {
        const result = await modelLoaderRef.current.load(source);
        if (result.success && result.modelInfo) {
          const modelInfo = result.modelInfo as IFCModelInfo;
          setLoadedModel(modelInfo.mesh);
          viewerControlsRef.current.focusOnObject(modelInfo.mesh);
        }
      } catch (error) {
        console.error('Failed to load model:', error);
      } finally {
        setLoading(false);
      }
    }, [setLoadedModel, setLoading]);

    // Focus on model function
    const focusOnModel = useCallback(() => {
      if (!modelLoaderRef.current || !viewerControlsRef.current) return;
      
      const models = modelLoaderRef.current.getLoadedModels();
      if (models.length > 0) {
        viewerControlsRef.current.focusOnObject(models[0].mesh);
      }
    }, []);

    // Reset camera function
    const resetCamera = useCallback(() => {
      viewerControlsRef.current?.reset();
    }, []);

    // Expose methods via ref
    useImperativeHandle(ref, () => ({
      scene: viewerSceneRef.current,
      camera: viewerCameraRef.current,
      controls: viewerControlsRef.current,
      modelLoader: modelLoaderRef.current,
      selection: selectionRef.current,
      loadModel,
      focusOnModel,
      resetCamera,
    }), [loadModel, focusOnModel, resetCamera]);

    // Handle resize when container size changes
    useEffect(() => {
      const container = containerRef.current;
      if (!container) return;

      const resizeObserver = new ResizeObserver(() => {
        viewerSceneRef.current?.resize();
      });

      resizeObserver.observe(container);
      return () => resizeObserver.disconnect();
    }, []);

    return (
      <div
        ref={containerRef}
        className={className}
        style={{
          width: '100%',
          height: '100%',
          minHeight: '400px',
          position: 'relative',
          overflow: 'hidden',
        }}
      />
    );
  }
);

ViewerCanvas.displayName = 'ViewerCanvas';
