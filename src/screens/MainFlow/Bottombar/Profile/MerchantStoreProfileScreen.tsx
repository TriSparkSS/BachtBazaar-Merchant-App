import React, { useMemo, useState } from 'react';
import {
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useNavigation } from '@react-navigation/native';
import ScreenSafeArea from '../../../../components/ScreenSafeArea';
import ScreenHeader from '../../../../components/ScreenHeader';
import DisplayableImage from '../../../../components/DisplayableImage';
import MerchantBlueTick from '../../../../components/MerchantBlueTick';
import JournalImageViewer from '../../../../components/JournalImageViewer';
import { colors } from '../../../../helpers/styles';
import { useAppContext } from '../../../../context/AppContext';
import { toAbsoluteMediaUrl } from '../../../../helpers/mediaUrl';
import { appAlert } from '../../../../services/dialogService';

const resolveDocUri = (value: any): string => {
  if (!value) return '';
  if (typeof value === 'string') return toAbsoluteMediaUrl(value);
  if (typeof value?.url === 'string') return toAbsoluteMediaUrl(value.url);
  if (typeof value?.uri === 'string') return value.uri;
  if (typeof value?.data === 'string' && value.data.length > 0) {
    const mime = value.contentType || 'image/jpeg';
    return `data:${mime};base64,${value.data}`;
  }
  return '';
};

const ImageTile = ({
  label,
  uri,
  onPress,
}: {
  label: string;
  uri: string;
  onPress: () => void;
}) => (
  <TouchableOpacity style={styles.imageTile} activeOpacity={0.9} onPress={onPress} disabled={!uri}>
    {uri ? (
      <DisplayableImage uri={uri} style={styles.imagePreview} resizeMode="contain" />
    ) : (
      <View style={[styles.imagePreview, styles.imagePlaceholder]}>
        <MaterialCommunityIcons name="image-off-outline" size={24} color="#94A3B8" />
      </View>
    )}
    <Text style={styles.imageLabel}>{label}</Text>
    {uri ? <Text style={styles.tapHint}>Tap to view full image</Text> : <Text style={styles.tapHintMuted}>Not uploaded</Text>}
  </TouchableOpacity>
);

