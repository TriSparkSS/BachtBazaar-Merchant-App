import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Dimensions,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Camera, CameraType } from 'react-native-camera-kit';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { pickOfferSquareImageOrNull, squareOfferImageFromUri } from '../../../../../helpers/pickOfferSquareImage';
import { requestAndroidCameraPermission } from '../../../../../helpers/imageCompression';
import { finishOfferCamera } from '../../../../../helpers/offerCameraSession';
import { useCatalogWording } from '../../../../../helpers/useCatalogWording';
import { appAlert } from '../../../../../services/dialogService';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');
const FRAME_SIZE = Math.min(SCREEN_WIDTH - 48, Math.round(SCREEN_HEIGHT * 0.42));
const ORANGE = '#F5A524';

const Corner = ({ style }: { style: object }) => (
  <View style={[styles.corner, style]} />
);

const OfferCameraScreen = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const fileName = String(route?.params?.fileName || 'offer-banner.jpg');
  const insets = useSafeAreaInsets();
  const { w } = useCatalogWording();
  const cameraRef = useRef<any>(null);
  const finishedRef = useRef(false);
  const [hasPermission, setHasPermission] = useState<boolean | null>(null);
  const [facing, setFacing] = useState<CameraType>(CameraType.Back);
  const [flashOn, setFlashOn] = useState(false);
  const [isCapturing, setIsCapturing] = useState(false);

  useEffect(() => {
    let mounted = true;
    requestAndroidCameraPermission().then((allowed) => {
      if (mounted) setHasPermission(allowed);
    });
    return () => {
      mounted = false;
      if (!finishedRef.current) {
        finishedRef.current = true;
        finishOfferCamera(null);
      }
    };
  }, []);

  const closeWith = (result: Awaited<ReturnType<typeof pickOfferSquareImageOrNull>>) => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    finishOfferCamera(result);
    navigation.goBack();
  };

  const capturePhoto = async () => {
    if (!cameraRef.current || isCapturing) return;
    try {
      setIsCapturing(true);
      const photo = await cameraRef.current.capture();
      const uri = photo?.uri || photo?.path;
      if (!uri) {
        appAlert('Photo failed', 'The camera did not return a photo. Please try again.');
        return;
      }
      const square = await squareOfferImageFromUri(uri, fileName);
      if (!square) return;
      closeWith(square);
    } catch (error: any) {
      appAlert('Photo failed', error?.message || 'Unable to take a 1:1 photo. Please try again.');
    } finally {
      setIsCapturing(false);
    }
  };

  const openGallery = async () => {
    if (isCapturing) return;
    try {
      const cropped = await pickOfferSquareImageOrNull('gallery', fileName);
      if (!cropped) return;
      closeWith(cropped);
    } catch (error: any) {
      appAlert('Image crop failed', error?.message || 'Unable to prepare image. Try another photo.');
    }
  };

  if (hasPermission === null) {
    return (
      <View style={styles.screen}>
        <ActivityIndicator color="#FFFFFF" />
      </View>
    );
  }

  if (!hasPermission) {
    return (
      <View style={[styles.screen, styles.center]}>
        <Text style={styles.permissionTitle}>Camera access needed</Text>
        <TouchableOpacity style={styles.permissionBtn} onPress={() => navigation.goBack()}>
          <Text style={styles.permissionBtnText}>Go back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const frameTop = Math.max(insets.top + 78, (SCREEN_HEIGHT - FRAME_SIZE) * 0.34);

  return (
    <View style={styles.screen}>
      <StatusBar barStyle="light-content" translucent backgroundColor="transparent" />
      <Camera
        ref={cameraRef}
        style={StyleSheet.absoluteFill}
        cameraType={facing}
        flashMode={flashOn ? 'on' : 'off'}
        torchMode={flashOn ? 'on' : 'off'}
        focusMode="on"
        zoomMode="on"
      />

      <View style={[styles.dim, { top: 0, left: 0, right: 0, height: frameTop }]} pointerEvents="none" />
      <View style={[styles.dim, { top: frameTop, height: FRAME_SIZE, left: 0, width: (SCREEN_WIDTH - FRAME_SIZE) / 2 }]} pointerEvents="none" />
      <View style={[styles.dim, { top: frameTop, height: FRAME_SIZE, right: 0, width: (SCREEN_WIDTH - FRAME_SIZE) / 2 }]} pointerEvents="none" />
      <View style={[styles.dim, { top: frameTop + FRAME_SIZE, left: 0, right: 0, bottom: 0 }]} pointerEvents="none" />

      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <TouchableOpacity style={styles.headerBtn} onPress={() => closeWith(null)} hitSlop={8}>
          <MaterialCommunityIcons name="arrow-left" size={22} color="#FFFFFF" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{w('Take Product Photo')}</Text>
        <TouchableOpacity style={styles.headerBtn} onPress={() => setFlashOn((on) => !on)} hitSlop={8}>
          <MaterialCommunityIcons name={flashOn ? 'flash' : 'flash-outline'} size={22} color={flashOn ? ORANGE : '#FFFFFF'} />
        </TouchableOpacity>
      </View>

      <View style={[styles.frameWrap, { top: frameTop, width: FRAME_SIZE, height: FRAME_SIZE }]} pointerEvents="none">
        <View style={styles.fitBadge}>
          <Text style={styles.fitBadgeText}>1:1 Fit</Text>
        </View>
        <Corner style={styles.cornerTL} />
        <Corner style={styles.cornerTR} />
        <Corner style={styles.cornerBL} />
        <Corner style={styles.cornerBR} />
      </View>

      <View style={[styles.noteCard, { top: Math.min(frameTop + FRAME_SIZE + 16, SCREEN_HEIGHT - insets.bottom - 168) }]}>
        <MaterialCommunityIcons name="alert" size={18} color={ORANGE} />
        <Text style={styles.noteText}>
          <Text style={styles.noteLabel}>Note: </Text>
          All clicked or gallery photos will be reviewed by the NearEt team. Your offer goes live once approved.
        </Text>
      </View>

      <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        <TouchableOpacity style={styles.sideAction} onPress={openGallery} disabled={isCapturing}>
          <View style={styles.galleryThumb}>
            <MaterialCommunityIcons name="image-outline" size={22} color="#E2E8F0" />
          </View>
          <Text style={styles.sideLabel}>Gallery</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.shutterOuter} onPress={capturePhoto} disabled={isCapturing} activeOpacity={0.85}>
          {isCapturing ? <ActivityIndicator color="#0F172A" /> : <View style={styles.shutterInner} />}
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.sideAction}
          onPress={() => setFacing((current) => (current === CameraType.Back ? CameraType.Front : CameraType.Back))}
          disabled={isCapturing}
        >
          <View style={styles.flipBtn}>
            <MaterialCommunityIcons name="camera-flip-outline" size={24} color="#FFFFFF" />
          </View>
        </TouchableOpacity>
      </View>
    </View>
  );
};

