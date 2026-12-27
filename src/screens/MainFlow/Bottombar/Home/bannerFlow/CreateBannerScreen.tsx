import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  Dimensions,
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import ScreenSafeArea from '../../../../../components/ScreenSafeArea';
import { TermsBulletField, TermsBulletList } from '../../../../../components/TermsBulletField';
import { withTermBullets } from '../../../../../helpers/termsBullets';
import ScreenFooter from '../../../../../components/ScreenFooter';
import ScreenHeader from '../../../../../components/ScreenHeader';
import { useStickyFooterScrollPadding } from '../../../../../helpers/safeArea';
import { colors } from '../../../../../helpers/styles';
import { useAppContext } from '../../../../../context/AppContext';
import { appAlert } from '../../../../../services/dialogService';
import { resolveStoreCoordinates } from '../../../../../helpers/deviceLocation';
import { compressImageIfNeeded, pickCompressedImage } from '../../../../../helpers/imageCompression';
import { cropImageToAspectRatio } from '../../../../../helpers/cropImageToAspectRatio';
import OfferFeedbackModal from '../../../../../components/OfferFeedbackModal';
import BannerPublishCelebration from '../../../../../components/BannerPublishCelebration';
import DisplayableImage from '../../../../../components/DisplayableImage';
import {
  BannerType,
  createBannerRequest,
  extractPublishedOfferId,
  fetchBannerTypesRequest,
  fetchDiscoverTemplatesRequest,
  filterDiscoverTemplatesByAspectRatio,
  MERCHANT_TEMPLATE_ASPECT_BANNER,
  fetchMerchantOffersRequest,
  MerchantOffer,
  MerchantTemplate,
} from '../../../../../services/merchantApi';
import {
  ActiveBannerNotice,
  CollapsibleBannerLifecycle,
  CollapsibleBannerRules,
  FieldLabel,
  FormSectionCard,
  SectionHeading,
} from './BannerFlowComponents';
import {
  BANNER_IMAGE_ASPECT_RATIO,
  DEFAULT_BANNER_TERMS,
  DEFAULT_CLAIM_LIMIT,
  DEFAULT_REDEEM_HOURS,
  DESCRIPTION_MAX,
  findActiveMerchantBanner,
  formatDateLabel,
  formatDateWithHint,
  getBannerDurationDays,
  getDefaultBannerEndDate,
  getMaxBannerEndDate,
  getMonthGrid,
  MAX_BANNER_DURATION_DAYS,
  normalizeDate,
  resolveBannerMediaUrl,
  resolveTemplateUrl,
  TERMS_MAX,
  TITLE_MAX,
  toApiDate,
} from './bannerFlowUtils';

const STEPS = [
  { id: 1, label: 'Banner Details' },
  { id: 2, label: 'Preview' },
] as const;

const PREVIEW_WIDTH = Math.min(340, Dimensions.get('window').width - 40);
const PREVIEW_HEIGHT = PREVIEW_WIDTH / BANNER_IMAGE_ASPECT_RATIO;

const Toggle = ({ value, onToggle }: { value: boolean; onToggle: () => void }) => (
  <TouchableOpacity onPress={onToggle} style={[styles.toggle, value && styles.toggleOn]} activeOpacity={0.85}>
    <View style={[styles.toggleDot, value && styles.toggleDotOn]} />
  </TouchableOpacity>
);

