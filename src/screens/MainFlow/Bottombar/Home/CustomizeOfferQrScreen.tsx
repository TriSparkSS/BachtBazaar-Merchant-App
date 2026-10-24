import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Dimensions,
  FlatList,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { pickCompressedImage } from '../../../../helpers/imageCompression';
import ViewShot from 'react-native-view-shot';
import { useNavigation, useRoute } from '@react-navigation/native';
import ScreenSafeArea from '../../../../components/ScreenSafeArea';
import ScreenHeader from '../../../../components/ScreenHeader';
import DisplayableImage from '../../../../components/DisplayableImage';
import { colors } from '../../../../helpers/styles';
import { useAppContext } from '../../../../context/AppContext';
import { encodeOfferQrDisplayValue } from '../../../../helpers/offerQrCode';
import { resolveJournalShopId } from '../../../../helpers/customerJournalUtils';
import { QR_COLOR_PRESETS } from '../../../../helpers/qrDesign';
import { resolveDisplayableImageUri } from '../../../../helpers/resolveDisplayableImageUri';
import {
  computeCanvasSize,
  computeThumbnailSize,
  getImageDimensions,
} from '../../../../helpers/templateCanvasUtils';
import { saveImageToGallery } from '../../../../helpers/saveImageToGallery';
import { appAlert } from '../../../../services/dialogService';
import { MerchantOffer } from '../../../../services/merchantApi';
import {
  DEFAULT_QR_PLACEMENT,
  fetchQrTemplatesRequest,
  placementConfigToEditorLayer,
  QrTemplate,
  resolveQrTemplateUrl,
} from '../../../../services/qrTemplateApi';
import { formatRupee } from '../../../../helpers/currency';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');
const EDITOR_CANVAS_W = SCREEN_WIDTH - 32;
const EDITOR_CANVAS_H = Math.round(SCREEN_HEIGHT * 0.42);
const PREVIEW_MAX_W = SCREEN_WIDTH - 64;
const PREVIEW_MAX_H = Math.round(SCREEN_HEIGHT * 0.35);
const THUMB_MAX_W = 108;
const THUMB_MAX_H = 140;
const DEFAULT_QR_COLOR = QR_COLOR_PRESETS[0].value;

type RouteParams = {
  offer: MerchantOffer;
};

type TemplatePickerCardProps = {
  uri: string;
  title: string;
  isSelected: boolean;
  onPress: () => void;
};

const TemplatePickerCard = ({ uri, title, isSelected, onPress }: TemplatePickerCardProps) => {
  const [thumbSize, setThumbSize] = useState({ width: 96, height: 112 });

  return (
    <TouchableOpacity
      style={[styles.templateCard, isSelected && styles.templateCardActive]}
      activeOpacity={0.9}
      onPress={onPress}
    >
      <View style={[styles.templateThumbWrap, { width: thumbSize.width, height: thumbSize.height }]}>
        <DisplayableImage
          uri={uri}
          style={{ width: thumbSize.width, height: thumbSize.height }}
          containerStyle={{ width: thumbSize.width, height: thumbSize.height }}
          resizeMode="contain"
          onDimensions={(width, height) => {
            setThumbSize(computeThumbnailSize(width, height, THUMB_MAX_W, THUMB_MAX_H));
          }}
        />
        {isSelected ? (
          <View style={styles.templateSelectedBadge}>
            <MaterialCommunityIcons name="check-circle" size={20} color={colors.primary} />
          </View>
        ) : null}
      </View>
      <Text style={[styles.templateTitle, isSelected && styles.templateTitleActive]} numberOfLines={2}>
        {title}
      </Text>
    </TouchableOpacity>
  );
};

type UploadOptionProps = {
  icon: string;
  label: string;
  hint: string;
  accent: string;
  accentBg: string;
  isActive: boolean;
  onPress: () => void;
};

const UploadOption = ({
  icon,
  label,
  hint,
  accent,
  accentBg,
  isActive,
  onPress,
}: UploadOptionProps) => (
  <TouchableOpacity
    style={[styles.uploadOption, isActive && styles.uploadOptionActive]}
    activeOpacity={0.88}
    onPress={onPress}
  >
    <View style={[styles.uploadIconCircle, { backgroundColor: accentBg }]}>
      <MaterialCommunityIcons name={icon as any} size={22} color={accent} />
    </View>
    <Text style={styles.uploadOptionLabel}>{label}</Text>
    <Text style={styles.uploadOptionHint}>{hint}</Text>
    {isActive ? (
      <View style={styles.uploadActivePill}>
        <MaterialCommunityIcons name="check" size={12} color={colors.primaryDark} />
        <Text style={styles.uploadActivePillText}>Selected</Text>
      </View>
    ) : null}
  </TouchableOpacity>
);

