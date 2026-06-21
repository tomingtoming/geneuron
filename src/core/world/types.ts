import { Creature } from '../creature/creature';
import { Food } from '../food/food';
import { WorldSettings } from './world';

// Simulation Errors
export class SimulationError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'SimulationError';
  }
}

export class InitializationError extends SimulationError {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'InitializationError';
  }
}

export class ResourceError extends SimulationError {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'ResourceError';
  }
}

export interface PerformanceMetrics {
  renderTime: number;
  updateTime: number;
  physicsTime: number;
  neuralNetworkTime: number;
  frameTime: number;
  memoryUsage: {
    geometries: number;
    textures: number;
    tensors: number;
  };
}

export interface SimulationState {
  isPaused: boolean;
  lastTime: number;
  elapsedTime: number;
  frameCount: number;
  lastFpsUpdate: number;
  currentFps: number;
  generation: number;
  performance: PerformanceMetrics;
}

export interface SimulationControls {
  cleanup: () => void;
  togglePause: () => boolean;
  getStats: () => SimulationStats;
  getPerformanceMetrics: () => PerformanceMetrics;
  setSelectedCreatureCallback: (callback: (creature: Creature | null) => void) => void;
}

export interface SimulationStats {
  fps: number;
  creatureCount: number;
  foodCount: number;
  generation: number;
  elapsedTime: number;
}

export interface WorldContext {
  creatures: Creature[];
  foods: Food[];
  settings: WorldSettings;
  getShortestDistance: (pos1: { x: number; y: number }, pos2: { x: number; y: number }) => {
    dx: number;
    dy: number;
    distance: number;
  };
  wrapPosition: (position: { x: number; y: number }) => { x: number; y: number };
}