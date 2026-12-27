import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import LinearGradient from 'react-native-linear-gradient';
import { pickOfferSquareImageOrNull } from '../../../../../helpers/pickOfferSquareImage';
import { openOfferCamera } from '../../../../../helpers/offerCameraSession';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import ScreenSafeArea from '../../../../../components/ScreenSafeArea';
import ScreenFooter from '../../../../../components/ScreenFooter';
import { ScreenBackButton } from '../../../../../components/ScreenHeader';
import { useStickyFooterScrollPadding } from '../../../../../helpers/safeArea';
import { colors } from '../../../../../helpers/styles';
import { useAppContext } from '../../../../../context/AppContext';
import { appAlert } from '../../../../../services/dialogService';
import { resolveStoreCoordinates } from '../../../../../helpers/deviceLocation';
import { parseYmdDate, toLocalYmd } from '../../../../../helpers/offerCalendarRules';
import OfferFeedbackModal from '../../../../../components/OfferFeedbackModal';
import OfferPublishResultModal from '../../../../../components/OfferPublishResultModal';
import { openFreshScratchOffer, resetToDashboard } from '../../../../../navigation/dashboardNavigation';
import {
  Category,
  createCalendarOfferRequest,
  fetchCategoriesRequest,
  fetchMerchantProductsRequest,
  fetchMerchantServicesRequest,
  fetchMerchantSlotStatusRequest,
  MerchantProduct,
  MerchantService,
  MerchantSlotStatusResponse,
} from '../../../../../services/merchantApi';
import type { CatalogPickerResult } from '../offerFlow/OfferCatalogPickerScreen';
import {
  getItemThumbnailUri,
  resolveCatalogId,
  resolveMerchantItemModeFromDraft,
} from '../offerFlow/merchantItemMode';
import { formatRupee } from '../offerFlow/rewardTypeUtils';
import { API_HOST } from '../../../../../config/env';
import { resolveMerchantCategoryDisplayName } from '../../../../../helpers/shopCategoryUtils';

