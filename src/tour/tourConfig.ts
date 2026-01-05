import * as THREE from 'three';
import type { TourHotspot } from '../types/bim';

/**
 * Tour Configuration File
 * =========================
 * 
 * This file is used to configure virtual tour hotspots and camera positions.
 * 
 * Each Hotspot includes:
 * - id: Unique identifier (for internal use)
 * - name: Display name
 * - icon: Icon for display (emoji)
 * - panoramaUrl: URL of 360° image (optional)
 * - linkedCameraState:
 *     - position: Camera position (x, y, z)
 *     - target: Point the camera looks at (x, y, z)
 * 
 * Important Note:
 * - Y axis = height (up/down)
 * - X axis = left/right
 * - Z axis = front/back
 */

// ============================================
// Initial Camera Position Settings
// ============================================
export const INITIAL_CAMERA_POSITION = new THREE.Vector3(40, 25, 40);
export const INITIAL_CAMERA_TARGET = new THREE.Vector3(0, 5, 0);

// ============================================
// Tour Hotspots Definition
// ============================================
export const tourHotspots: TourHotspot[] = [
  {
    id: 'lobby',
    name: 'Main Lobby',
    panoramaUrl: '/tour/lobby.jpg',
    linkedCameraState: {
      // Camera inside the lobby
      position: new THREE.Vector3(5, 5, 5),
      target: new THREE.Vector3(0, 3, 0),
    },
  },
  {
    id: 'entrance',
    name: 'Building Entrance',
    panoramaUrl: '/tour/lobby.jpg', // Using lobby.jpg as placeholder
    linkedCameraState: {
      // Camera looks from the front of the building
      position: new THREE.Vector3(0, 8, 35),
      target: new THREE.Vector3(0, 5, 0),
    },
  },
  {
    id: 'office',
    name: 'Office Space',
    panoramaUrl: '/tour/lobby.jpg', // Using lobby.jpg as placeholder
    linkedCameraState: {
      // Side view of office
      position: new THREE.Vector3(-25, 12, 15),
      target: new THREE.Vector3(-5, 6, 0),
    },
  },
  {
    id: 'rooftop',
    name: 'Top View',
    panoramaUrl: '/tour/lobby.jpg', // Using lobby.jpg as placeholder
    linkedCameraState: {
      // Bird's eye view from above
      position: new THREE.Vector3(0, 45, 45),
      target: new THREE.Vector3(0, 5, 0),
    },
  },
  {
    id: 'corner',
    name: 'Northwest Corner',
    panoramaUrl: '/tour/lobby.jpg', // Using lobby.jpg as placeholder
    linkedCameraState: {
      // Corner view
      position: new THREE.Vector3(-30, 15, -25),
      target: new THREE.Vector3(0, 5, 0),
    },
  },
];

// ============================================
// Hotspot Icons
// ============================================
export const hotspotIcons: Record<string, string> = {
  'entrance': '🚪',
  'lobby': '🏛️',
  'office': '💼',
  'rooftop': '🌆',
  'corner': '📐',
};

// ============================================
// Camera Animation Settings
// ============================================
export const CAMERA_ANIMATION_DURATION = 1500; // milliseconds

/**
 * Helper function to create a new Hotspot
 */
export function createHotspot(
  id: string,
  name: string,
  posX: number,
  posY: number,
  posZ: number,
  targetX: number = 0,
  targetY: number = 5,
  targetZ: number = 0
): TourHotspot {
  return {
    id,
    name,
    linkedCameraState: {
      position: new THREE.Vector3(posX, posY, posZ),
      target: new THREE.Vector3(targetX, targetY, targetZ),
    },
  };
}

/**
 * Usage example:
 * 
 * const myHotspot = createHotspot(
 *   'my-point',           // id
 *   'My Point',           // name
 *   20, 10, 30,           // position (x, y, z)
 *   0, 5, 0               // target (x, y, z) - optional
 * );
 */
