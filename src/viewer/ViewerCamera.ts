import * as THREE from 'three';

/**
 * ViewerCamera - Manages camera state and transitions
 */
export class ViewerCamera {
  public camera: THREE.PerspectiveCamera;
  private targetPosition: THREE.Vector3 = new THREE.Vector3();
  private targetLookAt: THREE.Vector3 = new THREE.Vector3();
  private isAnimating: boolean = false;
  private animationDuration: number = 1000; // ms
  private animationStart: number = 0;
  private startPosition: THREE.Vector3 = new THREE.Vector3();
  private startLookAt: THREE.Vector3 = new THREE.Vector3();

  constructor(camera: THREE.PerspectiveCamera) {
    this.camera = camera;
    this.targetLookAt.set(0, 0, 0);
  }

  /**
   * Animate camera to a new position and target
   */
  public animateTo(
    position: THREE.Vector3,
    lookAt: THREE.Vector3,
    duration: number = 1000
  ): Promise<void> {
    return new Promise((resolve) => {
      this.startPosition.copy(this.camera.position);
      this.startLookAt.copy(this.targetLookAt);
      this.targetPosition.copy(position);
      this.targetLookAt.copy(lookAt);
      this.animationDuration = duration;
      this.animationStart = performance.now();
      this.isAnimating = true;

      const checkComplete = (): void => {
        if (!this.isAnimating) {
          resolve();
        } else {
          requestAnimationFrame(checkComplete);
        }
      };
      checkComplete();
    });
  }

  /**
   * Update camera animation (call this each frame)
   */
  public update(): void {
    if (!this.isAnimating) return;

    const elapsed = performance.now() - this.animationStart;
    const progress = Math.min(elapsed / this.animationDuration, 1);
    
    // Ease in out cubic
    const t = progress < 0.5
      ? 4 * progress * progress * progress
      : 1 - Math.pow(-2 * progress + 2, 3) / 2;

    // Interpolate position
    this.camera.position.lerpVectors(this.startPosition, this.targetPosition, t);
    
    // Interpolate look at
    const currentLookAt = new THREE.Vector3().lerpVectors(
      this.startLookAt,
      this.targetLookAt,
      t
    );
    this.camera.lookAt(currentLookAt);

    if (progress >= 1) {
      this.isAnimating = false;
    }
  }

  /**
   * Set camera position immediately
   */
  public setPosition(position: THREE.Vector3): void {
    this.camera.position.copy(position);
  }

  /**
   * Set camera look at immediately
   */
  public setLookAt(target: THREE.Vector3): void {
    this.targetLookAt.copy(target);
    this.camera.lookAt(target);
  }

  /**
   * Get current camera position
   */
  public getPosition(): THREE.Vector3 {
    return this.camera.position.clone();
  }

  /**
   * Get current look at target
   */
  public getLookAt(): THREE.Vector3 {
    return this.targetLookAt.clone();
  }

  /**
   * Check if camera is currently animating
   */
  public isCurrentlyAnimating(): boolean {
    return this.isAnimating;
  }

  /**
   * Stop current animation
   */
  public stopAnimation(): void {
    this.isAnimating = false;
  }
}