const resolveAssetUrl = (url?: string) => {
  if (!url) return '';
  if (/^https?:\/\//i.test(url)) return url;
  return `${API_HOST}${url.startsWith('/') ? '' : '/'}${url}`;
};

const STEPS = [
  { id: 1, label: 'Offer Details' },
  { id: 2, label: 'Benefits' },
  { id: 3, label: 'Preview' },
] as const;

const REDEEM_TIME_OPTIONS = [1, 2, 3, 4, 6, 12, 24];
const PER_USER_LIMIT_OPTIONS = [1, 2, 3, 5];
const MIN_CLAIM_LIMIT = 1;
const MAX_CLAIM_LIMIT = 9999;

type BenefitPickerField = 'redeemTime' | 'perUserLimit' | null;

const formatDisplayDate = (dateKey: string) => {
  const parsed = parseYmdDate(dateKey);
  if (!parsed) return dateKey;
  return parsed.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
};

const getEndDateForApi = (startKey: string) => startKey;

const normalizeClaimLimit = (value: number) =>
  Math.min(MAX_CLAIM_LIMIT, Math.max(MIN_CLAIM_LIMIT, Math.floor(value) || MIN_CLAIM_LIMIT));

type MetricCardProps = {
  label: string;
  value: string | number;
  tone: 'primary' | 'orange' | 'green' | 'blue';
};

const MetricCard = ({ label, value, tone }: MetricCardProps) => {
  const toneStyle =
    tone === 'orange'
      ? styles.metricOrange
      : tone === 'green'
        ? styles.metricGreen
        : tone === 'blue'
          ? styles.metricBlue
          : styles.metricPrimary;

  return (
    <View style={styles.metricCard}>
      <Text style={[styles.metricValue, toneStyle]}>{value}</Text>
      <Text style={styles.metricLabel}>{label}</Text>
    </View>
  );
};

type CustomerPreviewProps = {
  title: string;
  description: string;
  shopName: string;
  dateLabel: string;
  thumbnailUri?: string;
  redeemHours?: number;
  claimLimit?: number;
  showDescription?: boolean;
};

const CustomerPreviewCard = ({
  title,
  description,
  shopName,
  dateLabel,
  thumbnailUri,
  redeemHours,
  claimLimit,
  showDescription = false,
}: CustomerPreviewProps) => (
  <View style={styles.previewTicket}>
    <View style={styles.previewHero}>
      {thumbnailUri ? (
        <Image source={{ uri: thumbnailUri }} style={styles.previewHeroImage} resizeMode="contain" />
      ) : (
        <View style={styles.previewHeroPlaceholder}>
          <MaterialCommunityIcons name="image-outline" size={32} color="#94A3B8" />
          <Text style={styles.previewHeroPlaceholderText}>Offer image</Text>
        </View>
      )}

      <LinearGradient
        colors={['rgba(15,23,42,0)', 'rgba(15,23,42,0.72)']}
        style={styles.previewHeroGradient}
      >
        <View style={styles.previewStoreRow}>
          <View style={styles.previewStoreChip}>
            <MaterialCommunityIcons name="store-outline" size={13} color={colors.white} />
            <Text style={styles.previewStoreChipText} numberOfLines={1}>
              {shopName || 'Your Store'}
            </Text>
          </View>
          <View style={styles.previewModeBadge}>
            <Text style={styles.previewModeBadgeText}>PREVIEW</Text>
          </View>
        </View>
      </LinearGradient>
    </View>

    <View style={styles.previewDividerRow}>
      <View style={styles.previewDividerCutoutLeft} />
      <View style={styles.previewDividerLine} />
      <View style={styles.previewDividerCutoutRight} />
    </View>

    <View style={styles.previewBody}>
      <Text style={styles.previewOfferTitle} numberOfLines={2}>
        {title || 'Your offer title'}
      </Text>

      {showDescription ? (
        <Text style={styles.previewOfferDescription} numberOfLines={3}>
          {description || 'Offer description will appear here for customers.'}
        </Text>
      ) : (
        <Text style={styles.previewOfferDescription} numberOfLines={2}>
          {description || 'Customers will see your offer details here after you publish.'}
        </Text>
      )}

      <View style={styles.previewMetaRow}>
        <View style={styles.previewMetaPillBlue}>
          <MaterialCommunityIcons name="calendar-blank-outline" size={14} color={colors.accentBlue} />
          <Text style={styles.previewMetaPillBlueText} numberOfLines={1}>
            {dateLabel}
          </Text>
        </View>
        {typeof redeemHours === 'number' ? (
          <View style={styles.previewMetaPillOrange}>
            <MaterialCommunityIcons name="clock-outline" size={14} color={colors.orange} />
            <Text style={styles.previewMetaPillOrangeText}>{redeemHours}h redeem</Text>
          </View>
        ) : null}
      </View>

      {typeof claimLimit === 'number' ? (
        <Text style={styles.previewCouponsLeft}>
          {claimLimit} coupon{claimLimit === 1 ? '' : 's'} available
        </Text>
      ) : null}
    </View>

    <View style={styles.previewQrStrip}>
      <View style={styles.previewQrBlock}>
        <MaterialCommunityIcons name="qrcode" size={52} color="#111827" />
      </View>
      <View style={styles.previewQrTextWrap}>
        <Text style={styles.previewQrHeading}>Scan to claim</Text>
        <Text style={styles.previewQrSubtext}>Customer shows this QR at your store</Text>
      </View>
    </View>

    <View style={styles.previewClaimBtn}>
      <MaterialCommunityIcons name="ticket-confirmation-outline" size={18} color={colors.white} />
      <Text style={styles.previewClaimBtnText}>Claim Offer</Text>
    </View>
  </View>
);

const CreateCalendarOfferScreen = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { authToken, shopDraft, merchantProfileSnapshot, saveShopDraft } = useAppContext();
  const scrollBottomPadding = useStickyFooterScrollPadding();

  const initialDate = String(route?.params?.selectedDate || toLocalYmd(new Date()));

  const [step, setStep] = useState(1);
  const [selectedDate, setSelectedDate] = useState(initialDate);
  const [slotStatus, setSlotStatus] = useState<MerchantSlotStatusResponse | null>(null);
  const [slotLoading, setSlotLoading] = useState(true);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [thumbnail, setThumbnail] = useState<{ uri: string; name?: string; type?: string } | null>(null);

  const [claimLimit, setClaimLimit] = useState(25);
  const [redeemTimeHours, setRedeemTimeHours] = useState(4);
  const [perUserLimit, setPerUserLimit] = useState(1);

  const [isPublishing, setIsPublishing] = useState(false);
  const [feedbackOfferId, setFeedbackOfferId] = useState('');
  const [feedbackOfferTitle, setFeedbackOfferTitle] = useState('');
  const [publishResultVisible, setPublishResultVisible] = useState(false);
  const [publishResultPending, setPublishResultPending] = useState(false);
  const [benefitPickerField, setBenefitPickerField] = useState<BenefitPickerField>(null);
  const [isEditingClaimLimit, setIsEditingClaimLimit] = useState(false);
  const [claimLimitInput, setClaimLimitInput] = useState('25');
  const [products, setProducts] = useState<MerchantProduct[]>([]);
  const [services, setServices] = useState<MerchantService[]>([]);
  const [selectedProductId, setSelectedProductId] = useState('');
  const [selectedServiceId, setSelectedServiceId] = useState('');
  const [categories, setCategories] = useState<Category[]>([]);

  const merchantItemMode = useMemo(() => resolveMerchantItemModeFromDraft(shopDraft), [shopDraft]);
  const catalogKind = merchantItemMode === 'service' ? 'service' : 'product';
  const catalogPickerTitle = catalogKind === 'service' ? 'Select Service' : 'Select Product';
  const catalogLinkLabel = catalogKind === 'service' ? 'Link Service (Optional)' : 'Link Product (Optional)';

  const selectedProduct = useMemo(
    () => products.find((item) => item._id === selectedProductId) || null,
    [products, selectedProductId],
  );
  const selectedService = useMemo(
    () => services.find((item) => item._id === selectedServiceId) || null,
    [services, selectedServiceId],
  );
  const selectedCatalogItem = selectedProduct || selectedService;

  const categoryLabel = useMemo(() => {
    const snapshotShop = (merchantProfileSnapshot as any)?.shop || (merchantProfileSnapshot as any)?.merchantShop;
    return (
      resolveMerchantCategoryDisplayName(
        shopDraft,
        [
          snapshotShop?.category,
          snapshotShop?.categoryName,
          snapshotShop?.category_id,
          (merchantProfileSnapshot as any)?.merchant?.category,
        ],
        categories,
      ) || 'Category not set'
    );
  }, [categories, merchantProfileSnapshot, shopDraft]);
  const shopName = shopDraft.shopName || 'Your Store';
  const dateLabel = useMemo(() => formatDisplayDate(selectedDate), [selectedDate]);

  useEffect(() => {
    let cancelled = false;
    const loadCategories = async () => {
      if (!authToken) return;
      try {
        const response = await fetchCategoriesRequest(authToken);
        if (cancelled) return;
        setCategories(response?.categories || []);
      } catch {
        if (!cancelled) setCategories([]);
      }
    };
    loadCategories();
    return () => {
      cancelled = true;
    };
  }, [authToken]);

  useEffect(() => {
    const cachedName = String(shopDraft.category || '').trim();
    const looksLikeId = /^[a-f\d]{24}$/i.test(cachedName);
    if (!categoryLabel || categoryLabel === 'Category not set') return;
    if (cachedName === categoryLabel) return;
    if (cachedName && !looksLikeId) return;
    saveShopDraft({ category: categoryLabel });
  }, [categoryLabel, saveShopDraft, shopDraft.category]);

  const commitClaimLimitInput = useCallback((raw = claimLimitInput) => {
    const parsed = Number.parseInt(String(raw).trim(), 10);
    const nextValue = normalizeClaimLimit(Number.isFinite(parsed) ? parsed : claimLimit);
    setClaimLimit(nextValue);
    setClaimLimitInput(String(nextValue));
    setIsEditingClaimLimit(false);
  }, [claimLimit, claimLimitInput]);

  const adjustClaimLimit = useCallback((delta: number) => {
    if (isEditingClaimLimit) {
      commitClaimLimitInput();
    }
    setClaimLimit((current) => {
      const nextValue = normalizeClaimLimit(current + delta);
      setClaimLimitInput(String(nextValue));
      return nextValue;
    });
  }, [commitClaimLimitInput, isEditingClaimLimit]);

  const startEditingClaimLimit = useCallback(() => {
    setClaimLimitInput(String(claimLimit));
    setIsEditingClaimLimit(true);
  }, [claimLimit]);

  const slotMetrics = useMemo(() => ({
    maxSlots: Number(slotStatus?.data?.max_slots ?? 0),
    totalBooked: Number(slotStatus?.data?.total_booked ?? 0),
    slotsRemaining: Number(slotStatus?.data?.slots_remaining ?? 0),
    merchantBooked: Number(slotStatus?.data?.merchant_booked_count ?? 0),
    areaName: slotStatus?.meta?.resolved_area?.name?.trim() || '',
  }), [slotStatus]);

  const loadSlotStatus = useCallback(async (dateKey: string) => {
    if (!authToken) {
      setSlotLoading(false);
      return;
    }

    setSlotLoading(true);
    try {
      const coords = resolveStoreCoordinates({
        latitude: shopDraft.latitude,
        longitude: shopDraft.longitude,
      });

      if (!coords) {
        setSlotStatus(null);
        return;
      }

      const response = await fetchMerchantSlotStatusRequest(
        authToken,
        dateKey,
        coords.latitude,
        coords.longitude,
      );
      setSlotStatus(response);
    } catch {
      setSlotStatus(null);
    } finally {
      setSlotLoading(false);
    }
  }, [authToken, shopDraft.latitude, shopDraft.longitude]);

  useEffect(() => {
    loadSlotStatus(selectedDate);
  }, [selectedDate, loadSlotStatus]);

  useEffect(() => {
    if (!authToken) return;

    let cancelled = false;

    const loadCatalog = async () => {
      try {
        if (catalogKind === 'service') {
          const response = await fetchMerchantServicesRequest(authToken);
          if (!cancelled) {
            setServices(response?.services || []);
          }
          return;
        }

        const response = await fetchMerchantProductsRequest(authToken);
        if (!cancelled) {
          setProducts(response?.products || []);
        }
      } catch {
        if (!cancelled) {
          setProducts([]);
          setServices([]);
        }
      }
    };

    loadCatalog();

    return () => {
      cancelled = true;
    };
  }, [authToken, catalogKind]);

  const openCatalogPicker = () => {
    navigation.navigate('OfferCatalogPickerScreen', {
      catalogType: catalogKind,
      selectedId: selectedProductId || selectedServiceId,
      title: catalogPickerTitle,
      preloadedProducts: products,
      preloadedServices: services,
      onSelect: (result: CatalogPickerResult) => {
        if (result.kind === 'product') {
          setSelectedProductId(result.id);
          setSelectedServiceId('');
        } else {
          setSelectedServiceId(result.id);
          setSelectedProductId('');
        }
      },
    });
  };

  const clearLinkedCatalogItem = () => {
    setSelectedProductId('');
    setSelectedServiceId('');
  };

  useEffect(() => {
    const nextDate = route?.params?.selectedDate;
    if (nextDate && nextDate !== selectedDate) {
      setSelectedDate(String(nextDate));
    }
  }, [route?.params?.selectedDate, selectedDate]);

  const applyOfferThumbnail = (cropped: { uri: string; name: string; type: string; fileSize?: number }) => {
    setThumbnail({
      uri: cropped.uri,
      name: cropped.name,
      type: cropped.type,
    });
  };

  const pickImageFromSource = async (source: 'camera' | 'gallery') => {
    try {
      const cropped = source === 'camera'
        ? await openOfferCamera(navigation, 'offer-thumbnail.jpg')
        : await pickOfferSquareImageOrNull(source, 'offer-thumbnail.jpg');
      if (!cropped) return;
      applyOfferThumbnail(cropped);
    } catch (error: any) {
      appAlert('Image crop failed', error?.message || 'Unable to prepare image. Try another photo.');
    }
  };

  const pickImage = () => {
    Alert.alert('Offer image', 'Choose image source', [
      { text: 'Camera', onPress: () => pickImageFromSource('camera') },
      { text: 'Gallery', onPress: () => pickImageFromSource('gallery') },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const validateStep = (targetStep: number) => {
    if (targetStep >= 2) {
      if (!thumbnail?.uri) {
        appAlert('Image required', 'Please upload an offer image.');
        return false;
      }
      if (!title.trim()) {
        appAlert('Title required', 'Please enter an offer title.');
        return false;
      }
      if (title.trim().length > 60) {
        appAlert('Title too long', 'Offer title must be 60 characters or less.');
        return false;
      }
      if (!description.trim()) {
        appAlert('Description required', 'Please enter an offer description.');
        return false;
      }
      if (description.trim().length > 200) {
        appAlert('Description too long', 'Description must be 200 characters or less.');
        return false;
      }
    }

    if (targetStep >= 3) {
      if (isEditingClaimLimit) {
        commitClaimLimitInput();
      }
      if (claimLimit < MIN_CLAIM_LIMIT) {
        appAlert('Invalid coupons', `Total coupons must be at least ${MIN_CLAIM_LIMIT}.`);
        return false;
      }
    }

    return true;
  };

  const goNext = () => {
    if (!validateStep(step + 1)) return;
    setStep((prev) => Math.min(prev + 1, 3));
  };

  const goBack = useCallback(() => {
    if (benefitPickerField) {
      setBenefitPickerField(null);
      return;
    }

    if (isEditingClaimLimit) {
      commitClaimLimitInput();
      return;
    }

    if (step === 1) {
      navigation.goBack();
      return;
    }

    setStep((prev) => Math.max(prev - 1, 1));
  }, [benefitPickerField, commitClaimLimitInput, isEditingClaimLimit, navigation, step]);

  useFocusEffect(
    useCallback(() => {
      const onHardwareBackPress = () => {
        if (benefitPickerField) {
          setBenefitPickerField(null);
          return true;
        }

        if (isEditingClaimLimit) {
          commitClaimLimitInput();
          return true;
        }

        if (step > 1) {
          setStep((prev) => Math.max(prev - 1, 1));
          return true;
        }

        return false;
      };

      const subscription = BackHandler.addEventListener('hardwareBackPress', onHardwareBackPress);
      return () => subscription.remove();
    }, [benefitPickerField, commitClaimLimitInput, isEditingClaimLimit, step]),
  );

  const handleChangeSlot = () => {
    navigation.navigate('CalendarOverviewScreen', { pickSlotForOffer: true });
  };

  const handlePublish = async () => {
    if (!authToken) {
      appAlert('Session expired', 'Please login again.');
      return;
    }

    if (!validateStep(3) || !thumbnail?.uri) return;

    const coords = resolveStoreCoordinates({
      latitude: shopDraft.latitude,
      longitude: shopDraft.longitude,
    });

    if (!coords) {
      appAlert(
        'Shop location required',
        'Update your shop address and location in profile before publishing a calendar offer.',
      );
      return;
    }

    try {
      setIsPublishing(true);
      const linkedProductId = selectedProductId || selectedServiceId;
      const linkedCategoryId =
        resolveCatalogId(selectedProduct?.category_id || selectedService?.category_id) ||
        shopDraft.categoryId ||
        '';

      await createCalendarOfferRequest({
        token: authToken,
        thumbnail,
        title: title.trim(),
        description: description.trim(),
        startDate: selectedDate,
        endDate: getEndDateForApi(selectedDate),
        redeemTimeHours,
        claimLimit,
        perUserLimit,
        latitude: coords.latitude,
        longitude: coords.longitude,
        productId: linkedProductId || undefined,
        categoryId: linkedProductId ? linkedCategoryId : undefined,
      });

      setFeedbackOfferTitle(title.trim());
      setPublishResultPending(true);
      setPublishResultVisible(true);
    } catch (error: any) {
      appAlert('Publish failed', error?.message || 'Unable to publish offer right now.');
    } finally {
      setIsPublishing(false);
    }
  };

  const renderStepper = () => (
    <View style={styles.stepperRow}>
      {STEPS.map((item, index) => {
        const done = step > item.id;
        const active = step === item.id;
        return (
          <View style={styles.stepperItem} key={item.id}>
            <View style={styles.stepperTop}>
              <View style={[styles.stepDot, done && styles.stepDotDone, active && styles.stepDotActive]}>
                {done ? (
                  <MaterialCommunityIcons name="check" size={12} color={colors.white} />
                ) : (
                  <Text style={[styles.stepDotText, active && styles.stepDotTextActive]}>{item.id}</Text>
                )}
              </View>
              {index < STEPS.length - 1 ? (
                <View style={[styles.stepLine, done && styles.stepLineDone]} />
              ) : null}
            </View>
            <Text style={[styles.stepLabel, active && styles.stepLabelActive]} numberOfLines={1}>
              {item.label}
            </Text>
          </View>
        );
      })}
    </View>
  );

  const renderSettingRow = ({
    icon,
    title: rowTitle,
    subtitle,
    right,
  }: {
    icon: string;
    title: string;
    subtitle: string;
    right: React.ReactNode;
  }) => (
    <View style={styles.settingRow}>
      <View style={styles.settingIconWrap}>
        <MaterialCommunityIcons name={icon as any} size={18} color={colors.accentBlue} />
      </View>
      <View style={styles.settingTextWrap}>
        <Text style={styles.settingTitle}>{rowTitle}</Text>
        <Text style={styles.settingSubtitle}>{subtitle}</Text>
      </View>
      {right}
    </View>
  );

  const renderBenefitPickerModal = () => {
    if (!benefitPickerField) {
      return null;
    }

    const isRedeemTime = benefitPickerField === 'redeemTime';
    const title = isRedeemTime ? 'Select Redeem Time' : 'Select Per User Limit';
    const options = isRedeemTime
      ? REDEEM_TIME_OPTIONS.map((hours) => ({
          value: hours,
          label: `${hours} Hour${hours === 1 ? '' : 's'}`,
        }))
      : PER_USER_LIMIT_OPTIONS.map((count) => ({
          value: count,
          label: `${count} Coupon${count === 1 ? '' : 's'}`,
        }));
    const selectedValue = isRedeemTime ? redeemTimeHours : perUserLimit;

    return (
      <Modal
        visible
        transparent
        animationType="fade"
        onRequestClose={() => setBenefitPickerField(null)}
      >
        <Pressable style={styles.pickerBackdrop} onPress={() => setBenefitPickerField(null)}>
          <Pressable style={styles.pickerSheet} onPress={(event) => event.stopPropagation()}>
            <Text style={styles.pickerSheetTitle}>{title}</Text>
            {options.map((option) => {
              const selected = option.value === selectedValue;
              return (
                <TouchableOpacity
                  key={String(option.value)}
                  style={[styles.pickerOptionRow, selected && styles.pickerOptionRowActive]}
                  onPress={() => {
                    if (isRedeemTime) {
                      setRedeemTimeHours(option.value);
                    } else {
                      setPerUserLimit(option.value);
                    }
                    setBenefitPickerField(null);
                  }}
                >
                  <Text style={[styles.pickerOptionText, selected && styles.pickerOptionTextActive]}>
                    {option.label}
                  </Text>
                  {selected ? (
                    <MaterialCommunityIcons name="check-circle" size={20} color={colors.orange} />
                  ) : null}
                </TouchableOpacity>
              );
            })}
            <TouchableOpacity style={styles.pickerCancelBtn} onPress={() => setBenefitPickerField(null)}>
              <Text style={styles.pickerCancelBtnText}>Cancel</Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>
    );
  };

  const renderStep1 = () => (
    <View style={styles.sectionGap}>
      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>Slot Overview</Text>
        {slotLoading ? (
          <ActivityIndicator color={colors.accentBlue} style={{ marginVertical: 16 }} />
        ) : (
          <>
            <View style={styles.metricsGrid}>
              <MetricCard label="Total Slots" value={slotMetrics.maxSlots} tone="primary" />
              <MetricCard label="Booked Slots" value={slotMetrics.totalBooked} tone="orange" />
              <MetricCard label="Remaining" value={slotMetrics.slotsRemaining} tone="green" />
              <MetricCard label="Your Booked" value={slotMetrics.merchantBooked} tone="blue" />
            </View>

            <View style={styles.slotBookedCard}>
              <View style={styles.slotBookedIcon}>
                <MaterialCommunityIcons name="calendar-clock" size={22} color={colors.accentBlue} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.slotBookedTitle}>Slot Booked</Text>
                <Text style={styles.slotBookedDate}>{dateLabel}</Text>
                {slotMetrics.areaName ? (
                  <Text style={styles.slotBookedArea}>{slotMetrics.areaName}</Text>
                ) : null}
              </View>
              <View style={styles.slotsLeftBadge}>
                <Text style={styles.slotsLeftText}>{slotMetrics.slotsRemaining} Slots Left</Text>
              </View>
            </View>

            <TouchableOpacity style={styles.changeSlotBtn} onPress={handleChangeSlot}>
              <MaterialCommunityIcons name="calendar-edit" size={16} color={colors.accentBlue} />
              <Text style={styles.changeSlotText}>Change Slot</Text>
            </TouchableOpacity>
          </>
        )}
      </View>

      <View style={styles.sectionCard}>
        <View style={styles.sectionHeaderRow}>
          <View>
            <Text style={styles.sectionTitle}>Offer Image</Text>
            <Text style={styles.sectionSubtitle}>This image will be shown to customers.</Text>
          </View>
        </View>

        <TouchableOpacity style={styles.uploadBox} onPress={pickImage} activeOpacity={0.85}>
          {thumbnail?.uri ? (
            <Image source={{ uri: thumbnail.uri }} style={styles.uploadPreview} resizeMode="contain" />
          ) : (
            <>
              <MaterialCommunityIcons name="image-plus" size={28} color={colors.accentBlue} />
              <Text style={styles.uploadTitle}>Upload Image</Text>
              <Text style={styles.uploadHint}>1:1 square • JPG • Max 1MB</Text>
            </>
          )}
        </TouchableOpacity>
      </View>

      <View style={styles.sectionCard}>
        <Text style={styles.fieldLabel}>Offer Category</Text>
        <View style={styles.readonlyField}>
          <MaterialCommunityIcons name="diamond-stone" size={18} color={colors.accentBlue} />
          <Text style={styles.readonlyFieldText}>{categoryLabel}</Text>
          <View style={styles.lockedBadge}>
            <MaterialCommunityIcons name="lock-outline" size={12} color="#64748B" />
          </View>
        </View>

        <Text style={styles.fieldLabel}>Offer Name *</Text>
        <TextInput
          style={styles.input}
          value={title}
          onChangeText={setTitle}
          placeholder="Free Jewelry Cleaning"
          placeholderTextColor="#94A3B8"
          maxLength={60}
        />
        <Text style={styles.charCount}>{title.length}/60</Text>

        <Text style={styles.fieldLabel}>Offer Description *</Text>
        <TextInput
          style={[styles.input, styles.textArea]}
          value={description}
          onChangeText={setDescription}
          placeholder="Describe your calendar offer for customers"
          placeholderTextColor="#94A3B8"
          multiline
          maxLength={200}
          textAlignVertical="top"
        />
        <Text style={styles.charCount}>{description.length}/200</Text>

        <Text style={[styles.fieldLabel, styles.fieldLabelSpaced]}>{catalogLinkLabel}</Text>
        <Text style={styles.optionalHint}>
          Attach one {catalogKind === 'service' ? 'service' : 'product'} from your catalog to this calendar offer.
        </Text>

        {selectedCatalogItem ? (
          <View style={styles.linkedProductCard}>
            {getItemThumbnailUri(selectedCatalogItem as MerchantProduct, resolveAssetUrl) ? (
              <Image
                source={{ uri: getItemThumbnailUri(selectedCatalogItem as MerchantProduct, resolveAssetUrl) }}
                style={styles.linkedProductImage}
                resizeMode="contain"
              />
            ) : (
              <View style={styles.linkedProductImageFallback}>
                <MaterialCommunityIcons
                  name={catalogKind === 'service' ? 'briefcase-outline' : 'package-variant'}
                  size={22}
                  color="#94A3B8"
                />
              </View>
            )}
            <View style={styles.linkedProductBody}>
              <Text style={styles.linkedProductName} numberOfLines={2}>
                {selectedCatalogItem.name || 'Selected item'}
              </Text>
              <Text style={styles.linkedProductPrice}>
                {formatRupee(selectedCatalogItem.discounted_price ?? selectedCatalogItem.price ?? 0)}
              </Text>
            </View>
            <View style={styles.linkedProductActions}>
              <TouchableOpacity style={styles.linkedProductChangeBtn} onPress={openCatalogPicker} activeOpacity={0.85}>
                <Text style={styles.linkedProductChangeText}>Change</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.linkedProductRemoveBtn} onPress={clearLinkedCatalogItem} activeOpacity={0.85}>
                <MaterialCommunityIcons name="close" size={16} color="#64748B" />
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <TouchableOpacity style={styles.addProductBtn} onPress={openCatalogPicker} activeOpacity={0.88}>
            <View style={styles.addProductIconWrap}>
              <MaterialCommunityIcons
                name={catalogKind === 'service' ? 'briefcase-plus-outline' : 'plus-circle-outline'}
                size={22}
                color={colors.accentBlue}
              />
            </View>
            <View style={styles.addProductTextWrap}>
              <Text style={styles.addProductTitle}>
                {catalogKind === 'service' ? 'Add Service' : 'Add Product'}
              </Text>
              <Text style={styles.addProductSub}>Choose from your catalog list</Text>
            </View>
            <MaterialCommunityIcons name="chevron-right" size={22} color="#94A3B8" />
          </TouchableOpacity>
        )}
      </View>
    </View>
  );

  const renderStep2 = () => (
    <View style={styles.sectionGap}>
      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>Offer Benefits</Text>
        <Text style={styles.sectionSubtitle}>Set the benefits and usage rules for this offer.</Text>

        {renderSettingRow({
          icon: 'ticket-confirmation-outline',
          title: 'Total Coupons',
          subtitle: 'How many coupons can be claimed',
          right: (
            <View style={styles.stepperControl}>
              <TouchableOpacity
                style={styles.stepperBtn}
                onPress={() => adjustClaimLimit(-1)}
                disabled={claimLimit <= MIN_CLAIM_LIMIT && !isEditingClaimLimit}
              >
                <MaterialCommunityIcons name="minus" size={18} color="#334155" />
              </TouchableOpacity>

              {isEditingClaimLimit ? (
                <TextInput
                  style={[
                    styles.claimLimitInput,
                    { width: Math.max(56, Math.min(96, claimLimitInput.length * 14 + 28)) },
                  ]}
                  value={claimLimitInput}
                  onChangeText={(text) => setClaimLimitInput(text.replace(/[^0-9]/g, ''))}
                  keyboardType="number-pad"
                  autoFocus
                  maxLength={4}
                  selectTextOnFocus
                  onBlur={() => commitClaimLimitInput()}
                  onSubmitEditing={() => commitClaimLimitInput()}
                />
              ) : (
                <TouchableOpacity style={styles.claimLimitValueBtn} onPress={startEditingClaimLimit}>
                  <Text style={styles.stepperValue}>{claimLimit}</Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity
                style={styles.stepperBtn}
                onPress={() => adjustClaimLimit(1)}
                disabled={claimLimit >= MAX_CLAIM_LIMIT && !isEditingClaimLimit}
              >
                <MaterialCommunityIcons name="plus" size={18} color="#334155" />
              </TouchableOpacity>
            </View>
          ),
        })}

        {renderSettingRow({
          icon: 'clock-outline',
          title: 'Redeem Time',
          subtitle: 'Time allowed to redeem after claiming',
          right: (
            <TouchableOpacity
              style={styles.dropdownPill}
              onPress={() => setBenefitPickerField('redeemTime')}
            >
              <Text style={styles.dropdownPillText}>{redeemTimeHours} Hours</Text>
              <MaterialCommunityIcons name="chevron-down" size={16} color="#64748B" />
            </TouchableOpacity>
          ),
        })}

        {renderSettingRow({
          icon: 'account-outline',
          title: 'Per User Limit',
          subtitle: 'Number of times offer can be used',
          right: (
            <TouchableOpacity
              style={styles.dropdownPill}
              onPress={() => setBenefitPickerField('perUserLimit')}
            >
              <Text style={styles.dropdownPillText}>
                {perUserLimit} Coupon{perUserLimit === 1 ? '' : 's'}
              </Text>
              <MaterialCommunityIcons name="chevron-down" size={16} color="#64748B" />
            </TouchableOpacity>
          ),
        })}
      </View>

      <View style={styles.infoBanner}>
        <MaterialCommunityIcons name="information-outline" size={18} color={colors.accentBlue} />
        <Text style={styles.infoBannerText}>
          After claiming, user gets {redeemTimeHours} hour{redeemTimeHours === 1 ? '' : 's'} to redeem this offer.
        </Text>
      </View>
    </View>
  );

  const renderStep3 = () => (
    <View style={styles.sectionGap}>
      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>Preview Your Offer</Text>
        <Text style={styles.sectionSubtitle}>See how your offer will appear to customers.</Text>

        <View style={styles.summaryCard}>
          <View style={styles.summaryTop}>
            {thumbnail?.uri ? (
              <Image source={{ uri: thumbnail.uri }} style={styles.summaryImage} resizeMode="contain" />
            ) : (
              <View style={[styles.summaryImage, styles.customerOfferImagePlaceholder]}>
                <MaterialCommunityIcons name="image-outline" size={28} color="#94A3B8" />
              </View>
            )}
            <View style={styles.summaryTopContent}>
              <View style={styles.summaryBadge}>
                <Text style={styles.summaryBadgeText}>CALENDAR OFFER</Text>
              </View>
              <Text style={styles.summaryTitle}>{title || 'Offer Title'}</Text>
              <Text style={styles.summaryDescription}>{description || 'Offer description'}</Text>
            </View>
          </View>

          <View style={styles.summaryMetaList}>
            <View style={styles.summaryMetaRow}>
              <MaterialCommunityIcons name="ticket-confirmation-outline" size={16} color={colors.accentBlue} />
              <Text style={styles.summaryMetaLabel}>Total Coupons</Text>
              <Text style={styles.summaryMetaValue}>{claimLimit}</Text>
            </View>
            <View style={styles.summaryMetaRow}>
              <MaterialCommunityIcons name="clock-outline" size={16} color={colors.accentBlue} />
              <Text style={styles.summaryMetaLabel}>Redeem Time</Text>
              <Text style={styles.summaryMetaValue}>{redeemTimeHours} Hours</Text>
            </View>
            <View style={styles.summaryMetaRow}>
              <MaterialCommunityIcons name="account-outline" size={16} color={colors.accentBlue} />
              <Text style={styles.summaryMetaLabel}>Per User Limit</Text>
              <Text style={styles.summaryMetaValue}>{perUserLimit}</Text>
            </View>
            <View style={styles.summaryMetaRow}>
              <MaterialCommunityIcons name="calendar-range" size={16} color={colors.accentBlue} />
              <Text style={styles.summaryMetaLabel}>Valid On</Text>
              <Text style={styles.summaryMetaValue}>{dateLabel}</Text>
            </View>
            <View style={styles.summaryMetaRow}>
              <MaterialCommunityIcons name="store-outline" size={16} color={colors.accentBlue} />
              <Text style={styles.summaryMetaLabel}>Store</Text>
              <Text style={styles.summaryMetaValue}>{shopName}</Text>
            </View>
            <View style={styles.summaryMetaRow}>
              <MaterialCommunityIcons name="diamond-stone" size={16} color={colors.accentBlue} />
              <Text style={styles.summaryMetaLabel}>Category</Text>
              <Text style={styles.summaryMetaValue}>{categoryLabel}</Text>
            </View>
            {selectedCatalogItem ? (
              <View style={styles.summaryMetaRow}>
                <MaterialCommunityIcons
                  name={catalogKind === 'service' ? 'briefcase-outline' : 'package-variant'}
                  size={16}
                  color={colors.accentBlue}
                />
                <Text style={styles.summaryMetaLabel}>
                  {catalogKind === 'service' ? 'Linked Service' : 'Linked Product'}
                </Text>
                <Text style={styles.summaryMetaValue} numberOfLines={1}>
                  {selectedCatalogItem.name || '-'}
                </Text>
              </View>
            ) : null}
          </View>
        </View>
      </View>

      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>Customer View (QR Preview)</Text>
        <Text style={styles.sectionSubtitle}>This is how customers will see and claim your offer.</Text>
        <CustomerPreviewCard
          title={title}
          description={description}
          shopName={shopName}
          dateLabel={dateLabel}
          thumbnailUri={thumbnail?.uri}
          redeemHours={redeemTimeHours}
          claimLimit={claimLimit}
          showDescription
        />
      </View>

      <View style={styles.publishNoteRow}>
        <MaterialCommunityIcons name="lock-outline" size={14} color="#64748B" />
        <Text style={styles.publishNote}>Offer will go live on {dateLabel}</Text>
      </View>
    </View>
  );

  return (
    <ScreenSafeArea style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <ScreenBackButton onPress={goBack} iconName={step === 1 ? 'close' : 'arrow-left'} />
        <Text style={styles.headerTitle}>Create Calendar Offer</Text>
        <TouchableOpacity style={styles.helpBtn} onPress={() => navigation.navigate('HelpCenterScreen')}>
          <MaterialCommunityIcons name="help-circle-outline" size={20} color={colors.accentBlue} />
        </TouchableOpacity>
      </View>

      {renderStepper()}

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: scrollBottomPadding }]}
      >
        {step === 1 ? renderStep1() : null}
        {step === 2 ? renderStep2() : null}
        {step === 3 ? renderStep3() : null}
      </ScrollView>

      <ScreenFooter absolute={false}>
        {step < 3 ? (
          <TouchableOpacity style={styles.primaryBtn} onPress={goNext}>
            <Text style={styles.primaryBtnText}>
              {step === 1 ? 'Next: Offer Benefits' : 'Next: Preview'}
            </Text>
            <MaterialCommunityIcons name="arrow-right" size={18} color={colors.white} />
          </TouchableOpacity>
        ) : (
          <TouchableOpacity style={styles.primaryBtn} onPress={handlePublish} disabled={isPublishing}>
            {isPublishing ? (
              <ActivityIndicator color={colors.white} />
            ) : (
              <>
                <MaterialCommunityIcons name="send" size={18} color={colors.white} />
                <Text style={styles.primaryBtnText}>Publish Offer</Text>
              </>
            )}
          </TouchableOpacity>
        )}
      </ScreenFooter>

      {renderBenefitPickerModal()}

      <OfferPublishResultModal
        visible={publishResultVisible}
        pending={publishResultPending}
        offerTitle={feedbackOfferTitle || title}
        onClose={() => resetToDashboard(navigation, 'HomeScreen')}
        onViewOffers={() => resetToDashboard(navigation, 'BannerScreen', 'calendar')}
        onCreateAnother={() => openFreshScratchOffer(navigation)}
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

export default CreateCalendarOfferScreen;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F4F6FA' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: colors.white,
    borderBottomWidth: 1,
    borderBottomColor: '#EEF2F7',
  },
  headerTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
  helpBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.pastelBlue,
  },
  stepperRow: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 10,
    backgroundColor: colors.white,
    borderBottomWidth: 1,
    borderBottomColor: '#EEF2F7',
  },
  stepperItem: { flex: 1, alignItems: 'center' },
  stepperTop: { flexDirection: 'row', alignItems: 'center', width: '100%', justifyContent: 'center' },
  stepDot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.white,
  },
  stepDotActive: { borderColor: colors.accentBlue, backgroundColor: colors.accentBlue },
  stepDotDone: { borderColor: colors.accentBlue, backgroundColor: colors.accentBlue },
  stepDotText: { fontSize: 12, fontWeight: '700', color: '#64748B' },
  stepDotTextActive: { color: colors.white },
  stepLine: { flex: 1, height: 2, backgroundColor: '#E2E8F0', marginHorizontal: 4 },
  stepLineDone: { backgroundColor: colors.accentBlue },
  stepLabel: { marginTop: 6, fontSize: 10, fontWeight: '600', color: '#94A3B8', textAlign: 'center' },
  stepLabelActive: { color: colors.accentBlue, fontWeight: '700' },
  scrollContent: { padding: 16, gap: 14 },
  sectionGap: { gap: 14 },
  sectionCard: {
    backgroundColor: colors.white,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: '#EEF2F7',
  },
  sectionHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
  sectionSubtitle: { marginTop: 4, fontSize: 12, color: '#64748B', lineHeight: 18 },
  metricsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 12 },
  metricCard: {
    width: '47%',
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: '#EEF2F7',
  },
  metricValue: { fontSize: 20, fontWeight: '800' },
  metricLabel: { marginTop: 4, fontSize: 11, color: '#64748B', fontWeight: '600' },
  metricPrimary: { color: colors.accentBlue },
  metricOrange: { color: '#EA580C' },
  metricGreen: { color: '#16A34A' },
  metricBlue: { color: '#2563EB' },
  slotBookedCard: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#EFF6FF',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#DBEAFE',
  },
  slotBookedIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  slotBookedTitle: { fontSize: 13, fontWeight: '800', color: '#0F172A' },
  slotBookedDate: { marginTop: 2, fontSize: 12, color: '#334155', fontWeight: '600' },
  slotBookedArea: { marginTop: 2, fontSize: 11, color: '#64748B' },
  slotsLeftBadge: {
    backgroundColor: colors.orange,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  slotsLeftText: { color: colors.white, fontSize: 10, fontWeight: '700' },
  changeSlotBtn: {
    marginTop: 12,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#EFF6FF',
  },
  changeSlotText: { color: colors.accentBlue, fontWeight: '700', fontSize: 12 },
  uploadBox: {
    marginTop: 12,
    minHeight: 160,
    borderRadius: 14,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.accentBlueLight,
    backgroundColor: colors.pastelBlue,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    padding: 16,
  },
  uploadPreview: { width: '100%', height: 180, borderRadius: 12 },
  uploadTitle: { marginTop: 8, fontSize: 14, fontWeight: '700', color: colors.accentBlue },
  uploadHint: { marginTop: 4, fontSize: 11, color: '#64748B', textAlign: 'center' },
  fieldLabel: { marginTop: 14, marginBottom: 8, fontSize: 12, fontWeight: '700', color: '#334155' },
  input: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontSize: 14,
    color: '#0F172A',
    backgroundColor: '#FCFDFF',
  },
  textArea: { minHeight: 96 },
  charCount: { marginTop: 4, fontSize: 11, color: '#94A3B8', textAlign: 'right' },
  fieldLabelSpaced: { marginTop: 14 },
  optionalHint: { marginTop: 4, marginBottom: 10, fontSize: 12, color: '#64748B', lineHeight: 17 },
  addProductBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderStyle: 'dashed',
    borderRadius: 16,
    padding: 14,
    backgroundColor: '#F8FAFF',
  },
  addProductIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addProductTextWrap: { flex: 1 },
  addProductTitle: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
  addProductSub: { marginTop: 2, fontSize: 12, color: '#64748B', fontWeight: '600' },
  linkedProductCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 16,
    padding: 12,
    backgroundColor: '#F8FAFC',
  },
  linkedProductImage: { width: 56, height: 56, borderRadius: 12, backgroundColor: '#E2E8F0' },
  linkedProductImageFallback: {
    width: 56,
    height: 56,
    borderRadius: 12,
    backgroundColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  linkedProductBody: { flex: 1 },
  linkedProductName: { fontSize: 14, fontWeight: '800', color: '#0F172A', lineHeight: 19 },
  linkedProductPrice: { marginTop: 4, fontSize: 13, fontWeight: '800', color: colors.accentBlue },
  linkedProductActions: { alignItems: 'flex-end', gap: 8 },
  linkedProductChangeBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  linkedProductChangeText: { fontSize: 12, fontWeight: '800', color: colors.accentBlue },
  linkedProductRemoveBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  readonlyField: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 12,
    backgroundColor: '#F8FAFC',
  },
  readonlyFieldText: { flex: 1, fontSize: 14, fontWeight: '600', color: '#334155' },
  lockedBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#EEF2F7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  settingIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  settingTextWrap: { flex: 1 },
  settingTitle: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
  settingSubtitle: { marginTop: 2, fontSize: 11, color: '#64748B' },
  stepperControl: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  claimLimitValueBtn: {
    minWidth: 56,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  claimLimitInput: {
    minWidth: 56,
    height: 36,
    borderWidth: 1,
    borderColor: colors.accentBlue,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 0,
    textAlign: 'center',
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
    backgroundColor: colors.white,
    ...Platform.select({
      android: {
        textAlignVertical: 'center',
        includeFontPadding: false,
      },
      ios: {
        paddingTop: 0,
        paddingBottom: 0,
      },
    }),
  },
  stepperBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F8FAFC',
  },
  stepperValue: {
    minWidth: 40,
    textAlign: 'center',
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
    lineHeight: 20,
  },
  dropdownPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: '#F8FAFC',
  },
  dropdownPillText: { fontSize: 12, fontWeight: '700', color: '#334155' },
  pickerBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.45)',
    justifyContent: 'flex-end',
  },
  pickerSheet: {
    backgroundColor: colors.white,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 24,
    maxHeight: '70%',
  },
  pickerSheetTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#111827',
    marginBottom: 12,
  },
  pickerOptionRow: {
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 14,
    marginBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F8FAFC',
  },
  pickerOptionRowActive: {
    borderColor: '#FDBA74',
    backgroundColor: colors.pastelOrange,
  },
  pickerOptionText: {
    flex: 1,
    fontSize: 14,
    color: '#334155',
    fontWeight: '600',
  },
  pickerOptionTextActive: {
    color: '#C2410C',
    fontWeight: '800',
  },
  pickerCancelBtn: {
    marginTop: 4,
    height: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F1F5F9',
  },
  pickerCancelBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#475569',
  },
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: colors.pastelBlue,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#DBEAFE',
  },
  infoBannerText: { flex: 1, fontSize: 12, color: '#334155', lineHeight: 18, fontWeight: '600' },
  previewTicket: {
    marginTop: 12,
    borderRadius: 20,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    overflow: 'hidden',
    ...Platform.select({
      ios: {
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.08,
        shadowRadius: 16,
      },
      android: { elevation: 3 },
    }),
  },
  previewHero: {
    height: 148,
    backgroundColor: '#E2E8F0',
    position: 'relative',
  },
  previewHeroImage: {
    width: '100%',
    height: '100%',
  },
  previewHeroPlaceholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F1F5F9',
  },
  previewHeroPlaceholderText: {
    marginTop: 6,
    fontSize: 12,
    color: '#94A3B8',
    fontWeight: '600',
  },
  previewHeroGradient: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 72,
    justifyContent: 'flex-end',
    paddingHorizontal: 14,
    paddingBottom: 12,
  },
  previewStoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  previewStoreChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.22)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
  },
  previewStoreChipText: {
    flex: 1,
    color: colors.white,
    fontSize: 12,
    fontWeight: '700',
  },
  previewModeBadge: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 6,
    backgroundColor: colors.orange,
  },
  previewModeBadgeText: {
    color: colors.white,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  previewDividerRow: {
    height: 16,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.white,
  },
  previewDividerCutoutLeft: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#F4F6FA',
    marginLeft: -8,
  },
  previewDividerLine: {
    flex: 1,
    borderTopWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#D1D5DB',
    marginHorizontal: 4,
  },
  previewDividerCutoutRight: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#F4F6FA',
    marginRight: -8,
  },
  previewBody: {
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 14,
  },
  previewOfferTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
    lineHeight: 24,
  },
  previewOfferDescription: {
    marginTop: 6,
    fontSize: 13,
    lineHeight: 20,
    color: '#64748B',
  },
  previewMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
  previewMetaPillBlue: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: colors.pastelBlue,
  },
  previewMetaPillBlueText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.accentBlue,
    maxWidth: 140,
  },
  previewMetaPillOrange: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: colors.pastelOrange,
  },
  previewMetaPillOrangeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#C2410C',
  },
  previewCouponsLeft: {
    marginTop: 10,
    fontSize: 11,
    fontWeight: '600',
    color: '#94A3B8',
  },
  previewQrStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginHorizontal: 16,
    marginBottom: 14,
    padding: 12,
    borderRadius: 14,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#EEF2F7',
  },
  previewQrBlock: {
    width: 72,
    height: 72,
    borderRadius: 12,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewQrTextWrap: {
    flex: 1,
  },
  previewQrHeading: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  previewQrSubtext: {
    marginTop: 4,
    fontSize: 12,
    lineHeight: 17,
    color: '#64748B',
  },
  previewClaimBtn: {
    marginHorizontal: 16,
    marginBottom: 16,
    height: 46,
    borderRadius: 12,
    backgroundColor: colors.orange,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    opacity: 0.92,
  },
  previewClaimBtnText: {
    color: colors.white,
    fontSize: 14,
    fontWeight: '800',
  },
  customerOfferImagePlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryCard: {
    marginTop: 12,
    borderWidth: 1,
    borderColor: '#EEF2F7',
    borderRadius: 16,
    overflow: 'hidden',
  },
  summaryTop: { flexDirection: 'row', backgroundColor: '#F8FAFC' },
  summaryImage: { width: 110, height: 110, backgroundColor: '#E2E8F0' },
  summaryTopContent: { flex: 1, padding: 12, backgroundColor: '#EFF6FF' },
  summaryBadge: {
    alignSelf: 'flex-start',
    backgroundColor: colors.orange,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  summaryBadgeText: { color: colors.white, fontSize: 10, fontWeight: '800' },
  summaryTitle: { marginTop: 8, fontSize: 16, fontWeight: '800', color: '#0F172A' },
  summaryDescription: { marginTop: 4, fontSize: 12, color: '#475569', lineHeight: 18 },
  summaryMetaList: { padding: 12, gap: 10 },
  summaryMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  summaryMetaLabel: { flex: 1, fontSize: 12, color: '#64748B', fontWeight: '600' },
  summaryMetaValue: { fontSize: 12, color: '#0F172A', fontWeight: '700' },
  publishNoteRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  publishNote: { fontSize: 11, color: '#64748B', fontWeight: '600' },
  primaryBtn: {
    height: 52,
    borderRadius: 14,
    backgroundColor: colors.orange,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryBtnText: { color: colors.white, fontSize: 15, fontWeight: '800' },
});
