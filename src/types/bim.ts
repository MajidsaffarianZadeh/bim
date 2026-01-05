import * as THREE from 'three';

// BIM Element Types
export interface BIMElement {
  expressID: number;
  type: string;
  name?: string;
  globalId?: string;
}

// Property Types
export interface PropertyValue {
  name: string;
  value: string | number | boolean;
  type: string;
}

export interface PropertySet {
  name: string;
  properties: PropertyValue[];
}

export interface ElementProperties {
  expressID: number;
  type: string;
  name?: string;
  globalId?: string;
  propertySets: PropertySet[];
}

// Camera State
export interface CameraState {
  position: THREE.Vector3;
  target: THREE.Vector3;
}

// Tour Hotspot
export interface TourHotspot {
  id: string;
  name: string;
  panoramaUrl?: string;
  linkedCameraState: CameraState;
}

// Viewer State
export interface ViewerState {
  selectedElementId: number | null;
  cameraPosition: THREE.Vector3;
  cameraTarget: THREE.Vector3;
  loadedModel: THREE.Object3D | null;
  isLoading: boolean;
}

// Tour State
export interface TourState {
  currentHotspotId: string | null;
  hotspots: TourHotspot[];
  isSyncing: boolean;
}

// IFC Model Info
export interface IFCModelInfo {
  modelId: number;
  name: string;
  path: string;
  mesh: THREE.Object3D;
}

// Selection Event
export interface SelectionEvent {
  expressID: number;
  modelId: number;
  point: THREE.Vector3;
}