export default OfferCameraScreen;

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#05070B',
  },
  center: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  permissionTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  permissionBtn: {
    marginTop: 16,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  permissionBtnText: {
    color: '#0F172A',
    fontWeight: '700',
  },
  dim: {
    position: 'absolute',
    backgroundColor: 'rgba(5,7,11,0.42)',
  },
  header: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 3,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
  },
  headerBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(15,23,42,0.45)',
  },
  headerTitle: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '700',
  },
  frameWrap: {
    position: 'absolute',
    left: (SCREEN_WIDTH - FRAME_SIZE) / 2,
    zIndex: 2,
  },
  fitBadge: {
    position: 'absolute',
    top: -34,
    alignSelf: 'center',
    backgroundColor: 'rgba(15,23,42,0.72)',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  fitBadgeText: {
    color: ORANGE,
    fontSize: 12,
    fontWeight: '700',
  },
  corner: {
    position: 'absolute',
    width: 28,
    height: 28,
    borderColor: ORANGE,
  },
  cornerTL: {
    top: 0,
    left: 0,
    borderTopWidth: 4,
    borderLeftWidth: 4,
    borderTopLeftRadius: 8,
  },
  cornerTR: {
    top: 0,
    right: 0,
    borderTopWidth: 4,
    borderRightWidth: 4,
    borderTopRightRadius: 8,
  },
  cornerBL: {
    bottom: 0,
    left: 0,
    borderBottomWidth: 4,
    borderLeftWidth: 4,
    borderBottomLeftRadius: 8,
  },
  cornerBR: {
    bottom: 0,
    right: 0,
    borderBottomWidth: 4,
    borderRightWidth: 4,
    borderBottomRightRadius: 8,
  },
  noteCard: {
    position: 'absolute',
    left: 20,
    right: 20,
    zIndex: 3,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: 'rgba(15,23,42,0.82)',
    borderWidth: 1,
    borderColor: 'rgba(245,165,36,0.7)',
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  noteLabel: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  noteText: {
    flex: 1,
    color: '#F8FAFC',
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
  },
  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 28,
    paddingTop: 16,
    backgroundColor: '#0B1220',
  },
  sideAction: {
    width: 72,
    alignItems: 'center',
    gap: 6,
  },
  galleryThumb: {
    width: 52,
    height: 52,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#334155',
    backgroundColor: '#1E293B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sideLabel: {
    color: '#E2E8F0',
    fontSize: 12,
    fontWeight: '600',
  },
  shutterOuter: {
    width: 74,
    height: 74,
    borderRadius: 37,
    borderWidth: 4,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterInner: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: '#FFFFFF',
  },
  flipBtn: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
