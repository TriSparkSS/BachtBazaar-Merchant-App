import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  PermissionsAndroid,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { Camera, CameraType } from 'react-native-camera-kit';
import { useNavigation } from '@react-navigation/native';
import ScreenSafeArea from '../../../../components/ScreenSafeArea';
import ScreenHeader from '../../../../components/ScreenHeader';
import { colors } from '../../../../helpers/styles';
import { formatRupee } from '../../../../helpers/currency';
import { useAppContext } from '../../../../context/AppContext';
import { appAlert } from '../../../../services/dialogService';
import { redeemOfferMerchantRequest, trackMerchantRedeemClickRequest } from '../../../../services/merchantApi';
import { parseQrCodeValue, ParsedQrData } from '../../../../helpers/offerQrCode';
import { resolveJournalShopId } from '../../../../helpers/customerJournalUtils';

const requestCameraPermission = async () => {
  if (Platform.OS !== 'android') {
    return true;
  }

  const granted = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.CAMERA, {
    title: 'Camera permission',
    message: 'Allow camera access to scan customer offer QR codes.',
    buttonPositive: 'Allow',
    buttonNegative: 'Cancel',
  });

  return granted === PermissionsAndroid.RESULTS.GRANTED;
};

const formatDate = (value?: string) => {
  if (!value) {
    return null;
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const OfferQrScanScreen = () => {
  const navigation = useNavigation<any>();
  const { authToken, merchant, merchantProfileSnapshot } = useAppContext();
  const [hasPermission, setHasPermission] = useState<boolean | null>(null);
  const [scanData, setScanData] = useState<ParsedQrData | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);
  const [isRedeeming, setIsRedeeming] = useState(false);
  const lastScanRef = useRef('');

  const isScanning = !scanData;

  useEffect(() => {
    let mounted = true;
    requestCameraPermission().then((granted) => {
      if (mounted) {
        setHasPermission(granted);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  const handleReadCode = useCallback((event: any) => {
    const value = String(event?.nativeEvent?.codeStringValue || '').trim();
    if (!value || scanData || value === lastScanRef.current) {
      return;
    }

    lastScanRef.current = value;
    const parsed = parseQrCodeValue(value);
    console.log('[OfferQrScan] Scan complete:', {
      rawLength: value.length,
      canRedeem: parsed.canRedeem,
      userId: parsed.userId,
      offerId: parsed.offerId,
      title: parsed.title,
    });
    setScanData(parsed);
    setIsSuccess(false);
  }, [scanData]);

  const handleScanAgain = () => {
    lastScanRef.current = '';
    setScanData(null);
    setIsSuccess(false);
  };

  const handleRedeem = async () => {
    if (!authToken) {
      appAlert('Session expired', 'Please login again.');
      return;
    }
    if (!scanData?.userId) {
      appAlert('Invalid QR', 'Customer ID is missing from this QR code.');
      return;
    }
    if (!scanData?.offerId) {
      appAlert('Invalid QR', 'Offer ID is missing from this QR code.');
      return;
    }

    try {
      setIsRedeeming(true);
      const response = await redeemOfferMerchantRequest(authToken, scanData.offerId, scanData.userId);
      setIsSuccess(true);
      try {
        await trackMerchantRedeemClickRequest(authToken, {
          offerId: scanData.offerId,
          userId: scanData.userId,
          shopId: scanData.shopId || resolveJournalShopId(merchantProfileSnapshot, merchant) || undefined,
        });
      } catch {
        // Redemption already succeeded; analytics click should not block the merchant.
      }
      if (response.message) {
        appAlert('Offer redeemed', response.message);
      }
    } catch (error: any) {
      appAlert('Redemption failed', error?.message || 'Unable to redeem this offer.');
    } finally {
      setIsRedeeming(false);
    }
  };

  if (hasPermission === null) {
    return (
      <ScreenSafeArea style={styles.container}>
        <ScreenHeader title="Scan Offer" />
        <View style={styles.centerState}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      </ScreenSafeArea>
    );
  }

  if (!hasPermission) {
    return (
      <ScreenSafeArea style={styles.container}>
        <ScreenHeader title="Scan Offer" />
        <View style={styles.centerState}>
          <MaterialCommunityIcons name="camera-off-outline" size={40} color="#94A3B8" />
          <Text style={styles.centerTitle}>Camera access needed</Text>
          <TouchableOpacity style={styles.primaryBtn} onPress={async () => setHasPermission(await requestCameraPermission())}>
            <Text style={styles.primaryBtnText}>Enable Camera</Text>
          </TouchableOpacity>
        </View>
      </ScreenSafeArea>
    );
  }

  return (
    <ScreenSafeArea style={styles.container} edges={['top', 'bottom']}>
      <ScreenHeader title="Scan Offer" subtitle="Scan customer QR to redeem" />

      <View style={styles.cameraWrap}>
        {isScanning ? (
          <>
            <Camera
              style={styles.camera}
              cameraType={CameraType.Back}
              scanBarcode
              showFrame={false}
              onReadCode={handleReadCode}
            />
            <View style={styles.frameBox} pointerEvents="none">
              <View style={[styles.corner, styles.cornerTL]} />
              <View style={[styles.corner, styles.cornerTR]} />
              <View style={[styles.corner, styles.cornerBL]} />
              <View style={[styles.corner, styles.cornerBR]} />
            </View>
          </>
        ) : (
          <View style={styles.scannedPlaceholder}>
            <MaterialCommunityIcons
              name={isSuccess ? 'check-circle' : 'qrcode-scan'}
              size={48}
              color={isSuccess ? '#16A34A' : colors.primary}
            />
            <Text style={styles.scannedPlaceholderText}>
              {isSuccess ? 'Redeemed successfully' : 'QR scanned'}
            </Text>
          </View>
        )}
      </View>

      <View style={styles.panel}>
        {!scanData ? (
          <Text style={styles.hintText}>Point the camera at the customer&apos;s offer QR code</Text>
        ) : (
          <>
            <Text style={styles.offerTitle}>{scanData.title}</Text>
            {!!scanData.customerName && <Text style={styles.customerName}>{scanData.customerName}</Text>}

            <View style={styles.metaRow}>
              {scanData.discountPercentage != null ? (
                <Text style={styles.metaChip}>{scanData.discountPercentage}% off</Text>
              ) : null}
              {scanData.minimumPurchaseAmount != null ? (
                <Text style={styles.metaChip}>Min {formatRupee(scanData.minimumPurchaseAmount)}</Text>
              ) : null}
              {scanData.validTill ? <Text style={styles.metaChip}>Till {formatDate(scanData.validTill)}</Text> : null}
            </View>

            {!scanData.canRedeem ? (
              <Text style={styles.errorText}>
                This QR is missing a customer or offer ID and cannot be redeemed.
              </Text>
            ) : null}

            {!isSuccess ? (
              <TouchableOpacity
                style={[styles.primaryBtn, (!scanData.canRedeem || isRedeeming) && styles.primaryBtnDisabled]}
                onPress={handleRedeem}
                disabled={!scanData.canRedeem || isRedeeming}
              >
                {isRedeeming ? (
                  <ActivityIndicator color={colors.white} />
                ) : (
                  <Text style={styles.primaryBtnText}>Redeem Offer</Text>
                )}
              </TouchableOpacity>
            ) : null}

            <TouchableOpacity style={styles.secondaryBtn} onPress={handleScanAgain}>
              <Text style={styles.secondaryBtnText}>Scan Again</Text>
            </TouchableOpacity>
          </>
        )}
      </View>
    </ScreenSafeArea>
  );
};

export default OfferQrScanScreen;

const FRAME = 240;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  centerState: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  centerTitle: { fontSize: 16, fontWeight: '700', color: colors.darkblue },
  cameraWrap: {
    flex: 1,
    marginHorizontal: 16,
    marginTop: 8,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: '#0F172A',
  },
  camera: { flex: 1 },
  frameBox: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  corner: {
    position: 'absolute',
    width: 24,
    height: 24,
    borderColor: '#FFFFFF',
  },
  cornerTL: { top: '50%', left: '50%', marginTop: -FRAME / 2, marginLeft: -FRAME / 2, borderTopWidth: 3, borderLeftWidth: 3, borderTopLeftRadius: 10 },
  cornerTR: { top: '50%', left: '50%', marginTop: -FRAME / 2, marginLeft: FRAME / 2 - 24, borderTopWidth: 3, borderRightWidth: 3, borderTopRightRadius: 10 },
  cornerBL: { top: '50%', left: '50%', marginTop: FRAME / 2 - 24, marginLeft: -FRAME / 2, borderBottomWidth: 3, borderLeftWidth: 3, borderBottomLeftRadius: 10 },
  cornerBR: { top: '50%', left: '50%', marginTop: FRAME / 2 - 24, marginLeft: FRAME / 2 - 24, borderBottomWidth: 3, borderRightWidth: 3, borderBottomRightRadius: 10 },
  scannedPlaceholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F1F5F9',
    gap: 8,
  },
  scannedPlaceholderText: { fontSize: 15, fontWeight: '700', color: colors.darkblue },
  panel: {
    backgroundColor: colors.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 24,
    borderTopWidth: 1,
    borderColor: '#E2E8F0',
    gap: 12,
  },
  hintText: {
    fontSize: 14,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 20,
    fontWeight: '600',
  },
  offerTitle: { fontSize: 20, fontWeight: '800', color: colors.darkblue },
  customerName: { fontSize: 14, color: '#64748B', fontWeight: '600' },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  metaChip: {
    backgroundColor: colors.pastelBlue,
    color: colors.primaryDark,
    fontSize: 12,
    fontWeight: '700',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    overflow: 'hidden',
  },
  errorText: { fontSize: 13, color: '#B45309', lineHeight: 18, fontWeight: '600' },
  primaryBtn: {
    backgroundColor: colors.primary,
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnDisabled: { opacity: 0.5 },
  primaryBtnText: { color: colors.white, fontSize: 15, fontWeight: '800' },
  secondaryBtn: { alignItems: 'center', paddingVertical: 8 },
  secondaryBtnText: { color: colors.primaryDark, fontSize: 14, fontWeight: '700' },
});
