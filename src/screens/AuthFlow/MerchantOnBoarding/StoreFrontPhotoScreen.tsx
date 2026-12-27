import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { pickCompressedImage } from '../../../helpers/imageCompression';
import ScreenSafeArea from '../../../components/ScreenSafeArea';
import ScreenHeader from '../../../components/ScreenHeader';
import ScreenFooter from '../../../components/ScreenFooter';
import { colors } from '../../../helpers/styles';
import { useAppContext } from '../../../context/AppContext';
import { appAlert } from '../../../services/dialogService';
import {
  distanceMetersBetween,
  getCurrentPosition,
  requestLocationPermission,
  resolveStoreCoordinates,
} from '../../../helpers/deviceLocation';
import { FORM_VALIDATION_COLORS } from '../../../helpers/formValidationUtils';

const PREMISE_PHOTO_MAX_DISTANCE_METERS = 100;

const INSTRUCTIONS = [
  'Turn on GPS so we can match this photo to your pinned shop location.',
  'Stand at your shop and capture a clear front photo of the signboard.',
  'You must be within 100 metres of the map pin. If you are farther, we will ask you to move closer.',
];

const SAMPLE_LABELS = ['Royal Cafe', 'Shreeji Emporium', 'Daily Mart', 'Style Boutique'];

