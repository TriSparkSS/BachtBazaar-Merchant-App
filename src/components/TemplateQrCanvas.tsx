import React, { useMemo, useRef } from 'react';
import { Image, PanResponder, StyleSheet, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { APP_LOGO } from '../helpers/qrDesign';
import { QrPlacementConfig } from '../services/qrTemplateApi';

type TemplateQrCanvasProps = {
  templateUri: string;
  qrValue: string;
  qrColor?: string;
  canvasWidth: number;
  canvasHeight: number;
  qrLeft: number;
  qrTop: number;
  qrSize: number;
  showShopName?: boolean;
  showLogo?: boolean;
  shopName?: string;
  onMove: (left: number, top: number) => void;
};

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

const TemplateQrCanvas = ({
  templateUri,
  qrValue,
  qrColor = '#0F172A',
  canvasWidth,
  canvasHeight,
  qrLeft,
  qrTop,
  qrSize,
  showShopName,
  showLogo,
  shopName,
  onMove,
}: TemplateQrCanvasProps) => {
  const dragStart = useRef({ left: qrLeft, top: qrTop });

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_, gesture) => Math.abs(gesture.dx) + Math.abs(gesture.dy) > 2,
        onPanResponderGrant: () => {
          dragStart.current = { left: qrLeft, top: qrTop };
        },
        onPanResponderMove: (_, gesture) => {
          const nextLeft = clamp(dragStart.current.left + gesture.dx, 0, canvasWidth - qrSize);
          const nextTop = clamp(dragStart.current.top + gesture.dy, 0, canvasHeight - qrSize);
          onMove(nextLeft, nextTop);
        },
        onPanResponderRelease: (_, gesture) => {
          const nextLeft = clamp(dragStart.current.left + gesture.dx, 0, canvasWidth - qrSize);
          const nextTop = clamp(dragStart.current.top + gesture.dy, 0, canvasHeight - qrSize);
          onMove(nextLeft, nextTop);
        },
      }),
    [canvasHeight, canvasWidth, onMove, qrLeft, qrSize, qrTop],
  );

  return (
    <View style={[styles.canvas, { width: canvasWidth, height: canvasHeight }]}>
      {templateUri ? (
        <Image source={{ uri: templateUri }} style={styles.templateImage} resizeMode="cover" />
      ) : (
        <View style={styles.templatePlaceholder}>
          <MaterialCommunityIcons name="image-outline" size={34} color="#94A3B8" />
        </View>
      )}

      <View
        {...panResponder.panHandlers}
        style={[
          styles.qrOverlay,
          {
            left: qrLeft,
            top: qrTop,
            width: qrSize,
            height: qrSize,
          },
        ]}
      >
        <View style={styles.qrFrame}>
          {qrValue ? (
            <QRCode
              value={qrValue}
              size={Math.max(48, qrSize - 16)}
              color={qrColor}
              backgroundColor="#FFFFFF"
              quietZone={2}
              ecl="H"
            />
          ) : (
            <MaterialCommunityIcons name="qrcode" size={32} color="#94A3B8" />
          )}
        </View>
        <View style={styles.dragHint}>
          <MaterialCommunityIcons name="drag" size={12} color="#64748B" />
        </View>
      </View>

      {showLogo ? (
        <View style={styles.logoBadge}>
          <Image source={APP_LOGO} style={styles.logoImage} resizeMode="contain" />
        </View>
      ) : null}

      {showShopName && shopName ? (
        <View style={styles.shopNameBar}>
          <Text style={styles.shopNameText} numberOfLines={1}>
            {shopName}
          </Text>
        </View>
      ) : null}
    </View>
  );
};

export default TemplateQrCanvas;

const styles = StyleSheet.create({
  canvas: {
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#E2E8F0',
    alignSelf: 'center',
  },
  templateImage: {
    ...StyleSheet.absoluteFillObject,
    width: '100%',
    height: '100%',
  },
  templatePlaceholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F1F5F9',
  },
  qrOverlay: {
    position: 'absolute',
    zIndex: 4,
  },
  qrFrame: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#2563EB',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 4,
  },
  dragHint: {
    position: 'absolute',
    right: -4,
    bottom: -4,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoBadge: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    zIndex: 3,
  },
  logoImage: {
    width: 22,
    height: 22,
  },
  shopNameBar: {
    position: 'absolute',
    left: 10,
    right: 10,
    bottom: 10,
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    zIndex: 3,
  },
  shopNameText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
    textAlign: 'center',
  },
});

export type { QrPlacementConfig };
