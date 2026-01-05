import React, { useRef } from 'react';
import { useViewerStore } from '../state/viewerStore';

interface ToolbarProps {
  onLoadModel?: (file: File) => void;
  onFocusModel?: () => void;
  onResetCamera?: () => void;
  className?: string;
}

/**
 * Toolbar - Main toolbar for the BIM viewer
 */
export const Toolbar: React.FC<ToolbarProps> = ({
  onLoadModel,
  onFocusModel,
  onResetCamera,
  className,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const isLoading = useViewerStore((state) => state.isLoading);

  const handleFileClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (files && files.length > 0 && onLoadModel) {
      onLoadModel(files[0]);
    }
    // Reset input
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  return (
    <div className={`toolbar ${className || ''}`} style={styles.container}>
      {/* Logo/Title */}
      <div style={styles.logo}>
        <span style={styles.logoIcon}>🏗️</span>
        <span style={styles.logoText}>BIM Viewer</span>
      </div>

      {/* Divider */}
      <div style={styles.divider} />

      {/* File Actions */}
      <div style={styles.group}>
        <input
          ref={fileInputRef}
          type="file"
          accept=".ifc"
          style={{ display: 'none' }}
          onChange={handleFileChange}
        />
        <button
          style={styles.button}
          onClick={handleFileClick}
          disabled={isLoading}
          title="Open IFC File"
        >
          <span style={styles.buttonIcon}>📂</span>
          <span style={styles.buttonText}>Open IFC</span>
        </button>
      </div>

      {/* Divider */}
      <div style={styles.divider} />

      {/* View Actions */}
      <div style={styles.group}>
        <button
          style={styles.iconButton}
          onClick={onFocusModel}
          title="Focus on Model"
        >
          <span style={styles.buttonIcon}>🎯</span>
        </button>
        <button
          style={styles.iconButton}
          onClick={onResetCamera}
          title="Reset Camera"
        >
          <span style={styles.buttonIcon}>🏠</span>
        </button>
      </div>

      {/* Divider */}
      <div style={styles.divider} />

      {/* View Mode Buttons */}
      <div style={styles.group}>
        <button style={{ ...styles.iconButton, ...styles.active }} title="3D View">
          <span style={styles.buttonIcon}>🧊</span>
        </button>
        <button style={styles.iconButton} title="Plan View">
          <span style={styles.buttonIcon}>📐</span>
        </button>
        <button style={styles.iconButton} title="Section View">
          <span style={styles.buttonIcon}>✂️</span>
        </button>
      </div>

      {/* Spacer */}
      <div style={styles.spacer} />

      {/* Loading Indicator */}
      {isLoading && (
        <div style={styles.loadingIndicator}>
          <span style={styles.spinner}>⏳</span>
          <span style={styles.loadingText}>Loading...</span>
        </div>
      )}

      {/* Help */}
      <button style={styles.iconButton} title="Help">
        <span style={styles.buttonIcon}>❓</span>
      </button>
    </div>
  );
};

const styles: Record<string, React.CSSProperties> = {
  container: {
    display: 'flex',
    alignItems: 'center',
    height: '48px',
    padding: '0 16px',
    backgroundColor: '#2c3e50',
    borderBottom: '1px solid #1a252f',
    gap: '8px',
  },
  logo: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
  },
  logoIcon: {
    fontSize: '24px',
  },
  logoText: {
    fontSize: '18px',
    fontWeight: 600,
    color: '#fff',
  },
  divider: {
    width: '1px',
    height: '24px',
    backgroundColor: 'rgba(255,255,255,0.2)',
    margin: '0 8px',
  },
  group: {
    display: 'flex',
    alignItems: 'center',
    gap: '4px',
  },
  button: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    padding: '8px 16px',
    backgroundColor: 'rgba(255,255,255,0.1)',
    border: 'none',
    borderRadius: '6px',
    color: '#fff',
    fontSize: '14px',
    cursor: 'pointer',
    transition: 'background-color 0.15s',
  },
  iconButton: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '36px',
    height: '36px',
    backgroundColor: 'transparent',
    border: 'none',
    borderRadius: '6px',
    color: '#fff',
    fontSize: '16px',
    cursor: 'pointer',
    transition: 'background-color 0.15s',
  },
  active: {
    backgroundColor: 'rgba(74, 144, 164, 0.5)',
  },
  buttonIcon: {
    fontSize: '18px',
  },
  buttonText: {
    fontWeight: 500,
  },
  spacer: {
    flex: 1,
  },
  loadingIndicator: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    padding: '6px 12px',
    backgroundColor: 'rgba(255,193,7,0.2)',
    borderRadius: '4px',
  },
  spinner: {
    fontSize: '16px',
    animation: 'spin 1s linear infinite',
  },
  loadingText: {
    fontSize: '13px',
    color: '#ffc107',
  },
};
