import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import * as tf from '@tensorflow/tfjs';
import { createCreature, breedCreatures, Creature, batchUpdateCreatures } from '../creature/creature';
import { createFood, removeFood, Food } from '../food/food';
import { setupWorld } from './world';
import { checkFoodCollisions, checkCreatureCollisions, updatePositions } from '../physics/physics';
import { InitializationError, ResourceError } from './types';
import { NetworkInitializationError } from '../neural/network';

// Track initialization state
let isBackendInitialized = false;

export interface SimulationStats {
  fps: number;
  creatureCount: number;
  foodCount: number;
  generation: number;
  elapsedTime: number;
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

// Performance monitoring state
let performanceMetrics: PerformanceMetrics = {
  renderTime: 0,
  updateTime: 0,
  physicsTime: 0,
  neuralNetworkTime: 0,
  frameTime: 0,
  memoryUsage: {
    geometries: 0,
    textures: 0,
    tensors: 0,
  },
};

function updatePerformanceMetrics(renderer: THREE.WebGLRenderer): void {
  try {
    // Update memory usage
    performanceMetrics.memoryUsage = {
      geometries: renderer.info.memory.geometries,
      textures: renderer.info.memory.textures,
      tensors: tf.memory().numTensors,
    };
  } catch (error) {
    console.error('Error updating performance metrics:', error);
  }
}

// Debug mode flag
const DEBUG = true;

/**
 * Try to initialize TensorFlow.js with the best available backend
 */
async function initializeTensorFlow(): Promise<void> {
  if (isBackendInitialized) return;

  if (DEBUG) console.log('[Debug] Starting TensorFlow.js initialization');
  
  try {
    // First try to initialize with WebGL
    try {
      if (DEBUG) console.log('[Debug] Attempting to initialize WebGL backend');
      
      // Force garbage collection before initialization
      tf.disposeVariables();
      tf.tidy(() => {}); // Clean up any hanging tensors
      
      // Check if WebGL is available
      const canvas = document.createElement('canvas');
      const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
      if (!gl) {
        throw new Error('WebGL not supported in this browser');
      }
      
      await tf.setBackend('webgl');
      await tf.ready();
      
      // Verify WebGL backend is working
      if (tf.getBackend() !== 'webgl') {
        throw new Error('WebGL backend not activated');
      }
      
      // Test tensor operations
      const testTensor = tf.tensor2d([[1, 2], [3, 4]]);
      testTensor.dispose();
      
      if (DEBUG) console.log('[Debug] Successfully initialized WebGL backend');
      isBackendInitialized = true;
      return;
    } catch (webglError) {
      if (DEBUG) {
        console.warn('[Debug] WebGL backend initialization failed:', webglError);
        console.warn('[Debug] WebGL Error Details:', {
          backend: tf.getBackend(),
          memory: tf.memory(),
          error: webglError instanceof Error ? webglError.message : 'Unknown error'
        });
      }

      // Try to recover WebGL context if lost
      const canvas = document.createElement('canvas');
      const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
      if (gl && gl.getExtension('WEBGL_lose_context')) {
        gl.getExtension('WEBGL_lose_context').restoreContext();
      }
    }

    // If WebGL fails, try CPU backend
    try {
      if (DEBUG) console.log('[Debug] Falling back to CPU backend');
      
      // Force garbage collection before trying CPU
      tf.disposeVariables();
      tf.tidy(() => {});
      
      await tf.setBackend('cpu');
      await tf.ready();
      
      // Verify CPU backend is working
      if (!tf.getBackend()) {
        throw new Error('CPU backend not activated');
      }
      
      if (DEBUG) console.log('[Debug] Successfully initialized CPU backend');
      isBackendInitialized = true;
      return;
    } catch (cpuError) {
      if (DEBUG) {
        console.error('[Debug] CPU backend initialization failed:', cpuError);
        console.error('[Debug] CPU Error Details:', {
          backend: tf.getBackend(),
          memory: tf.memory(),
          error: cpuError instanceof Error ? cpuError.message : 'Unknown error'
        });
      }
      throw cpuError;
    }
  } catch (error) {
    if (DEBUG) {
      console.error('[Debug] Failed to initialize TensorFlow.js:', error);
      console.error('[Debug] Environment Details:', {
        backend: tf.getBackend(),
        memory: tf.memory(),
        browserInfo: navigator.userAgent,
        windowDimensions: {
          width: window.innerWidth,
          height: window.innerHeight
        }
      });
    }
    throw new InitializationError('Failed to initialize TensorFlow.js backend', { cause: error });
  }
}

/**
 * Safely dispose of TensorFlow.js resources
 */
function cleanupTensorFlowResources(): void {
  try {
    // Get initial memory stats
    const initialMemory = tf.memory();
    
    // Dispose of all variables
    tf.disposeVariables();
    
    // Force garbage collection of any remaining tensors
    tf.tidy(() => {
      // Empty tidy block to trigger cleanup
    });
    
    // Verify cleanup
    const finalMemory = tf.memory();
    if (finalMemory.numTensors > initialMemory.numTensors * 0.1) {
      console.warn('Potential memory leak: some tensors remain after cleanup');
      console.log('Memory before cleanup:', initialMemory);
      console.log('Memory after cleanup:', finalMemory);
    }
  } catch (error) {
    console.error('Error cleaning up TensorFlow resources:', error);
    throw new ResourceError('Failed to clean up TensorFlow.js resources', { cause: error });
  }
}

/**
 * Safely dispose of Three.js resources
 */
function cleanupThreeJsResources(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  controls: OrbitControls
): void {
  try {
    // Dispose of all scene objects recursively
    scene.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        if (object.geometry) {
          object.geometry.dispose();
        }
        
        if (Array.isArray(object.material)) {
          object.material.forEach(material => {
            if (material.map) material.map.dispose();
            material.dispose();
          });
        } else if (object.material) {
          if (object.material.map) object.material.map.dispose();
          object.material.dispose();
        }
      }
    });

    // Clear scene
    while (scene.children.length > 0) {
      scene.remove(scene.children[0]);
    }

    // Dispose of renderer
    renderer.dispose();
    renderer.forceContextLoss();
    renderer.domElement.remove();

    // Clean up controls
    controls.dispose();
  } catch (error) {
    console.error('Error cleaning up Three.js resources:', error);
    throw new ResourceError('Failed to clean up Three.js resources', { cause: error });
  }
}