const CustomizeOfferQrScreen = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const offer = (route.params as RouteParams)?.offer;
  const { authToken, merchant, merchantProfileSnapshot } = useAppContext();
  const previewRef = useRef<ViewShot>(null);

  const [templates, setTemplates] = useState<QrTemplate[]>([]);
  const [isLoadingTemplates, setIsLoadingTemplates] = useState(true);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(null);
  const [uploadedTemplateUri, setUploadedTemplateUri] = useState('');
  const [resolvedTemplateUri, setResolvedTemplateUri] = useState('');
  const [templateSource, setTemplateSource] = useState<'api' | 'upload'>('api');
  const [uploadKind, setUploadKind] = useState<'gallery' | 'camera' | null>(null);
  const [placementConfig, setPlacementConfig] = useState(DEFAULT_QR_PLACEMENT);
  const [editedBannerUri, setEditedBannerUri] = useState('');
  const [editorLayers, setEditorLayers] = useState<any[]>([]);
  const [isResolvingTemplate, setIsResolvingTemplate] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [editorCanvasSize, setEditorCanvasSize] = useState({
    width: EDITOR_CANVAS_W,
    height: Math.round(EDITOR_CANVAS_W * 0.56),
  });
  const [previewSize, setPreviewSize] = useState({
    width: PREVIEW_MAX_W,
    height: 220,
  });

  const qrValue = useMemo(
    () =>
      offer
        ? encodeOfferQrDisplayValue(offer, resolveJournalShopId(merchantProfileSnapshot, merchant))
        : '',
    [offer, merchant, merchantProfileSnapshot],
  );

  const editorQrColor = useMemo(() => {
    const qrLayer = editorLayers.find((layer) => layer?.type === 'qr');
    return typeof qrLayer?.color === 'string' ? qrLayer.color : DEFAULT_QR_COLOR;
  }, [editorLayers]);

  const offerSubtitle = useMemo(() => {
    if (!offer) return '';
    const start = offer.start_date ? new Date(offer.start_date).toLocaleDateString('en-IN') : '-';
    const end = offer.end_date ? new Date(offer.end_date).toLocaleDateString('en-IN') : '-';
    return `${offer.discount_percentage || 0}% off · Min ${formatRupee(offer.minimum_purchase_amount || 0)} · ${start} - ${end}`;
  }, [offer]);

  const resolveActiveTemplate = useCallback(async (rawUri: string) => {
    if (!rawUri) {
      setResolvedTemplateUri('');
      return;
    }
    setIsResolvingTemplate(true);
    try {
      const resolved = await resolveDisplayableImageUri(rawUri);
      setResolvedTemplateUri(resolved);
    } finally {
      setIsResolvingTemplate(false);
    }
  }, []);

  const loadTemplates = useCallback(async () => {
    if (!authToken) {
      setTemplates([]);
      setIsLoadingTemplates(false);
      return;
    }

    try {
      setIsLoadingTemplates(true);
      const response = await fetchQrTemplatesRequest(authToken);
      const list = response.data || [];
      setTemplates(list);

      const defaultTemplate = list.find((entry) => entry.isDefault) || list[0];
      if (defaultTemplate) {
        setSelectedTemplateId(defaultTemplate._id);
        setTemplateSource('api');
        setUploadKind(null);
        setPlacementConfig(defaultTemplate.qrPlacementConfig);
        await resolveActiveTemplate(resolveQrTemplateUrl(defaultTemplate.templateImageUrl));
      }
    } catch (error: any) {
      appAlert('Templates unavailable', error?.message || 'Unable to load QR templates.');
    } finally {
      setIsLoadingTemplates(false);
    }
  }, [authToken, resolveActiveTemplate]);

  useEffect(() => {
    loadTemplates();
  }, [loadTemplates]);

  useEffect(() => {
    if (!resolvedTemplateUri) return;
    let cancelled = false;

    getImageDimensions(resolvedTemplateUri).then(({ width, height }) => {
      if (cancelled || !width || !height) return;
      const editorSize = computeCanvasSize(width, height, EDITOR_CANVAS_W, EDITOR_CANVAS_H);
      setEditorCanvasSize({ width: editorSize.width, height: editorSize.height });
    });

    return () => {
      cancelled = true;
    };
  }, [resolvedTemplateUri]);

  const previewUri = editedBannerUri || resolvedTemplateUri;

  useEffect(() => {
    if (!previewUri) return;
    let cancelled = false;

    getImageDimensions(previewUri).then(({ width, height }) => {
      if (cancelled || !width || !height) return;
      const next = computeCanvasSize(width, height, PREVIEW_MAX_W, PREVIEW_MAX_H);
      setPreviewSize({ width: next.width, height: next.height });
    });

    return () => {
      cancelled = true;
    };
  }, [previewUri]);

  const handleSelectTemplate = async (template: QrTemplate) => {
    setSelectedTemplateId(template._id);
    setTemplateSource('api');
    setUploadKind(null);
    setUploadedTemplateUri('');
    setEditedBannerUri('');
    setEditorLayers([]);
    setPlacementConfig(template.qrPlacementConfig);
    await resolveActiveTemplate(resolveQrTemplateUrl(template.templateImageUrl));
  };

  const pickTemplateFromGallery = async () => {
    const picked = await pickCompressedImage('gallery', 'qr-template.jpg');
    if (!picked?.uri) return;
    setUploadedTemplateUri(picked.uri);
    setTemplateSource('upload');
    setUploadKind('gallery');
    setSelectedTemplateId(null);
    setEditedBannerUri('');
    setEditorLayers([]);
    setPlacementConfig(DEFAULT_QR_PLACEMENT);
    setResolvedTemplateUri(picked.uri);
  };

  const pickTemplateFromCamera = async () => {
    const picked = await pickCompressedImage('camera', 'qr-template.jpg');
    if (!picked?.uri) return;
    setUploadedTemplateUri(picked.uri);
    setTemplateSource('upload');
    setUploadKind('camera');
    setSelectedTemplateId(null);
    setEditedBannerUri('');
    setEditorLayers([]);
    setPlacementConfig(DEFAULT_QR_PLACEMENT);
    setResolvedTemplateUri(picked.uri);
  };

  const openProfessionalEditor = () => {
    if (!resolvedTemplateUri) {
      appAlert('Select a template', 'Choose a template or upload an image first.');
      return;
    }

    const editorPlacement = placementConfigToEditorLayer(
      placementConfig,
      editorCanvasSize.width,
      editorCanvasSize.height,
    );

    navigation.navigate('OfferTemplateEditorScreen', {
      mode: 'qr',
      qrValue,
      qrColor: editorQrColor,
      template: {
        templateUri: resolvedTemplateUri,
        canvasWidth: editorCanvasSize.width,
        canvasHeight: editorCanvasSize.height,
        overlayOpacity: 0,
        bannerTitleText: offer?.title || 'Offer QR',
        bannerSubText: offerSubtitle,
        titleX: 8,
        titleY: 8,
        subX: 8,
        subY: 78,
        titleSize: 24,
        subSize: 12,
        qrX: editorPlacement.qrX,
        qrY: editorPlacement.qrY,
        qrSize: editorPlacement.qrSize,
        layers: editorLayers,
      },
      onApply: (edited: any) => {
        if (!edited) return;
        setEditedBannerUri(edited.editedBannerUri || '');
        setEditorLayers(Array.isArray(edited.layers) ? edited.layers : []);
      },
    });
  };

  const handleDownload = async () => {
    const downloadUri = editedBannerUri || resolvedTemplateUri;
    if (!downloadUri) {
      appAlert('Nothing to save', 'Open the professional editor and save your design first.');
      return;
    }

    if (editedBannerUri && previewRef.current?.capture) {
      try {
        setIsSaving(true);
        const uri = await previewRef.current.capture();
        const safeTitle = (offer?.title || 'offer').replace(/[^\w\-]+/g, '_').slice(0, 24);
        await saveImageToGallery(uri, `bachatbazaar_offer_qr_${safeTitle}_${Date.now()}.png`);
        appAlert('Saved to gallery', 'Your customized offer QR has been saved.');
        return;
      } catch (error: any) {
        appAlert('Download failed', error?.message || 'Unable to save customized QR right now.');
        return;
      } finally {
        setIsSaving(false);
      }
    }

    if (editedBannerUri) {
      try {
        setIsSaving(true);
        const safeTitle = (offer?.title || 'offer').replace(/[^\w\-]+/g, '_').slice(0, 24);
        await saveImageToGallery(editedBannerUri, `bachatbazaar_offer_qr_${safeTitle}_${Date.now()}.png`);
        appAlert('Saved to gallery', 'Your customized offer QR has been saved.');
      } catch (error: any) {
        appAlert('Download failed', error?.message || 'Unable to save customized QR right now.');
      } finally {
        setIsSaving(false);
      }
      return;
    }

    appAlert('Edit required', 'Open Professional Editor, adjust the QR template, then save.');
  };

  if (!offer) {
    return (
      <ScreenSafeArea style={styles.container}>
        <ScreenHeader title="Customize QR" />
        <View style={styles.centerWrap}>
          <Text style={styles.emptyText}>Offer details not found.</Text>
        </View>
      </ScreenSafeArea>
    );
  }

  const previewUriForRender = editedBannerUri || resolvedTemplateUri;
  const isUploadActive = templateSource === 'upload' && Boolean(uploadedTemplateUri);

  return (
    <ScreenSafeArea style={styles.container}>
      <ScreenHeader title="Customize Offer QR" subtitle="Pick a template or upload your own design" />

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Upload section — separate from template list */}
        <View style={styles.section}>
          <View style={styles.sectionHeaderRow}>
            <View style={styles.sectionIconWrap}>
              <MaterialCommunityIcons name="cloud-upload-outline" size={18} color={colors.primaryDark} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.sectionTitle}>Use Your Own Image</Text>
              <Text style={styles.sectionSubtitle}>Upload from gallery or capture with camera</Text>
            </View>
          </View>

          <View style={styles.uploadRow}>
            <UploadOption
              icon="image-multiple-outline"
              label="Gallery"
              hint="Pick a poster or background"
              accent="#2563EB"
              accentBg="#EFF6FF"
              isActive={isUploadActive && uploadKind === 'gallery'}
              onPress={pickTemplateFromGallery}
            />
            <UploadOption
              icon="camera-outline"
              label="Camera"
              hint="Capture a fresh template"
              accent="#0D9488"
              accentBg="#ECFDF5"
              isActive={isUploadActive && uploadKind === 'camera'}
              onPress={pickTemplateFromCamera}
            />
          </View>
        </View>

        {/* Template library — separate section */}
        <View style={styles.section}>
          <View style={styles.sectionHeaderRow}>
            <View style={[styles.sectionIconWrap, styles.sectionIconWrapPurple]}>
              <MaterialCommunityIcons name="view-grid-outline" size={18} color="#7C3AED" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.sectionTitle}>QR Templates</Text>
              <Text style={styles.sectionSubtitle}>
                {templates.length > 0
                  ? `${templates.length} ready-made designs · portrait & landscape`
                  : 'Professional designs from BachatBazaar'}
              </Text>
            </View>
          </View>

          {isLoadingTemplates ? (
            <View style={styles.templateLoading}>
              <ActivityIndicator size="small" color={colors.primary} />
              <Text style={styles.templateLoadingText}>Loading templates...</Text>
            </View>
          ) : templates.length === 0 ? (
            <View style={styles.templateEmpty}>
              <MaterialCommunityIcons name="image-off-outline" size={28} color="#94A3B8" />
              <Text style={styles.templateEmptyText}>No templates available right now</Text>
            </View>
          ) : (
            <FlatList
              horizontal
              data={templates}
              keyExtractor={(item) => item._id}
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.templateList}
              renderItem={({ item }) => {
                const isSelected = templateSource === 'api' && selectedTemplateId === item._id;
                const thumbUri = resolveQrTemplateUrl(item.previewThumbnailUrl || item.templateImageUrl);
                return (
                  <TemplatePickerCard
                    uri={thumbUri}
                    title={item.title}
                    isSelected={isSelected}
                    onPress={() => handleSelectTemplate(item)}
                  />
                );
              }}
            />
          )}
        </View>

        {/* Preview & actions */}
        <View style={styles.section}>
          <View style={styles.sectionHeaderRow}>
            <View style={[styles.sectionIconWrap, styles.sectionIconWrapGreen]}>
              <MaterialCommunityIcons name="eye-outline" size={18} color="#16A34A" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.sectionTitle}>Preview & Edit</Text>
              <Text style={styles.sectionSubtitle}>Customize QR placement in the professional editor</Text>
            </View>
          </View>

          {isResolvingTemplate ? (
            <View style={styles.previewLoading}>
              <ActivityIndicator size="small" color={colors.primary} />
              <Text style={styles.sectionHint}>Preparing template image...</Text>
            </View>
          ) : previewUriForRender ? (
            <View style={styles.previewFrame}>
              <ViewShot ref={previewRef} options={{ format: 'png', quality: 1 }}>
                <Image
                  source={{ uri: previewUriForRender }}
                  style={[
                    styles.previewImage,
                    { width: previewSize.width, height: previewSize.height },
                  ]}
                  resizeMode="contain"
                />
              </ViewShot>
            </View>
          ) : (
            <View style={styles.previewEmpty}>
              <MaterialCommunityIcons name="image-outline" size={30} color="#94A3B8" />
              <Text style={styles.sectionHint}>Select a template or upload an image to begin</Text>
            </View>
          )}

          <TouchableOpacity
            style={[styles.editorBtn, !resolvedTemplateUri && styles.editorBtnDisabled]}
            activeOpacity={0.9}
            disabled={!resolvedTemplateUri}
            onPress={openProfessionalEditor}
          >
            <MaterialCommunityIcons name="palette-outline" size={20} color="#fff" />
            <Text style={styles.editorBtnText}>Open Professional Editor</Text>
          </TouchableOpacity>
          <Text style={styles.sectionHint}>
            Drag, resize, and style your QR in the editor. QR color and background can be changed there.
          </Text>
        </View>

        <TouchableOpacity
          style={[styles.downloadBtn, (isSaving || !previewUriForRender) && styles.downloadBtnDisabled]}
          activeOpacity={0.9}
          disabled={isSaving || !previewUriForRender}
          onPress={handleDownload}
        >
          {isSaving ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <>
              <MaterialCommunityIcons name="download" size={18} color="#fff" />
              <Text style={styles.downloadBtnText}>Save & Download</Text>
            </>
          )}
        </TouchableOpacity>
      </ScrollView>
    </ScreenSafeArea>
  );
};

