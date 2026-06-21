import { useEffect, useRef, useState, useLayoutEffect } from 'react';
import { initializeSimulation } from './core/world/simulation';
import { SimulationControls, SimulationStats, PerformanceMetrics } from './core/world/types';
import { Creature } from './core/creature/creature';
import ControlsPanel from './components/ControlsPanel';
import StatsPanel from './components/StatsPanel';
import CreatureInfo from './components/CreatureInfo';
import PerformancePanel from './components/PerformancePanel';

type SelectedCreature = Pick<Creature, 
  'id' | 
  'age' | 
  'energy' | 
  'generation' | 
  'position' | 
  'velocity' | 
  'rotation' | 
  'fitness' | 
  'children'
> & {
  brain: {
    inputSize: number;
    outputSize: number;
    hiddenLayers: number[];
  };
};

const defaultPerformanceMetrics: PerformanceMetrics = {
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

function App() {
  const canvasRef = useRef<HTMLDivElement>(null);
  const simulationRef = useRef<SimulationControls | null>(null);
  const initializationAttempted = useRef<boolean>(false);
  const initializationPromise = useRef<Promise<SimulationControls> | null>(null);
  const [isPaused, setIsPaused] = useState(false);
  const [isInitializing, setIsInitializing] = useState(true);
  const [initError, setInitError] = useState<string | null>(null);
  const [stats, setStats] = useState<SimulationStats>({
    fps: 0,
    creatureCount: 0,
    foodCount: 0,
    generation: 0,
    elapsedTime: 0,
  });
  const [selectedCreature, setSelectedCreature] = useState<SelectedCreature | null>(null);
  const [simulationParams, setSimulationParams] = useState({
    mutationRate: 0.05,
    foodSpawnRate: 0.5
  });
  const [performanceMetrics, setPerformanceMetrics] = useState<PerformanceMetrics>(defaultPerformanceMetrics);

  // Ensure canvas container is mounted before initializing
  useLayoutEffect(() => {
    // Remove unused destructuring
    if (canvasRef.current) {
      canvasRef.current.getBoundingClientRect();
    }
  }, []);

  useEffect(() => {
    // Prevent double initialization in strict mode
    if (initializationAttempted.current) {
      return;
    }

    if (!canvasRef.current) {
      console.warn('Canvas container not mounted yet');
      return;
    }

    const initSimulation = async () => {
      try {
        // If initialization is already in progress, wait for it
        if (initializationPromise.current) {
          return await initializationPromise.current;
        }

        console.log('Starting simulation initialization');
        setIsInitializing(true);
        setInitError(null); // Clear any previous errors
        initializationAttempted.current = true;

        // Create initialization promise
        initializationPromise.current = (async () => {
          const simulation = await initializeSimulation(canvasRef.current!);
          console.log('Simulation initialized successfully');
          
          simulationRef.current = simulation;
          
          // Set the callback to update the selected creature
          simulation.setSelectedCreatureCallback((creature) => {
            setSelectedCreature(creature);
          });
          
          setIsInitializing(false);
          return simulation;
        })();

        await initializationPromise.current;
      } catch (error) {
        console.error('Failed to initialize simulation:', error);
        
        // Construct a more detailed error message
        let errorMessage = 'Failed to initialize simulation';
        if (error instanceof Error) {
          errorMessage = `${error.name}: ${error.message}`;
          if (error.cause) {
            const cause = error.cause as Error;
            errorMessage += `\nCause: ${cause.message}`;
          }
        }
        
        setInitError(errorMessage);
        setIsInitializing(false);
        initializationAttempted.current = false; // Allow retry on error
        initializationPromise.current = null;
      }
    };

    // Start initialization
    initSimulation().catch(error => {
      console.error('Unhandled error during initialization:', error);
    });
    
    // Stats update interval
    const statsInterval = setInterval(() => {
      if (simulationRef.current) {
        setStats(simulationRef.current.getStats());
      }
    }, 1000);

    // Add performance monitoring interval
    const performanceInterval = setInterval(() => {
      if (simulationRef.current) {
        setPerformanceMetrics(simulationRef.current.getPerformanceMetrics());
      }
    }, 1000);
    
    return () => {
      clearInterval(statsInterval);
      clearInterval(performanceInterval);
      if (simulationRef.current) {
        simulationRef.current.cleanup();
        simulationRef.current = null;
      }
      initializationAttempted.current = false;
      initializationPromise.current = null;
    };
  }, []);

  const handleTogglePause = () => {
    if (simulationRef.current) {
      const newPauseState = simulationRef.current.togglePause();
      setIsPaused(newPauseState);
    }
  };

  const handleReset = () => {
    // Reset simulation by reloading the page
    window.location.reload();
  };

  const handleMutationRateChange = (value: number) => {
    setSimulationParams(prev => ({
      ...prev,
      mutationRate: value
    }));
    // Update simulation parameters would go here when implemented
  };

  const handleFoodSpawnRateChange = (value: number) => {
    setSimulationParams(prev => ({
      ...prev,
      foodSpawnRate: value
    }));
    // Update simulation parameters would go here when implemented
  };

  return (
    <div style={{ width: '100%', height: '100%', position: 'relative' }}>
      <div ref={canvasRef} className="canvas-container" />
      {isInitializing ? (
        <div className="loading" style={{ 
          position: 'absolute',
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          padding: '20px',
          textAlign: 'center',
          color: '#666',
          backgroundColor: 'rgba(0, 0, 0, 0.7)',
          borderRadius: '8px',
          zIndex: 10
        }}>
          <div>Initializing simulation...</div>
          <div style={{ fontSize: '0.8em', marginTop: '10px', color: '#999' }}>
            Configuring WebGL and TensorFlow.js...
          </div>
        </div>
      ) : initError ? (
        <div className="error" style={{ 
          position: 'absolute',
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          padding: '20px',
          textAlign: 'left',
          color: '#ff4444',
          backgroundColor: 'rgba(0, 0, 0, 0.85)',
          borderRadius: '8px',
          zIndex: 10,
          maxWidth: '80%',
          whiteSpace: 'pre-wrap'
        }}>
          <div style={{ marginBottom: '10px' }}>Initialization Error:</div>
          <div style={{ fontFamily: 'monospace', fontSize: '0.9em' }}>{initError}</div>
          <button 
            onClick={() => {
              setInitError(null);
              setIsInitializing(true);
              initializationAttempted.current = false;
            }}
            style={{
              marginTop: '15px',
              padding: '8px 16px',
              border: 'none',
              borderRadius: '4px',
              backgroundColor: '#4a90e2',
              color: 'white',
              cursor: 'pointer'
            }}
          >
            Retry Initialization
          </button>
          <div style={{ 
            fontSize: '0.8em', 
            marginTop: '10px', 
            color: '#999',
            fontStyle: 'italic' 
          }}>
            If the error persists, try refreshing the page or check browser compatibility.
          </div>
        </div>
      ) : (
        <div className="ui-container" style={{}} data-testid="ui-container">
          <StatsPanel stats={stats} />
          <PerformancePanel metrics={performanceMetrics} />
          <ControlsPanel 
            isPaused={isPaused} 
            onTogglePause={handleTogglePause}
            onReset={handleReset}
            mutationRate={simulationParams.mutationRate}
            foodSpawnRate={simulationParams.foodSpawnRate}
            onMutationRateChange={handleMutationRateChange}
            onFoodSpawnRateChange={handleFoodSpawnRateChange}
          />
          {selectedCreature ? (
            <CreatureInfo creature={selectedCreature} />
          ) : null}
        </div>
      )}
    </div>
  );
}

export default App;