const MerchantStoreProfileScreen = () => {
  const navigation = useNavigation<any>();
  const { merchant, merchantProfileSnapshot, personalDocumentDraft, businessDocumentDraft, shopDraft, storeBrandingDraft } =
    useAppContext();
  const [viewerUri, setViewerUri] = useState('');

  const shop = merchantProfileSnapshot?.shop || {};
  const personal = merchantProfileSnapshot?.personalDocuments || {};
  const business = merchantProfileSnapshot?.businessDocuments || {};

  const profileImageUri = useMemo(
    () => toAbsoluteMediaUrl(resolveDocUri(merchant?.profileImage) || resolveDocUri(merchantProfileSnapshot?.profileImage)),
    [merchant?.profileImage, merchantProfileSnapshot?.profileImage],
  );

  const logoUri = storeBrandingDraft.logoUrl || toAbsoluteMediaUrl(resolveDocUri(shop.logo || shop.logoImage));
  const bannerUri = storeBrandingDraft.bannerUrl || toAbsoluteMediaUrl(resolveDocUri(shop.shopBannerImage || shop.banner));
  const storeFrontUri =
    storeBrandingDraft.storeFrontUrl ||
    toAbsoluteMediaUrl(resolveDocUri(shop.storeFront || shop.storeFrontImage || shop.store_front_image));

  const personalDocUri =
    resolveDocUri(personalDocumentDraft.documentFile) ||
    resolveDocUri(personal?.aadharDocument || personal?.aadhaarDocument || personal?.panDocument || personal?.document);
  const businessDocUri =
    resolveDocUri(businessDocumentDraft.uploadedFile) ||
    resolveDocUri(business?.gstDocument || business?.tradeLicenseDocument || business?.document);

  const openDocument = async (uri: string, label: string) => {
    if (!uri) {
      appAlert(label, 'No document uploaded yet.');
      return;
    }
    if (uri.startsWith('data:') || /\.(jpe?g|png|webp|gif)$/i.test(uri.split('?')[0])) {
      setViewerUri(uri);
      return;
    }
    try {
      const canOpen = await Linking.canOpenURL(uri);
      if (!canOpen) {
        appAlert(label, 'Unable to open this document on your device.');
        return;
      }
      await Linking.openURL(uri);
    } catch {
      appAlert(label, 'Unable to open this document right now.');
    }
  };

  return (
    <ScreenSafeArea style={styles.container}>
      <ScreenHeader title="Store Profile" subtitle="View uploaded profile, store, and documents" />

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Merchant Profile</Text>
          <View style={styles.nameRow}>
            <Text style={styles.metaLine}>{merchant?.name || '—'}</Text>
            <MerchantBlueTick size={15} />
          </View>
          <Text style={styles.metaSub}>{merchant?.phone || '—'} · {merchant?.city || '—'}</Text>
          <View style={styles.grid}>
            <ImageTile label="Profile Photo" uri={profileImageUri} onPress={() => setViewerUri(profileImageUri)} />
          </View>
        </View>

        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Store Images</Text>
          <View style={styles.nameRow}>
            <Text style={styles.metaLine}>{shopDraft.shopName || shop.shopName || 'Your store'}</Text>
            <MerchantBlueTick size={15} />
          </View>
          <Text style={styles.metaSub}>{shopDraft.address || shop.address || 'Address not set'}</Text>
          <View style={styles.grid}>
            <ImageTile label="Store Logo" uri={logoUri} onPress={() => setViewerUri(logoUri)} />
            <ImageTile label="Store Banner" uri={bannerUri} onPress={() => setViewerUri(bannerUri)} />
            <ImageTile label="Premise Photo" uri={storeFrontUri} onPress={() => setViewerUri(storeFrontUri)} />
          </View>
          <TouchableOpacity style={styles.editBtn} onPress={() => navigation.navigate('FinalizingDetails')}>
            <MaterialCommunityIcons name="pencil-outline" size={16} color={colors.primaryDark} />
            <Text style={styles.editBtnText}>Edit store branding</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Documents</Text>
          <TouchableOpacity style={styles.docRow} onPress={() => openDocument(personalDocUri, 'Personal document')}>
            <MaterialCommunityIcons name="card-account-details-outline" size={20} color={colors.primary} />
            <View style={styles.docBody}>
              <Text style={styles.docTitle}>Personal KYC</Text>
              <Text style={styles.docSub}>{personalDocumentDraft.documentType || 'Aadhaar / PAN'}</Text>
            </View>
            <MaterialCommunityIcons name="open-in-new" size={18} color="#94A3B8" />
          </TouchableOpacity>
          <TouchableOpacity style={styles.docRow} onPress={() => openDocument(businessDocUri, 'Business document')}>
            <MaterialCommunityIcons name="file-document-outline" size={20} color={colors.primary} />
            <View style={styles.docBody}>
              <Text style={styles.docTitle}>Business Document</Text>
              <Text style={styles.docSub}>{businessDocumentDraft.selectedDocType || 'Business verification'}</Text>
            </View>
            <MaterialCommunityIcons name="open-in-new" size={18} color="#94A3B8" />
          </TouchableOpacity>
        </View>

        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Address Details</Text>
          <InfoRow label="Area" value={shopDraft.area || shop.area} />
          <InfoRow label="City" value={shopDraft.city || shop.city} />
          <InfoRow label="State" value={shopDraft.state || shop.state} />
          <InfoRow label="Pincode" value={shopDraft.pincode || shop.pincode} />
          <InfoRow label="Address" value={shopDraft.address || shop.address} />
          <TouchableOpacity style={styles.editBtn} onPress={() => navigation.navigate('MapPicker')}>
            <MaterialCommunityIcons name="map-marker-outline" size={16} color={colors.primaryDark} />
            <Text style={styles.editBtnText}>Edit business address</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      <JournalImageViewer visible={Boolean(viewerUri)} uri={viewerUri} onClose={() => setViewerUri('')} />
    </ScreenSafeArea>
  );
};

const InfoRow = ({ label, value }: { label: string; value?: string }) => (
  <View style={styles.infoRow}>
    <Text style={styles.infoLabel}>{label}</Text>
    <Text style={styles.infoValue}>{value?.trim() ? value : '—'}</Text>
  </View>
);

export default MerchantStoreProfileScreen;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  content: { padding: 14, paddingBottom: 28, gap: 12 },
  sectionCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
    gap: 8,
  },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  metaLine: { flexShrink: 1, fontSize: 14, fontWeight: '700', color: '#334155' },
  metaSub: { fontSize: 12, color: '#64748B', lineHeight: 18 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 6 },
  imageTile: { width: '48%', gap: 4 },
  imagePreview: { width: '100%', height: 110, borderRadius: 12, backgroundColor: '#F1F5F9' },
  imagePlaceholder: { alignItems: 'center', justifyContent: 'center' },
  imageLabel: { fontSize: 12, fontWeight: '800', color: '#334155' },
  tapHint: { fontSize: 11, color: colors.primaryDark, fontWeight: '600' },
  tapHintMuted: { fontSize: 11, color: '#94A3B8' },
  editBtn: {
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#EFF6FF',
  },
  editBtnText: { fontSize: 12, fontWeight: '800', color: colors.primaryDark },
  docRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  docBody: { flex: 1, gap: 2 },
  docTitle: { fontSize: 13, fontWeight: '800', color: '#0F172A' },
  docSub: { fontSize: 12, color: '#64748B' },
  infoRow: { flexDirection: 'row', gap: 10, paddingVertical: 4 },
  infoLabel: { width: 72, fontSize: 12, color: '#64748B', fontWeight: '700' },
  infoValue: { flex: 1, fontSize: 13, color: '#0F172A', fontWeight: '600' },
});