const CreateBannerScreen = () => {
  const navigation = useNavigation<any>();
  const { authToken, shopDraft } = useAppContext();
  const scrollPadding = useStickyFooterScrollPadding();
  const contentScrollRef = useRef<ScrollView>(null);
  const today = useMemo(() => normalizeDate(new Date()), []);

  const [step, setStep] = useState(1);
  const [bannerTypes, setBannerTypes] = useState<BannerType[]>([]);
  const [isLoadingBannerTypes, setIsLoadingBannerTypes] = useState(false);
  const [selectedBannerTypeId, setSelectedBannerTypeId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [attachTermsEnabled, setAttachTermsEnabled] = useState(false);
  const [termsText, setTermsText] = useState(DEFAULT_BANNER_TERMS);
  const [startDateValue, setStartDateValue] = useState<Date>(() => today);
  const [endDateValue, setEndDateValue] = useState<Date>(() => getDefaultBannerEndDate(today));
  const [dateTarget, setDateTarget] = useState<'start' | 'end'>('start');
  const [showDateModal, setShowDateModal] = useState(false);
  const [calendarMonth, setCalendarMonth] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1));

  const [templates, setTemplates] = useState<MerchantTemplate[]>([]);
  const [isLoadingTemplates, setIsLoadingTemplates] = useState(false);
  const [selectedTemplateId, setSelectedTemplateId] = useState('');
  const [templateSource, setTemplateSource] = useState<'dynamic' | 'upload'>('dynamic');
  const [pickedTemplateUri, setPickedTemplateUri] = useState('');
  const [editedBannerUri, setEditedBannerUri] = useState('');
  const [bannerTitleText, setBannerTitleText] = useState('');
  const [bannerSubText, setBannerSubText] = useState('');
  const [titleX, setTitleX] = useState(12);
  const [titleY, setTitleY] = useState(42);
  const [subX, setSubX] = useState(12);
  const [subY, setSubY] = useState(76);
  const [titleSize, setTitleSize] = useState(34);
  const [subSize, setSubSize] = useState(13);
  const [fontStyle, setFontStyle] = useState<'normal' | 'bold' | 'italic'>('bold');
  const [fontWeight, setFontWeight] = useState<'400' | '600' | '800'>('800');
  const [customImageUri, setCustomImageUri] = useState('');
  const [imageX, setImageX] = useState(70);
  const [imageY, setImageY] = useState(68);
  const [imageSize, setImageSize] = useState(60);
  const [editorLayers, setEditorLayers] = useState<any[]>([]);
  const [editorOverlayOpacity, setEditorOverlayOpacity] = useState(0.08);
  const [isTextShown, setIsTextShown] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [feedbackOfferId, setFeedbackOfferId] = useState('');
  const [feedbackOfferTitle, setFeedbackOfferTitle] = useState('');
  const [celebrateVisible, setCelebrateVisible] = useState(false);
  const [celebrateTitle, setCelebrateTitle] = useState('');
  const celebrateNextRef = useRef<(() => void) | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [activeBanner, setActiveBanner] = useState<MerchantOffer | null>(null);
  const [isCheckingActiveBanner, setIsCheckingActiveBanner] = useState(true);

  const hasActiveBanner = Boolean(activeBanner);
  const bannerDurationDays = useMemo(
    () => getBannerDurationDays(startDateValue, endDateValue),
    [startDateValue, endDateValue],
  );

  const stepTitle = useMemo(
    () => STEPS.find((item) => item.id === step)?.label || 'Banner Details',
    [step],
  );

  useEffect(() => {
    contentScrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [step]);

  const selectedBannerType = useMemo(
    () => bannerTypes.find((item) => item._id === selectedBannerTypeId) || null,
    [bannerTypes, selectedBannerTypeId],
  );

  const selectedTemplate = useMemo(
    () => templates.find((item) => item._id === selectedTemplateId) || null,
    [templates, selectedTemplateId],
  );

  const selectedTemplateUri = useMemo(() => {
    if (pickedTemplateUri) return pickedTemplateUri;
    if (templateSource === 'dynamic' && selectedTemplate) {
      return resolveTemplateUrl(selectedTemplate.url);
    }
    return '';
  }, [pickedTemplateUri, templateSource, selectedTemplate]);

  const previewUri = editedBannerUri || selectedTemplateUri;
  const showDynamicTemplateOverlays =
    isTextShown && templateSource === 'dynamic' && !editedBannerUri && Boolean(selectedTemplateUri);

  const startDateLabel = useMemo(
    () => formatDateWithHint(startDateValue, today),
    [startDateValue, today],
  );

  const endDateLabel = useMemo(
    () => formatDateWithHint(endDateValue, today),
    [endDateValue, today],
  );

  const clearFieldError = (key: string) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const loadBannerTypes = useCallback(async () => {
    if (!authToken) return;
    try {
      setIsLoadingBannerTypes(true);
      const response = await fetchBannerTypesRequest(authToken);
      const activeTypes = (response.data || []).filter((item) => item.isActive !== false);
      setBannerTypes(activeTypes);
      if (!selectedBannerTypeId && activeTypes.length) {
        setSelectedBannerTypeId(activeTypes[0]._id);
      }
    } catch (error: any) {
      appAlert('Unable to load banner types', error?.message || 'Please try again.');
    } finally {
      setIsLoadingBannerTypes(false);
    }
  }, [authToken, selectedBannerTypeId]);

  const loadTemplates = useCallback(async () => {
    if (!authToken) return;
    try {
      setIsLoadingTemplates(true);
      const response = await fetchDiscoverTemplatesRequest(authToken, {
        category_id: shopDraft.categoryId || undefined,
        subcategory_id: shopDraft.subCategoryId || undefined,
        ratio: MERCHANT_TEMPLATE_ASPECT_BANNER,
      });
      const list = filterDiscoverTemplatesByAspectRatio(
        response?.data || [],
        MERCHANT_TEMPLATE_ASPECT_BANNER,
      );
      setTemplates(list);
      if (list.length > 0) {
        setSelectedTemplateId((prev) => (prev && list.find((item) => item._id === prev) ? prev : list[0]._id));
        setTemplateSource('dynamic');
      } else {
        setSelectedTemplateId('');
      }
    } catch (error: any) {
      setTemplates([]);
      appAlert('Template error', error?.message || 'Unable to load templates.');
    } finally {
      setIsLoadingTemplates(false);
    }
  }, [authToken, shopDraft.categoryId, shopDraft.subCategoryId]);

  const loadActiveBanner = useCallback(async () => {
    if (!authToken) {
      setActiveBanner(null);
      setIsCheckingActiveBanner(false);
      return;
    }

    try {
      setIsCheckingActiveBanner(true);
      const response = await fetchMerchantOffersRequest(authToken);
      setActiveBanner(findActiveMerchantBanner(response?.data || []));
    } catch (_error) {
      setActiveBanner(null);
    } finally {
      setIsCheckingActiveBanner(false);
    }
  }, [authToken]);

  useEffect(() => {
    loadBannerTypes();
    loadTemplates();
    loadActiveBanner();
  }, [loadBannerTypes, loadTemplates, loadActiveBanner]);

  const openDatePicker = (target: 'start' | 'end') => {
    setDateTarget(target);
    const anchorDate = target === 'end' ? endDateValue : startDateValue;
    setCalendarMonth(new Date(anchorDate.getFullYear(), anchorDate.getMonth(), 1));
    setShowDateModal(true);
  };

  const selectDate = (date: Date) => {
    const picked = normalizeDate(date);
    if (picked < today) {
      appAlert('Invalid date', 'Past dates are not allowed.');
      return;
    }

    if (dateTarget === 'start') {
      setStartDateValue(picked);
      const defaultEnd = getDefaultBannerEndDate(picked);
      setEndDateValue(defaultEnd);
      clearFieldError('startDate');
      clearFieldError('endDate');
    } else {
      if (picked < startDateValue) {
        appAlert('Invalid end date', 'End date cannot be earlier than start date.');
        return;
      }
      const maxEnd = getMaxBannerEndDate(startDateValue);
      if (picked > maxEnd) {
        appAlert(
          'Invalid end date',
          `Banner duration cannot exceed ${MAX_BANNER_DURATION_DAYS} days from start date.`,
        );
        return;
      }
      setEndDateValue(picked);
      clearFieldError('endDate');
    }

    setShowDateModal(false);
  };

  const pickBannerImageFromGallery = async () => {
    const picked = await pickCompressedImage('gallery', 'banner-upload.jpg');
    if (!picked?.uri) return;
    try {
      const cropped = await cropImageToAspectRatio(
        picked.uri,
        MERCHANT_TEMPLATE_ASPECT_BANNER,
        1600,
        'banner-upload.jpg',
      );
      const compressed = await compressImageIfNeeded(cropped, 'banner-upload.jpg');
      setPickedTemplateUri(compressed.uri);
    } catch (error: any) {
      appAlert('Image crop failed', error?.message || 'Unable to prepare image. Try another photo.');
      return;
    }
    setCustomImageUri('');
    setTemplateSource('upload');
    setSelectedTemplateId('');
    setEditedBannerUri('');
    setEditorLayers([]);
    clearFieldError('bannerImage');
  };

  const pickBannerImageFromCamera = async () => {
    const picked = await pickCompressedImage('camera', 'banner-upload.jpg');
    if (!picked?.uri) return;
    try {
      const cropped = await cropImageToAspectRatio(
        picked.uri,
        MERCHANT_TEMPLATE_ASPECT_BANNER,
        1600,
        'banner-upload.jpg',
      );
      const compressed = await compressImageIfNeeded(cropped, 'banner-upload.jpg');
      setPickedTemplateUri(compressed.uri);
    } catch (error: any) {
      appAlert('Image crop failed', error?.message || 'Unable to prepare image. Try again.');
      return;
    }
    setCustomImageUri('');
    setTemplateSource('upload');
    setSelectedTemplateId('');
    setEditedBannerUri('');
    setEditorLayers([]);
    clearFieldError('bannerImage');
  };


  const openProfessionalEditor = () => {
    if (!selectedTemplateUri && !editedBannerUri) {
      appAlert('Select a template', 'Choose a template or upload an image first.');
      return;
    }

    navigation.navigate('OfferTemplateEditorScreen', {
      template: {
        templateUri: selectedTemplateUri,
        overlayOpacity: editorOverlayOpacity,
        bannerTitleText: bannerTitleText || title.trim() || 'Banner Title',
        bannerSubText,
        titleX,
        titleY,
        subX,
        subY,
        titleSize,
        subSize,
        fontStyle,
        fontWeight,
        customImageUri,
        imageX,
        imageY,
        imageSize,
        layers: editorLayers,
      },
      onApply: (edited: any) => {
        if (!edited) return;
        setBannerTitleText(edited.bannerTitleText || '');
        setBannerSubText(edited.bannerSubText || '');
        setTitleX(typeof edited.titleX === 'number' ? edited.titleX : titleX);
        setTitleY(typeof edited.titleY === 'number' ? edited.titleY : titleY);
        setSubX(typeof edited.subX === 'number' ? edited.subX : subX);
        setSubY(typeof edited.subY === 'number' ? edited.subY : subY);
        setTitleSize(typeof edited.titleSize === 'number' ? edited.titleSize : titleSize);
        setSubSize(typeof edited.subSize === 'number' ? edited.subSize : subSize);
        setFontStyle(edited.fontStyle || fontStyle);
        setFontWeight(edited.fontWeight || fontWeight);
        setCustomImageUri(edited.customImageUri || '');
        setImageX(typeof edited.imageX === 'number' ? edited.imageX : imageX);
        setImageY(typeof edited.imageY === 'number' ? edited.imageY : imageY);
        setImageSize(typeof edited.imageSize === 'number' ? edited.imageSize : imageSize);
        setEditorOverlayOpacity(typeof edited.overlayOpacity === 'number' ? edited.overlayOpacity : editorOverlayOpacity);
        setEditorLayers(Array.isArray(edited.layers) ? edited.layers : []);
        setEditedBannerUri(edited.editedBannerUri || '');
        clearFieldError('bannerImage');
      },
    });
  };

  const validateStep = (targetStep: number) => {
    const nextErrors: Record<string, string> = {};

    if (targetStep >= 2) {
      if (!selectedBannerTypeId) nextErrors.bannerType = 'Select a banner type.';
      if (!title.trim()) nextErrors.title = 'Banner title is required.';
      else if (title.trim().length > TITLE_MAX) nextErrors.title = `Title must be ${TITLE_MAX} characters or less.`;
      if (!description.trim()) nextErrors.description = 'Banner description is required.';
      else if (description.trim().length > DESCRIPTION_MAX) {
        nextErrors.description = `Description must be ${DESCRIPTION_MAX} characters or less.`;
      }
      if (!startDateValue) nextErrors.startDate = 'Start date is required.';
      if (!endDateValue) nextErrors.endDate = 'End date is required.';
      if (!previewUri) nextErrors.bannerImage = 'Pick or customize a banner image.';
      if (attachTermsEnabled && termsText.trim().length > TERMS_MAX) {
        nextErrors.terms = `Terms must be ${TERMS_MAX} characters or less.`;
      }
    }

    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length) {
      const firstError = Object.values(nextErrors)[0];
      appAlert('Missing details', firstError);
      return false;
    }
    return true;
  };

  const goNext = () => {
    if (hasActiveBanner) {
      appAlert(
        'Active banner running',
        'You can publish a new banner only after your current banner expires.',
      );
      return;
    }
    if (!validateStep(2)) return;
    setStep(2);
  };

  const goBack = useCallback(() => {
    if (step === 1) {
      navigation.goBack();
      return;
    }
    setStep(1);
  }, [navigation, step]);

  useFocusEffect(
    useCallback(() => {
      loadActiveBanner();
    }, [loadActiveBanner]),
  );

  useFocusEffect(
    useCallback(() => {
      const onHardwareBackPress = () => {
        if (step > 1) {
          setStep(1);
          return true;
        }
        return false;
      };
      const subscription = BackHandler.addEventListener('hardwareBackPress', onHardwareBackPress);
      return () => subscription.remove();
    }, [step]),
  );

  const handlePublish = async () => {
    if (!authToken) {
      appAlert('Session expired', 'Please login again.');
      return;
    }
    if (hasActiveBanner) {
      appAlert(
        'Active banner running',
        'You can publish a new banner only after your current banner expires and moves to Draft.',
      );
      return;
    }
    if (!validateStep(2) || !previewUri) return;

    try {
      setIsPublishing(true);
      const coords = resolveStoreCoordinates({
        latitude: shopDraft.latitude,
        longitude: shopDraft.longitude,
      });

      if (!coords) {
        appAlert(
          'Shop location required',
          'Update your shop address and location in profile before publishing a banner.',
        );
        return;
      }

      const fullDescription = attachTermsEnabled && termsText.trim()
        ? `${description.trim()}\n\nTerms & Conditions:\n${withTermBullets(termsText)}`
        : description.trim();

      const response = await createBannerRequest({
        token: authToken,
        title: title.trim(),
        description: fullDescription,
        thumbnail: { uri: previewUri },
        redeemTimeHours: DEFAULT_REDEEM_HOURS,
        claimLimit: DEFAULT_CLAIM_LIMIT,
        startDate: toApiDate(startDateValue),
        endDate: toApiDate(endDateValue),
        latitude: coords.latitude,
        longitude: coords.longitude,
        bannerTypeId: selectedBannerTypeId,
        termsAndConditions: attachTermsEnabled ? termsText.trim() : undefined,
        isTextShown,
      });

      const offerId = extractPublishedOfferId(response);
      const publishedTitle = title.trim();
      setCelebrateTitle(publishedTitle);
      celebrateNextRef.current = () => {
        if (offerId) {
          setFeedbackOfferTitle(publishedTitle);
          setFeedbackOfferId(offerId);
          return;
        }
        navigation.navigate('BottomStack', { screen: 'BannerScreen' });
      };
      setCelebrateVisible(true);
    } catch (error: any) {
      appAlert('Publish failed', error?.message || 'Unable to publish banner right now.');
    } finally {
      setIsPublishing(false);
    }
  };

  const calendarCells = useMemo(() => getMonthGrid(calendarMonth), [calendarMonth]);
  const canGoToPreviousCalendarMonth = useMemo(() => {
    const monthStart = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), 1);
    const todayMonthStart = new Date(today.getFullYear(), today.getMonth(), 1);
    return monthStart > todayMonthStart;
  }, [calendarMonth, today]);

  const renderStepper = () => (
    <View style={styles.stepperWrap}>
      <View style={styles.stepperTrack}>
        {STEPS.map((item, index) => {
          const done = step > item.id;
          const active = step === item.id;
          return (
            <React.Fragment key={item.id}>
              <View style={[styles.stepDot, done && styles.stepDotDone, active && styles.stepDotActive]}>
                {done ? (
                  <MaterialCommunityIcons name="check" size={12} color={colors.white} />
                ) : (
                  <Text style={[styles.stepDotText, active && styles.stepDotTextActive]}>{item.id}</Text>
                )}
              </View>
              {index < STEPS.length - 1 ? (
                <View style={[styles.stepLine, step > item.id && styles.stepLineDone]} />
              ) : null}
            </React.Fragment>
          );
        })}
      </View>
      <View style={styles.stepperLabelsRow}>
        {STEPS.map((item) => (
          <Text
            key={item.id}
            style={[styles.stepLabel, step === item.id && styles.stepLabelActive]}
            numberOfLines={1}
          >
            {item.label}
          </Text>
        ))}
      </View>
      <Text style={styles.stepTitle}>{stepTitle}</Text>
    </View>
  );

  const renderBannerPreview = (compact = false) => (
    <View style={[styles.previewWrap, compact && styles.previewWrapCompact]}>
      <View style={[styles.previewFrame, { width: compact ? PREVIEW_WIDTH * 0.92 : PREVIEW_WIDTH, height: compact ? (PREVIEW_WIDTH * 0.92) / BANNER_IMAGE_ASPECT_RATIO : PREVIEW_HEIGHT }]}>
        {previewUri ? (
          <Image source={{ uri: previewUri }} style={styles.previewImage} resizeMode="contain" />
        ) : (
          <View style={styles.previewPlaceholder}>
            <MaterialCommunityIcons name="image-outline" size={28} color="#94A3B8" />
            <Text style={styles.previewPlaceholderText}>Banner preview</Text>
          </View>
        )}
        {showDynamicTemplateOverlays ? (
          <>
            <Text
              style={[
                styles.bannerOverlayTitle,
                {
                  left: `${titleX}%`,
                  top: `${titleY}%`,
                  fontSize: Math.max(11, titleSize * 0.38),
                  fontWeight,
                  fontStyle: fontStyle === 'italic' ? 'italic' : 'normal',
                },
              ]}
            >
              {bannerTitleText || title.trim() || 'Banner Title'}
            </Text>
            {bannerSubText ? (
              <Text
                style={[
                  styles.bannerOverlaySub,
                  {
                    left: `${subX}%`,
                    top: `${subY}%`,
                    fontSize: Math.max(8, subSize * 0.75),
                    fontWeight: fontWeight === '800' ? '700' : fontWeight === '600' ? '600' : '500',
                    fontStyle: fontStyle === 'italic' ? 'italic' : 'normal',
                  },
                ]}
              >
                {bannerSubText}
              </Text>
            ) : null}
            {customImageUri ? (
              <Image
                source={{ uri: customImageUri }}
                style={[
                  styles.bannerOverlayImage,
                  {
                    left: `${imageX}%`,
                    top: `${imageY}%`,
                    width: imageSize * 0.5,
                    height: imageSize * 0.5,
                  },
                ]}
                resizeMode="contain"
              />
            ) : null}
          </>
        ) : null}
      </View>
      {!compact ? (
        <Text style={styles.previewCaption}>16:7 wide preview (1600×700 px) — how customers see this banner</Text>
      ) : null}
    </View>
  );

  const renderDetailsStep = () => (
    <>
      <CollapsibleBannerRules />

      {isCheckingActiveBanner ? (
        <View style={styles.statusLoadingCard}>
          <ActivityIndicator color={colors.primary} size="small" />
          <Text style={styles.statusLoadingText}>Checking banner status...</Text>
        </View>
      ) : null}

      {activeBanner ? (
        <ActiveBannerNotice
          banner={activeBanner}
          onViewBanner={() =>
            navigation.navigate('BannerDetailScreen', { banner: activeBanner })
          }
        />
      ) : null}

      <FormSectionCard>
        <SectionHeading
          number={1}
          title="Select Banner Type"
          subtitle="Choose where and how your banner will appear in the app."
        />
        {isLoadingBannerTypes ? (
          <View style={styles.loadingRow}>
            <ActivityIndicator color={colors.primary} />
            <Text style={styles.loadingText}>Loading banner types...</Text>
          </View>
        ) : bannerTypes.length ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.typeRow}>
            {bannerTypes.map((item) => {
              const active = item._id === selectedBannerTypeId;
              const imageUri = resolveBannerMediaUrl(item.img);
              return (
                <TouchableOpacity
                  key={item._id}
                  style={[styles.typeCard, active && styles.typeCardActive]}
                  onPress={() => {
                    setSelectedBannerTypeId(item._id);
                    clearFieldError('bannerType');
                  }}
                  activeOpacity={0.85}
                  disabled={hasActiveBanner}
                >
                  <View style={[styles.typeIconWrap, active && styles.typeIconWrapActive]}>
                    {imageUri ? (
                      <Image source={{ uri: imageUri }} style={styles.typeImage} resizeMode="contain" />
                    ) : (
                      <MaterialCommunityIcons name="image-outline" size={22} color={active ? colors.primary : '#64748B'} />
                    )}
                  </View>
                  <Text style={[styles.typeLabel, active && styles.typeLabelActive]} numberOfLines={2}>
                    {item.name}
                  </Text>
                  {active ? (
                    <View style={styles.typeCheck}>
                      <MaterialCommunityIcons name="check" size={12} color={colors.white} />
                    </View>
                  ) : null}
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        ) : (
          <Text style={styles.emptyHint}>No banner types available right now.</Text>
        )}
        {fieldErrors.bannerType ? <Text style={styles.errorText}>{fieldErrors.bannerType}</Text> : null}

        <View style={styles.tipCard}>
          <MaterialCommunityIcons name="lightbulb-on-outline" size={18} color="#EA580C" />
          <Text style={styles.tipCardText}>
            Select the banner type that best matches your goal. You can change it before publishing.
          </Text>
        </View>
      </FormSectionCard>

      <FormSectionCard>
        <SectionHeading number={2} title="Offer Title" subtitle="This title will be shown on the banner." />
        <FieldLabel label="Title" required />
        <View style={[styles.inputWrap, fieldErrors.title && styles.inputWrapError]}>
          <TextInput
            style={styles.input}
            value={title}
            onChangeText={(value) => {
              setTitle(value.slice(0, TITLE_MAX));
              clearFieldError('title');
            }}
            placeholder="e.g. Mega Sale"
            placeholderTextColor="#9CA3AF"
            maxLength={TITLE_MAX}
            editable={!hasActiveBanner}
          />
          <Text style={styles.charCount}>{title.length}/{TITLE_MAX}</Text>
        </View>
        {fieldErrors.title ? <Text style={styles.errorText}>{fieldErrors.title}</Text> : null}

        <SectionHeading number={3} title="Banner Description" subtitle="Write about your offer, deals or any important details." />
        <FieldLabel label="Description" required />
        <View style={[styles.inputWrap, fieldErrors.description && styles.inputWrapError]}>
          <TextInput
            style={[styles.input, styles.multilineInput]}
            value={description}
            onChangeText={(value) => {
              setDescription(value.slice(0, DESCRIPTION_MAX));
              clearFieldError('description');
            }}
            placeholder="Write about the offer, terms or any important details..."
            placeholderTextColor="#9CA3AF"
            multiline
            maxLength={DESCRIPTION_MAX}
            editable={!hasActiveBanner}
          />
          <Text style={styles.charCount}>{description.length}/{DESCRIPTION_MAX}</Text>
        </View>
        {fieldErrors.description ? <Text style={styles.errorText}>{fieldErrors.description}</Text> : null}

        <View style={styles.termsRow}>
          <View style={styles.termsIconWrap}>
            <MaterialCommunityIcons name="format-text" size={18} color="#2563EB" />
          </View>
          <View style={styles.termsTextWrap}>
            <Text style={styles.termsTitle}>Show text on banner</Text>
            <Text style={styles.termsSubtitle}>Overlay title and custom text on the banner image</Text>
          </View>
          <Toggle
            value={isTextShown}
            onToggle={() => !hasActiveBanner && setIsTextShown((prev) => !prev)}
          />
        </View>

        <View style={styles.termsRow}>
          <View style={styles.termsIconWrap}>
            <MaterialCommunityIcons name="shield-check-outline" size={18} color="#7C3AED" />
          </View>
          <View style={styles.termsTextWrap}>
            <Text style={styles.termsTitle}>Add Terms & Conditions</Text>
            <Text style={styles.termsSubtitle}>Show terms and conditions with your banner</Text>
          </View>
          <Toggle
            value={attachTermsEnabled}
            onToggle={() => !hasActiveBanner && setAttachTermsEnabled((prev) => !prev)}
          />
        </View>
        {attachTermsEnabled ? (
          <View style={[styles.inputWrap, fieldErrors.terms && styles.inputWrapError]}>
            <TermsBulletField
              style={[styles.input, styles.termsInput]}
              value={termsText}
              maxLength={TERMS_MAX}
              editable={!hasActiveBanner}
              onChangeText={(value) => {
                setTermsText(value.slice(0, TERMS_MAX));
                clearFieldError('terms');
              }}
              placeholder="• Write terms & conditions for this banner"
            />
            <Text style={styles.charCount}>{termsText.length}/{TERMS_MAX}</Text>
          </View>
        ) : null}
      </FormSectionCard>

      <FormSectionCard>
        <SectionHeading
          number={4}
          title="Banner Active Period"
          subtitle="Set how long your banner stays live in the app."
          infoText="Your banner stays live until the end date you select. After expiry, it automatically moves to Draft and you can publish the next banner."
        />
        <View style={styles.durationChipRow}>
          <View style={styles.durationChip}>
            <MaterialCommunityIcons name="timer-outline" size={14} color="#2563EB" />
            <Text style={styles.durationChipText}>
              {bannerDurationDays} day{bannerDurationDays === 1 ? '' : 's'} live
            </Text>
          </View>
        </View>
        <View style={styles.dateFieldRow}>
          <View style={styles.dateFieldCol}>
            <FieldLabel label="Start Time" required />
            <TouchableOpacity
              style={[styles.dateBtn, fieldErrors.startDate && styles.inputWrapError]}
              onPress={() => openDatePicker('start')}
              disabled={hasActiveBanner}
            >
              <MaterialCommunityIcons name="calendar-month-outline" size={16} color="#64748B" />
              <Text style={styles.dateBtnText}>{startDateLabel}</Text>
            </TouchableOpacity>
          </View>
          <MaterialCommunityIcons name="arrow-right" size={18} color="#CBD5E1" style={styles.dateArrow} />
          <View style={styles.dateFieldCol}>
            <FieldLabel label="End Time" required />
            <TouchableOpacity
              style={[styles.dateBtn, fieldErrors.endDate && styles.inputWrapError]}
              onPress={() => openDatePicker('end')}
              disabled={hasActiveBanner}
            >
              <MaterialCommunityIcons name="calendar-month-outline" size={16} color="#64748B" />
              <Text style={styles.dateBtnText}>{endDateLabel}</Text>
            </TouchableOpacity>
          </View>
        </View>
        {fieldErrors.startDate ? <Text style={styles.errorText}>{fieldErrors.startDate}</Text> : null}
        {fieldErrors.endDate ? <Text style={styles.errorText}>{fieldErrors.endDate}</Text> : null}
      </FormSectionCard>

      <FormSectionCard style={styles.templateSectionCard}>
        <View style={styles.templateToolbar}>
          <View style={styles.templateTitleRow}>
            <View style={styles.templateNumberBadge}>
              <Text style={styles.templateNumberText}>5</Text>
            </View>
            <Text style={styles.templateTitle}>Customise Banner Template</Text>
          </View>
          <TouchableOpacity style={styles.refreshBtn} onPress={loadTemplates} disabled={hasActiveBanner}>
            <MaterialCommunityIcons name="refresh" size={14} color={colors.primary} />
            <Text style={styles.refreshBtnText}>Refresh</Text>
          </TouchableOpacity>
        </View>
        {isLoadingTemplates ? (
          <View style={styles.loadingRowCompact}>
            <ActivityIndicator color={colors.primary} />
            <Text style={styles.loadingText}>Loading templates...</Text>
          </View>
        ) : templates.length ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.templateRow}
            style={styles.templateScroll}
          >
            {templates.map((tpl) => {
              const active = templateSource === 'dynamic' && selectedTemplateId === tpl._id;
              return (
                <TouchableOpacity
                  key={tpl._id}
                  style={[styles.templateCard, active && styles.templateCardActive]}
                  onPress={() => {
                    setSelectedTemplateId(tpl._id);
                    setTemplateSource('dynamic');
                    setPickedTemplateUri('');
                    setEditedBannerUri('');
                    clearFieldError('bannerImage');
                  }}
                  disabled={hasActiveBanner}
                >
                  <DisplayableImage
                    uri={resolveTemplateUrl(tpl.url)}
                    style={styles.templateImage}
                    containerStyle={styles.templateImage}
                    resizeMode="contain"
                  />
                  <View style={styles.templateEditBadge}>
                    <MaterialCommunityIcons name="pencil-outline" size={12} color={colors.white} />
                  </View>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        ) : (
          <Text style={styles.emptyHint}>No suggested templates found. Upload your own image below.</Text>
        )}
      </FormSectionCard>

      <FormSectionCard>
        <SectionHeading number={6} title="Pick Banner Image" subtitle="Recommended: 16:7 ratio, 1600×700 px" />
        <View style={styles.imageSourceRow}>
          <TouchableOpacity style={styles.imageSourceBtn} onPress={pickBannerImageFromCamera} disabled={hasActiveBanner}>
            <MaterialCommunityIcons name="camera-outline" size={18} color={colors.white} />
            <Text style={styles.imageSourceBtnText}>Camera</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.imageSourceBtn} onPress={pickBannerImageFromGallery} disabled={hasActiveBanner}>
            <MaterialCommunityIcons name="image-outline" size={18} color={colors.white} />
            <Text style={styles.imageSourceBtnText}>Gallery</Text>
          </TouchableOpacity>
        </View>
        <TouchableOpacity style={styles.editorBtn} onPress={openProfessionalEditor} disabled={hasActiveBanner}>
          <MaterialCommunityIcons name="pencil-ruler" size={16} color={colors.white} />
          <Text style={styles.editorBtnText}>Edit in Professional Editor</Text>
        </TouchableOpacity>
        {fieldErrors.bannerImage ? <Text style={styles.errorText}>{fieldErrors.bannerImage}</Text> : null}

        {renderBannerPreview()}

        <View style={styles.tipsCard}>
          <Text style={styles.tipsTitle}>Tips for a better banner</Text>
          {[
            'Use short and clear text',
            'Keep important text in safe zone',
            'Use high quality images',
            'Bright colors attract more',
          ].map((tip) => (
            <View style={styles.tipRow} key={tip}>
              <MaterialCommunityIcons name="check-circle-outline" size={16} color="#16A34A" />
              <Text style={styles.tipRowText}>{tip}</Text>
            </View>
          ))}
        </View>
      </FormSectionCard>
    </>
  );

  const renderPreviewStep = () => (
    <>
      <FormSectionCard style={styles.previewIntroCard}>
        <Text style={styles.previewStepTitle}>Review before publishing</Text>
        <Text style={styles.previewStepSubtitle}>
          Your banner will go live immediately and stay active until {formatDateLabel(endDateValue)}.
        </Text>
      </FormSectionCard>

      <CollapsibleBannerLifecycle startDate={startDateValue} endDate={endDateValue} />

      {renderBannerPreview(true)}

      <FormSectionCard>
        <Text style={styles.summaryCardTitle}>Campaign summary</Text>
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Banner Type</Text>
          <Text style={styles.summaryValue}>{selectedBannerType?.name || '-'}</Text>
        </View>
        <View style={styles.summaryDivider} />
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Title</Text>
          <Text style={styles.summaryValue}>{title.trim() || '-'}</Text>
        </View>
        <View style={styles.summaryDivider} />
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Active Period</Text>
          <Text style={styles.summaryValue}>
            {formatDateLabel(startDateValue)} – {formatDateLabel(endDateValue)}
          </Text>
        </View>
        <View style={styles.summaryDivider} />
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Live Duration</Text>
          <Text style={styles.summaryValue}>
            {bannerDurationDays} day{bannerDurationDays === 1 ? '' : 's'}
          </Text>
        </View>
        <View style={styles.summaryDivider} />
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Text on banner</Text>
          <Text style={styles.summaryValue}>{isTextShown ? 'Shown' : 'Hidden'}</Text>
        </View>
        <View style={styles.summaryDivider} />
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Terms & Conditions</Text>
          <Text style={styles.summaryValue}>{attachTermsEnabled ? 'Included' : 'Not included'}</Text>
        </View>
      </FormSectionCard>

      <FormSectionCard>
        <Text style={styles.descriptionCardTitle}>Description</Text>
        <Text style={styles.descriptionCardText}>{description.trim() || '-'}</Text>
      </FormSectionCard>

      {attachTermsEnabled && termsText.trim() ? (
        <FormSectionCard>
          <Text style={styles.descriptionCardTitle}>Terms & Conditions</Text>
          <TermsBulletList text={termsText} textStyle={styles.descriptionCardText} />
        </FormSectionCard>
      ) : null}
    </>
  );

  return (
    <ScreenSafeArea style={styles.container} edges={['top']}>
      <ScreenHeader
        title="Create Banner"
        onBack={goBack}
        rightElement={
          <TouchableOpacity
            style={styles.helpBtn}
            onPress={() => navigation.navigate('HelpCenterScreen')}
          >
            <MaterialCommunityIcons name="help-circle-outline" size={18} color="#64748B" />
            <Text style={styles.helpBtnText}>Help</Text>
          </TouchableOpacity>
        }
      />

      {renderStepper()}

      <ScrollView
        ref={contentScrollRef}
        contentContainerStyle={[styles.content, { paddingBottom: scrollPadding }]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {step === 1 ? renderDetailsStep() : renderPreviewStep()}
      </ScrollView>

      <ScreenFooter absolute={false} row>
        <TouchableOpacity style={styles.backBtn} onPress={goBack}>
          <Text style={styles.backBtnText}>{step === 1 ? 'Close' : 'Back'}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[
            styles.nextBtn,
            step === 2 && styles.publishBtn,
            (hasActiveBanner || isPublishing) && styles.nextBtnDisabled,
          ]}
          onPress={step === 2 ? handlePublish : goNext}
          disabled={isPublishing || hasActiveBanner}
        >
          {step === 2 && isPublishing ? (
            <ActivityIndicator color={colors.white} />
          ) : (
            <Text style={styles.nextBtnText}>
              {hasActiveBanner
                ? 'Banner already live'
                : step === 2
                  ? 'Publish Banner'
                  : 'Continue'}
            </Text>
          )}
        </TouchableOpacity>
      </ScreenFooter>

      <Modal visible={showDateModal} transparent animationType="fade" onRequestClose={() => setShowDateModal(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.calendarHeader}>
              <TouchableOpacity
                disabled={!canGoToPreviousCalendarMonth}
                onPress={() => setCalendarMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1))}
                style={[styles.calendarNavBtn, !canGoToPreviousCalendarMonth && styles.calendarNavBtnDisabled]}
              >
                <MaterialCommunityIcons
                  name="chevron-left"
                  size={20}
                  color={canGoToPreviousCalendarMonth ? '#334155' : '#CBD5E1'}
                />
              </TouchableOpacity>
              <Text style={styles.calendarTitle}>
                {calendarMonth.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}
              </Text>
              <TouchableOpacity
                style={styles.calendarNavBtn}
                onPress={() => setCalendarMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1))}
              >
                <MaterialCommunityIcons name="chevron-right" size={20} color="#334155" />
              </TouchableOpacity>
            </View>

            <View style={styles.weekRow}>
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => (
                <Text key={day} style={styles.weekText}>{day}</Text>
              ))}
            </View>

            <View style={styles.calendarGrid}>
              {calendarCells.map((cell, index) => {
                if (!cell) return <View style={styles.calendarCellEmpty} key={`empty-${index}`} />;
                const disabled = normalizeDate(cell) < today;
                const selected =
                  (dateTarget === 'start' && normalizeDate(cell).getTime() === startDateValue.getTime()) ||
                  (dateTarget === 'end' && normalizeDate(cell).getTime() === endDateValue.getTime());
                return (
                  <TouchableOpacity
                    key={cell.toISOString()}
                    style={[styles.calendarCell, selected && styles.calendarCellSelected, disabled && styles.calendarCellDisabled]}
                    disabled={disabled}
                    onPress={() => selectDate(cell)}
                  >
                    <Text style={[styles.calendarCellText, selected && styles.calendarCellTextSelected, disabled && styles.calendarCellTextDisabled]}>
                      {cell.getDate()}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </View>
      </Modal>

      <BannerPublishCelebration
        visible={celebrateVisible}
        bannerTitle={celebrateTitle}
        onFinished={() => {
          setCelebrateVisible(false);
          const next = celebrateNextRef.current;
          celebrateNextRef.current = null;
          next?.();
        }}
      />

      {authToken ? (
        <OfferFeedbackModal
          visible={Boolean(feedbackOfferId)}
          offerId={feedbackOfferId}
          offerTitle={feedbackOfferTitle}
          authToken={authToken}
          onClose={() => {
            setFeedbackOfferId('');
            setFeedbackOfferTitle('');
            navigation.navigate('BottomStack', { screen: 'BannerScreen' });
          }}
          onComplete={() => {
            setFeedbackOfferId('');
            setFeedbackOfferTitle('');
            navigation.navigate('BottomStack', { screen: 'BannerScreen' });
          }}
        />
      ) : null}
    </ScreenSafeArea>
  );
};

export default CreateBannerScreen;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  helpBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  helpBtnText: { fontSize: 12, color: '#64748B', fontWeight: '600' },
  stepperWrap: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 12,
    backgroundColor: colors.white,
    borderBottomWidth: 1,
    borderBottomColor: '#E8EDF4',
  },
  stepperTrack: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 28,
  },
  stepDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepDotActive: { backgroundColor: colors.orange },
  stepDotDone: { backgroundColor: '#16A34A' },
  stepDotText: { fontSize: 11, fontWeight: '700', color: '#64748B' },
  stepDotTextActive: { color: colors.white },
  stepLine: { flex: 1, height: 2, backgroundColor: '#E2E8F0', marginHorizontal: 8 },
  stepLineDone: { backgroundColor: '#16A34A' },
  stepperLabelsRow: {
    flexDirection: 'row',
    marginTop: 8,
    paddingHorizontal: 4,
  },
  stepLabel: {
    flex: 1,
    textAlign: 'center',
    fontSize: 11,
    color: '#94A3B8',
    fontWeight: '600',
  },
  stepLabelActive: { color: colors.primary, fontWeight: '800' },
  stepTitle: {
    marginTop: 10,
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  content: { padding: 16, gap: 14 },
  statusLoadingCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.white,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  statusLoadingText: { fontSize: 12, color: '#64748B', fontWeight: '600' },
  loadingRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8 },
  loadingText: { fontSize: 12, color: '#64748B' },
  typeRow: { gap: 10, paddingVertical: 4 },
  typeCard: {
    width: 92,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    backgroundColor: colors.white,
    padding: 10,
    alignItems: 'center',
    position: 'relative',
  },
  typeCardActive: { borderColor: colors.primary, backgroundColor: '#FFF7ED' },
  typeIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  typeIconWrapActive: { backgroundColor: '#FFEDD5' },
  typeImage: { width: '100%', height: '100%' },
  typeLabel: { marginTop: 8, fontSize: 11, fontWeight: '700', color: '#334155', textAlign: 'center' },
  typeLabelActive: { color: colors.primary },
  typeCheck: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tipCard: {
    flexDirection: 'row',
    gap: 10,
    backgroundColor: '#FFF7ED',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#FED7AA',
  },
  tipCardText: { flex: 1, fontSize: 12, color: '#9A3412', lineHeight: 17 },
  inputWrap: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 8,
  },
  inputWrapError: { borderColor: '#FCA5A5' },
  input: { fontSize: 14, color: '#0F172A', padding: 0, minHeight: 22 },
  multilineInput: { minHeight: 88, textAlignVertical: 'top' },
  termsInput: { minHeight: 120, textAlignVertical: 'top' },
  charCount: { marginTop: 6, fontSize: 11, color: '#94A3B8', textAlign: 'right' },
  termsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 12,
  },
  termsIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#F5F3FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  termsTextWrap: { flex: 1 },
  termsTitle: { fontSize: 13, fontWeight: '700', color: '#0F172A' },
  termsSubtitle: { marginTop: 2, fontSize: 11, color: '#64748B' },
  toggle: {
    width: 46,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#E2E8F0',
    padding: 3,
    justifyContent: 'center',
  },
  toggleOn: { backgroundColor: '#7C3AED' },
  toggleDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.white,
  },
  toggleDotOn: { alignSelf: 'flex-end' },
  durationChipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  durationChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#EFF6FF',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  durationChipText: { fontSize: 11, fontWeight: '800', color: '#1D4ED8' },
  dateFieldRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  dateFieldCol: { flex: 1, gap: 6 },
  dateArrow: { marginBottom: 14 },
  dateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 14,
  },
  dateBtnText: { flex: 1, fontSize: 12, fontWeight: '600', color: '#334155' },
  templateSectionCard: {
    gap: 8,
    paddingTop: 12,
    paddingBottom: 12,
  },
  templateToolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  templateTitleRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  templateNumberBadge: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#FFF7ED',
    alignItems: 'center',
    justifyContent: 'center',
  },
  templateNumberText: { fontSize: 11, fontWeight: '800', color: colors.primary },
  templateTitle: { flex: 1, fontSize: 14, fontWeight: '800', color: '#0F172A' },
  loadingRowCompact: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 2 },
  templateScroll: { marginHorizontal: -2 },
  templateRow: { gap: 8, paddingRight: 4 },
  templateCard: {
    width: 156,
    height: 88,
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    position: 'relative',
  },
  templateCardActive: { borderColor: colors.primary },
  templateImage: { width: '100%', height: '100%' },
  templateEditBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(15,23,42,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  refreshBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#FFF7ED',
  },
  refreshBtnText: { fontSize: 12, fontWeight: '700', color: colors.primary },
  imageSourceRow: { flexDirection: 'row', gap: 10 },
  imageSourceBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingVertical: 12,
  },
  imageSourceBtnText: { color: colors.white, fontSize: 13, fontWeight: '700' },
  editorBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#0F172A',
    borderRadius: 12,
    paddingVertical: 12,
  },
  editorBtnText: { color: colors.white, fontSize: 13, fontWeight: '700' },
  previewWrap: { alignItems: 'center', gap: 8 },
  previewWrapCompact: { marginVertical: 4 },
  previewFrame: {
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: '#E2E8F0',
    position: 'relative',
  },
  previewImage: { width: '100%', height: '100%' },
  previewPlaceholder: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 6 },
  previewPlaceholderText: { fontSize: 12, color: '#94A3B8' },
  previewCaption: { fontSize: 11, color: '#64748B', textAlign: 'center', lineHeight: 16 },
  bannerOverlayTitle: { position: 'absolute', color: colors.white, maxWidth: '78%' },
  bannerOverlaySub: { position: 'absolute', color: '#F8FAFC', maxWidth: '70%' },
  bannerOverlayImage: { position: 'absolute', borderRadius: 8 },
  tipsCard: {
    backgroundColor: '#ECFDF5',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#BBF7D0',
    gap: 8,
  },
  tipsTitle: { fontSize: 13, fontWeight: '800', color: '#166534' },
  tipRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  tipRowText: { flex: 1, fontSize: 12, color: '#166534' },
  previewStepTitle: { fontSize: 18, fontWeight: '800', color: '#0F172A' },
  previewStepSubtitle: { fontSize: 13, color: '#64748B', lineHeight: 18 },
  previewIntroCard: { gap: 6 },
  summaryCardTitle: { fontSize: 14, fontWeight: '800', color: '#0F172A', marginBottom: 4 },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 2 },
  summaryDivider: { height: 1, backgroundColor: '#F1F5F9' },
  summaryLabel: { fontSize: 12, color: '#64748B', fontWeight: '600' },
  summaryValue: { flex: 1, textAlign: 'right', fontSize: 12, color: '#0F172A', fontWeight: '700' },
  descriptionCardTitle: { fontSize: 13, fontWeight: '800', color: '#0F172A' },
  descriptionCardText: { fontSize: 12, color: '#475569', lineHeight: 18 },
  emptyHint: { fontSize: 12, color: '#94A3B8' },
  errorText: { fontSize: 11, color: '#DC2626', marginTop: -6 },
  backBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginRight: 8,
    backgroundColor: colors.white,
  },
  backBtnText: { fontSize: 14, fontWeight: '700', color: '#334155' },
  nextBtn: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    backgroundColor: colors.primary,
    marginLeft: 8,
  },
  publishBtn: { backgroundColor: colors.orange },
  nextBtnDisabled: { opacity: 0.55 },
  nextBtnText: { fontSize: 14, fontWeight: '800', color: colors.white },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.45)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: 16,
  },
  calendarHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  calendarNavBtn: { padding: 6 },
  calendarNavBtnDisabled: { opacity: 0.4 },
  calendarTitle: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
  weekRow: { flexDirection: 'row', marginBottom: 8 },
  weekText: { flex: 1, textAlign: 'center', fontSize: 11, fontWeight: '700', color: '#94A3B8' },
  calendarGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  calendarCellEmpty: { width: `${100 / 7}%`, aspectRatio: 1 },
  calendarCell: {
    width: `${100 / 7}%`,
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
  },
  calendarCellSelected: { backgroundColor: colors.primary },
  calendarCellDisabled: { opacity: 0.35 },
  calendarCellText: { fontSize: 13, fontWeight: '600', color: '#334155' },
  calendarCellTextSelected: { color: colors.white },
  calendarCellTextDisabled: { color: '#CBD5E1' },
});
