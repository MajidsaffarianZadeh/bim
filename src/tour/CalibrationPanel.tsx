import React, { useState, useCallback } from 'react';
import { useCalibrationStore, CalibrationPoint } from './CalibrationSystem';
import { useTourStore } from '../state/tourStore';

interface CalibrationPanelProps {
  className?: string;
  onNavigateTour?: (yaw: number, pitch: number, distance?: number) => void;
  onNavigateBim?: (yaw: number, pitch: number, distance?: number) => void;
}

/**
 * CalibrationPanel - Horizontal toolbar for BIM-Tour calibration
 */
export const CalibrationPanel: React.FC<CalibrationPanelProps> = ({ 
  className,
  onNavigateTour,
  onNavigateBim,
}) => {
  const [newPointName, setNewPointName] = useState('');
  const [showPoints, setShowPoints] = useState(false);
  
  const {
    calibrationPoints,
    activeCalibrationId,
    isSyncEnabled,
    syncDirection,
    currentBimOrientation,
    currentTourOrientation,
    removeCalibrationPoint,
    setActiveCalibration,
    setSyncEnabled,
    setSyncDirection,
    captureCalibrationPoint,
    clearAllCalibrations,
    goToCalibrationPoint: storeGoToPoint,
  } = useCalibrationStore();
  
  const { currentHotspotId } = useTourStore();
  
  // Navigate to a calibration point's saved positions
  const goToCalibrationPoint = useCallback((point: CalibrationPoint) => {
    // Update store state
    storeGoToPoint(point.id);
    
    // Navigate Tour viewer
    if (onNavigateTour) {
      onNavigateTour(
        point.tourOrientation.yaw,
        point.tourOrientation.pitch,
        point.tourOrientation.distance
      );
    }
    
    // Navigate BIM viewer
    if (onNavigateBim) {
      onNavigateBim(
        point.bimOrientation.yaw,
        point.bimOrientation.pitch,
        point.bimOrientation.distance
      );
    }
  }, [storeGoToPoint, onNavigateTour, onNavigateBim]);
  
  // Capture current positions as new calibration point
  const handleCapture = useCallback(() => {
    const name = newPointName.trim() || `Point ${calibrationPoints.length + 1}`;
    captureCalibrationPoint(name, currentHotspotId || undefined);
    setNewPointName('');
  }, [newPointName, calibrationPoints.length, captureCalibrationPoint, currentHotspotId]);
  
  // Format angle for display
  const formatAngle = (radians: number): string => {
    const degrees = (radians * 180) / Math.PI;
    return `${degrees.toFixed(0)}°`;
  };
  
  return (
    <div className={className} style={styles.container}>
      {/* Compact Toolbar */}
      <div style={styles.toolbar}>
        {/* Current Orientations */}
        <div style={styles.orientationSection}>
          <div style={styles.orientationItem}>
            <span style={styles.orientationLabel}>🎥 Tour</span>
            <span style={styles.orientationValue}>
              {formatAngle(currentTourOrientation.yaw)} / {formatAngle(currentTourOrientation.pitch)}
            </span>
          </div>
          <div style={styles.orientationItem}>
            <span style={styles.orientationLabel}>🏗️ BIM</span>
            <span style={styles.orientationValue}>
              {formatAngle(currentBimOrientation.yaw)} / {formatAngle(currentBimOrientation.pitch)}
            </span>
          </div>
        </div>
        
        <div style={styles.divider} />
        
        {/* Capture Section */}
        <div style={styles.captureSection}>
          <input
            type="text"
            placeholder="Point name..."
            value={newPointName}
            onChange={(e) => setNewPointName(e.target.value)}
            style={styles.input}
          />
          <button onClick={handleCapture} style={styles.captureButton}>
            📍 Capture
          </button>
        </div>
        
        <div style={styles.divider} />
        
        {/* Sync Controls */}
        <div style={styles.syncSection}>
          <button
            onClick={() => setSyncEnabled(!isSyncEnabled)}
            style={{
              ...styles.syncButton,
              backgroundColor: isSyncEnabled ? '#4caf50' : '#555',
            }}
          >
            🔗 Sync {isSyncEnabled ? 'ON' : 'OFF'}
          </button>
          
          {isSyncEnabled && (
            <div style={styles.directionButtons}>
              <button
                onClick={() => setSyncDirection('tour-to-bim')}
                style={{
                  ...styles.directionButton,
                  backgroundColor: syncDirection === 'tour-to-bim' ? '#0066cc' : '#444',
                }}
                title="Tour controls BIM"
              >
                🎥→🏗️
              </button>
              <button
                onClick={() => setSyncDirection('bim-to-tour')}
                style={{
                  ...styles.directionButton,
                  backgroundColor: syncDirection === 'bim-to-tour' ? '#0066cc' : '#444',
                }}
                title="BIM controls Tour"
              >
                🏗️→🎥
              </button>
            </div>
          )}
        </div>
        
        <div style={styles.divider} />
        
        {/* Saved Points Toggle */}
        <div style={styles.pointsSection}>
          <button
            onClick={() => setShowPoints(!showPoints)}
            style={{
              ...styles.pointsButton,
              backgroundColor: showPoints ? '#333' : 'transparent',
            }}
          >
            📋 Points ({calibrationPoints.length})
            <span style={styles.toggleArrow}>{showPoints ? '▲' : '▼'}</span>
          </button>
        </div>
      </div>
      
      {/* Expanded Points List */}
      {showPoints && calibrationPoints.length > 0 && (
        <div style={styles.pointsDropdown}>
          <div style={styles.pointsHeader}>
            <span>Saved Calibration Points</span>
            <button onClick={clearAllCalibrations} style={styles.clearButton}>
              Clear All
            </button>
          </div>
          <div style={styles.pointsList}>
            {calibrationPoints.map((point) => (
              <div
                key={point.id}
                style={{
                  ...styles.pointItem,
                  backgroundColor: point.id === activeCalibrationId ? 'rgba(76, 175, 80, 0.2)' : 'rgba(255, 255, 255, 0.05)',
                  borderColor: point.id === activeCalibrationId ? '#4caf50' : 'transparent',
                }}
              >
                <div style={styles.pointInfo}>
                  <span style={styles.pointName}>{point.name}</span>
                  <span style={styles.pointOffset}>
                    Δ {formatAngle(point.offset.yaw)} / {formatAngle(point.offset.pitch)}
                  </span>
                  {point.hotspotId && (
                    <span style={styles.pointHotspot}>📍 {point.hotspotId}</span>
                  )}
                </div>
                <div style={styles.pointActions}>
                  <button
                    onClick={() => goToCalibrationPoint(point)}
                    style={styles.goButton}
                    title="Go to this position"
                  >
                    📍 Go
                  </button>
                  <button
                    onClick={() => setActiveCalibration(point.id)}
                    style={{
                      ...styles.actionButton,
                      backgroundColor: point.id === activeCalibrationId ? '#4caf50' : 'transparent',
                    }}
                    title="Use as base for sync"
                  >
                    {point.id === activeCalibrationId ? '✓' : '○'}
                  </button>
                  <button
                    onClick={() => removeCalibrationPoint(point.id)}
                    style={styles.actionButton}
                    title="Remove"
                  >
                    ×
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

const styles: Record<string, React.CSSProperties> = {
  container: {
    backgroundColor: 'rgba(0, 0, 0, 0.9)',
    borderRadius: '8px',
    border: '1px solid rgba(255, 255, 255, 0.15)',
    boxShadow: '0 4px 16px rgba(0, 0, 0, 0.4)',
    minWidth: 700,
  },
  toolbar: {
    display: 'flex',
    alignItems: 'center',
    padding: '8px 12px',
    gap: '12px',
  },
  orientationSection: {
    display: 'flex',
    gap: '16px',
  },
  orientationItem: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '2px',
  },
  orientationLabel: {
    fontSize: '10px',
    color: 'rgba(255, 255, 255, 0.5)',
  },
  orientationValue: {
    fontSize: '12px',
    fontWeight: 600,
    color: '#fff',
    fontFamily: 'monospace',
  },
  divider: {
    width: '1px',
    height: '32px',
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
  },
  captureSection: {
    display: 'flex',
    gap: '6px',
  },
  input: {
    width: '120px',
    padding: '6px 10px',
    fontSize: '12px',
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    border: '1px solid rgba(255, 255, 255, 0.2)',
    borderRadius: '4px',
    color: '#fff',
    outline: 'none',
  },
  captureButton: {
    padding: '6px 12px',
    fontSize: '12px',
    fontWeight: 500,
    backgroundColor: '#4a90a4',
    color: '#fff',
    border: 'none',
    borderRadius: '4px',
    cursor: 'pointer',
    whiteSpace: 'nowrap',
  },
  syncSection: {
    display: 'flex',
    gap: '8px',
    alignItems: 'center',
  },
  syncButton: {
    padding: '6px 12px',
    fontSize: '12px',
    fontWeight: 600,
    color: '#fff',
    border: 'none',
    borderRadius: '4px',
    cursor: 'pointer',
  },
  directionButtons: {
    display: 'flex',
    gap: '4px',
  },
  directionButton: {
    padding: '6px 10px',
    fontSize: '11px',
    color: '#fff',
    border: 'none',
    borderRadius: '4px',
    cursor: 'pointer',
  },
  pointsSection: {
    marginLeft: 'auto',
  },
  pointsButton: {
    padding: '6px 12px',
    fontSize: '12px',
    color: '#fff',
    backgroundColor: 'transparent',
    border: '1px solid rgba(255, 255, 255, 0.2)',
    borderRadius: '4px',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
  },
  toggleArrow: {
    fontSize: '10px',
    color: 'rgba(255, 255, 255, 0.5)',
  },
  pointsDropdown: {
    borderTop: '1px solid rgba(255, 255, 255, 0.1)',
    padding: '8px 12px',
    maxHeight: '200px',
    overflowY: 'auto',
  },
  pointsHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: '8px',
    fontSize: '11px',
    color: 'rgba(255, 255, 255, 0.6)',
  },
  clearButton: {
    padding: '2px 8px',
    fontSize: '10px',
    backgroundColor: 'transparent',
    color: '#f44336',
    border: '1px solid #f44336',
    borderRadius: '4px',
    cursor: 'pointer',
  },
  pointsList: {
    display: 'flex',
    flexDirection: 'column',
    gap: '4px',
  },
  pointItem: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '6px 10px',
    borderRadius: '4px',
    border: '1px solid transparent',
  },
  pointInfo: {
    display: 'flex',
    gap: '12px',
    alignItems: 'center',
  },
  pointName: {
    fontSize: '12px',
    fontWeight: 500,
    color: '#fff',
  },
  pointOffset: {
    fontSize: '11px',
    color: 'rgba(255, 255, 255, 0.5)',
    fontFamily: 'monospace',
  },
  pointHotspot: {
    fontSize: '10px',
    color: 'rgba(100, 200, 255, 0.8)',
    fontFamily: 'monospace',
  },
  pointActions: {
    display: 'flex',
    gap: '4px',
  },
  actionButton: {
    width: '22px',
    height: '22px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: '12px',
    color: '#fff',
    backgroundColor: 'transparent',
    border: '1px solid rgba(255, 255, 255, 0.2)',
    borderRadius: '4px',
    cursor: 'pointer',
  },
  goButton: {
    padding: '2px 8px',
    fontSize: '11px',
    color: '#64b5f6',
    backgroundColor: 'transparent',
    border: '1px solid #64b5f6',
    borderRadius: '4px',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    gap: '4px',
  },
};

export default CalibrationPanel;
