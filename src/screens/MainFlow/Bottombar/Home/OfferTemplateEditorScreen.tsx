import React, { useRef, useState, useCallback, useEffect } from 'react';
import {
  Alert,
  Dimensions,
  Image,
  Modal,
  PanResponder,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import ScreenSafeArea from '../../../../components/ScreenSafeArea';
import Slider from '@react-native-community/slider';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { ScreenBackButton } from '../../../../components/ScreenHeader';
import { useNavigation, useRoute } from '@react-navigation/native';
import { pickOfferSquareImageOrNull } from '../../../../helpers/pickOfferSquareImage';
import { validateImageUnderOneMb } from '../../../../helpers/fileValidation';
import { appAlert } from '../../../../services/dialogService';
import { resolveDisplayableImageUri } from '../../../../helpers/resolveDisplayableImageUri';
import { computeCanvasSize, getImageDimensions } from '../../../../helpers/templateCanvasUtils';
import { QR_BACKGROUND_PRESETS, isQrBackgroundTransparent, resolveQrSvgBackground } from '../../../../helpers/qrDesign';
import {
  computeQrRenderSize,
  computeQrSliderMax,
  computeRecommendedQrSize,
  QR_DISPLAY_ERROR_CORRECTION,
  QR_EXPORT_CAPTURE_SCALE,
  QR_SCAN_QUIET_ZONE,
} from '../../../../helpers/qrScanUtils';
import ViewShot from 'react-native-view-shot';
import QRCode from 'react-native-qrcode-svg';

const { width, height: screenHeight } = Dimensions.get('window');

const MAX_CANVAS_W = width - 32;
const MAX_CANVAS_H = Math.round(screenHeight * 0.42);
const FALLBACK_CANVAS_H = Math.round(MAX_CANVAS_W * 0.56);

const clamp = (n: number, min: number, max: number) =>
  Math.max(min, Math.min(max, n));

type LayerType = 'text' | 'image' | 'shape' | 'sticker' | 'qr';

type EditorLayer = {
  id: string;
  type: LayerType;
  text?: string;
  uri?: string;
  icon?: string;
  shape?: 'rect' | 'circle';
  qrValue?: string;
  x: number;
  y: number;
  size: number;
  color?: string;
  backgroundColor?: string;
  fontWeight?: '400' | '600' | '800';
  fontStyle?: 'normal' | 'italic';
  opacity?: number;
  shadow?: boolean;
  align?: 'left' | 'center' | 'right';
  radius?: number;
  locked?: boolean;
  hidden?: boolean;
};

const T = {
  bg: '#0A0F1E',
  surface: '#111827',
  surfaceAlt: '#1C2537',
  border: 'rgba(255,255,255,0.08)',
  borderActive: '#38BDF8',
  accent: '#38BDF8',
  accentGreen: '#10B981',
  danger: '#EF4444',
  textPrimary: '#F1F5F9',
  textSecondary: '#94A3B8',
  textMuted: '#64748B',
};

const COLORS = [
  '#FFFFFF', '#111827', '#FDE68A', '#2563EB',
  '#EF4444', '#22C55E', '#3B82F6', '#A855F7',
  '#EC4899', '#14B8A6', '#3B82F6', '#FBBF24',
];

const STICKERS = [
  { name: 'star', label: 'Star' },
  { name: 'heart', label: 'Heart' },
  { name: 'fire', label: 'Fire' },
  { name: 'gift', label: 'Gift' },
  { name: 'tag', label: 'Tag' },
  { name: 'cart', label: 'Cart' },
  { name: 'crown', label: 'Crown' },
  { name: 'lightning-bolt', label: 'Flash' },
  { name: 'percent', label: '%' },
  { name: 'thumb-up', label: 'Like' },
];

type PanelTab = 'add' | 'layer' | 'style';

// ─── Per-layer draggable wrapper ──────────────────────────────────────────────
// Uses refs so PanResponder never needs to be recreated.
type DraggableLayerProps = {
  layer: EditorLayer;
  isActive: boolean;
  canvasWidth: number;
  canvasHeight: number;
  onSelect: (id: string) => void;
  onMove: (id: string, x: number, y: number) => void;
  onMoveEnd: (id: string, x: number, y: number) => void;
  onLongPress?: (layer: EditorLayer) => void;
  children: React.ReactNode;
  style?: any;
};

const DraggableLayer = ({
  layer,
  isActive,
  canvasWidth,
  canvasHeight,
  onSelect,
  onMove,
  onMoveEnd,
  onLongPress,
  children,
  style,
}: DraggableLayerProps) => {
  const startPos = useRef({ x: layer.x, y: layer.y });
  const isDragging = useRef(false);
  const canvasSizeRef = useRef({ w: canvasWidth, h: canvasHeight });
  canvasSizeRef.current = { w: canvasWidth, h: canvasHeight };

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => !layer.locked,
      onMoveShouldSetPanResponder: (_, g) =>
        !layer.locked && (Math.abs(g.dx) + Math.abs(g.dy)) > 3,

      onPanResponderGrant: () => {
        isDragging.current = false;
        startPos.current = { x: layer.x, y: layer.y };
        onSelect(layer.id);
      },

      onPanResponderMove: (_, g) => {
        if (layer.locked) return;
        isDragging.current = true;
        const { w, h } = canvasSizeRef.current;
        const dxPct = (g.dx / w) * 100;
        const dyPct = (g.dy / h) * 100;
        onMove(
          layer.id,
          clamp(startPos.current.x + dxPct, 0, 88),
          clamp(startPos.current.y + dyPct, 0, 88),
        );
      },

      onPanResponderRelease: (_, g) => {
        if (!isDragging.current) return;
        const { w, h } = canvasSizeRef.current;
        const dxPct = (g.dx / w) * 100;
        const dyPct = (g.dy / h) * 100;
        onMoveEnd(
          layer.id,
          clamp(startPos.current.x + dxPct, 0, 88),
          clamp(startPos.current.y + dyPct, 0, 88),
        );
        isDragging.current = false;
      },

      onPanResponderTerminate: () => {
        isDragging.current = false;
      },
    }),
  ).current;

  return (
    <View
      {...panResponder.panHandlers}
      style={[style, { position: 'absolute', left: `${layer.x}%`, top: `${layer.y}%` }]}
    >
      {children}
    </View>
  );
};

