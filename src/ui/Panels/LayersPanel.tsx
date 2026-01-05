import React from 'react';

interface LayerItem {
  id: string;
  name: string;
  visible: boolean;
  color?: string;
}

interface LayersPanelProps {
  className?: string;
}

// Mock layers data
const mockLayers: LayerItem[] = [
  { id: 'walls', name: 'Walls', visible: true, color: '#808080' },
  { id: 'slabs', name: 'Slabs', visible: true, color: '#a0a0a0' },
  { id: 'doors', name: 'Doors', visible: true, color: '#8b4513' },
  { id: 'windows', name: 'Windows', visible: true, color: '#87ceeb' },
  { id: 'columns', name: 'Columns', visible: true, color: '#696969' },
  { id: 'beams', name: 'Beams', visible: true, color: '#2f4f4f' },
  { id: 'stairs', name: 'Stairs', visible: true, color: '#708090' },
  { id: 'furniture', name: 'Furniture', visible: false, color: '#deb887' },
  { id: 'mep', name: 'MEP Systems', visible: false, color: '#ff6347' },
];

/**
 * LayersPanel - Displays and controls layer visibility
 */
export const LayersPanel: React.FC<LayersPanelProps> = ({ className }) => {
  const [layers, setLayers] = React.useState<LayerItem[]>(mockLayers);

  const toggleLayer = (id: string) => {
    setLayers((prev) =>
      prev.map((layer) =>
        layer.id === id ? { ...layer, visible: !layer.visible } : layer
      )
    );
  };

  const showAll = () => {
    setLayers((prev) => prev.map((layer) => ({ ...layer, visible: true })));
  };

  const hideAll = () => {
    setLayers((prev) => prev.map((layer) => ({ ...layer, visible: false })));
  };

  return (
    <div className={`layers-panel ${className || ''}`} style={styles.container}>
      <div style={styles.header}>
        <h3 style={styles.title}>Layers</h3>
        <div style={styles.headerActions}>
          <button style={styles.actionBtn} onClick={showAll}>All</button>
          <button style={styles.actionBtn} onClick={hideAll}>None</button>
        </div>
      </div>
      
      <div style={styles.content}>
        {layers.map((layer) => (
          <div 
            key={layer.id} 
            style={styles.layerItem}
            onClick={() => toggleLayer(layer.id)}
          >
            <div style={styles.layerInfo}>
              <div 
                style={{
                  ...styles.colorIndicator,
                  backgroundColor: layer.color,
                  opacity: layer.visible ? 1 : 0.3,
                }}
              />
              <span 
                style={{
                  ...styles.layerName,
                  opacity: layer.visible ? 1 : 0.5,
                }}
              >
                {layer.name}
              </span>
            </div>
            <div 
              style={{
                ...styles.visibilityIcon,
                color: layer.visible ? '#4a90a4' : '#ccc',
              }}
            >
              {layer.visible ? '👁️' : '👁️‍🗨️'}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

const styles: Record<string, React.CSSProperties> = {
  container: {
    display: 'flex',
    flexDirection: 'column',
    height: '100%',
    backgroundColor: '#ffffff',
    borderLeft: '1px solid #e0e0e0',
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '16px',
    borderBottom: '1px solid #e0e0e0',
    backgroundColor: '#fafafa',
  },
  title: {
    margin: 0,
    fontSize: '16px',
    fontWeight: 600,
    color: '#333',
  },
  headerActions: {
    display: 'flex',
    gap: '8px',
  },
  actionBtn: {
    padding: '4px 12px',
    fontSize: '12px',
    border: '1px solid #ddd',
    borderRadius: '4px',
    backgroundColor: '#fff',
    cursor: 'pointer',
  },
  content: {
    flex: 1,
    overflow: 'auto',
    padding: '8px',
  },
  layerItem: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '10px 12px',
    borderRadius: '6px',
    cursor: 'pointer',
    transition: 'background-color 0.15s',
  },
  layerInfo: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
  },
  colorIndicator: {
    width: '16px',
    height: '16px',
    borderRadius: '4px',
    border: '1px solid rgba(0,0,0,0.1)',
  },
  layerName: {
    fontSize: '14px',
    color: '#333',
  },
  visibilityIcon: {
    fontSize: '14px',
  },
};
