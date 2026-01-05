import * as THREE from 'three';
import type { LoadingProgress } from '../types/loading';

export type ViewerEventType = 
  | 'select'
  | 'hover'
  | 'modelLoaded'
  | 'modelUnloaded'
  | 'cameraChange'
  | 'loadingProgress'
  | 'error';

export interface ViewerEventData {
  select: { expressID: number; point: THREE.Vector3 };
  hover: { expressID: number | null; point?: THREE.Vector3 };
  modelLoaded: { modelId: number; name: string };
  modelUnloaded: { modelId: number };
  cameraChange: { position: THREE.Vector3; target: THREE.Vector3 };
  loadingProgress: LoadingProgress;
  error: { message: string; error?: Error };
}

type EventCallback<T extends ViewerEventType> = (data: ViewerEventData[T]) => void;

/**
 * ViewerEvents - Event system for the BIM viewer
 */
export class ViewerEvents {
  private listeners: Map<ViewerEventType, Set<EventCallback<ViewerEventType>>> = new Map();

  constructor() {
    // Initialize listener maps for all event types
    const eventTypes: ViewerEventType[] = [
      'select',
      'hover',
      'modelLoaded',
      'modelUnloaded',
      'cameraChange',
      'loadingProgress',
      'error',
    ];
    
    eventTypes.forEach((type) => {
      this.listeners.set(type, new Set());
    });
  }

  /**
   * Subscribe to an event
   */
  public on<T extends ViewerEventType>(
    eventType: T,
    callback: EventCallback<T>
  ): () => void {
    const callbacks = this.listeners.get(eventType);
    if (callbacks) {
      callbacks.add(callback as EventCallback<ViewerEventType>);
    }
    
    // Return unsubscribe function
    return () => {
      this.off(eventType, callback);
    };
  }

  /**
   * Unsubscribe from an event
   */
  public off<T extends ViewerEventType>(
    eventType: T,
    callback: EventCallback<T>
  ): void {
    const callbacks = this.listeners.get(eventType);
    if (callbacks) {
      callbacks.delete(callback as EventCallback<ViewerEventType>);
    }
  }

  /**
   * Emit an event
   */
  public emit<T extends ViewerEventType>(
    eventType: T,
    data: ViewerEventData[T]
  ): void {
    const callbacks = this.listeners.get(eventType);
    if (callbacks) {
      callbacks.forEach((callback) => {
        try {
          callback(data);
        } catch (error) {
          console.error(`Error in event listener for ${eventType}:`, error);
        }
      });
    }
  }

  /**
   * Remove all listeners for an event type
   */
  public removeAllListeners(eventType?: ViewerEventType): void {
    if (eventType) {
      const callbacks = this.listeners.get(eventType);
      if (callbacks) {
        callbacks.clear();
      }
    } else {
      this.listeners.forEach((callbacks) => callbacks.clear());
    }
  }

  /**
   * Dispose of the event system
   */
  public dispose(): void {
    this.removeAllListeners();
  }
}

// Global event instance
export const viewerEvents = new ViewerEvents();
