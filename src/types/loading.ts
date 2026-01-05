import type { IFCModelInfo } from './bim';

/**
 * Loading Types
 * Shared types for loading operations to avoid circular dependencies
 */

/**
 * Loading configuration options
 */
export interface LoadingOptions {
  /** Timeout in milliseconds (default: 30000) */
  timeout?: number;
  /** Number of retry attempts (default: 3) */
  retryCount?: number;
  /** Delay between retries in ms (default: 1000) */
  retryDelay?: number;
  /** Continue loading other elements if some fail (default: true) */
  partialRecovery?: boolean;
  /** Callback for progress updates */
  onProgress?: (progress: LoadingProgress) => void;
  /** Abort signal for cancellation */
  abortSignal?: AbortSignal;
}

/**
 * Loading progress information
 */
export interface LoadingProgress {
  phase: 'parsing' | 'geometry' | 'materials' | 'complete' | 'error';
  percentage: number;
  message: string;
  elementsLoaded?: number;
  totalElements?: number;
  errors?: LoadingError[];
}

/**
 * Loading error details
 */
export interface LoadingError {
  elementId?: number;
  elementType?: string;
  message: string;
  recoverable: boolean;
}

/**
 * Loading state enum
 */
export enum LoadingState {
  IDLE = 'idle',
  LOADING = 'loading',
  SUCCESS = 'success',
  PARTIAL = 'partial',
  ERROR = 'error',
  CANCELLED = 'cancelled',
}

/**
 * Loading result with detailed status
 */
export interface LoadingResult {
  success: boolean;
  state: LoadingState;
  modelInfo?: IFCModelInfo;
  errors: LoadingError[];
  warnings: string[];
  loadTime: number;
  elementsLoaded: number;
  elementsFailed: number;
}
