import React from 'react';
import { View, Image, StyleSheet, Platform, StyleProp, ViewStyle } from 'react-native';

interface Point {
  x: number;
  y: number;
}

export interface SignatureImageProps {
  signature?: string | null;
  style?: StyleProp<ViewStyle>;
  color?: string;
  strokeWidth?: number;
}

interface ParsedSignature {
  paths?: Point[][];
  width?: number;
  height?: number;
  png?: string;
  svg?: string;
  dataUrl?: string;
}

/**
 * Builds a smooth quadratic Bézier curve through point midpoints.
 */
function buildSmoothSvgPath(stroke: Point[]): string {
  if (!stroke || stroke.length === 0) return '';
  if (stroke.length === 1) {
    const x = stroke[0].x.toFixed(1);
    const y = stroke[0].y.toFixed(1);
    return `M ${x} ${y} m -1,0 a 1,1 0 1,0 2,0 a 1,1 0 1,0 -2,0`;
  }
  if (stroke.length === 2) {
    return `M ${stroke[0].x.toFixed(1)} ${stroke[0].y.toFixed(1)} L ${stroke[1].x.toFixed(1)} ${stroke[1].y.toFixed(1)}`;
  }

  let d = `M ${stroke[0].x.toFixed(1)} ${stroke[0].y.toFixed(1)} `;
  for (let i = 1; i < stroke.length - 1; i++) {
    const midX = (stroke[i].x + stroke[i + 1].x) / 2;
    const midY = (stroke[i].y + stroke[i + 1].y) / 2;
    d += `Q ${stroke[i].x.toFixed(1)} ${stroke[i].y.toFixed(1)}, ${midX.toFixed(1)} ${midY.toFixed(1)} `;
  }
  const last = stroke[stroke.length - 1];
  d += `L ${last.x.toFixed(1)} ${last.y.toFixed(1)}`;
  return d;
}

export function SignatureImage({
  signature,
  style,
  color = '#0f172a',
  strokeWidth = 2.5,
}: SignatureImageProps) {
  const [containerSize, setContainerSize] = React.useState<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });

  if (!signature) {
    return null;
  }

  let parsed: ParsedSignature | null = null;
  if (signature.startsWith('{') || signature.includes('"paths"')) {
    try {
      parsed = JSON.parse(signature);
    } catch {
      parsed = null;
    }
  }

  // 1. If vector paths exist, render perfectly scaled & smoothed
  if (parsed?.paths && parsed.paths.length > 0) {
    const origW = parsed.width || 340;
    const origH = parsed.height || 200;
    const renderW = containerSize.width || origW;
    const renderH = containerSize.height || origH;

    const scaleX = renderW / origW;
    const scaleY = renderH / origH;
    const scale = Math.min(scaleX, scaleY);
    const offsetX = (renderW - origW * scale) / 2;
    const offsetY = (renderH - origH * scale) / 2;

    if (Platform.OS === 'web') {
      let combinedPath = '';
      for (const stroke of parsed.paths) {
        combinedPath += `${buildSmoothSvgPath(stroke)} `;
      }

      return (
        <View
          style={[styles.container, style]}
          onLayout={(e) => {
            const { width, height } = e.nativeEvent.layout;
            if (width > 0 && height > 0) setContainerSize({ width, height });
          }}
        >
          {/* @ts-ignore - Web SVG DOM element */}
          <svg
            width="100%"
            height="100%"
            viewBox={`0 0 ${origW} ${origH}`}
            preserveAspectRatio="xMidYMid meet"
            style={{ width: '100%', height: '100%', overflow: 'visible' }}
          >
            {/* @ts-ignore */}
            <path
              d={combinedPath.trim()}
              fill="none"
              stroke={color}
              strokeWidth={strokeWidth}
              vectorEffect="non-scaling-stroke"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </View>
      );
    }

    // Native: Render continuous smooth strokes with zero gaps or dots
    const strokeW = Math.max(1.8, Math.min(strokeWidth, strokeWidth * scale));

    return (
      <View
        style={[styles.container, style]}
        onLayout={(e) => {
          const { width, height } = e.nativeEvent.layout;
          if (width > 0 && height > 0) setContainerSize({ width, height });
        }}
      >
        <View
          style={{
            width: origW * scale,
            height: origH * scale,
            position: 'absolute',
            left: offsetX,
            top: offsetY,
          }}
        >
          {parsed.paths.map((stroke, sIdx) => (
            <React.Fragment key={`s-${sIdx}`}>
              {stroke.map((pt, pIdx) => {
                const x = pt.x * scale;
                const y = pt.y * scale;

                if (pIdx === 0) {
                  // Round cap start
                  return (
                    <View
                      key={`cap-${sIdx}-${pIdx}`}
                      style={{
                        position: 'absolute',
                        left: x - strokeW / 2,
                        top: y - strokeW / 2,
                        width: strokeW,
                        height: strokeW,
                        borderRadius: strokeW / 2,
                        backgroundColor: color,
                      }}
                    />
                  );
                }

                const prev = stroke[pIdx - 1];
                const x1 = prev.x * scale;
                const y1 = prev.y * scale;
                const dx = x - x1;
                const dy = y - y1;
                const len = Math.hypot(dx, dy);
                const angle = Math.atan2(dy, dx) * (180 / Math.PI);
                const cx = (x1 + x) / 2;
                const cy = (y1 + y) / 2;

                return (
                  <React.Fragment key={`p-${sIdx}-${pIdx}`}>
                    {/* Seamless continuous line segment */}
                    {len >= 0.5 && (
                      <View
                        style={{
                          position: 'absolute',
                          left: cx - (len + strokeW * 0.4) / 2,
                          top: cy - strokeW / 2,
                          width: len + strokeW * 0.4,
                          height: strokeW,
                          backgroundColor: color,
                          borderRadius: strokeW / 2,
                          transform: [{ rotate: `${angle}deg` }],
                        }}
                      />
                    )}
                    {/* Smooth joint cap */}
                    <View
                      style={{
                        position: 'absolute',
                        left: x - strokeW / 2,
                        top: y - strokeW / 2,
                        width: strokeW,
                        height: strokeW,
                        borderRadius: strokeW / 2,
                        backgroundColor: color,
                      }}
                    />
                  </React.Fragment>
                );
              })}
            </React.Fragment>
          ))}
        </View>
      </View>
    );
  }

  // 2. Direct PNG / Web Image URL Fallback
  const imageUri = parsed?.png || parsed?.dataUrl || signature;

  if (Platform.OS === 'web') {
    return (
      <View style={[styles.container, style]}>
        {/* @ts-ignore */}
        <img
          src={imageUri}
          alt="Signature"
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'contain',
          }}
        />
      </View>
    );
  }

  return (
    <View style={[styles.container, style]}>
      <Image source={{ uri: imageUri }} style={styles.image} resizeMode="contain" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  image: {
    width: '100%',
    height: '100%',
  },
});
