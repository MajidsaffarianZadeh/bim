import React from 'react';
import type { ElementProperties, PropertySet } from '../../types/bim';
import { getMockProperties, formatPropertyValue } from '../../utils/ifc';
import { useViewerStore } from '../../state/viewerStore';

interface PropertiesPanelProps {
  className?: string;
}

/**
 * PropertySetSection - Renders a single property set
 */
const PropertySetSection: React.FC<{ propertySet: PropertySet }> = ({ propertySet }) => {
  return (
    <div className="property-set">
      <h4 className="property-set-title">{propertySet.name}</h4>
      <table className="property-table">
        <tbody>
          {propertySet.properties.map((prop, index) => (
            <tr key={index}>
              <td className="property-name">{prop.name}</td>
              <td className="property-value">
                {formatPropertyValue(prop.value, prop.type)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

/**
 * PropertiesPanel - Displays IFC element properties
 */
export const PropertiesPanel: React.FC<PropertiesPanelProps> = ({ className }) => {
  const selectedElementId = useViewerStore((state) => state.selectedElementId);
  
  // Get properties for selected element
  const properties: ElementProperties | null = selectedElementId
    ? getMockProperties(selectedElementId)
    : null;

  return (
    <div className={`properties-panel ${className || ''}`} style={styles.container}>
      <div style={styles.header}>
        <h3 style={styles.title}>Properties</h3>
      </div>
      
      <div style={styles.content}>
        {!selectedElementId ? (
          <div style={styles.emptyState}>
            <p style={styles.emptyText}>
              Click on an element to view its properties
            </p>
          </div>
        ) : properties ? (
          <div style={styles.propertiesContainer}>
            {/* Element Info */}
            <div style={styles.elementInfo}>
              <div style={styles.infoRow}>
                <span style={styles.label}>Express ID:</span>
                <span style={styles.value}>{properties.expressID}</span>
              </div>
              <div style={styles.infoRow}>
                <span style={styles.label}>Type:</span>
                <span style={styles.value}>{properties.type}</span>
              </div>
              {properties.name && (
                <div style={styles.infoRow}>
                  <span style={styles.label}>Name:</span>
                  <span style={styles.value}>{properties.name}</span>
                </div>
              )}
              {properties.globalId && (
                <div style={styles.infoRow}>
                  <span style={styles.label}>Global ID:</span>
                  <span style={styles.valueSmall}>{properties.globalId}</span>
                </div>
              )}
            </div>
            
            {/* Property Sets */}
            <div style={styles.propertySets}>
              {properties.propertySets.map((pset, index) => (
                <div key={index} style={styles.propertySet}>
                  <h4 style={styles.propertySetTitle}>{pset.name}</h4>
                  <div style={styles.propertyList}>
                    {pset.properties.map((prop, propIndex) => (
                      <div key={propIndex} style={styles.propertyRow}>
                        <span style={styles.propertyName}>{prop.name}</span>
                        <span style={styles.propertyValue}>
                          {formatPropertyValue(prop.value, prop.type)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div style={styles.emptyState}>
            <p style={styles.emptyText}>Loading properties...</p>
          </div>
        )}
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
    overflow: 'hidden',
  },
  header: {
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
  content: {
    flex: 1,
    overflow: 'auto',
    padding: '16px',
  },
  emptyState: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    height: '100%',
    textAlign: 'center',
  },
  emptyText: {
    color: '#888',
    fontSize: '14px',
  },
  propertiesContainer: {
    display: 'flex',
    flexDirection: 'column',
    gap: '16px',
  },
  elementInfo: {
    padding: '12px',
    backgroundColor: '#f5f5f5',
    borderRadius: '8px',
  },
  infoRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '4px 0',
  },
  label: {
    fontSize: '13px',
    color: '#666',
    fontWeight: 500,
  },
  value: {
    fontSize: '13px',
    color: '#333',
    fontWeight: 600,
  },
  valueSmall: {
    fontSize: '11px',
    color: '#333',
    fontFamily: 'monospace',
    wordBreak: 'break-all',
    maxWidth: '150px',
    textAlign: 'right',
  },
  propertySets: {
    display: 'flex',
    flexDirection: 'column',
    gap: '12px',
  },
  propertySet: {
    border: '1px solid #e0e0e0',
    borderRadius: '8px',
    overflow: 'hidden',
  },
  propertySetTitle: {
    margin: 0,
    padding: '10px 12px',
    fontSize: '13px',
    fontWeight: 600,
    color: '#fff',
    backgroundColor: '#4a90a4',
  },
  propertyList: {
    padding: '8px 12px',
  },
  propertyRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '6px 0',
    borderBottom: '1px solid #f0f0f0',
  },
  propertyName: {
    fontSize: '12px',
    color: '#555',
  },
  propertyValue: {
    fontSize: '12px',
    color: '#333',
    fontWeight: 500,
    textAlign: 'right',
    maxWidth: '50%',
  },
};
