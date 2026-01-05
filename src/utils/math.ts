import * as THREE from 'three';

/**
 * Linear interpolation between two values
 */
export function lerp(start: number, end: number, t: number): number {
  return start + (end - start) * t;
}

/**
 * Linear interpolation between two Vector3
 */
export function lerpVector3(
  start: THREE.Vector3,
  end: THREE.Vector3,
  t: number
): THREE.Vector3 {
  return new THREE.Vector3(
    lerp(start.x, end.x, t),
    lerp(start.y, end.y, t),
    lerp(start.z, end.z, t)
  );
}

/**
 * Clamp a value between min and max
 */
export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/**
 * Degrees to radians
 */
export function degToRad(degrees: number): number {
  return degrees * (Math.PI / 180);
}

/**
 * Radians to degrees
 */
export function radToDeg(radians: number): number {
  return radians * (180 / Math.PI);
}

/**
 * Smooth step function for animations
 */
export function smoothStep(t: number): number {
  return t * t * (3 - 2 * t);
}

/**
 * Ease in out cubic
 */
export function easeInOutCubic(t: number): number {
  return t < 0.5
    ? 4 * t * t * t
    : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

// ============================================
// Coordinate Normalization System
// ============================================

/**
 * Configuration for coordinate transformation
 * Used to align BIM models with external reference systems
 */
export interface CoordinateTransformConfig {
  // Translation offset (x, y, z)
  translation: THREE.Vector3;
  // Rotation in degrees (x, y, z) - Euler angles
  rotation: THREE.Vector3;
  // Scale factor (uniform or per-axis)
  scale: THREE.Vector3;
  // Origin point for rotation/scaling
  origin: THREE.Vector3;
}

/**
 * Default transform config (identity - no transformation)
 */
export const DEFAULT_TRANSFORM_CONFIG: CoordinateTransformConfig = {
  translation: new THREE.Vector3(0, 0, 0),
  rotation: new THREE.Vector3(0, 0, 0),
  scale: new THREE.Vector3(1, 1, 1),
  origin: new THREE.Vector3(0, 0, 0),
};

/**
 * CoordinateNormalizer - Handles coordinate transformation for IFC models
 * Non-destructive: applies transformation via matrix, preserving original geometry
 */
export class CoordinateNormalizer {
  private config: CoordinateTransformConfig;
  private transformMatrix: THREE.Matrix4;
  private inverseMatrix: THREE.Matrix4;

  constructor(config: Partial<CoordinateTransformConfig> = {}) {
    this.config = { ...DEFAULT_TRANSFORM_CONFIG, ...config };
    this.transformMatrix = new THREE.Matrix4();
    this.inverseMatrix = new THREE.Matrix4();
    this.updateMatrix();
  }

  /**
   * Update the transformation matrix based on current config
   */
  private updateMatrix(): void {
    const { translation, rotation, scale, origin } = this.config;

    // Create component matrices
    const translationMatrix = new THREE.Matrix4().makeTranslation(
      translation.x,
      translation.y,
      translation.z
    );

    const rotationMatrix = new THREE.Matrix4().makeRotationFromEuler(
      new THREE.Euler(
        degToRad(rotation.x),
        degToRad(rotation.y),
        degToRad(rotation.z),
        'XYZ'
      )
    );

    const scaleMatrix = new THREE.Matrix4().makeScale(scale.x, scale.y, scale.z);

    // Move to origin, apply rotation/scale, move back, then translate
    const toOrigin = new THREE.Matrix4().makeTranslation(-origin.x, -origin.y, -origin.z);
    const fromOrigin = new THREE.Matrix4().makeTranslation(origin.x, origin.y, origin.z);

    // Compose: translate → fromOrigin → scale → rotation → toOrigin
    this.transformMatrix
      .identity()
      .multiply(translationMatrix)
      .multiply(fromOrigin)
      .multiply(rotationMatrix)
      .multiply(scaleMatrix)
      .multiply(toOrigin);

    // Calculate inverse for reverse transformation
    this.inverseMatrix.copy(this.transformMatrix).invert();
  }

  /**
   * Apply transformation to a Three.js object (non-destructive)
   */
  public applyToObject(object: THREE.Object3D): void {
    object.applyMatrix4(this.transformMatrix);
  }

  /**
   * Remove transformation from a Three.js object
   */
  public removeFromObject(object: THREE.Object3D): void {
    object.applyMatrix4(this.inverseMatrix);
  }

  /**
   * Transform a single point
   */
  public transformPoint(point: THREE.Vector3): THREE.Vector3 {
    return point.clone().applyMatrix4(this.transformMatrix);
  }

  /**
   * Inverse transform a point (world → model coordinates)
   */
  public inverseTransformPoint(point: THREE.Vector3): THREE.Vector3 {
    return point.clone().applyMatrix4(this.inverseMatrix);
  }

  /**
   * Update configuration
   */
  public setConfig(config: Partial<CoordinateTransformConfig>): void {
    this.config = { ...this.config, ...config };
    this.updateMatrix();
  }

  /**
   * Get current configuration
   */
  public getConfig(): CoordinateTransformConfig {
    return { ...this.config };
  }

  /**
   * Get the transformation matrix
   */
  public getMatrix(): THREE.Matrix4 {
    return this.transformMatrix.clone();
  }

  /**
   * Reset to identity transformation
   */
  public reset(): void {
    this.config = { ...DEFAULT_TRANSFORM_CONFIG };
    this.updateMatrix();
  }

  /**
   * Create from geo-reference data (common in IFC)
   */
  public static fromGeoReference(
    eastings: number,
    northings: number,
    elevation: number,
    rotation: number = 0
  ): CoordinateNormalizer {
    return new CoordinateNormalizer({
      translation: new THREE.Vector3(-eastings, -elevation, -northings),
      rotation: new THREE.Vector3(0, -rotation, 0),
    });
  }
}
