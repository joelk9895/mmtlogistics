import React, { useRef, useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Platform,
  PanResponder,
  GestureResponderEvent,
  Keyboard,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppleSymbol } from '@/components/glass/AppleSymbol';

export interface Point {
  x: number;
  y: number;
}

export interface SignaturePadModalProps {
  visible: boolean;
  onClose: () => void;
  onSave: (signatureData: string) => void;
  title?: string;
  subtitle?: string;
  signerName?: string;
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

/**
 * Trims surrounding whitespace around the signature by calculating its bounding box,
 * shifting all points to (0, 0) plus small aesthetic padding, and returning the trimmed dimensions.
 */
function trimSignatureStrokes(
  strokes: Point[][],
  padding: number = 8,
  minWidth: number = 60,
  minHeight: number = 28
): {
  trimmedStrokes: Point[][];
  width: number;
  height: number;
  originX: number;
  originY: number;
} {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let pointCount = 0;

  for (const stroke of strokes) {
    for (const pt of stroke) {
      if (typeof pt.x === 'number' && typeof pt.y === 'number' && !isNaN(pt.x) && !isNaN(pt.y)) {
        pointCount++;
        if (pt.x < minX) minX = pt.x;
        if (pt.y < minY) minY = pt.y;
        if (pt.x > maxX) maxX = pt.x;
        if (pt.y > maxY) maxY = pt.y;
      }
    }
  }

  if (pointCount === 0 || minX === Infinity) {
    return {
      trimmedStrokes: [],
      width: minWidth,
      height: minHeight,
      originX: 0,
      originY: 0,
    };
  }

  const rawW = maxX - minX;
  const rawH = maxY - minY;

  const originX = Math.max(0, minX - padding);
  const originY = Math.max(0, minY - padding);
  const width = Math.max(minWidth, rawW + padding * 2);
  const height = Math.max(minHeight, rawH + padding * 2);

  // Shift all stroke points relative to (originX, originY)
  const trimmedStrokes = strokes.map((stroke) =>
    stroke.map((pt) => ({
      x: Math.round((pt.x - originX) * 10) / 10,
      y: Math.round((pt.y - originY) * 10) / 10,
    }))
  );

  return {
    trimmedStrokes,
    width: Math.round(width),
    height: Math.round(height),
    originX,
    originY,
  };
}

/**
 * Renders gap-free, continuous smooth stroke segments for React Native without relying on transformOrigin.
 */
function renderNativeStroke(stroke: Point[], keyPrefix: string, color = '#0f172a', strokeW = 3) {
  if (!stroke || stroke.length === 0) return null;

  return (
    <React.Fragment key={keyPrefix}>
      {stroke.map((pt, pIdx) => {
        if (pIdx === 0) {
          // Dot for first point / tap
          return (
            <View
              key={`${keyPrefix}-dot-${pIdx}`}
              style={{
                position: 'absolute',
                left: pt.x - strokeW / 2,
                top: pt.y - strokeW / 2,
                width: strokeW,
                height: strokeW,
                borderRadius: strokeW / 2,
                backgroundColor: color,
              }}
            />
          );
        }

        const prev = stroke[pIdx - 1];
        const dx = pt.x - prev.x;
        const dy = pt.y - prev.y;
        const len = Math.hypot(dx, dy);
        const angle = Math.atan2(dy, dx) * (180 / Math.PI);
        const cx = (prev.x + pt.x) / 2;
        const cy = (prev.y + pt.y) / 2;

        return (
          <React.Fragment key={`${keyPrefix}-seg-${pIdx}`}>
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
            <View
              style={{
                position: 'absolute',
                left: pt.x - strokeW / 2,
                top: pt.y - strokeW / 2,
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
  );
}

export function SignaturePadModal({
  visible,
  onClose,
  onSave,
  title = 'Handwritten Signature',
  subtitle = 'Sign above the line using your finger or stylus',
  signerName,
}: SignaturePadModalProps) {
  const insets = useSafeAreaInsets();
  const canvasRef = useRef<any>(null);
  const activeStrokeRef = useRef<Point[]>([]);

  // Native & Web touch stroke state
  const [paths, setPaths] = useState<Point[][]>([]);
  const [currentStroke, setCurrentStroke] = useState<Point[]>([]);
  const [hasContent, setHasContent] = useState(false);
  const [padLayout, setPadLayout] = useState<{ width: number; height: number }>({
    width: 340,
    height: 220,
  });

  // Reset state and dismiss keyboard when modal opens
  useEffect(() => {
    if (visible) {
      Keyboard.dismiss();
      setPaths([]);
      setCurrentStroke([]);
      activeStrokeRef.current = [];
      setHasContent(false);
    }
  }, [visible]);

  // ── WEB CANVAS SETUP & TOUCH/POINTER HANDLING ──
  useEffect(() => {
    if (Platform.OS !== 'web' || !visible || !canvasRef.current) return;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const width = padLayout.width || 340;
    const height = padLayout.height || 220;

    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.scale(dpr, dpr);

    ctx.strokeStyle = '#0f172a';
    ctx.fillStyle = '#0f172a';
    ctx.lineWidth = 2.8;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    let isDrawing = false;
    let points: Point[] = [];

    const getPos = (e: any) => {
      const r = canvas.getBoundingClientRect();
      const clientX = e.clientX ?? (e.touches && e.touches[0]?.clientX) ?? 0;
      const clientY = e.clientY ?? (e.touches && e.touches[0]?.clientY) ?? 0;
      return {
        x: clientX - r.left,
        y: clientY - r.top,
      };
    };

    const startDraw = (e: any) => {
      isDrawing = true;
      const pos = getPos(e);
      points = [pos];
      activeStrokeRef.current = [pos];
      setHasContent(true);

      // Single dot for tap/point
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, 1.4, 0, Math.PI * 2);
      ctx.fill();

      if (e.cancelable) e.preventDefault();
    };

    const moveDraw = (e: any) => {
      if (!isDrawing) return;
      const pos = getPos(e);
      points.push(pos);
      activeStrokeRef.current.push(pos);

      // Midpoint quadratic curve interpolation for fluid, continuous inking
      if (points.length >= 3) {
        const p0 = points[points.length - 3];
        const p1 = points[points.length - 2];
        const p2 = points[points.length - 1];

        const mid1X = (p0.x + p1.x) / 2;
        const mid1Y = (p0.y + p1.y) / 2;
        const mid2X = (p1.x + p2.x) / 2;
        const mid2Y = (p1.y + p2.y) / 2;

        ctx.beginPath();
        ctx.moveTo(mid1X, mid1Y);
        ctx.quadraticCurveTo(p1.x, p1.y, mid2X, mid2Y);
        ctx.stroke();
      } else if (points.length === 2) {
        const p0 = points[0];
        const p1 = points[1];
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.stroke();
      }
      if (e.cancelable) e.preventDefault();
    };

    const endDraw = () => {
      if (!isDrawing) return;
      isDrawing = false;
      if (points.length > 2) {
        const p1 = points[points.length - 2];
        const p2 = points[points.length - 1];
        ctx.beginPath();
        ctx.moveTo((p1.x + p2.x) / 2, (p1.y + p2.y) / 2);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
      }
      points = [];
      if (activeStrokeRef.current.length > 0) {
        const finished = [...activeStrokeRef.current];
        setPaths((prev) => [...prev, finished]);
        activeStrokeRef.current = [];
      }
    };

    canvas.addEventListener('pointerdown', startDraw);
    canvas.addEventListener('pointermove', moveDraw);
    canvas.addEventListener('pointerup', endDraw);
    canvas.addEventListener('pointerleave', endDraw);

    return () => {
      canvas.removeEventListener('pointerdown', startDraw);
      canvas.removeEventListener('pointermove', moveDraw);
      canvas.removeEventListener('pointerup', endDraw);
      canvas.removeEventListener('pointerleave', endDraw);
    };
  }, [visible, padLayout.width, padLayout.height]);

  const finishActiveStroke = () => {
    const finished = activeStrokeRef.current;
    if (finished.length > 0) {
      setPaths((prevPaths) => [...prevPaths, finished]);
      activeStrokeRef.current = [];
    }
    setCurrentStroke([]);
  };

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (evt: GestureResponderEvent) => {
          const nextPoint = { x: evt.nativeEvent.locationX, y: evt.nativeEvent.locationY };
          activeStrokeRef.current = [nextPoint];
          setCurrentStroke([nextPoint]);
          setHasContent(true);
        },
        onPanResponderMove: (evt: GestureResponderEvent) => {
          const nextPoint = { x: evt.nativeEvent.locationX, y: evt.nativeEvent.locationY };
          activeStrokeRef.current = [...activeStrokeRef.current, nextPoint];
          setCurrentStroke(activeStrokeRef.current);
        },
        onPanResponderRelease: () => {
          finishActiveStroke();
        },
        onPanResponderTerminate: () => {
          finishActiveStroke();
        },
      }),
    []
  );

  const handleClear = () => {
    setPaths([]);
    setCurrentStroke([]);
    activeStrokeRef.current = [];
    setHasContent(false);

    if (Platform.OS === 'web' && canvasRef.current) {
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    }
  };

  const handleSave = () => {
    const pendingStroke = activeStrokeRef.current.length > 0 ? activeStrokeRef.current : currentStroke;
    const allStrokes = pendingStroke.length > 0 ? [...paths, pendingStroke] : paths;
    if (allStrokes.length === 0 && !hasContent) {
      onClose();
      return;
    }

    // 1. Calculate trimmed bounding box with 8px margin
    const { trimmedStrokes, width: trimmedW, height: trimmedH, originX, originY } = trimSignatureStrokes(
      allStrokes,
      8,
      60,
      28
    );

    // 2. Crop Web Canvas if available to trimmed bounding box
    let pngDataUrl = '';
    if (Platform.OS === 'web' && canvasRef.current && typeof document !== 'undefined') {
      try {
        const canvas = canvasRef.current;
        const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
        const cropCanvas = document.createElement('canvas');
        cropCanvas.width = trimmedW * dpr;
        cropCanvas.height = trimmedH * dpr;
        const cropCtx = cropCanvas.getContext('2d');
        if (cropCtx) {
          cropCtx.drawImage(
            canvas,
            Math.round(originX * dpr),
            Math.round(originY * dpr),
            Math.round(trimmedW * dpr),
            Math.round(trimmedH * dpr),
            0,
            0,
            Math.round(trimmedW * dpr),
            Math.round(trimmedH * dpr)
          );
          pngDataUrl = cropCanvas.toDataURL('image/png');
        }
      } catch (err) {
        console.warn('Canvas crop fallback:', err);
      }
    }

    // 3. Build smooth quadratic Bézier SVG path string
    let svgPathD = '';
    for (const stroke of trimmedStrokes) {
      svgPathD += `${buildSmoothSvgPath(stroke)} `;
    }

    const svgString = `<svg xmlns="http://www.w3.org/2000/svg" width="${trimmedW}" height="${trimmedH}" viewBox="0 0 ${trimmedW} ${trimmedH}"><path d="${svgPathD.trim()}" fill="none" stroke="#0f172a" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

    // 4. Package trimmed signature into universal JSON payload
    const payload = JSON.stringify({
      paths: trimmedStrokes,
      width: trimmedW,
      height: trimmedH,
      png: pngDataUrl || '',
      svg: `data:image/svg+xml;utf8,${encodeURIComponent(svgString)}`,
      dataUrl: pngDataUrl || `data:image/svg+xml;utf8,${encodeURIComponent(svgString)}`,
    });

    onSave(payload);
    onClose();
  };

  if (!visible) return null;

  return (
    <View style={styles.overlay} pointerEvents="auto">
      {/* Backdrop Tap to Close */}
      <TouchableOpacity
        style={StyleSheet.absoluteFill}
        activeOpacity={1}
        onPress={onClose}
      />

      <View style={[styles.modalCard, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        {/* Header */}
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <View style={styles.titleRow}>
              <AppleSymbol iosName="pencil.tip.crop.circle.badge.plus" fallbackName="pencil" size={20} color="#c49a2c" />
              <Text style={styles.title}>{title}</Text>
            </View>
            <Text style={styles.subtitle}>{subtitle}</Text>
            {signerName && (
              <Text style={styles.signerBadge}>Signer: {signerName}</Text>
            )}
          </View>
          <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
            <AppleSymbol iosName="xmark.circle.fill" fallbackName="close-circle" size={24} color="#8E8E93" />
          </TouchableOpacity>
        </View>

        {/* Signature Canvas Area */}
        <View
          style={styles.canvasContainer}
          onLayout={(e) => {
            const { width, height } = e.nativeEvent.layout;
            if (width > 0 && height > 0) {
              setPadLayout({ width, height });
            }
          }}
        >
          {Platform.OS === 'web' ? (
            // @ts-ignore - Web DOM element
            <canvas
              ref={canvasRef}
              style={{
                width: '100%',
                height: '100%',
                touchAction: 'none',
                cursor: 'crosshair',
                backgroundColor: '#FFFFFF',
              }}
            />
          ) : (
            <View style={styles.nativeTouchSurface} {...panResponder.panHandlers}>
              {/* Drawn Strokes on Native */}
              {paths.map((stroke, sIdx) => renderNativeStroke(stroke, `p-${sIdx}`))}

              {/* Active in-progress stroke on Native */}
              {renderNativeStroke(currentStroke, 'current')}
            </View>
          )}

          {/* Signature Baseline & Watermark */}
          <View style={styles.baselineGuide} pointerEvents="none">
            <View style={styles.signX}>
              <Text style={styles.signXText}>✕</Text>
            </View>
            <View style={styles.baselineDotted} />
            <Text style={styles.signHereHint}>Sign Here · وقّع هنا</Text>
          </View>
        </View>

        {/* Action Toolbar */}
        <View style={styles.actionRow}>
          <TouchableOpacity
            onPress={handleClear}
            style={styles.clearBtn}
            activeOpacity={0.7}
          >
            <AppleSymbol iosName="arrow.counterclockwise" fallbackName="refresh" size={16} color="#FF453A" />
            <Text style={styles.clearBtnText}>Clear / مسح</Text>
          </TouchableOpacity>

          <View style={{ flex: 1 }} />

          <TouchableOpacity
            onPress={onClose}
            style={styles.cancelBtn}
            activeOpacity={0.7}
          >
            <Text style={styles.cancelBtnText}>Cancel</Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={handleSave}
            disabled={!hasContent && paths.length === 0 && currentStroke.length === 0}
            style={[
              styles.saveBtn,
              (!hasContent && paths.length === 0 && currentStroke.length === 0) && styles.saveBtnDisabled,
            ]}
            activeOpacity={0.8}
          >
            <AppleSymbol iosName="checkmark.circle.fill" fallbackName="checkmark" size={16} color="#FFFFFF" />
            <Text style={styles.saveBtnText}>Accept Signature</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...(StyleSheet.absoluteFill as object),
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    justifyContent: 'flex-end',
    zIndex: 99999,
    elevation: 99999,
    ...(Platform.OS === 'web' ? { position: 'fixed' as any } : {}),
  },
  modalCard: {
    backgroundColor: '#18181b',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingTop: 16,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: '#27272a',
    maxHeight: '90%',
    zIndex: 100000,
    elevation: 100000,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  subtitle: {
    fontSize: 12,
    color: '#a1a1aa',
    marginTop: 2,
  },
  signerBadge: {
    fontSize: 11,
    fontWeight: '600',
    color: '#c49a2c',
    marginTop: 3,
  },
  closeBtn: {
    padding: 4,
  },
  canvasContainer: {
    width: '100%',
    height: 230,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    overflow: 'hidden',
    position: 'relative',
    borderWidth: 2,
    borderColor: '#c49a2c',
  },
  nativeTouchSurface: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#FFFFFF',
  },
  baselineGuide: {
    position: 'absolute',
    left: 20,
    right: 20,
    bottom: 38,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  signX: {
    width: 20,
    alignItems: 'center',
  },
  signXText: {
    color: '#94a3b8',
    fontSize: 15,
    fontWeight: 'bold',
  },
  baselineDotted: {
    flex: 1,
    height: 1,
    borderBottomWidth: 1.5,
    borderBottomColor: '#cbd5e1',
    borderStyle: 'dashed',
  },
  signHereHint: {
    fontSize: 10,
    fontWeight: '600',
    color: '#94a3b8',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 14,
    gap: 8,
  },
  clearBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 69, 58, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255, 69, 58, 0.3)',
  },
  clearBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#FF453A',
  },
  cancelBtn: {
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  cancelBtnText: {
    fontSize: 14,
    fontWeight: '500',
    color: '#a1a1aa',
  },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: '#c49a2c',
  },
  saveBtnDisabled: {
    opacity: 0.5,
  },
  saveBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