const StoreFrontPhotoScreen = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { shopDraft, saveStoreBrandingDraft, storeBrandingDraft, refreshMerchantProfile, authToken } =
    useAppContext();
  const [photo, setPhoto] = useState<any>(storeBrandingDraft.storeFrontImage);
  const hasExistingPremisePhoto = Boolean(storeBrandingDraft.storeFrontUploaded);
  const [coordsText, setCoordsText] = useState('');
  const [isCapturing, setIsCapturing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [photoError, setPhotoError] = useState('');

  useFocusEffect(
    useCallback(() => {
      if (authToken && !storeBrandingDraft.storeFrontUrl && !storeBrandingDraft.storeFrontImage?.uri) {
        void refreshMerchantProfile();
      }
    }, [authToken, refreshMerchantProfile, storeBrandingDraft.storeFrontImage?.uri, storeBrandingDraft.storeFrontUrl]),
  );

  const confirmShopDistance = async () => {
    const shopCoords = resolveStoreCoordinates(shopDraft);
    if (!shopCoords) {
      appAlert(
        'Set shop location first',
        'Pin your business address on the map, then add the shop photo from that spot.',
      );
      navigation.navigate('MapPicker');
      return null;
    }

    try {
      const hasPermission = await requestLocationPermission();
      if (!hasPermission) {
        return { shopCoords, distanceMeters: null as number | null, coords: null };
      }
      const coords = await getCurrentPosition();
      const distanceMeters = Math.round(distanceMetersBetween(shopCoords, coords));
      if (distanceMeters > PREMISE_PHOTO_MAX_DISTANCE_METERS) {
        const message = `You are about ${distanceMeters} m away from the pinned shop. Stand within 100 m of your store and try again.`;
        setPhotoError(message);
        appAlert('Too far from shop', message);
        return null;
      }
      return { shopCoords, distanceMeters, coords };
    } catch {
      return { shopCoords, distanceMeters: null as number | null, coords: null };
    }
  };

  const savePickedPhoto = async (normalized: { uri?: string; type?: string; name?: string } | null, distanceMeters: number | null, coords: { latitude: number; longitude: number } | null) => {
    if (!normalized?.uri) {
      return;
    }
    const slimPhoto = {
      uri: normalized.uri,
      type: normalized.type || 'image/jpeg',
      name: normalized.name || `store-front-${Date.now()}.jpg`,
    };
    setPhoto(slimPhoto);
    setPhotoError('');
    if (distanceMeters != null && coords) {
      setCoordsText(
        `${distanceMeters} m from pinned shop · ${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)}`,
      );
    } else {
      setCoordsText('Photo saved. Location check was skipped because GPS was unavailable.');
    }
    await saveStoreBrandingDraft({ storeFrontImage: slimPhoto });
  };

  const capturePhoto = async () => {
    try {
      setIsCapturing(true);
      const location = await confirmShopDistance();
      if (!location) {
        return;
      }
      const normalized = await pickCompressedImage('camera', `store-front-${Date.now()}.jpg`, {
        allowGalleryFallback: false,
      });
      if (!normalized?.uri) {
        appAlert('Camera required', 'Premise photo must be taken with the camera at the shop. Gallery photos are not allowed.');
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 250));
      await savePickedPhoto(normalized, location.distanceMeters, location.coords);
    } catch (error: any) {
      appAlert('Capture failed', error?.message || 'Unable to capture shop photo. Please try the camera again.');
    } finally {
      setIsCapturing(false);
    }
  };

  const handleContinue = async () => {
    if (!photo?.uri) {
      setPhotoError('Business premise photo is required');
      appAlert('Incomplete details', 'Please complete: Business premise photo.');
      return;
    }
    setPhotoError('');
    try {
      setIsSaving(true);
      await saveStoreBrandingDraft({ storeFrontImage: photo, storeFrontUploaded: false });
      navigation.navigate('FinalizingDetails', route.params);
    } finally {
      setIsSaving(false);
    }
  };

  if (hasExistingPremisePhoto && !photo?.uri) {
    return (
      <ScreenSafeArea style={styles.container}>
        <ScreenHeader title="Business Premise Photo" subtitle="Already on your profile" />
        <View style={styles.existingWrap}>
          <MaterialCommunityIcons name="check-decagram" size={48} color="#15803d" />
          <Text style={styles.existingTitle}>Premise photo already saved</Text>
          <Text style={styles.existingSubtitle}>
            We found a business premise photo on your merchant profile. You do not need to capture it again.
          </Text>
        </View>
        <ScreenFooter absolute={false}>
          <TouchableOpacity
            style={styles.continueBtn}
            activeOpacity={0.9}
            onPress={() => navigation.navigate('FinalizingDetails', route.params)}
          >
            <Text style={styles.continueBtnText}>Continue to branding</Text>
          </TouchableOpacity>
        </ScreenFooter>
      </ScreenSafeArea>
    );
  }

  return (
    <ScreenSafeArea style={styles.container}>
      <ScreenHeader
        title="Upload shop photo"
        subtitle="Capture from the pinned location (within 100 m)"
      />

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {hasExistingPremisePhoto ? (
          <View style={styles.existingBanner}>
            <MaterialCommunityIcons name="check-circle-outline" size={20} color="#15803d" />
            <Text style={styles.existingBannerText}>
              A premise photo is already on file. Capture again only if you want to replace it.
            </Text>
          </View>
        ) : null}

        <Text style={styles.sectionTitle}>Instructions</Text>
        {INSTRUCTIONS.map((line) => (
          <View key={line} style={styles.instructionRow}>
            <Text style={styles.bullet}>•</Text>
            <Text style={styles.instructionText}>{line}</Text>
          </View>
        ))}

        <TouchableOpacity
          style={[styles.captureZone, photoError ? styles.captureZoneError : null]}
          activeOpacity={0.9}
          onPress={capturePhoto}
          disabled={isCapturing}
        >
          {photo?.uri ? (
            <Image source={{ uri: photo.uri }} style={styles.previewImage} resizeMode="contain" />
          ) : (
            <>
              <MaterialCommunityIcons name="camera-outline" size={42} color={colors.primary} />
              <Text style={styles.captureText}>Capture business premise front photo</Text>
              <Text style={styles.captureHint}>Camera only — gallery photos are not allowed</Text>
            </>
          )}
          {isCapturing ? <ActivityIndicator style={styles.captureLoader} color={colors.primary} /> : null}
        </TouchableOpacity>
        {photoError ? <Text style={styles.fieldErrorText}>{photoError}</Text> : null}

        {coordsText ? (
          <View style={styles.coordsPill}>
            <MaterialCommunityIcons name="crosshairs-gps" size={16} color="#166534" />
            <Text style={styles.coordsText}>{coordsText}</Text>
          </View>
        ) : null}

        <Text style={[styles.sectionTitle, { marginTop: 18 }]}>Sample Reference Photos</Text>
        <View style={styles.sampleGrid}>
          {SAMPLE_LABELS.map((label) => (
            <View key={label} style={styles.sampleCard}>
              <MaterialCommunityIcons name="storefront-outline" size={28} color="#64748B" />
              <Text style={styles.sampleLabel}>{label}</Text>
            </View>
          ))}
        </View>
      </ScrollView>

      <ScreenFooter absolute={false}>
        {hasExistingPremisePhoto && photo?.uri ? (
          <TouchableOpacity
            style={[styles.continueBtn, styles.secondaryContinueBtn]}
            activeOpacity={0.9}
            onPress={() => navigation.navigate('FinalizingDetails', route.params)}
          >
            <Text style={styles.secondaryContinueBtnText}>Keep existing photo</Text>
          </TouchableOpacity>
        ) : null}
        <TouchableOpacity style={styles.continueBtn} activeOpacity={0.9} onPress={handleContinue} disabled={isSaving}>
          {isSaving ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.continueBtnText}>
              {hasExistingPremisePhoto ? 'Save new photo and continue' : 'Save and Continue'}
            </Text>
          )}
        </TouchableOpacity>
      </ScreenFooter>
    </ScreenSafeArea>
  );
};