// ─── Main screen ──────────────────────────────────────────────────────────────
const OfferTemplateEditorScreen = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();

  const initial = route?.params?.template || {};
  const onApply = route?.params?.onApply as undefined | ((v: any) => void);
  const isQrMode = route?.params?.mode === 'qr';
  const routeQrValue = String(route?.params?.qrValue || '');
  const routeQrColor = String(route?.params?.qrColor || '#0F172A');

  const canvasRef = useRef<any>(null);

  const [canvasSize, setCanvasSize] = useState({
    width: typeof initial.canvasWidth === 'number' ? initial.canvasWidth : MAX_CANVAS_W,
    height: typeof initial.canvasHeight === 'number' ? initial.canvasHeight : FALLBACK_CANVAS_H,
  });

  const [templateUri, setTemplateUri] = useState(initial.templateUri || '');
  const [selectedId, setSelectedId] = useState(
    isQrMode
      ? 'qr-layer'
      : Array.isArray(initial.layers) && initial.layers[0]?.id
        ? initial.layers[0].id
        : 'title-layer',
  );
  const [activeTab, setActiveTab] = useState<PanelTab>('add');

  const [textModalVisible, setTextModalVisible] = useState(false);
  const [editingText, setEditingText] = useState('');
  const [editingLayerId, setEditingLayerId] = useState<string | null>(null);
  const [isSavingBanner, setIsSavingBanner] = useState(false);

  const [overlayOpacity, setOverlayOpacity] = useState(
    typeof initial.overlayOpacity === 'number' ? initial.overlayOpacity : isQrMode ? 0 : 0.08,
  );

  const buildDefaultLayers = (): EditorLayer[] => {
    if (isQrMode && routeQrValue) {
      const defaultQrSize =
        initial.qrSize ??
        computeRecommendedQrSize(
          typeof initial.canvasWidth === 'number' ? initial.canvasWidth : MAX_CANVAS_W,
          typeof initial.canvasHeight === 'number' ? initial.canvasHeight : FALLBACK_CANVAS_H,
        );

      return [
        {
          id: 'qr-layer',
          type: 'qr',
          qrValue: routeQrValue,
          x: initial.qrX ?? 25,
          y: initial.qrY ?? 28,
          size: defaultQrSize,
          color: routeQrColor,
          backgroundColor: initial.qrBackgroundColor ?? 'transparent',
          opacity: 1,
          shadow: false,
        },
        {
          id: 'title-layer',
          type: 'text',
          text: initial.bannerTitleText || 'Offer QR',
          x: initial.titleX ?? 8,
          y: initial.titleY ?? 8,
          size: initial.titleSize ?? 24,
          color: '#FFFFFF',
          fontWeight: initial.fontWeight || '800',
          fontStyle: initial.fontStyle === 'italic' ? 'italic' : 'normal',
          opacity: 1,
          shadow: true,
          align: 'left',
        },
        {
          id: 'sub-layer',
          type: 'text',
          text: initial.bannerSubText || 'Scan to view offer',
          x: initial.subX ?? 8,
          y: initial.subY ?? 78,
          size: initial.subSize ?? 12,
          color: '#FFFFFF',
          fontWeight: '600',
          fontStyle: 'normal',
          opacity: 1,
          shadow: true,
          align: 'left',
        },
      ];
    }

    return [
      {
        id: 'title-layer',
        type: 'text',
        text: initial.bannerTitleText || '60% OFF',
        x: initial.titleX ?? 12,
        y: initial.titleY ?? 20,
        size: initial.titleSize ?? 36,
        color: '#FDE68A',
        fontWeight: initial.fontWeight || '800',
        fontStyle: initial.fontStyle === 'italic' ? 'italic' : 'normal',
        opacity: 1,
        shadow: true,
        align: 'left',
      },
      {
        id: 'sub-layer',
        type: 'text',
        text: initial.bannerSubText || 'Scratch to reveal',
        x: initial.subX ?? 12,
        y: initial.subY ?? 60,
        size: initial.subSize ?? 14,
        color: '#FFFFFF',
        fontWeight: '600',
        fontStyle: 'normal',
        opacity: 1,
        shadow: true,
        align: 'left',
      },
      ...(initial.customImageUri
        ? [{
            id: 'image-layer',
            type: 'image' as LayerType,
            uri: initial.customImageUri,
            x: initial.imageX ?? 55,
            y: initial.imageY ?? 15,
            size: initial.imageSize ?? 80,
            opacity: 1,
            radius: 12,
            shadow: false,
          }]
        : []),
    ];
  };

  const [layers, setLayers] = useState<EditorLayer[]>(() => {
    const canvasW = typeof initial.canvasWidth === 'number' ? initial.canvasWidth : MAX_CANVAS_W;
    const canvasH = typeof initial.canvasHeight === 'number' ? initial.canvasHeight : FALLBACK_CANVAS_H;
    const recommendedQr = computeRecommendedQrSize(canvasW, canvasH);

    const source =
      Array.isArray(initial.layers) && initial.layers.length > 0
        ? initial.layers
        : buildDefaultLayers();

    if (!isQrMode) return source;

    return source.map(item => {
      if (item.type !== 'qr') return item;
      return {
        ...item,
        qrValue: routeQrValue || item.qrValue,
        size: Math.max(item.size || 0, initial.qrSize ?? recommendedQr),
      };
    });
  });

  const [history, setHistory] = useState<EditorLayer[][]>([]);
  const [redoStack, setRedoStack] = useState<EditorLayer[][]>([]);

  const selectedLayer = layers.find(item => item.id === selectedId);

  useEffect(() => {
    let cancelled = false;
    const resolveTemplate = async () => {
      if (!initial.templateUri) return;
      const resolved = await resolveDisplayableImageUri(initial.templateUri);
      if (!cancelled) {
        setTemplateUri(resolved);
      }
    };
    resolveTemplate();
    return () => {
      cancelled = true;
    };
  }, [initial.templateUri]);

  useEffect(() => {
    if (!templateUri) return;
    let cancelled = false;

    getImageDimensions(templateUri).then(({ width: imageWidth, height: imageHeight }) => {
      if (cancelled || !imageWidth || !imageHeight) return;
      const next = computeCanvasSize(imageWidth, imageHeight, MAX_CANVAS_W, MAX_CANVAS_H);
      setCanvasSize({ width: next.width, height: next.height });
    });

    return () => {
      cancelled = true;
    };
  }, [templateUri]);

  // ── History ────────────────────────────────────────────────────────────────
  const saveHistory = useCallback((currentLayers: EditorLayer[]) => {
    setHistory(prev => [...prev.slice(-20), currentLayers]);
    setRedoStack([]);
  }, []);

  const updateLayer = useCallback((id: string, patch: Partial<EditorLayer>) => {
    setLayers(prev => {
      const next = prev.map(item => item.id === id ? { ...item, ...patch } : item);
      saveHistory(prev);
      return next;
    });
  }, [saveHistory]);

  // Live update — no history snapshot (used during slider drag)
  const updateLayerLive = useCallback((id: string, patch: Partial<EditorLayer>) => {
    setLayers(prev => prev.map(item => item.id === id ? { ...item, ...patch } : item));
  }, []);

  // ── Drag handlers (called from DraggableLayer) ─────────────────────────────
  const handleLayerMove = useCallback((id: string, x: number, y: number) => {
    setLayers(prev => prev.map(item => item.id === id ? { ...item, x, y } : item));
  }, []);

  const handleLayerMoveEnd = useCallback((id: string, x: number, y: number) => {
    setLayers(prev => {
      const snapshot = prev; // capture before update for history
      const next = prev.map(item => item.id === id ? { ...item, x, y } : item);
      saveHistory(snapshot);
      return next;
    });
  }, [saveHistory]);

  // ── Undo / Redo ────────────────────────────────────────────────────────────
  const undo = useCallback(() => {
    setHistory(prev => {
      if (!prev.length) return prev;
      const last = prev[prev.length - 1];
      setRedoStack(rs => [layers, ...rs]);
      setLayers(last);
      return prev.slice(0, -1);
    });
  }, [layers]);

  const redo = useCallback(() => {
    setRedoStack(prev => {
      if (!prev.length) return prev;
      const next = prev[0];
      setHistory(h => [...h, layers]);
      setLayers(next);
      return prev.slice(1);
    });
  }, [layers]);

  // ── Layer operations ───────────────────────────────────────────────────────
  const moveLayerFront = useCallback(() => {
    if (!selectedLayer) return;
    setLayers(prev => {
      saveHistory(prev);
      const target = prev.find(x => x.id === selectedId)!;
      return [...prev.filter(x => x.id !== selectedId), target];
    });
  }, [selectedLayer, selectedId, saveHistory]);

  const moveLayerBack = useCallback(() => {
    if (!selectedLayer) return;
    setLayers(prev => {
      saveHistory(prev);
      const target = prev.find(x => x.id === selectedId)!;
      return [target, ...prev.filter(x => x.id !== selectedId)];
    });
  }, [selectedLayer, selectedId, saveHistory]);

  const deleteLayer = useCallback(() => {
    if (!selectedLayer) return;
    setLayers(prev => {
      saveHistory(prev);
      return prev.filter(item => item.id !== selectedId);
    });
    setSelectedId('');
  }, [selectedLayer, selectedId, saveHistory]);

  const duplicateLayer = useCallback(() => {
    if (!selectedLayer) return;
    const copy: EditorLayer = {
      ...selectedLayer,
      id: `${selectedLayer.type}-${Date.now()}`,
      x: clamp(selectedLayer.x + 5, 0, 88),
      y: clamp(selectedLayer.y + 5, 0, 88),
    };
    setLayers(prev => {
      saveHistory(prev);
      return [...prev, copy];
    });
    setSelectedId(copy.id);
  }, [selectedLayer, saveHistory]);

  const resetLayer = useCallback(() => {
    if (!selectedLayer) return;
    updateLayer(selectedLayer.id, {
      x: selectedLayer.type === 'image' ? 55 : 12,
      y: selectedLayer.type === 'image' ? 15 : 20,
      size: selectedLayer.type === 'image' ? 80 : 28,
      opacity: 1,
      shadow: true,
      locked: false,
      hidden: false,
    });
  }, [selectedLayer, updateLayer]);

  // ── Text modal ─────────────────────────────────────────────────────────────
  const openTextModal = useCallback((layer?: EditorLayer) => {
    setEditingLayerId(layer?.id || null);
    setEditingText(layer?.text || '');
    setTextModalVisible(true);
  }, []);

  const saveText = useCallback(() => {
    const value = editingText.trim();
    if (!value) { setTextModalVisible(false); return; }

    if (editingLayerId) {
      updateLayer(editingLayerId, { text: value });
      setSelectedId(editingLayerId);
    } else {
      const newLayer: EditorLayer = {
        id: `text-${Date.now()}`,
        type: 'text',
        text: value,
        x: 18,
        y: 45,
        size: 28,
        color: '#FFFFFF',
        fontWeight: '800',
        fontStyle: 'normal',
        opacity: 1,
        shadow: true,
        align: 'left',
      };
      setLayers(prev => { saveHistory(prev); return [...prev, newLayer]; });
      setSelectedId(newLayer.id);
    }

    setTextModalVisible(false);
    setEditingText('');
    setEditingLayerId(null);
    setActiveTab('layer');
  }, [editingText, editingLayerId, updateLayer, saveHistory]);

  // ── Image picker ───────────────────────────────────────────────────────────
  const applyPickedEditorImage = useCallback(
    (uri: string, replace: boolean) => {
      const valid = validateImageUnderOneMb({
        uri,
        type: 'image/jpeg',
        name: `offer-image-${Date.now()}.jpg`,
      });
      if (!valid.valid) {
        appAlert('Image too large', valid.message || 'Please choose image below 1MB.');
        return;
      }

      if (replace && selectedLayer?.type === 'image') {
        updateLayer(selectedLayer.id, { uri });
        return;
      }

      const newLayer: EditorLayer = {
        id: `image-${Date.now()}`,
        type: 'image',
        uri,
        x: 55,
        y: 15,
        size: 80,
        opacity: 1,
        radius: 12,
        shadow: false,
      };
      setLayers(prev => { saveHistory(prev); return [...prev, newLayer]; });
      setSelectedId(newLayer.id);
      setActiveTab('layer');
    },
    [selectedLayer, updateLayer, saveHistory],
  );

  const pickImageFromSource = useCallback(
    async (source: 'camera' | 'gallery', replace: boolean) => {
      try {
        const cropped = await pickOfferSquareImageOrNull(source, `offer-image-${Date.now()}.jpg`);
        if (!cropped?.uri) return;
        applyPickedEditorImage(cropped.uri, replace);
      } catch (error: any) {
        appAlert('Image crop failed', error?.message || 'Unable to prepare image.');
      }
    },
    [applyPickedEditorImage],
  );

  const pickImage = useCallback(
    (replace = false) => {
      Alert.alert('Offer image', 'Choose image source', [
        { text: 'Camera', onPress: () => pickImageFromSource('camera', replace) },
        { text: 'Gallery', onPress: () => pickImageFromSource('gallery', replace) },
        { text: 'Cancel', style: 'cancel' },
      ]);
    },
    [pickImageFromSource],
  );

  // ── Add shape / sticker ────────────────────────────────────────────────────
  const addShape = useCallback((shape: 'rect' | 'circle') => {
    const newLayer: EditorLayer = {
      id: `shape-${Date.now()}`,
      type: 'shape',
      shape,
      x: 35,
      y: 35,
      size: 80,
      backgroundColor: '#2563EB',
      opacity: 0.85,
      radius: shape === 'circle' ? 100 : 14,
      shadow: true,
    };
    setLayers(prev => { saveHistory(prev); return [...prev, newLayer]; });
    setSelectedId(newLayer.id);
    setActiveTab('layer');
  }, [saveHistory]);

  const addSticker = useCallback((icon: string) => {
    const newLayer: EditorLayer = {
      id: `sticker-${Date.now()}`,
      type: 'sticker',
      icon,
      x: 40,
      y: 40,
      size: 42,
      color: '#FFFFFF',
      opacity: 1,
      shadow: true,
    };
    setLayers(prev => { saveHistory(prev); return [...prev, newLayer]; });
    setSelectedId(newLayer.id);
    setActiveTab('layer');
  }, [saveHistory]);

  // ── Save & close ───────────────────────────────────────────────────────────
  const applyAndClose = useCallback(async () => {
    const titleLayer = layers.find(x => x.id === 'title-layer');
    const subLayer = layers.find(x => x.id === 'sub-layer');
    const imageLayer = layers.find(x => x.type === 'image');
    const qrLayer = layers.find(x => x.type === 'qr');
    let editedBannerUri = '';
    try {
      setIsSavingBanner(true);
      await new Promise<void>(resolve => setTimeout(resolve, 50));
      if (canvasRef.current?.capture) {
        const captureOptions = isQrMode
          ? {
              format: 'png' as const,
              quality: 1,
              result: 'tmpfile' as const,
              width: Math.round(canvasSize.width * QR_EXPORT_CAPTURE_SCALE),
              height: Math.round(canvasSize.height * QR_EXPORT_CAPTURE_SCALE),
            }
          : undefined;
        editedBannerUri = captureOptions
          ? await canvasRef.current.capture(captureOptions)
          : await canvasRef.current.capture();
      }
    } catch { editedBannerUri = ''; }
    finally { setIsSavingBanner(false); }

    const payload = {
      templateUri, overlayOpacity,
      bannerTitleText: titleLayer?.text || '',
      bannerSubText: subLayer?.text || '',
      titleX: titleLayer?.x ?? 12, titleY: titleLayer?.y ?? 20,
      subX: subLayer?.x ?? 12, subY: subLayer?.y ?? 60,
      titleSize: titleLayer?.size ?? 36, subSize: subLayer?.size ?? 14,
      fontStyle: titleLayer?.fontStyle || 'normal',
      fontWeight: titleLayer?.fontWeight || '800',
      customImageUri: imageLayer?.uri || '',
      imageX: imageLayer?.x ?? 55, imageY: imageLayer?.y ?? 15,
      imageSize: imageLayer?.size ?? 80,
      qrX: qrLayer?.x ?? initial.qrX ?? 25,
      qrY: qrLayer?.y ?? initial.qrY ?? 28,
      qrSize: qrLayer?.size ?? initial.qrSize ?? 120,
      qrColor: qrLayer?.color || routeQrColor,
      qrBackgroundColor: qrLayer?.backgroundColor ?? 'transparent',
      canvasWidth: canvasSize.width,
      canvasHeight: canvasSize.height,
      editedBannerUri, layers,
    };
    if (onApply) onApply(payload);
    navigation.goBack();
  }, [layers, templateUri, overlayOpacity, canvasSize, onApply, navigation, initial.qrX, initial.qrY, initial.qrSize, routeQrColor]);

  // ── Layer icon helper ──────────────────────────────────────────────────────
  const getLayerIcon = (layer: EditorLayer) => {
    switch (layer.type) {
      case 'text': return 'format-text';
      case 'image': return 'image';
      case 'shape': return 'shape-outline';
      case 'sticker': return 'emoticon-outline';
      case 'qr': return 'qrcode';
      default: return 'layers';
    }
  };

  // ── Render a single layer on canvas ───────────────────────────────────────
  const renderLayer = (layer: EditorLayer) => {
    if (layer.hidden) return null;

    const active = layer.id === selectedId;

    // Selection outline: only shown when active, via a wrapper View
    const selectionStyle = active && !isSavingBanner
      ? {
          borderWidth: 1.5,
          borderColor: T.borderActive,
          borderRadius: 8,
          borderStyle: 'dashed' as const,
        }
      : {
          borderWidth: 0,
          borderColor: 'transparent',
        };

    const commonWrapStyle = {
      opacity: layer.opacity ?? 1,
    };

    if (layer.type === 'text') {
      return (
        <DraggableLayer
          key={layer.id}
          layer={layer}
          isActive={active}
          canvasWidth={canvasSize.width}
          canvasHeight={canvasSize.height}
          onSelect={id => { setSelectedId(id); setActiveTab('layer'); }}
          onMove={handleLayerMove}
          onMoveEnd={handleLayerMoveEnd}
          onLongPress={openTextModal}
        >
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => { setSelectedId(layer.id); setActiveTab('layer'); }}
            onLongPress={() => openTextModal(layer)}
            delayLongPress={400}
          >
            <View style={[selectionStyle, { padding: active ? 4 : 0 }]}>
              <Text
                style={[
                  commonWrapStyle,
                  {
                    fontSize: layer.size,
                    color: layer.color,
                    fontWeight: layer.fontWeight,
                    fontStyle: layer.fontStyle,
                    textAlign: layer.align || 'left',
                    textShadowColor: layer.shadow ? 'rgba(0,0,0,0.6)' : 'transparent',
                    textShadowOffset: { width: 1, height: 2 },
                    textShadowRadius: layer.shadow ? 6 : 0,
                  },
                ]}
              >
                {layer.text}
              </Text>
              {active && !isSavingBanner && <ResizeDot />}
            </View>
          </TouchableOpacity>
          {layer.locked && !isSavingBanner && <LockBadge />}
        </DraggableLayer>
      );
    }

    if (layer.type === 'image') {
      return (
        <DraggableLayer
          key={layer.id}
          layer={layer}
          isActive={active}
          canvasWidth={canvasSize.width}
          canvasHeight={canvasSize.height}
          onSelect={id => { setSelectedId(id); setActiveTab('layer'); }}
          onMove={handleLayerMove}
          onMoveEnd={handleLayerMoveEnd}
        >
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => { setSelectedId(layer.id); setActiveTab('layer'); }}
          >
            <View
              style={[
                selectionStyle,
                { padding: active ? 3 : 0, borderRadius: (layer.radius ?? 12) + 4 },
              ]}
            >
              <Image
                source={{ uri: layer.uri }}
                style={{
                  width: layer.size,
                  height: layer.size,
                  borderRadius: layer.radius ?? 12,
                  opacity: layer.opacity ?? 1,
                }}
              />
              {active && !isSavingBanner && <ResizeDot />}
            </View>
          </TouchableOpacity>
          {layer.locked && !isSavingBanner && <LockBadge />}
        </DraggableLayer>
      );
    }

    if (layer.type === 'qr') {
      const qrRenderSize = computeQrRenderSize(layer.size);
      const isTransparentBg = isQrBackgroundTransparent(layer.backgroundColor);
      const qrBg = isTransparentBg ? undefined : layer.backgroundColor;
      const svgBg = resolveQrSvgBackground(layer.backgroundColor);

      return (
        <DraggableLayer
          key={layer.id}
          layer={layer}
          isActive={active}
          canvasWidth={canvasSize.width}
          canvasHeight={canvasSize.height}
          onSelect={id => { setSelectedId(id); setActiveTab('layer'); }}
          onMove={handleLayerMove}
          onMoveEnd={handleLayerMoveEnd}
        >
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => { setSelectedId(layer.id); setActiveTab('layer'); }}
          >
            <View
              style={[
                selectionStyle,
                {
                  padding: active && !isTransparentBg ? 4 : 0,
                  borderRadius: isTransparentBg ? 0 : 12,
                  backgroundColor: isTransparentBg ? 'transparent' : qrBg,
                  overflow: 'visible',
                },
              ]}
            >
              {layer.qrValue ? (
                <QRCode
                  value={layer.qrValue}
                  size={qrRenderSize}
                  color={layer.color || routeQrColor}
                  backgroundColor={svgBg}
                  quietZone={QR_SCAN_QUIET_ZONE}
                  ecl={QR_DISPLAY_ERROR_CORRECTION}
                />
              ) : null}
              {active && !isSavingBanner && <ResizeDot />}
            </View>
          </TouchableOpacity>
          {layer.locked && !isSavingBanner && <LockBadge />}
        </DraggableLayer>
      );
    }

    if (layer.type === 'shape') {
      const isCircle = layer.shape === 'circle';
      return (
        <DraggableLayer
          key={layer.id}
          layer={layer}
          isActive={active}
          canvasWidth={canvasSize.width}
          canvasHeight={canvasSize.height}
          onSelect={id => { setSelectedId(id); setActiveTab('layer'); }}
          onMove={handleLayerMove}
          onMoveEnd={handleLayerMoveEnd}
        >
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => { setSelectedId(layer.id); setActiveTab('layer'); }}
          >
            <View
              style={{
                width: layer.size,
                height: layer.size,
                borderRadius: isCircle ? layer.size / 2 : layer.radius || 12,
                backgroundColor: layer.backgroundColor || '#2563EB',
                opacity: layer.opacity ?? 1,
                borderWidth: active ? 1.5 : 0,
                borderColor: active ? T.borderActive : 'transparent',
                borderStyle: active ? 'dashed' : undefined,
              }}
            />
            {active && !isSavingBanner && <ResizeDot />}
          </TouchableOpacity>
          {layer.locked && !isSavingBanner && <LockBadge />}
        </DraggableLayer>
      );
    }

    if (layer.type === 'sticker') {
      return (
        <DraggableLayer
          key={layer.id}
          layer={layer}
          isActive={active}
          canvasWidth={canvasSize.width}
          canvasHeight={canvasSize.height}
          onSelect={id => { setSelectedId(id); setActiveTab('layer'); }}
          onMove={handleLayerMove}
          onMoveEnd={handleLayerMoveEnd}
        >
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => { setSelectedId(layer.id); setActiveTab('layer'); }}
          >
            <View style={[selectionStyle, { padding: active ? 4 : 0 }]}>
              <MaterialCommunityIcons
                name={layer.icon || 'star'}
                size={layer.size}
                color={layer.color || '#fff'}
                style={{ opacity: layer.opacity ?? 1 }}
              />
              {active && !isSavingBanner && <ResizeDot />}
            </View>
          </TouchableOpacity>
          {layer.locked && !isSavingBanner && <LockBadge />}
        </DraggableLayer>
      );
    }

    return null;
  };

  // ─────────────────────────────────────────────────────────────────────────
  return (
    <ScreenSafeArea style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={T.bg} />

      {/* Header */}
      <View style={styles.header}>
        <ScreenBackButton />

        <View style={styles.headerCenter}>
          <Text style={styles.headerTitle}>{isQrMode ? 'QR Template Editor' : 'Banner Editor'}</Text>
          <Text style={styles.headerSub}>{layers.length} layer{layers.length !== 1 ? 's' : ''}</Text>
        </View>

        <View style={styles.headerRight}>
          <TouchableOpacity
            style={[styles.iconBtn, !history.length && styles.iconBtnDisabled]}
            onPress={undo}
          >
            <MaterialCommunityIcons name="undo" size={18} color={history.length ? T.textPrimary : T.textMuted} />
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.iconBtn, !redoStack.length && styles.iconBtnDisabled]}
            onPress={redo}
          >
            <MaterialCommunityIcons name="redo" size={18} color={redoStack.length ? T.textPrimary : T.textMuted} />
          </TouchableOpacity>
          <TouchableOpacity style={styles.saveBtn} onPress={applyAndClose}>
            <MaterialCommunityIcons name="check" size={15} color="#fff" />
            <Text style={styles.saveBtnText}>Save</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Canvas */}
      <View style={styles.canvasSection}>
        <ViewShot
          ref={canvasRef}
          options={
            isQrMode
              ? { format: 'png', quality: 1, result: 'tmpfile' }
              : { format: 'jpg', quality: 0.93, result: 'tmpfile' }
          }
          style={[
            styles.canvasWrap,
            { width: canvasSize.width, height: canvasSize.height },
          ]}
          collapsable={false}
        >
          <Image
            source={{ uri: templateUri }}
            style={StyleSheet.absoluteFillObject}
            resizeMode={isQrMode ? 'contain' : 'cover'}
          />
          <View
            style={[
              StyleSheet.absoluteFillObject,
              { backgroundColor: '#000', opacity: overlayOpacity },
            ]}
          />
          {layers.map(renderLayer)}

          {selectedLayer && !isSavingBanner && (
            <View style={styles.canvasHint} pointerEvents="none">
              <MaterialCommunityIcons
                name={getLayerIcon(selectedLayer)}
                size={10}
                color="rgba(255,255,255,0.7)"
              />
              <Text style={styles.canvasHintText}>
                {selectedLayer.type} · drag to move
              </Text>
            </View>
          )}
        </ViewShot>

        {/* Quick action strip */}
        {selectedLayer && !isSavingBanner && (
          <View style={styles.quickStrip}>
            {(selectedLayer.type === 'text' || selectedLayer.type === 'image') && (
              <QuickAction
                icon="pencil"
                label="Edit"
                onPress={() =>
                  selectedLayer.type === 'text'
                    ? openTextModal(selectedLayer)
                    : pickImage(true)
                }
              />
            )}
            <QuickAction icon="content-copy" label="Copy" onPress={duplicateLayer} />
            <QuickAction icon="flip-to-front" label="Front" onPress={moveLayerFront} />
            <QuickAction icon="flip-to-back" label="Back" onPress={moveLayerBack} />
            <QuickAction
              icon={selectedLayer.locked ? 'lock-open' : 'lock'}
              label={selectedLayer.locked ? 'Unlock' : 'Lock'}
              onPress={() => updateLayer(selectedLayer.id, { locked: !selectedLayer.locked })}
            />
            <QuickAction icon="delete-outline" label="Delete" onPress={deleteLayer} danger />
          </View>
        )}
      </View>

      {/* Tool Panel */}
      <View style={styles.panel}>
        <View style={styles.tabBar}>
          <TabBtn
            label="Add"
            icon="plus-circle-outline"
            active={activeTab === 'add'}
            onPress={() => setActiveTab('add')}
          />
          <TabBtn
            label={selectedLayer
              ? selectedLayer.type.charAt(0).toUpperCase() + selectedLayer.type.slice(1)
              : 'Layer'}
            icon="layers-outline"
            active={activeTab === 'layer'}
            onPress={() => setActiveTab('layer')}
            badge={!!selectedLayer}
          />
          <TabBtn
            label="Style"
            icon="palette-outline"
            active={activeTab === 'style'}
            onPress={() => setActiveTab('style')}
          />
        </View>

        <ScrollView
          style={styles.panelScroll}
          contentContainerStyle={styles.panelContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          bounces={false}
          overScrollMode="never"
          nestedScrollEnabled
        >
          {/* ADD TAB */}
          {activeTab === 'add' && (
            <>
              <PanelSection title="Insert">
                <View style={styles.addGrid}>
                  <AddCard icon="format-text" label="Text" color="#3B82F6" onPress={() => openTextModal()} />
                  <AddCard icon="image-plus" label="Photo" color="#8B5CF6" onPress={() => pickImage(false)} />
                  <AddCard icon="rectangle-outline" label="Rectangle" color="#3B82F6" onPress={() => addShape('rect')} />
                  <AddCard icon="circle-outline" label="Circle" color="#10B981" onPress={() => addShape('circle')} />
                </View>
              </PanelSection>

              <PanelSection title="Stickers">
                <View style={styles.stickerGrid}>
                  {STICKERS.map(s => (
                    <TouchableOpacity key={s.name} style={styles.stickerCard} onPress={() => addSticker(s.name)}>
                      <MaterialCommunityIcons name={s.name} size={26} color={T.textPrimary} />
                      <Text style={styles.stickerLabel}>{s.label}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </PanelSection>

              <PanelSection title="Canvas Overlay">
                <View style={styles.sliderRow}>
                  <MaterialCommunityIcons name="brightness-4" size={16} color={T.textSecondary} />
                  <Slider
                    style={styles.slider}
                    minimumValue={0}
                    maximumValue={0.7}
                    value={overlayOpacity}
                    onValueChange={setOverlayOpacity}
                    minimumTrackTintColor={T.accent}
                    maximumTrackTintColor={T.border}
                    thumbTintColor={T.accent}
                  />
                  <Text style={styles.sliderValue}>{Math.round(overlayOpacity * 100)}%</Text>
                </View>
              </PanelSection>
            </>
          )}

          {/* LAYER TAB */}
          {activeTab === 'layer' && (
            <>
              {!selectedLayer ? (
                <View style={styles.emptyState}>
                  <MaterialCommunityIcons name="cursor-pointer" size={40} color={T.textMuted} />
                  <Text style={styles.emptyTitle}>No layer selected</Text>
                  <Text style={styles.emptyBody}>Tap any element on the canvas to select it</Text>
                </View>
              ) : (
                <>
                  <View style={styles.layerCard}>
                    <View style={[styles.layerCardIcon, { backgroundColor: selectedLayer.color || '#3B82F6' }]}>
                      <MaterialCommunityIcons name={getLayerIcon(selectedLayer)} size={16} color="#fff" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.layerCardTitle}>
                        {selectedLayer.type === 'text'
                          ? selectedLayer.text || 'Text layer'
                          : `${selectedLayer.type} layer`}
                      </Text>
                      <Text style={styles.layerCardSub}>
                        {selectedLayer.locked ? '🔒 · ' : ''}
                        {selectedLayer.hidden ? '👁 · ' : ''}
                        {Math.round(selectedLayer.x)}% , {Math.round(selectedLayer.y)}%
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={[styles.iconBtn, { backgroundColor: T.surfaceAlt }]}
                      onPress={resetLayer}
                    >
                      <MaterialCommunityIcons name="restore" size={16} color={T.textSecondary} />
                    </TouchableOpacity>
                  </View>

                  <PanelSection title="Size">
                    <SliderRow
                      icon="resize"
                      value={selectedLayer.size}
                      min={selectedLayer.type === 'text' ? 8 : selectedLayer.type === 'qr' ? 100 : 20}
                      max={
                        selectedLayer.type === 'text'
                          ? 90
                          : selectedLayer.type === 'qr'
                            ? computeQrSliderMax(canvasSize.width, canvasSize.height)
                            : 200
                      }
                      displayValue={`${Math.round(selectedLayer.size)}${selectedLayer.type === 'text' ? 'pt' : 'px'}`}
                      onValueChange={(v: number) => updateLayerLive(selectedLayer.id, { size: v })}
                      onSlidingComplete={(v: number) => updateLayer(selectedLayer.id, { size: v })}
                    />
                    {selectedLayer.type === 'qr' ? (
                      <Text style={styles.qrScanHint}>
                        Use a large QR for reliable scanning. Recommended:{' '}
                        {computeRecommendedQrSize(canvasSize.width, canvasSize.height)}px or more.
                      </Text>
                    ) : null}
                  </PanelSection>

                  <PanelSection title="Position">
                    <SliderRow
                      label="X"
                      value={selectedLayer.x}
                      min={0}
                      max={88}
                      displayValue={`${Math.round(selectedLayer.x)}%`}
                      onValueChange={(v: number) => updateLayerLive(selectedLayer.id, { x: v })}
                      onSlidingComplete={(v: number) => updateLayer(selectedLayer.id, { x: v })}
                    />
                    <SliderRow
                      label="Y"
                      value={selectedLayer.y}
                      min={0}
                      max={88}
                      displayValue={`${Math.round(selectedLayer.y)}%`}
                      onValueChange={(v: number) => updateLayerLive(selectedLayer.id, { y: v })}
                      onSlidingComplete={(v: number) => updateLayer(selectedLayer.id, { y: v })}
                    />
                    <View style={styles.nudgeGrid}>
                      {[
                        { label: '◀', dx: -2, dy: 0 },
                        { label: '▲', dx: 0, dy: -2 },
                        { label: '▼', dx: 0, dy: 2 },
                        { label: '▶', dx: 2, dy: 0 },
                      ].map(btn => (
                        <TouchableOpacity
                          key={btn.label}
                          style={styles.nudgeBtn}
                          onPress={() =>
                            updateLayer(selectedLayer.id, {
                              x: clamp(selectedLayer.x + btn.dx, 0, 88),
                              y: clamp(selectedLayer.y + btn.dy, 0, 88),
                            })
                          }
                        >
                          <Text style={styles.nudgeBtnText}>{btn.label}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </PanelSection>

                  <PanelSection title="Opacity">
                    <SliderRow
                      value={selectedLayer.opacity ?? 1}
                      min={0.1}
                      max={1}
                      displayValue={`${Math.round((selectedLayer.opacity ?? 1) * 100)}%`}
                      onValueChange={(v: number) => updateLayerLive(selectedLayer.id, { opacity: v })}
                      onSlidingComplete={(v: number) => updateLayer(selectedLayer.id, { opacity: v })}
                    />
                  </PanelSection>

                  <PanelSection title="Layer Options">
                    <View style={styles.toggleRow}>
                      <ToggleBtn
                        icon="lock-outline"
                        label="Lock"
                        active={!!selectedLayer.locked}
                        onPress={() => updateLayer(selectedLayer.id, { locked: !selectedLayer.locked })}
                      />
                      <ToggleBtn
                        icon="eye-off-outline"
                        label="Hide"
                        active={!!selectedLayer.hidden}
                        onPress={() => updateLayer(selectedLayer.id, { hidden: !selectedLayer.hidden })}
                      />
                      <ToggleBtn icon="flip-to-front" label="Front" active={false} onPress={moveLayerFront} />
                      <ToggleBtn icon="flip-to-back" label="Back" active={false} onPress={moveLayerBack} />
                    </View>
                  </PanelSection>

                  {selectedLayer.type === 'image' && (
                    <PanelSection title="Image Options">
                      <View style={styles.toggleRow}>
                        <ToggleBtn icon="image-edit" label="Replace" active={false} onPress={() => pickImage(true)} />
                        <ToggleBtn
                          icon="circle-outline"
                          label="Round"
                          active={(selectedLayer.radius ?? 12) >= 50}
                          onPress={() => updateLayer(selectedLayer.id, { radius: 80 })}
                        />
                        <ToggleBtn
                          icon="square-outline"
                          label="Square"
                          active={(selectedLayer.radius ?? 12) === 0}
                          onPress={() => updateLayer(selectedLayer.id, { radius: 0 })}
                        />
                        <ToggleBtn
                          icon="rounded-corner"
                          label="Soft"
                          active={(selectedLayer.radius ?? 12) === 12}
                          onPress={() => updateLayer(selectedLayer.id, { radius: 12 })}
                        />
                      </View>
                    </PanelSection>
                  )}
                </>
              )}
            </>
          )}

          {/* STYLE TAB */}
          {activeTab === 'style' && (
            <>
              {!selectedLayer ? (
                <View style={styles.emptyState}>
                  <MaterialCommunityIcons name="palette" size={40} color={T.textMuted} />
                  <Text style={styles.emptyTitle}>Select a layer</Text>
                  <Text style={styles.emptyBody}>Tap an element on the canvas to style it</Text>
                </View>
              ) : (
                <>
                  {selectedLayer.type === 'text' && (
                    <>
                      <PanelSection title="Edit Text">
                        <TouchableOpacity
                          style={styles.editTextBtn}
                          onPress={() => openTextModal(selectedLayer)}
                        >
                          <MaterialCommunityIcons name="pencil" size={16} color={T.accent} />
                          <Text style={styles.editTextBtnLabel} numberOfLines={1}>
                            {selectedLayer.text}
                          </Text>
                          <MaterialCommunityIcons name="chevron-right" size={16} color={T.textMuted} />
                        </TouchableOpacity>
                      </PanelSection>

                      <PanelSection title="Text Color">
                        <ColorPicker
                          selected={selectedLayer.color}
                          onSelect={(color: string) => updateLayer(selectedLayer.id, { color })}
                        />
                      </PanelSection>

                      <PanelSection title="Font Weight">
                        <View style={styles.toggleRow}>
                          <ToggleBtn label="Regular" active={selectedLayer.fontWeight === '400'} onPress={() => updateLayer(selectedLayer.id, { fontWeight: '400' })} />
                          <ToggleBtn label="Medium" active={selectedLayer.fontWeight === '600'} onPress={() => updateLayer(selectedLayer.id, { fontWeight: '600' })} />
                          <ToggleBtn label="Bold" active={selectedLayer.fontWeight === '800'} onPress={() => updateLayer(selectedLayer.id, { fontWeight: '800' })} />
                        </View>
                      </PanelSection>

                      <PanelSection title="Text Options">
                        <View style={styles.toggleRow}>
                          <ToggleBtn
                            icon="format-italic"
                            label="Italic"
                            active={selectedLayer.fontStyle === 'italic'}
                            onPress={() =>
                              updateLayer(selectedLayer.id, {
                                fontStyle: selectedLayer.fontStyle === 'italic' ? 'normal' : 'italic',
                              })
                            }
                          />
                          <ToggleBtn
                            icon="text-shadow"
                            label="Shadow"
                            active={!!selectedLayer.shadow}
                            onPress={() => updateLayer(selectedLayer.id, { shadow: !selectedLayer.shadow })}
                          />
                        </View>
                      </PanelSection>

                      <PanelSection title="Alignment">
                        <View style={styles.toggleRow}>
                          <ToggleBtn icon="format-align-left" label="Left" active={selectedLayer.align === 'left'} onPress={() => updateLayer(selectedLayer.id, { align: 'left' })} />
                          <ToggleBtn icon="format-align-center" label="Center" active={selectedLayer.align === 'center'} onPress={() => updateLayer(selectedLayer.id, { align: 'center' })} />
                          <ToggleBtn icon="format-align-right" label="Right" active={selectedLayer.align === 'right'} onPress={() => updateLayer(selectedLayer.id, { align: 'right' })} />
                        </View>
                      </PanelSection>
                    </>
                  )}

                  {selectedLayer.type === 'shape' && (
                    <PanelSection title="Shape Color">
                      <ColorPicker
                        selected={selectedLayer.backgroundColor}
                        onSelect={(color: string) => updateLayer(selectedLayer.id, { backgroundColor: color })}
                      />
                    </PanelSection>
                  )}

                  {selectedLayer.type === 'qr' && (
                    <>
                      <PanelSection title="QR Code Color">
                        <ColorPicker
                          selected={selectedLayer.color || routeQrColor}
                          onSelect={(color: string) => updateLayer(selectedLayer.id, { color })}
                        />
                      </PanelSection>

                      <PanelSection title="QR Background">
                        <View style={styles.qrBgGrid}>
                          {QR_BACKGROUND_PRESETS.map(preset => {
                            const isSelected = isQrBackgroundTransparent(selectedLayer.backgroundColor)
                              ? preset.value === 'transparent'
                              : selectedLayer.backgroundColor === preset.value;
                            const isTransparent = preset.value === 'transparent';
                            return (
                              <TouchableOpacity
                                key={preset.id}
                                style={[
                                  styles.qrBgSwatch,
                                  isTransparent && styles.qrBgSwatchTransparent,
                                  !isTransparent && { backgroundColor: preset.value },
                                  isSelected && styles.qrBgSwatchSelected,
                                ]}
                                onPress={() =>
                                  updateLayer(selectedLayer.id, { backgroundColor: preset.value })
                                }
                              >
                                {isTransparent ? (
                                  <MaterialCommunityIcons
                                    name="format-color-marker-cancel"
                                    size={16}
                                    color={isSelected ? T.accent : T.textMuted}
                                  />
                                ) : isSelected ? (
                                  <MaterialCommunityIcons name="check" size={14} color="#0F172A" />
                                ) : null}
                                <Text
                                  style={[
                                    styles.qrBgLabel,
                                    isSelected && { color: T.accent },
                                  ]}
                                  numberOfLines={1}
                                >
                                  {preset.label}
                                </Text>
                              </TouchableOpacity>
                            );
                          })}
                        </View>
                      </PanelSection>
                    </>
                  )}

                  {selectedLayer.type === 'sticker' && (
                    <>
                      <PanelSection title="Sticker Color">
                        <ColorPicker
                          selected={selectedLayer.color}
                          onSelect={(color: string) => updateLayer(selectedLayer.id, { color })}
                        />
                      </PanelSection>
                      <PanelSection title="Switch Sticker">
                        <View style={styles.stickerGrid}>
                          {STICKERS.map(s => (
                            <TouchableOpacity
                              key={s.name}
                              style={[
                                styles.stickerCard,
                                selectedLayer.icon === s.name && styles.stickerCardActive,
                              ]}
                              onPress={() => updateLayer(selectedLayer.id, { icon: s.name })}
                            >
                              <MaterialCommunityIcons
                                name={s.name}
                                size={22}
                                color={selectedLayer.icon === s.name ? T.accent : T.textPrimary}
                              />
                              <Text
                                style={[
                                  styles.stickerLabel,
                                  selectedLayer.icon === s.name && { color: T.accent },
                                ]}
                              >
                                {s.label}
                              </Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                      </PanelSection>
                    </>
                  )}

                  {selectedLayer.type === 'image' && (
                    <View style={styles.emptyState}>
                      <MaterialCommunityIcons name="image-edit" size={36} color={T.textMuted} />
                      <Text style={styles.emptyTitle}>Image layer</Text>
                      <Text style={styles.emptyBody}>
                        Use the Layer tab to adjust size, position, and shape options
                      </Text>
                    </View>
                  )}
                </>
              )}
            </>
          )}
        </ScrollView>
      </View>

      {/* Text Modal */}
      <Modal visible={textModalVisible} transparent animationType="slide">
        <TouchableWithoutFeedback onPress={() => setTextModalVisible(false)}>
          <View style={styles.modalBackdrop}>
            <TouchableWithoutFeedback>
              <View style={styles.modalSheet}>
                <View style={styles.modalHandle} />
                <Text style={styles.modalTitle}>
                  {editingLayerId ? 'Edit Text' : 'Add Text Layer'}
                </Text>
                <TextInput
                  value={editingText}
                  onChangeText={setEditingText}
                  placeholder="Type something..."
                  placeholderTextColor={T.textMuted}
                  style={styles.modalInput}
                  autoFocus
                  multiline
                  maxLength={120}
                />
                <Text style={styles.modalCharCount}>{editingText.length}/120</Text>
                <View style={styles.modalActions}>
                  <TouchableOpacity
                    style={styles.modalCancelBtn}
                    onPress={() => setTextModalVisible(false)}
                  >
                    <Text style={styles.modalCancelText}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.modalConfirmBtn} onPress={saveText}>
                    <MaterialCommunityIcons name="check" size={16} color="#fff" />
                    <Text style={styles.modalConfirmText}>Done</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>
    </ScreenSafeArea>
  );
};

// ─── Sub-components ───────────────────────────────────────────────────────────

const ResizeDot = () => (
  <View style={styles.resizeDot}>
    <MaterialCommunityIcons name="arrow-all" size={8} color="#fff" />
  </View>
);

const LockBadge = () => (
  <View style={styles.lockBadge}>
    <MaterialCommunityIcons name="lock" size={9} color="#fff" />
  </View>
);

const TabBtn = ({ label, icon, active, onPress, badge }: any) => (
  <TouchableOpacity
    style={[styles.tabBtn, active && styles.tabBtnActive]}
    onPress={onPress}
  >
    <MaterialCommunityIcons name={icon} size={18} color={active ? T.accent : T.textSecondary} />
    <Text style={[styles.tabBtnText, active && styles.tabBtnTextActive]}>{label}</Text>
    {badge && <View style={styles.tabBadge} />}
  </TouchableOpacity>
);

const AddCard = ({ icon, label, color, onPress }: any) => (
  <TouchableOpacity style={styles.addCard} onPress={onPress}>
    <View style={[styles.addCardIcon, { backgroundColor: color + '22' }]}>
      <MaterialCommunityIcons name={icon} size={24} color={color} />
    </View>
    <Text style={styles.addCardLabel}>{label}</Text>
  </TouchableOpacity>
);

const PanelSection = ({ title, children }: any) => (
  <View style={styles.panelSection}>
    <Text style={styles.panelSectionTitle}>{title}</Text>
    {children}
  </View>
);

const SliderRow = ({ label, value, min, max, displayValue, onValueChange, onSlidingComplete }: any) => (
  <View style={styles.sliderRowWrap}>
    <View style={styles.sliderRowHeader}>
      {label && <Text style={styles.sliderRowLabel}>{label}</Text>}
      <Text style={styles.sliderRowValue}>{displayValue}</Text>
    </View>
    <Slider
      style={styles.slider}
      minimumValue={min}
      maximumValue={max}
      value={value}
      onValueChange={onValueChange}
      onSlidingComplete={onSlidingComplete}
      minimumTrackTintColor={T.accent}
      maximumTrackTintColor="rgba(255,255,255,0.12)"
      thumbTintColor={T.accent}
    />
  </View>
);

const ToggleBtn = ({ icon, label, active, onPress }: any) => (
  <TouchableOpacity
    style={[styles.toggleBtn, active && styles.toggleBtnActive]}
    onPress={onPress}
  >
    {icon && (
      <MaterialCommunityIcons
        name={icon}
        size={15}
        color={active ? T.accent : T.textSecondary}
      />
    )}
    {label && (
      <Text style={[styles.toggleBtnText, active && styles.toggleBtnTextActive]}>
        {label}
      </Text>
    )}
  </TouchableOpacity>
);

const QuickAction = ({ icon, label, onPress, danger }: any) => (
  <TouchableOpacity
    style={[styles.quickAction, danger && styles.quickActionDanger]}
    onPress={onPress}
  >
    <MaterialCommunityIcons name={icon} size={16} color={danger ? T.danger : T.textPrimary} />
    <Text style={[styles.quickActionLabel, danger && { color: T.danger }]}>{label}</Text>
  </TouchableOpacity>
);

const ColorPicker = ({ selected, onSelect }: any) => (
  <ScrollView
    horizontal
    showsHorizontalScrollIndicator={false}
    keyboardShouldPersistTaps="handled"
    nestedScrollEnabled
    contentContainerStyle={styles.colorRow}
  >
    {COLORS.map(color => (
      <TouchableOpacity key={color} onPress={() => onSelect(color)} style={styles.colorWrapper}>
        <View
          style={[
            styles.colorDot,
            { backgroundColor: color },
            selected === color && styles.colorDotSelected,
          ]}
        />
        {selected === color && (
          <MaterialCommunityIcons
            name="check"
            size={12}
            color={
              color === '#FFFFFF' || color === '#FDE68A' || color === '#FBBF24'
                ? '#000'
                : '#fff'
            }
            style={styles.colorCheck}
          />
        )}
      </TouchableOpacity>
    ))}
  </ScrollView>
);

// ─── Styles ───────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: T.bg },

  // Header
  header: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    borderBottomWidth: 0.5,
    borderBottomColor: T.border,
    gap: 8,
  },
  headerCenter: { flex: 1, alignItems: 'center' },
  headerTitle: { color: T.textPrimary, fontSize: 15, fontWeight: '700', letterSpacing: 0.2 },
  headerSub: { color: T.textMuted, fontSize: 10, marginTop: 1 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  iconBtn: {
    width: 34, height: 34, borderRadius: 17,
    backgroundColor: T.surfaceAlt,
    alignItems: 'center', justifyContent: 'center',
  },
  iconBtnDisabled: { opacity: 0.35 },
  saveBtn: {
    height: 34, paddingHorizontal: 14, borderRadius: 17,
    backgroundColor: T.accentGreen,
    flexDirection: 'row', alignItems: 'center', gap: 5,
  },
  saveBtnText: { color: '#fff', fontSize: 13, fontWeight: '700' },

  // Canvas
  canvasSection: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 4 },
  canvasWrap: {
    borderRadius: 16, overflow: 'hidden',
    backgroundColor: '#0F172A',
    borderWidth: 1, borderColor: T.border,
    alignSelf: 'center',
  },
  canvasHint: {
    position: 'absolute', bottom: 6, right: 8,
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: 'rgba(0,0,0,0.45)',
    borderRadius: 6, paddingHorizontal: 6, paddingVertical: 3,
  },
  canvasHintText: { color: 'rgba(255,255,255,0.65)', fontSize: 9, fontWeight: '600' },

  // Quick strip
  quickStrip: { flexDirection: 'row', marginTop: 8, gap: 6 },
  quickAction: {
    flex: 1, height: 42, borderRadius: 10,
    backgroundColor: T.surfaceAlt,
    alignItems: 'center', justifyContent: 'center',
    gap: 2, borderWidth: 0.5, borderColor: T.border,
  },
  quickActionDanger: {
    backgroundColor: 'rgba(239,68,68,0.12)',
    borderColor: 'rgba(239,68,68,0.2)',
  },
  quickActionLabel: { color: T.textSecondary, fontSize: 9, fontWeight: '600' },

  // Panel
  panel: {
    flex: 1, marginTop: 4,
    backgroundColor: T.surface,
    borderTopLeftRadius: 20, borderTopRightRadius: 20,
    borderTopWidth: 0.5, borderColor: T.border,
    overflow: 'hidden',
  },
  tabBar: {
    flexDirection: 'row', paddingTop: 4, paddingHorizontal: 12,
    borderBottomWidth: 0.5, borderBottomColor: T.border,
    backgroundColor: T.surface,
  },
  tabBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center',
    justifyContent: 'center', gap: 5,
    paddingVertical: 10,
    borderBottomWidth: 2, borderBottomColor: 'transparent',
  },
  tabBtnActive: { borderBottomColor: T.accent },
  tabBtnText: { color: T.textSecondary, fontSize: 12, fontWeight: '600' },
  tabBtnTextActive: { color: T.accent },
  tabBadge: {
    width: 6, height: 6, borderRadius: 3,
    backgroundColor: T.accentGreen,
    marginLeft: -2, marginTop: -6,
  },
  panelScroll: { flex: 1 },
  panelContent: { padding: 12, paddingBottom: 60, gap: 10 },
  panelSection: {
    backgroundColor: T.surfaceAlt,
    borderRadius: 14, padding: 12,
    borderWidth: 0.5, borderColor: T.border,
  },
  panelSectionTitle: {
    color: T.textMuted, fontSize: 10, fontWeight: '700',
    letterSpacing: 0.8, textTransform: 'uppercase', marginBottom: 10,
  },

  // Add tab
  addGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  addCard: {
    width: (MAX_CANVAS_W - 32) / 2 - 4,
    height: 72, borderRadius: 12,
    backgroundColor: T.surface,
    alignItems: 'center', justifyContent: 'center',
    gap: 6, borderWidth: 0.5, borderColor: T.border,
  },
  addCardIcon: {
    width: 40, height: 40, borderRadius: 12,
    alignItems: 'center', justifyContent: 'center',
  },
  addCardLabel: { color: T.textSecondary, fontSize: 11, fontWeight: '600' },

  // Stickers
  stickerGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  stickerCard: {
    width: 52, height: 52, borderRadius: 12,
    backgroundColor: T.surface,
    alignItems: 'center', justifyContent: 'center',
    gap: 2, borderWidth: 0.5, borderColor: T.border,
  },
  stickerCardActive: {
    borderColor: T.accent,
    backgroundColor: 'rgba(56,189,248,0.08)',
  },
  stickerLabel: { color: T.textMuted, fontSize: 8, fontWeight: '600' },

  // Sliders
  sliderRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  slider: { flex: 1, height: 32 },
  sliderValue: {
    color: T.textPrimary, fontSize: 12, fontWeight: '700',
    minWidth: 36, textAlign: 'right',
  },
  sliderRowWrap: { marginBottom: 6 },
  sliderRowHeader: {
    flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 2,
  },
  sliderRowLabel: { color: T.textMuted, fontSize: 11, fontWeight: '600', flex: 1 },
  sliderRowValue: { color: T.textPrimary, fontSize: 12, fontWeight: '700' },

  // Layer card
  layerCard: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: T.surfaceAlt,
    borderRadius: 14, padding: 12,
    borderWidth: 0.5, borderColor: T.borderActive + '44',
  },
  layerCardIcon: {
    width: 36, height: 36, borderRadius: 10,
    alignItems: 'center', justifyContent: 'center',
  },
  layerCardTitle: { color: T.textPrimary, fontSize: 13, fontWeight: '700', marginBottom: 2 },
  layerCardSub: { color: T.textMuted, fontSize: 10 },

  // Nudge
  nudgeGrid: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginTop: 8 },
  nudgeBtn: {
    width: 38, height: 38, borderRadius: 10,
    backgroundColor: T.surface,
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 0.5, borderColor: T.border,
  },
  nudgeBtnText: { color: T.textSecondary, fontSize: 14 },

  // Toggles
  toggleRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  toggleBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    height: 34, paddingHorizontal: 12, borderRadius: 10,
    backgroundColor: T.surface,
    borderWidth: 0.5, borderColor: T.border,
  },
  toggleBtnActive: { backgroundColor: 'rgba(56,189,248,0.12)', borderColor: T.accent },
  toggleBtnText: { color: T.textSecondary, fontSize: 12, fontWeight: '600' },
  toggleBtnTextActive: { color: T.accent },

  // Edit text btn
  editTextBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: T.surface, borderRadius: 10, padding: 12,
    borderWidth: 0.5, borderColor: T.borderActive + '55',
  },
  editTextBtnLabel: { flex: 1, color: T.textPrimary, fontSize: 13, fontWeight: '600' },

  // Colors
  colorRow: { gap: 10, paddingVertical: 4, paddingHorizontal: 2 },
  colorWrapper: { alignItems: 'center', justifyContent: 'center', width: 38, height: 38 },
  colorDot: {
    width: 34, height: 34, borderRadius: 17,
    borderWidth: 2, borderColor: 'rgba(255,255,255,0.2)',
  },
  colorDotSelected: { borderColor: T.accent, borderWidth: 2.5 },
  colorCheck: { position: 'absolute' },

  // Layer badges
  resizeDot: {
    position: 'absolute', right: -8, bottom: -8,
    width: 16, height: 16, borderRadius: 8,
    backgroundColor: T.accent,
    borderWidth: 2, borderColor: '#fff',
    alignItems: 'center', justifyContent: 'center',
  },
  lockBadge: {
    position: 'absolute', left: -8, top: -8,
    width: 18, height: 18, borderRadius: 9,
    backgroundColor: T.danger,
    alignItems: 'center', justifyContent: 'center',
  },

  // Empty state
  emptyState: {
    alignItems: 'center', justifyContent: 'center',
    paddingVertical: 32, gap: 8,
  },
  emptyTitle: { color: T.textSecondary, fontSize: 14, fontWeight: '700' },
  emptyBody: {
    color: T.textMuted, fontSize: 12,
    textAlign: 'center', maxWidth: 220, lineHeight: 18,
  },

  qrBgGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  qrBgSwatch: {
    width: '30%',
    minWidth: 88,
    height: 52,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: T.border,
    gap: 2,
    paddingHorizontal: 4,
  },
  qrBgSwatchTransparent: {
    backgroundColor: T.surface,
  },
  qrBgSwatchSelected: {
    borderColor: T.accent,
    borderWidth: 2,
  },
  qrBgLabel: {
    color: T.textMuted,
    fontSize: 9,
    fontWeight: '700',
  },
  qrScanHint: {
    color: T.textMuted,
    fontSize: 11,
    lineHeight: 16,
    marginTop: 8,
  },

  // Modal
  modalBackdrop: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: '#1C2537',
    borderTopLeftRadius: 24, borderTopRightRadius: 24,
    padding: 20,
    paddingBottom: Platform.OS === 'ios' ? 36 : 24,
  },
  modalHandle: {
    width: 40, height: 4, borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignSelf: 'center', marginBottom: 16,
  },
  modalTitle: { color: T.textPrimary, fontSize: 17, fontWeight: '800', marginBottom: 14 },
  modalInput: {
    backgroundColor: T.surface,
    borderWidth: 1, borderColor: T.border,
    borderRadius: 14,
    paddingHorizontal: 14, paddingVertical: 12,
    color: T.textPrimary, fontSize: 16,
    minHeight: 80, textAlignVertical: 'top',
  },
  modalCharCount: { color: T.textMuted, fontSize: 11, textAlign: 'right', marginTop: 4 },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 16 },
  modalCancelBtn: {
    flex: 1, height: 46, borderRadius: 23,
    backgroundColor: T.surface,
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 0.5, borderColor: T.border,
  },
  modalCancelText: { color: T.textSecondary, fontWeight: '700', fontSize: 14 },
  modalConfirmBtn: {
    flex: 2, height: 46, borderRadius: 23,
    backgroundColor: T.accentGreen,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
  },
  modalConfirmText: { color: '#fff', fontWeight: '800', fontSize: 14 },
});

export default OfferTemplateEditorScreen;
