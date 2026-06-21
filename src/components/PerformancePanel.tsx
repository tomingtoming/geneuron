import React, { useEffect, useState } from 'react';
import { PerformanceMetrics } from '../core/world/types';

interface PerformancePanelProps {
  metrics: PerformanceMetrics;
}

const PerformancePanel: React.FC<PerformancePanelProps> = ({ metrics }) => {
  const [showDetails, setShowDetails] = useState(false);

  return (
    <div className="performance-panel">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h3>Performance</h3>
        <button onClick={() => setShowDetails(!showDetails)}>
          {showDetails ? 'Less Info' : 'More Info'}
        </button>
      </div>
      
      <div>
        <p><strong>Frame Time:</strong> {metrics.frameTime.toFixed(2)}ms</p>
        {showDetails && (
          <>
            <h4>Timings</h4>
            <p><strong>Render:</strong> {metrics.renderTime.toFixed(2)}ms</p>
            <p><strong>Update:</strong> {metrics.updateTime.toFixed(2)}ms</p>
            <p><strong>Physics:</strong> {metrics.physicsTime.toFixed(2)}ms</p>
            <p><strong>Neural Net:</strong> {metrics.neuralNetworkTime.toFixed(2)}ms</p>
            
            <h4>Memory Usage</h4>
            <p><strong>Geometries:</strong> {metrics.memoryUsage.geometries}</p>
            <p><strong>Textures:</strong> {metrics.memoryUsage.textures}</p>
            <p><strong>Tensors:</strong> {metrics.memoryUsage.tensors}</p>
          </>
        )}
      </div>
    </div>
  );
};

export default PerformancePanel;