export default StoreFrontPhotoScreen;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  content: { padding: 16, paddingBottom: 24 },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A', marginBottom: 10 },
  instructionRow: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  bullet: { color: '#64748B', fontSize: 16, lineHeight: 20 },
  instructionText: { flex: 1, fontSize: 14, color: '#64748B', lineHeight: 20 },
  captureZoneError: {
    borderColor: FORM_VALIDATION_COLORS.errorBorder,
    backgroundColor: '#FEF2F2',
  },
  fieldErrorText: {
    color: FORM_VALIDATION_COLORS.errorText,
    fontSize: 12,
    marginTop: 8,
    fontWeight: '600',
  },
  captureZone: {
    marginTop: 8,
    minHeight: 220,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: colors.primary,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    backgroundColor: '#F8FAFC',
    overflow: 'hidden',
  },
  captureText: { marginTop: 10, fontSize: 15, fontWeight: '700', color: colors.primary, textAlign: 'center' },
  captureHint: { marginTop: 4, fontSize: 12, fontWeight: '600', color: '#64748B', textAlign: 'center' },
  previewImage: { width: '100%', height: 220, borderRadius: 12 },
  captureLoader: { position: 'absolute' },
  coordsPill: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#ECFDF3',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#BBF7D0',
  },
  coordsText: { flex: 1, fontSize: 12, color: '#166534', fontWeight: '600' },
  sampleGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  sampleCard: {
    width: '48%',
    aspectRatio: 1.2,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    padding: 8,
  },
  sampleLabel: { fontSize: 11, fontWeight: '700', color: '#64748B', textAlign: 'center' },
  continueBtn: {
    backgroundColor: colors.primary,
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
  },
  continueBtnText: { color: '#fff', fontSize: 16, fontWeight: '800' },
  secondaryContinueBtn: {
    backgroundColor: '#E2E8F0',
    marginBottom: 10,
  },
  secondaryContinueBtnText: { color: '#0F172A', fontSize: 15, fontWeight: '800' },
  existingWrap: {
    flex: 1,
    padding: 24,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  existingTitle: { fontSize: 20, fontWeight: '800', color: '#0F172A', textAlign: 'center' },
  existingSubtitle: { fontSize: 14, lineHeight: 20, color: '#64748B', textAlign: 'center' },
  existingBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#ECFDF3',
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#BBF7D0',
  },
  existingBannerText: { flex: 1, fontSize: 13, lineHeight: 18, color: '#166534', fontWeight: '600' },
});