export default CustomizeOfferQrScreen;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F1F5F9' },
  centerWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  emptyText: { fontSize: 14, color: '#64748B', fontWeight: '600' },
  content: { padding: 16, paddingBottom: 32, gap: 12 },

  section: {
    backgroundColor: '#fff',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
    gap: 14,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  sectionIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionIconWrapPurple: { backgroundColor: '#F5F3FF' },
  sectionIconWrapGreen: { backgroundColor: '#F0FDF4' },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
  sectionSubtitle: { fontSize: 12, color: '#64748B', marginTop: 2, lineHeight: 17 },
  sectionHint: { fontSize: 12, color: '#64748B', lineHeight: 18 },

  uploadRow: {
    flexDirection: 'row',
    gap: 10,
  },
  uploadOption: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    paddingVertical: 16,
    paddingHorizontal: 12,
    alignItems: 'center',
    gap: 6,
    minHeight: 130,
    justifyContent: 'center',
  },
  uploadOptionActive: {
    borderColor: colors.primary,
    backgroundColor: '#EFF6FF',
    borderWidth: 2,
  },
  uploadIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  uploadOptionLabel: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
  },
  uploadOptionHint: {
    fontSize: 11,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 15,
    paddingHorizontal: 4,
  },
  uploadActivePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 4,
    backgroundColor: '#DBEAFE',
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  uploadActivePillText: {
    fontSize: 10,
    fontWeight: '800',
    color: colors.primaryDark,
  },

  templateLoading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 20,
    justifyContent: 'center',
  },
  templateLoadingText: { fontSize: 13, color: '#64748B', fontWeight: '600' },
  templateEmpty: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 28,
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  templateEmptyText: { fontSize: 13, color: '#64748B', fontWeight: '600' },
  templateList: { gap: 12, paddingVertical: 2, paddingRight: 4 },
  templateCard: {
    width: 112,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    overflow: 'hidden',
    paddingBottom: 8,
  },
  templateCardActive: {
    borderColor: colors.primary,
    borderWidth: 2,
    backgroundColor: '#EFF6FF',
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 3,
  },
  templateThumbWrap: {
    alignSelf: 'center',
    marginTop: 8,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: '#E2E8F0',
  },
  templateSelectedBadge: {
    position: 'absolute',
    top: 4,
    right: 4,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 1,
  },
  templateTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: '#475569',
    paddingHorizontal: 8,
    paddingTop: 8,
    textAlign: 'center',
    lineHeight: 14,
    minHeight: 32,
  },
  templateTitleActive: {
    color: colors.primaryDark,
  },

  previewFrame: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 120,
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingVertical: 12,
  },
  previewLoading: { alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 160 },
  previewImage: {
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
  },
  previewEmpty: {
    minHeight: 160,
    borderRadius: 14,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  editorBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.primary,
    borderRadius: 14,
    paddingVertical: 14,
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 3,
  },
  editorBtnDisabled: { opacity: 0.55, shadowOpacity: 0 },
  editorBtnText: { color: '#fff', fontSize: 14, fontWeight: '800' },
  downloadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#16A34A',
    borderRadius: 14,
    paddingVertical: 15,
    shadowColor: '#16A34A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 3,
  },
  downloadBtnDisabled: { opacity: 0.6, shadowOpacity: 0 },
  downloadBtnText: { color: '#fff', fontSize: 15, fontWeight: '800' },
});
