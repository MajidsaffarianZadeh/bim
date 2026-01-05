import React, { useState, useCallback, useRef } from 'react';

interface SplitViewProps {
  left: React.ReactNode;
  right: React.ReactNode;
  initialSplit?: number; // Percentage 0-100
  minLeft?: number; // Minimum left panel width in pixels
  minRight?: number; // Minimum right panel width in pixels
  className?: string;
}

/**
 * SplitView - A resizable split panel layout
 */
export const SplitView: React.FC<SplitViewProps> = ({
  left,
  right,
  initialSplit = 60,
  minLeft = 200,
  minRight = 200,
  className,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [splitPosition, setSplitPosition] = useState(initialSplit);
  const [isDragging, setIsDragging] = useState(false);

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleMouseMove = useCallback(
    (e: MouseEvent) => {
      if (!isDragging || !containerRef.current) return;

      const container = containerRef.current;
      const rect = container.getBoundingClientRect();
      const totalWidth = rect.width;
      const offsetX = e.clientX - rect.left;

      // Calculate new split position as percentage
      let newSplit = (offsetX / totalWidth) * 100;

      // Apply minimum constraints
      const minLeftPercent = (minLeft / totalWidth) * 100;
      const minRightPercent = 100 - (minRight / totalWidth) * 100;

      newSplit = Math.max(minLeftPercent, Math.min(minRightPercent, newSplit));

      setSplitPosition(newSplit);
    },
    [isDragging, minLeft, minRight]
  );

  const handleMouseUp = useCallback(() => {
    setIsDragging(false);
  }, []);

  // Add/remove global event listeners for drag
  React.useEffect(() => {
    if (isDragging) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
    }

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging, handleMouseMove, handleMouseUp]);

  return (
    <div
      ref={containerRef}
      className={`split-view ${className || ''}`}
      style={{
        ...styles.container,
        cursor: isDragging ? 'col-resize' : 'default',
      }}
    >
      {/* Left Panel */}
      <div
        className="split-view-left"
        style={{
          ...styles.panel,
          width: `${splitPosition}%`,
        }}
      >
        {left}
      </div>

      {/* Divider */}
      <div
        className="split-view-divider"
        style={styles.divider}
        onMouseDown={handleMouseDown}
      >
        <div style={styles.dividerHandle}>
          <div style={styles.dividerDots}>
            <span style={styles.dot} />
            <span style={styles.dot} />
            <span style={styles.dot} />
          </div>
        </div>
      </div>

      {/* Right Panel */}
      <div
        className="split-view-right"
        style={{
          ...styles.panel,
          width: `${100 - splitPosition}%`,
        }}
      >
        {right}
      </div>

      {/* Overlay when dragging to prevent iframe/canvas issues */}
      {isDragging && <div style={styles.dragOverlay} />}
    </div>
  );
};

const styles: Record<string, React.CSSProperties> = {
  container: {
    display: 'flex',
    width: '100%',
    height: '100%',
    position: 'relative',
    overflow: 'hidden',
  },
  panel: {
    height: '100%',
    overflow: 'hidden',
    display: 'flex',
    flexDirection: 'column',
  },
  divider: {
    width: '8px',
    height: '100%',
    backgroundColor: '#e0e0e0',
    cursor: 'col-resize',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    transition: 'background-color 0.15s',
  },
  dividerHandle: {
    width: '100%',
    height: '50px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dividerDots: {
    display: 'flex',
    flexDirection: 'column',
    gap: '3px',
  },
  dot: {
    width: '4px',
    height: '4px',
    borderRadius: '50%',
    backgroundColor: '#999',
  },
  dragOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 1000,
    cursor: 'col-resize',
  },
};