/**
 * Initialize and run the simulation
 * @param container HTML element to render the simulation in
 * @returns Object with simulation control functions
 */
export async function initializeSimulation(container: HTMLDivElement) {
  if (DEBUG) console.log('[Debug] Starting simulation initialization');
  
  try {
    // Validate container
    if (!container) {
      throw new InitializationError('Container element is null or undefined');
    }
    
    if (!container.isConnected) {
      throw new InitializationError('Container element is not connected to the DOM');
    }

    if (DEBUG) {
      console.log('[Debug] Container validation:', {
        width: container.clientWidth,
        height: container.clientHeight,
        isVisible: container.offsetParent !== null,
        style: window.getComputedStyle(container)
      });
    }
    
    // Initialize TensorFlow.js first
    await initializeTensorFlow();
    
    // Create Three.js scene with error tracking
    if (DEBUG) console.log('[Debug] Creating Three.js scene');
    
    let scene: THREE.Scene;
    try {
      scene = new THREE.Scene();
      scene.background = new THREE.Color(0x161b33);
      
      if (DEBUG) console.log('[Debug] Scene created successfully');
    } catch (error) {
      throw new InitializationError('Failed to create Three.js scene', { cause: error });
    }
    
    // Add lights with error tracking
    try {
      const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
      scene.add(ambientLight);
      
      const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
      directionalLight.position.set(0, 10, 5);
      scene.add(directionalLight);
      
      if (DEBUG) console.log('[Debug] Lights added successfully');
    } catch (error) {
      throw new InitializationError('Failed to create lights', { cause: error });
    }

    // Get container dimensions with validation
    const containerWidth = container.clientWidth || window.innerWidth;
    const containerHeight = container.clientHeight || window.innerHeight;
    
    if (containerWidth === 0 || containerHeight === 0) {
      throw new InitializationError('Invalid container dimensions: width or height is 0');
    }

    if (DEBUG) {
      console.log('[Debug] Container dimensions:', {
        width: containerWidth,
        height: containerHeight,
        aspectRatio: containerWidth / containerHeight
      });
    }
    
    // Create camera with validation
    let camera: THREE.PerspectiveCamera;
    try {
      camera = new THREE.PerspectiveCamera(
        70,
        containerWidth / containerHeight,
        0.1,
        1000
      );
      camera.position.z = 15;
      
      if (DEBUG) console.log('[Debug] Camera created successfully');
    } catch (error) {
      throw new InitializationError('Failed to create camera', { cause: error });
    }

    // Create renderer with comprehensive error handling
    let renderer: THREE.WebGLRenderer;
    try {
      // Check WebGL support
      const canvas = document.createElement('canvas');
      const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
      if (!gl) {
        throw new Error('WebGL not supported in this browser');
      }

      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
        alpha: true
      });
      
      // Test if WebGL context is working
      if (!renderer.getContext()) {
        throw new Error('WebGL context creation failed');
      }
      
      // Configure renderer
      renderer.setSize(containerWidth, containerHeight);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2)); // Limit pixel ratio for performance
      
      // Clear container
      while (container.firstChild) {
        container.removeChild(container.firstChild);
      }
      
      container.appendChild(renderer.domElement);
      
      if (DEBUG) console.log('[Debug] Renderer initialized successfully');
    } catch (error) {
      if (DEBUG) {
        console.error('[Debug] Renderer creation failed:', error);
        console.error('[Debug] WebGL Info:', {
          isWebGL2: !!canvas.getContext('webgl2'),
          isWebGL1: !!canvas.getContext('webgl'),
          vendor: gl?.getParameter(gl.VENDOR),
          renderer: gl?.getParameter(gl.RENDERER),
          version: gl?.getParameter(gl.VERSION)
        });
      }
      throw new InitializationError('WebGL initialization failed', { cause: error });
    }

    // Add orbit controls
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.screenSpacePanning = true;
    controls.minDistance = 5;
    controls.maxDistance = 50;
    
    // Set camera for top-down 2D view
    controls.enableRotate = false;
    camera.position.set(0, 0, 30); // Increased Z distance for better overview
    camera.lookAt(0, 0, 0);
    camera.up.set(0, 1, 0); // Ensure correct up vector for top-down view
    
    // Initialize world settings
    const world = setupWorld(scene);
    
    // Initialize simulation state
    let isPaused = false;
    let lastTime = 0;
    let elapsedTime = 0;
    let frameCount = 0;
    let lastFpsUpdate = 0;
    let currentFps = 0;
    let generation = 1;
    
    // Initialize creatures and food
    const creatures: Creature[] = [];
    const foods: Food[] = [];
    
    // Initial population
    const INITIAL_CREATURE_COUNT = 20;
    const INITIAL_FOOD_COUNT = 50;
    const WORLD_SIZE = world.settings.size;
    
    // Keep track of active creatures to avoid using disposed ones
    const activeCreatures = new Set<string>();
    
    // Spawn initial creatures (now with Promise.all)
    const creaturePromises = [];
    for (let i = 0; i < INITIAL_CREATURE_COUNT; i++) {
      const x = (Math.random() - 0.5) * WORLD_SIZE;
      const y = (Math.random() - 0.5) * WORLD_SIZE;
      creaturePromises.push(createCreature(scene, { x, y }, 1));
    }
    
    // Wait for all creatures to be created and initialized
    const initialCreatures = await Promise.all(creaturePromises);
    creatures.push(...initialCreatures);
    // Add all initial creatures to active set
    initialCreatures.forEach(creature => activeCreatures.add(creature.id));
    
    // Spawn initial food
    for (let i = 0; i < INITIAL_FOOD_COUNT; i++) {
      const x = (Math.random() - 0.5) * WORLD_SIZE;
      const y = (Math.random() - 0.5) * WORLD_SIZE;
      const food = createFood(scene, { x, y }, world.settings.foodEnergy);
      foods.push(food);
    }
    
    // Selected creature tracking
    let selectedCreature: Creature | null = null;
    let selectedCreatureCallback: ((creature: Creature | null) => void) | null = null;
    
    // Handle window resize
    const handleResize = () => {
      const width = window.innerWidth;
      const height = window.innerHeight;
      
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
    };
    
    // Mouse interaction for selecting creatures
    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2();
    
    const handleMouseDown = (event: MouseEvent) => {
      // Convert mouse position to normalized device coordinates
      mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
      mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;
      
      raycaster.setFromCamera(mouse, camera);
      
      // Check for intersections with creatures
      const meshes = creatures.map(creature => creature.mesh);
      const intersects = raycaster.intersectObjects(meshes);
      
      // Handle right-click to deselect
      if (event.button === 2) {
        if (selectedCreature) {
          // Reset color of previously selected creature
          const material = selectedCreature.mesh.material as THREE.MeshStandardMaterial;
          material.color.setHex(selectedCreature.color);
        }
        
        if (selectedCreatureCallback) {
          selectedCreatureCallback(null);
        }
        selectedCreature = null;
        return;
      }
      
      // Left click to select
      if (intersects.length > 0) {
        const selectedMesh = intersects[0].object;
        const newSelectedCreature = creatures.find(creature => creature.mesh === selectedMesh) || null;
        
        // Reset color of previously selected creature
        if (selectedCreature) {
          const material = selectedCreature.mesh.material as THREE.MeshStandardMaterial;
          material.color.setHex(selectedCreature.color);
        }
        
        // Highlight newly selected creature
        if (newSelectedCreature) {
          const material = newSelectedCreature.mesh.material as THREE.MeshStandardMaterial;
          material.color.setHex(0xffff00); // Yellow highlight
        }
        
        if (newSelectedCreature && selectedCreatureCallback) {
          selectedCreatureCallback(newSelectedCreature);
        }
        selectedCreature = newSelectedCreature;
      }
    };
    
    // Keyboard controls
    const handleKeyDown = (event: KeyboardEvent) => {
      switch (event.key) {
        case ' ':
          // Space: Toggle pause
          togglePause();
          break;
        case 'r':
        case 'R':
          // R: Reset camera to top-down view
          camera.position.set(0, 0, 30);
          camera.lookAt(0, 0, 0);
          break;
      }
    };
    
    // Add event listeners
    window.addEventListener('resize', handleResize);
    renderer.domElement.addEventListener('mousedown', handleMouseDown);
    renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('keydown', handleKeyDown);
    
    // Function to find the most fit creatures
    const findMostFitCreatures = (count: number): Creature[] => {
      const livingCreatures = creatures.filter(c => !c.isDead && activeCreatures.has(c.id));
      livingCreatures.sort((a, b) => b.fitness - a.fitness);
      return livingCreatures.slice(0, count);
    };
    
    // Function to dispose of dead creatures safely
    const disposeDeadCreatures = () => {
      const deadCreatures = creatures.filter(c => c.isDead);
      
      for (const creature of deadCreatures) {
        // Only dispose if it's still in our active set
        if (activeCreatures.has(creature.id)) {
          try {
            creature.dispose();
            activeCreatures.delete(creature.id);
          } catch (error) {
            console.error(`Error disposing creature ${creature.id}:`, error);
          }
        }
      }
    };
    
    // Function to spawn new generation of creatures
    const spawnNewGeneration = async () => {
      // Increment generation counter
      generation++;
      console.log(`Spawning generation ${generation}`);
      
      // Dispose dead creatures first
      disposeDeadCreatures();
      
      // Find the most fit creatures to use as parents
      const survivors = findMostFitCreatures(5);
      if (survivors.length < 2) {
        console.log('Not enough survivors for breeding, creating new random creatures');
        // Not enough survivors, create new random creatures
        const newCreaturePromises = [];
        for (let i = 0; i < INITIAL_CREATURE_COUNT; i++) {
          const x = (Math.random() - 0.5) * WORLD_SIZE;
          const y = (Math.random() - 0.5) * WORLD_SIZE;
          newCreaturePromises.push(createCreature(scene, { x, y }, generation));
        }
        const newCreatures = await Promise.all(newCreaturePromises);
        creatures.push(...newCreatures);
        return;
      }
      
      // Breed new generation
      const newGeneration: Creature[] = [];
      
      // Keep the survivors
      survivors.forEach(survivor => {
        // Reset survivor stats for new generation
        survivor.age = 0;
        survivor.energy = survivor.maxEnergy * 0.8;
        survivor.children = 0;
        newGeneration.push(survivor);
      });
      
      // Breed until we reach target population
      const breedingPromises = [];
      while (newGeneration.length + breedingPromises.length < INITIAL_CREATURE_COUNT) {
        // Pick two random parents from the survivors
        const parent1 = survivors[Math.floor(Math.random() * survivors.length)];
        const parent2 = survivors[Math.floor(Math.random() * survivors.length)];
        
        if (parent1 !== parent2) {
          try {
            // Random position for the child
            const x = (Math.random() - 0.5) * WORLD_SIZE;
            const y = (Math.random() - 0.5) * WORLD_SIZE;
            const childPromise = breedCreatures(scene, parent1, parent2, { x, y });
            breedingPromises.push(childPromise);
          } catch (error) {
            console.error('Error breeding creatures:', error);
            // If breeding fails, create a random creature instead
            const x = (Math.random() - 0.5) * WORLD_SIZE;
            const y = (Math.random() - 0.5) * WORLD_SIZE;
            const randomCreaturePromise = createCreature(scene, { x, y }, generation);
            breedingPromises.push(randomCreaturePromise);
          }
        }
      }
      
      // Wait for all breeding to complete
      const newCreatures = (await Promise.all(breedingPromises)).filter((creature): creature is Creature => creature !== null);
      newGeneration.push(...newCreatures);
      
      // Remove old dead creatures that we haven't already disposed
      for (const creature of creatures) {
        if (creature.isDead && activeCreatures.has(creature.id)) {
          try {
            creature.dispose();
            activeCreatures.delete(creature.id);
          } catch (error) {
            console.error(`Error disposing creature ${creature.id}:`, error);
          }
        }
      }
      
      // Replace creatures array with new generation
      creatures.length = 0;
      creatures.push(...newGeneration);
      
      console.log(`New generation ${generation} spawned with ${creatures.length} creatures`);
    };
    
    // Animation loop with performance monitoring
    const animate = async (time: number) => {
      const frameStartTime = performance.now();
      
      requestAnimationFrame(animate);
      
      // Calculate delta time and update FPS
      const delta = Math.min((time - lastTime) / 1000, 0.1);
      lastTime = time;
      
      frameCount++;
      if (time - lastFpsUpdate > 1000) {
        currentFps = Math.round(frameCount / ((time - lastFpsUpdate) / 1000));
        frameCount = 0;
        lastFpsUpdate = time;
      }
      
      // Update controls
      controls.update();
      
      // Update simulation if not paused
      if (!isPaused) {
        const updateStartTime = performance.now();
        
        elapsedTime += delta;
        
        // Update creatures in batches
        const physicsStartTime = performance.now();
        const livingCreatures = creatures.filter(c => !c.isDead && activeCreatures.has(c.id));
        
        // Batch update creatures
        batchUpdateCreatures(
          livingCreatures,
          {
            creatures: livingCreatures,
            foods: foods.filter(f => !f.isConsumed),
            settings: world.settings,
            getShortestDistance: world.getShortestDistance,
            wrapPosition: world.wrapPosition
          },
          delta,
          scene
        );
        
        performanceMetrics.physicsTime = performance.now() - physicsStartTime;
        
        // Check collisions between creatures
        checkCreatureCollisions(livingCreatures, world.settings.size);
        
        // Remove consumed food
        const remainingFoods = foods.filter(food => !food.isConsumed);
        foods.length = 0;
        foods.push(...remainingFoods);
        
        // Spawn new food
        if (foods.length < world.settings.maxFoodCount && Math.random() < world.settings.foodSpawnRate * delta) {
          const x = (Math.random() - 0.5) * WORLD_SIZE;
          const y = (Math.random() - 0.5) * WORLD_SIZE;
          const food = createFood(scene, { x, y }, world.settings.foodEnergy);
          foods.push(food);
        }
        
        // Handle reproduction in batches
        const readyToReproduce = livingCreatures.filter(creature => 
          creature.energy > creature.maxEnergy * 0.6 &&
          Math.random() < 0.01 * delta
        );
        
        for (const parent of readyToReproduce) {
          // Find closest potential mate
          const potentialMates = livingCreatures.filter(c => 
            c !== parent &&
            c.energy > c.maxEnergy * 0.6
          );
          
          const mate = potentialMates.reduce((closest, current) => {
            const distance = world.getShortestDistance(parent.position, current.position).distance;
            if (distance < 3 && (!closest || distance < world.getShortestDistance(parent.position, closest.position).distance)) {
              return current;
            }
            return closest;
          }, null as Creature | null);
          
          if (mate) {
            try {
              parent.energy *= 0.7;
              mate.energy *= 0.7;
              parent.children++;
              mate.children++;
              
              const childX = parent.position.x + (Math.random() * 2 - 1);
              const childY = parent.position.y + (Math.random() * 2 - 1);
              
              const child = await breedCreatures(scene, parent, mate, { x: childX, y: childY });
              if (child) {
                creatures.push(child);
                activeCreatures.add(child.id);
              }
            } catch (error) {
              console.error('Error during reproduction:', error);
            }
          }
        }
        
        // Handle dead creatures and cleanup
        for (const creature of creatures) {
          if (creature.isDead && activeCreatures.has(creature.id)) {
            const material = creature.mesh.material as THREE.MeshStandardMaterial;
            material.opacity = 0.3;
            material.transparent = true;
          }
        }
        
        // Periodic cleanup
        if (Math.random() < 0.01) {
          disposeDeadCreatures();
        }
        
        // Check population and spawn new generation if needed
        if (livingCreatures.length < INITIAL_CREATURE_COUNT / 3) {
          await spawnNewGeneration();
        }
        
        // Update camera focus on selected creature
        if (selectedCreature) {
          if (selectedCreature.isDead || !activeCreatures.has(selectedCreature.id)) {
            if (selectedCreatureCallback) {
              selectedCreatureCallback(null);
            }
            selectedCreature = null;
          } else {
            camera.position.set(
              selectedCreature.position.x,
              selectedCreature.position.y,
              camera.position.z
            );
            controls.target.set(selectedCreature.position.x, selectedCreature.position.y, 0);
          }
        }
        
        performanceMetrics.updateTime = performance.now() - updateStartTime;
      }
      
      // Render scene with timing
      const renderStartTime = performance.now();
      renderer.render(scene, camera);
      performanceMetrics.renderTime = performance.now() - renderStartTime;
      
      // Update overall frame time and performance metrics
      performanceMetrics.frameTime = performance.now() - frameStartTime;
      updatePerformanceMetrics(renderer);
    };

    // Start animation loop
    animate(0);
    
    // Cleanup function
    const cleanup = () => {
      console.log('Cleaning up simulation resources');
      
      // Remove event listeners first
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('mousedown', handleMouseDown);
      renderer.domElement.removeEventListener('contextmenu', (e) => e.preventDefault());
      window.removeEventListener('keydown', handleKeyDown);
      
      // Dispose of creatures
      for (const creature of creatures) {
        if (activeCreatures.has(creature.id)) {
          try {
            creature.dispose();
            activeCreatures.delete(creature.id);
          } catch (error) {
            console.error(`Error disposing creature ${creature.id}:`, error);
          }
        }
      }
      
      // Remove food
      for (const food of foods) {
        removeFood(food, scene);
      }
      
      // Clean up Three.js resources
      cleanupThreeJsResources(scene, renderer, controls);
      
      // Clean up TensorFlow.js resources
      cleanupTensorFlowResources();
    };
    
    // Toggle pause function
    const togglePause = () => {
      isPaused = !isPaused;
      return isPaused;
    };
    
    // Get stats function
    const getStats = (): SimulationStats => {
      return {
        fps: currentFps,
        creatureCount: creatures.filter(c => !c.isDead && activeCreatures.has(c.id)).length,
        foodCount: foods.filter(f => !f.isConsumed).length,
        generation,
        elapsedTime,
      };
    };
    
    return {
      cleanup,
      togglePause,
      getStats,
      getPerformanceMetrics: () => ({ ...performanceMetrics }),
      setSelectedCreatureCallback: (callback: (creature: Creature | null) => void) => {
        selectedCreatureCallback = callback;
        // If there's already a selected creature, call the callback immediately
        if (selectedCreature) {
          callback(selectedCreature);
        }
      }
    };
  } catch (error) {
    if (DEBUG) {
      console.error('[Debug] Simulation initialization failed:', error);
      console.error('[Debug] Error details:', {
        name: error.name,
        message: error.message,
        cause: error.cause,
        stack: error.stack
      });
    }
    
    // Ensure proper error propagation with context
    if (error instanceof NetworkInitializationError ||
        error instanceof InitializationError ||
        error instanceof ResourceError) {
      throw error;
    }
    throw new InitializationError('Failed to initialize simulation', { cause: error });
  }
}