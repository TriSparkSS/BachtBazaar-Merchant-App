import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import ScreenSafeArea from '../../../../components/ScreenSafeArea';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useNavigation, useRoute } from '@react-navigation/native';
import { launchCamera, launchImageLibrary } from 'react-native-image-picker';
import { colors } from '../../../../helpers/styles';
import { ScreenBackButton } from '../../../../components/ScreenHeader';
import { useAppContext } from '../../../../context/AppContext';
import { appAlert } from '../../../../services/dialogService';
import OfferRewardSetupStep, { getRewardCategory } from './offerFlow/OfferRewardSetupStep';
import type { RewardSetupState } from './offerFlow/OfferRewardSetupStep';
import OfferReviewStep from './offerFlow/OfferReviewStep';
import {
  buildValidationMessage,
  getMissingFieldLabels,
  OfferFieldErrors,
  validateOfferStep,
} from './offerFlow/offerFlowValidation';
import {
  filterCatalogByCategory,
  MerchantItemMode,
  resolveMerchantItemModeWithCategories,
} from './offerFlow/merchantItemMode';
import { toLocalYmd, validateCalendarOfferDate } from '../../../../helpers/offerCalendarRules';
import {
  Category,
  createMerchantOfferRequest,
  fetchAiAutofillDescriptionRequest,
  createMerchantOfferTypeRequest,
  fetchDiscoverTemplatesRequest,
  fetchCategoriesRequest,
  fetchMerchantOfferTypesRequest,
  fetchMerchantSubOfferTypesRequest,
  fetchMerchantProductsRequest,
  fetchMerchantServicesRequest,
  fetchMerchantOffersRequest,
  fetchSubcategoriesRequest,
  MerchantOffer,
  MerchantTemplate,
  MerchantProduct,
  MerchantService,
  MerchantOfferType,
  MerchantSubOfferType,
  Subcategory,
} from '../../../../services/merchantApi';

const slugifyValue = (value: string) =>
  value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

const resolveRewardIcon = (value?: string) => {
  const v = String(value || '').toLowerCase();
  if (v.includes('percent')) return 'percent-outline';
  if (v.includes('flat') || v.includes('discount')) return 'currency-inr';
  if (v.includes('cash')) return 'cash-refund';
  if (v.includes('free') || v.includes('gift')) return 'gift-outline';
  return 'star-outline';
};

const resolveId = (value: any): string => {
  if (!value) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number') return String(value);
  if (Array.isArray(value)) return resolveId(value[0]);
  if (typeof value?._id === 'string') return value._id;
  if (typeof value?.id === 'string') return value.id;
  if (typeof value?.value === 'string') return value.value;
  return '';
};

const resolveTemplateUrl = (url?: string) => {
  if (!url) return '';
  if (/^https?:\/\//i.test(url)) return url;
  return `http://bachatbazaar.tech${url.startsWith('/') ? '' : '/'}${url}`;
};

const resolveAssetUrl = (url?: string) => {
  if (!url) return '';
  if (/^https?:\/\//i.test(url)) return url;
  return `https://bachatbazaar.tech${url.startsWith('/') ? '' : '/'}${url}`;
};

const templateGallery = [
  { id: 'g1', uri: 'https://dummyimage.com/800x450/6b0000/f1d27a&text=60%25+OFF' },
  { id: 'g2', uri: 'https://dummyimage.com/800x450/3b0764/ffffff&text=MEGA+SALE' },
  { id: 'g3', uri: 'https://dummyimage.com/800x450/b45309/ffffff&text=80%25+OFF' },
  { id: 'g4', uri: 'https://dummyimage.com/800x450/14532d/ffffff&text=FESTIVE+DEAL' },
];

const formatDateLabel = (date: Date) =>
  date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });

const getMonthGrid = (viewDate: Date) => {
  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();
  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);
  const startWeekday = firstDay.getDay();
  const daysInMonth = lastDay.getDate();
  const cells: Array<Date | null> = [];
  for (let i = 0; i < startWeekday; i += 1) cells.push(null);
  for (let d = 1; d <= daysInMonth; d += 1) cells.push(new Date(year, month, d));
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
};

const AddOfferScreen = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { authToken, shopDraft } = useAppContext();
  const entryType = (route?.params?.entryType || 'offer') as 'offer' | 'banner' | 'calendar';
  const preselectedDate = String(route?.params?.selectedDate || '');
  const isBannerMode = entryType === 'banner';
  const isCalendarMode = entryType === 'calendar';
  const [step, setStep] = useState(1);
  const [rewardType, setRewardType] = useState('');
  const [rewardTypes, setRewardTypes] = useState<MerchantOfferType[]>([]);
  const [isLoadingRewardTypes, setIsLoadingRewardTypes] = useState(false);
  const [showAddCustomModal, setShowAddCustomModal] = useState(false);
  const [customLabel, setCustomLabel] = useState('');
  const [customDescription, setCustomDescription] = useState('');
  const [isSubmittingCustomType, setIsSubmittingCustomType] = useState(false);
  const [subOfferTypes, setSubOfferTypes] = useState<MerchantSubOfferType[]>([]);
  const [selectedSubOfferTypeId, setSelectedSubOfferTypeId] = useState('');
  const [isLoadingSubOfferTypes, setIsLoadingSubOfferTypes] = useState(false);
  const [selectedCategoryId, setSelectedCategoryId] = useState('');
  const [selectedSubcategoryId, setSelectedSubcategoryId] = useState('');
  const [selectedProductId, setSelectedProductId] = useState('');
  const [selectedServiceId, setSelectedServiceId] = useState('');
  const [freeProductId, setFreeProductId] = useState('');
  const [freeServiceId, setFreeServiceId] = useState('');
  const [categories, setCategories] = useState<Category[]>([]);
  const [subcategories, setSubcategories] = useState<Subcategory[]>([]);
  const [products, setProducts] = useState<MerchantProduct[]>([]);
  const [services, setServices] = useState<MerchantService[]>([]);
  const [isLoadingTargetData, setIsLoadingTargetData] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [minimumPurchase, setMinimumPurchase] = useState('');
  const [discountPercent, setDiscountPercent] = useState('');
  const [maximumDiscountCap, setMaximumDiscountCap] = useState('');
  const [bogoMode, setBogoMode] = useState<'same' | 'different'>('same');
  const [freeItemConditionMode, setFreeItemConditionMode] = useState<'with_purchase' | 'no_min_purchase'>('with_purchase');
  const [bogoMinQty, setBogoMinQty] = useState('1');
  const [bogoFreeQty, setBogoFreeQty] = useState('1');
  const [bogoMaxFreeQty, setBogoMaxFreeQty] = useState('1');
  const [freeItemQty, setFreeItemQty] = useState('1');
  const [maxFreeQtyPerOrder, setMaxFreeQtyPerOrder] = useState('1');
  const [offerValidOn, setOfferValidOn] = useState('All Items (No restrictions)');
  const [percentageMode, setPercentageMode] = useState<'flat' | 'upto'>('flat');
  const [flatDiscountScope, setFlatDiscountScope] = useState<'cart' | 'product'>('cart');
  const [customRewardName, setCustomRewardName] = useState('');
  const [customerOfferLabel, setCustomerOfferLabel] = useState('');
  const [merchantItemMode, setMerchantItemMode] = useState<MerchantItemMode>('unknown');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [startDateValue, setStartDateValue] = useState<Date | null>(null);
  const [endDateValue, setEndDateValue] = useState<Date | null>(null);
  const [winnerLimit, setWinnerLimit] = useState('');
  const [isGeneratingDescription, setIsGeneratingDescription] = useState(false);
  const [dateTarget, setDateTarget] = useState<'start' | 'end'>('start');
  const [showDateModal, setShowDateModal] = useState(false);
  const [calendarMonth, setCalendarMonth] = useState(new Date());

  const [selectedTemplateId, setSelectedTemplateId] = useState('');
  const [templates, setTemplates] = useState<MerchantTemplate[]>([]);
  const [isLoadingTemplates, setIsLoadingTemplates] = useState(false);
  const [selectedGalleryTemplateId, setSelectedGalleryTemplateId] = useState(templateGallery[0].id);
  const [templateSource, setTemplateSource] = useState<'dynamic' | 'gallery'>('gallery');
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
  const [editedBannerUri, setEditedBannerUri] = useState('');
  const [pickedTemplateUri, setPickedTemplateUri] = useState('');
  const [editorLayers, setEditorLayers] = useState<any[]>([]);
  const [editorOverlayOpacity, setEditorOverlayOpacity] = useState(0.08);

  const [termsText, setTermsText] = useState('');
  const [onlyWalkIn, setOnlyWalkIn] = useState(false);
  const [ruleOnePerUser, setRuleOnePerUser] = useState(true);
  const [qrRequired, setQrRequired] = useState(true);
  const [nearbyOnly, setNearbyOnly] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<OfferFieldErrors>({});
  const [merchantOffers, setMerchantOffers] = useState<MerchantOffer[]>([]);
  const [calendarOffersLoaded, setCalendarOffersLoaded] = useState(false);
  const allowedSubcategoryIds = useMemo(
    () => (Array.isArray((shopDraft as any).subCategoryIds) ? (shopDraft as any).subCategoryIds.filter(Boolean) : []),
    [shopDraft],
  );
  const allowedSubcategoryNames = useMemo(
    () =>
      Array.isArray((shopDraft as any).subCategories)
        ? (shopDraft as any).subCategories.map((x: string) => String(x || '').trim().toLowerCase()).filter(Boolean)
        : [],
    [shopDraft],
  );

  const selectedTemplate = useMemo(
    () => templates.find((t) => t._id === selectedTemplateId),
    [templates, selectedTemplateId],
  );

  const selectedGalleryTemplateUri = useMemo(
    () => templateGallery.find((t) => t.id === selectedGalleryTemplateId)?.uri || templateGallery[0].uri,
    [selectedGalleryTemplateId],
  );

  const selectedTemplateUri = useMemo(() => {
    if (pickedTemplateUri) return pickedTemplateUri;
    if (templateSource === 'dynamic' && selectedTemplate) {
      return resolveTemplateUrl(selectedTemplate.url);
    }
    return selectedGalleryTemplateUri;
  }, [pickedTemplateUri, templateSource, selectedTemplate, selectedGalleryTemplateUri]);

  const selectedRewardType = useMemo(
    () => rewardTypes.find((r) => (r.value || r._id) === rewardType) || null,
    [rewardTypes, rewardType],
  );

  const rewardCategory = useMemo(() => getRewardCategory(selectedRewardType), [selectedRewardType]);

  const rewardSetupState: RewardSetupState = useMemo(
    () => ({
      selectedSubOfferTypeId,
      discountPercent,
      minimumPurchase,
      maximumDiscountCap,
      bogoMode,
      freeItemConditionMode,
      selectedProductId,
      selectedServiceId,
      freeProductId,
      freeServiceId,
      bogoMinQty,
      bogoFreeQty,
      bogoMaxFreeQty,
      freeItemQty,
      maxFreeQtyPerOrder,
      offerValidOn,
      percentageMode,
      flatDiscountScope,
      customRewardName,
    }),
    [
      selectedSubOfferTypeId,
      discountPercent,
      minimumPurchase,
      maximumDiscountCap,
      bogoMode,
      freeItemConditionMode,
      selectedProductId,
      selectedServiceId,
      freeProductId,
      freeServiceId,
      bogoMinQty,
      bogoFreeQty,
      bogoMaxFreeQty,
      freeItemQty,
      maxFreeQtyPerOrder,
      offerValidOn,
      percentageMode,
      flatDiscountScope,
      customRewardName,
    ],
  );

  const patchRewardSetup = (patch: Partial<RewardSetupState>) => {
    if (patch.selectedSubOfferTypeId !== undefined) setSelectedSubOfferTypeId(patch.selectedSubOfferTypeId);
    if (patch.discountPercent !== undefined) setDiscountPercent(patch.discountPercent);
    if (patch.minimumPurchase !== undefined) setMinimumPurchase(patch.minimumPurchase);
    if (patch.maximumDiscountCap !== undefined) setMaximumDiscountCap(patch.maximumDiscountCap);
    if (patch.bogoMode !== undefined) setBogoMode(patch.bogoMode);
    if (patch.freeItemConditionMode !== undefined) setFreeItemConditionMode(patch.freeItemConditionMode);
    if (patch.selectedProductId !== undefined) setSelectedProductId(patch.selectedProductId);
    if (patch.selectedServiceId !== undefined) setSelectedServiceId(patch.selectedServiceId);
    if (patch.freeProductId !== undefined) setFreeProductId(patch.freeProductId);
    if (patch.freeServiceId !== undefined) setFreeServiceId(patch.freeServiceId);
    if (patch.bogoMinQty !== undefined) setBogoMinQty(patch.bogoMinQty);
    if (patch.bogoFreeQty !== undefined) setBogoFreeQty(patch.bogoFreeQty);
    if (patch.bogoMaxFreeQty !== undefined) setBogoMaxFreeQty(patch.bogoMaxFreeQty);
    if (patch.freeItemQty !== undefined) setFreeItemQty(patch.freeItemQty);
    if (patch.maxFreeQtyPerOrder !== undefined) setMaxFreeQtyPerOrder(patch.maxFreeQtyPerOrder);
    if (patch.offerValidOn !== undefined) setOfferValidOn(patch.offerValidOn);
    if (patch.percentageMode !== undefined) setPercentageMode(patch.percentageMode);
    if (patch.flatDiscountScope !== undefined) setFlatDiscountScope(patch.flatDiscountScope);
    if (patch.customRewardName !== undefined) setCustomRewardName(patch.customRewardName);
  };

  const stepTitle = useMemo(() => {
    if (step === 1) return 'Select Discount Type';
    if (step === 2) return selectedRewardType?.label ? `${selectedRewardType.label} Setup` : 'Reward Setup';
    if (step === 3) return isBannerMode ? 'Enter Banner Details' : 'Enter Offer Details';
    if (step === 4) return 'Customize Banner Template';
    if (step === 5) return 'Set Offer Rules';
    return 'Review & Preview';
  }, [step, isBannerMode, selectedRewardType?.label]);

  const headerSubtitle = useMemo(() => {
    const today = new Date();
    const dateLabel = today.toLocaleDateString('en-IN', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
    return `Step ${step} of 6 · ${dateLabel}`;
  }, [step]);

  const buildValidationContext = (targetStep: number) => ({
    step: targetStep,
    rewardType,
    rewardCategory,
    subOfferTypes,
    selectedSubOfferTypeId,
    rewardSetup: rewardSetupState,
    merchantItemMode,
    title,
    description,
    startDateValue,
    endDateValue,
    winnerLimit,
    editedBannerUri,
    customImageUri,
    selectedTemplateUri,
  });

  const runStepValidation = (targetStep: number) => validateOfferStep(buildValidationContext(targetStep));

  const showValidationErrors = (errors: OfferFieldErrors) => {
    setFieldErrors(errors);
    const message = buildValidationMessage(errors);
    if (message) appAlert('Missing fields', message);
  };

  const clearFieldError = (key: string) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const autoVisibleHours = useMemo(() => {
    if (isBannerMode || isCalendarMode) return '24';
    if (!startDateValue || !endDateValue) return '24';
    const start = new Date(startDateValue.getFullYear(), startDateValue.getMonth(), startDateValue.getDate());
    const end = new Date(endDateValue.getFullYear(), endDateValue.getMonth(), endDateValue.getDate());
    const diffDays = Math.floor((end.getTime() - start.getTime()) / (24 * 60 * 60 * 1000)) + 1;
    const safeDays = Math.max(1, diffDays);
    return String(safeDays * 24);
  }, [isBannerMode, isCalendarMode, startDateValue, endDateValue]);

  const next = () => {
    const errors = runStepValidation(step);
    if (Object.keys(errors).length > 0) {
      showValidationErrors(errors);
      return;
    }
    setFieldErrors({});
    setStep((prev) => Math.min(prev + 1, 6));
  };

  const back = () => {
    if (step === 1) {
      navigation.goBack();
      return;
    }
    setFieldErrors({});
    setStep((prev) => Math.max(prev - 1, 1));
  };

  const getDateForApi = (value: Date | null) => {
    if (!value) return '';
    const y = value.getFullYear();
    const m = `${value.getMonth() + 1}`.padStart(2, '0');
    const d = `${value.getDate()}`.padStart(2, '0');
    return `${y}-${m}-${d}`;
  };

  const handlePublishOffer = async () => {
    if (!authToken) {
      appAlert('Session expired', 'Please login again.');
      return;
    }

    const mergedErrors: OfferFieldErrors = {
      ...runStepValidation(1),
      ...runStepValidation(2),
      ...runStepValidation(3),
      ...runStepValidation(4),
    };
    if (Object.keys(mergedErrors).length > 0) {
      showValidationErrors(mergedErrors);
      const firstErrorStep =
        mergedErrors.rewardType ? 1 :
        mergedErrors.subOfferType || mergedErrors.discountPercent || mergedErrors.paidItem ||
        mergedErrors.freeItem || mergedErrors.rewardItem || mergedErrors.minimumPurchase ||
        mergedErrors.customRewardName || mergedErrors.flatDiscountProduct || mergedErrors.shopCategory ? 2 :
        mergedErrors.title || mergedErrors.description || mergedErrors.startDate ||
        mergedErrors.endDate || mergedErrors.winnerLimit ? 3 : 4;
      setStep(firstErrorStep);
      return;
    }

    const selectedOfferTypeId = rewardTypes.find((r) => (r.value || r._id) === rewardType)?._id || '';
    if (!selectedOfferTypeId) {
      appAlert('Missing reward type', 'Please select reward type.');
      setStep(1);
      return;
    }
    if (!startDateValue || !endDateValue) {
      setStep(3);
      return;
    }
    if (isCalendarMode) {
      const playDateKey = getDateForApi(startDateValue);
      const isOutsideActiveWindow =
        playDateKey !== calendarTodayKey && playDateKey !== calendarTomorrowKey;
      const validation = validateCalendarOfferDate(playDateKey, merchantOffers, {
        isOutsideActiveWindow,
        isPast: false,
      });
      if (!validation.ok) {
        appAlert('Cannot publish', validation.message);
        return;
      }
    }
    const minPurchaseNo = Number(minimumPurchase) || 0;
    const discountNo = Number(discountPercent);
    const winnersNo = Number(winnerLimit);
    const needsDiscountValue =
      rewardCategory === 'percentage' ||
      rewardCategory === 'flat_discount' ||
      rewardCategory === 'flat_amount';
    if (needsDiscountValue && (!Number.isFinite(discountNo) || discountNo <= 0)) {
      appAlert('Invalid discount', 'Please enter a valid discount value.');
      setStep(2);
      return;
    }
    if (!Number.isFinite(winnersNo) || winnersNo <= 0) {
      appAlert('Invalid winners', 'Please enter a valid number of winners.');
      setStep(3);
      return;
    }

    const thumbnailUri = editedBannerUri || customImageUri || selectedTemplateUri;
    if (!thumbnailUri) {
      appAlert('Missing thumbnail', 'Please select template or add image before publishing.');
      setStep(4);
      return;
    }

    try {
      setIsPublishing(true);
      setFieldErrors({});
      const displayType = isCalendarMode
        ? 'calendar'
        : isBannerMode
          ? 'banner'
          : 'all';
      await createMerchantOfferRequest({
        token: authToken,
        thumbnail: {
          uri: thumbnailUri,
          name: 'offer-thumbnail.jpg',
          type: 'image/jpeg',
        },
        displayType,
        offerTypeId: selectedOfferTypeId,
        subOfferTypeId: selectedSubOfferTypeId || undefined,
        title: title.trim(),
        description: description.trim(),
        startDate: getDateForApi(startDateValue),
        endDate: getDateForApi(endDateValue),
        minimumPurchaseAmount: minPurchaseNo,
        discountPercentage: needsDiscountValue ? discountNo : 1,
        numberOfWinners: winnersNo,
      });
      appAlert('Success', 'Offer campaign submitted and listed successfully.', [
        { text: 'OK', onPress: () => navigation.navigate('BottomStack', { screen: 'BannerScreen' }) },
      ]);
    } catch (error: any) {
      appAlert('Publish failed', error?.message || 'Unable to publish offer right now.');
    } finally {
      setIsPublishing(false);
    }
  };

  const handleSuggestDescription = async () => {
    if (!authToken) {
      appAlert('Session expired', 'Please login again.');
      return;
    }
    const rawInput = title.trim() || description.trim();
    if (!rawInput) {
      appAlert('Missing input', 'Please enter offer title or description first.');
      return;
    }
    try {
      setIsGeneratingDescription(true);
      const response = await fetchAiAutofillDescriptionRequest({
        token: authToken,
        rawInput,
        type: 'product',
      });
      const suggested = String(response?.suggestion || '').trim();
      if (!suggested) {
        appAlert('No suggestion', 'AI could not generate description. Please try again.');
        return;
      }
      setDescription(suggested);
    } catch (error: any) {
      appAlert('Description suggestion failed', error?.message || 'Unable to fetch suggestion right now.');
    } finally {
      setIsGeneratingDescription(false);
    }
  };

  const openDatePicker = (target: 'start' | 'end') => {
    if (isCalendarMode) return;
    if (isBannerMode && target === 'end') return;
    setDateTarget(target);
    setShowDateModal(true);
  };

  const normalizeDate = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

  const selectDate = (date: Date) => {
    const picked = normalizeDate(date);
    const today = normalizeDate(new Date());

    if (picked < today) {
      appAlert('Invalid date', 'Past dates are not allowed.');
      return;
    }

    if (!isBannerMode && dateTarget === 'end' && startDateValue && picked < startDateValue) {
      appAlert('Invalid end date', 'End date cannot be earlier than start date.');
      return;
    }

    const formatted = formatDateLabel(date);
    if (isBannerMode || isCalendarMode) {
      setStartDate(formatted);
      setStartDateValue(picked);
      setEndDate(formatted);
      setEndDateValue(picked);
    } else if (dateTarget === 'start') {
      setStartDate(formatted);
      setStartDateValue(picked);
      if (endDateValue && endDateValue < picked) {
        setEndDate('');
        setEndDateValue(null);
      }
    } else {
      setEndDate(formatted);
      setEndDateValue(picked);
      clearFieldError('endDate');
    }
    if (dateTarget === 'start' || isBannerMode || isCalendarMode) clearFieldError('startDate');
    if (dateTarget === 'end' || isBannerMode || isCalendarMode) clearFieldError('endDate');
    setShowDateModal(false);
  };

  const calendarTodayKey = useMemo(() => toLocalYmd(new Date()), []);
  const calendarTomorrowKey = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return toLocalYmd(d);
  }, []);

  useEffect(() => {
    if (!isCalendarMode || !authToken) return;
    const loadOffersForCalendar = async () => {
      try {
        setCalendarOffersLoaded(false);
        const response = await fetchMerchantOffersRequest(authToken);
        setMerchantOffers(response?.data || []);
      } catch {
        setMerchantOffers([]);
      } finally {
        setCalendarOffersLoaded(true);
      }
    };
    loadOffersForCalendar();
  }, [isCalendarMode, authToken]);

  useEffect(() => {
    if (!isCalendarMode || !preselectedDate || !calendarOffersLoaded) return;
    const isOutsideActiveWindow =
      preselectedDate !== calendarTodayKey && preselectedDate !== calendarTomorrowKey;
    const validation = validateCalendarOfferDate(preselectedDate, merchantOffers, {
      isOutsideActiveWindow,
      isPast: false,
    });
    if (!validation.ok) {
      appAlert('Date unavailable', validation.message, [
        { text: 'OK', onPress: () => navigation.goBack() },
      ]);
    }
  }, [isCalendarMode, preselectedDate, merchantOffers, calendarOffersLoaded, calendarTodayKey, calendarTomorrowKey, navigation]);

  useEffect(() => {
    if (!isCalendarMode || !preselectedDate) return;
    const match = preselectedDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match) return;
    const y = Number(match[1]);
    const m = Number(match[2]) - 1;
    const d = Number(match[3]);
    const fixedDate = new Date(y, m, d);
    if (Number.isNaN(fixedDate.getTime())) return;
    const normalized = normalizeDate(fixedDate);
    const label = formatDateLabel(normalized);
    setStartDate(label);
    setEndDate(label);
    setStartDateValue(normalized);
    setEndDateValue(normalized);
  }, [isCalendarMode, preselectedDate]);

  const openProfessionalEditor = () => {
    navigation.navigate('OfferTemplateEditorScreen', {
      template: {
        templateUri: selectedTemplateUri,
        overlayOpacity: editorOverlayOpacity,
        bannerTitleText: bannerTitleText || title.trim() || 'Offer Title',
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
      },
    });
  };

  const pickBannerImageFromGallery = async () => {
    const result = await launchImageLibrary({
      mediaType: 'photo',
      selectionLimit: 1,
      quality: 1,
    });
    const uri = result.assets?.[0]?.uri;
    if (!uri) return;
    setPickedTemplateUri(uri);
    setCustomImageUri(uri);
    setEditedBannerUri('');
    setEditorLayers([]);
    clearFieldError('bannerImage');
  };

  const pickBannerImageFromCamera = async () => {
    const result = await launchCamera({
      mediaType: 'photo',
      cameraType: 'back',
      quality: 1,
      saveToPhotos: true,
    });
    const uri = result.assets?.[0]?.uri;
    if (!uri) return;
    setPickedTemplateUri(uri);
    setCustomImageUri(uri);
    setEditedBannerUri('');
    setEditorLayers([]);
    clearFieldError('bannerImage');
  };

  const openBannerImagePicker = () => {
    Alert.alert('Pick Banner Image', 'Choose image source', [
      { text: 'Camera', onPress: pickBannerImageFromCamera },
      { text: 'Gallery', onPress: pickBannerImageFromGallery },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const loadRewardTypes = async () => {
    if (!authToken) return;
    try {
      setIsLoadingRewardTypes(true);
      const response = await fetchMerchantOfferTypesRequest(authToken);
      const list = (response?.data || []).filter((item) => item.isActive === true);
      setRewardTypes(list);
      if (list.length > 0) {
        const currentStillActive = list.some((item) => (item.value || item._id) === rewardType);
        if (!rewardType || !currentStillActive) {
          setRewardType(list[0].value || list[0]._id);
        }
      }
    } catch (error: any) {
      appAlert('Reward type error', error?.message || 'Unable to load reward types.');
    } finally {
      setIsLoadingRewardTypes(false);
    }
  };

  useEffect(() => {
    loadRewardTypes();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authToken]);

  useEffect(() => {
    setSelectedSubOfferTypeId('');
    setDiscountPercent('');
    setMinimumPurchase('');
    setMaximumDiscountCap('');
    setSelectedProductId('');
    setSelectedServiceId('');
    setFreeProductId('');
    setFreeServiceId('');
    setCustomerOfferLabel('');
  }, [rewardType]);

  const loadTargetData = async () => {
    if (!authToken) return;
    try {
      setIsLoadingTargetData(true);
      const [categoryRes, productRes, serviceRes] = await Promise.all([
        fetchCategoriesRequest(authToken),
        fetchMerchantProductsRequest(authToken),
        fetchMerchantServicesRequest(authToken),
      ]);
      setCategories(categoryRes?.categories || []);
      setProducts(productRes?.products || []);
      setServices(serviceRes?.services || []);
    } catch (error: any) {
      appAlert('Target data error', error?.message || 'Unable to load category/product data.');
    } finally {
      setIsLoadingTargetData(false);
    }
  };

  useEffect(() => {
    loadTargetData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authToken]);

  useEffect(() => {
    if (shopDraft.categoryId) {
      setSelectedCategoryId(shopDraft.categoryId);
    }
  }, [shopDraft.categoryId]);

  useEffect(() => {
    const mode = resolveMerchantItemModeWithCategories(shopDraft, categories);
    setMerchantItemMode(mode);
  }, [shopDraft, categories]);

  useEffect(() => {
    if (merchantItemMode === 'product') {
      setSelectedServiceId('');
      setFreeServiceId('');
      setOfferValidOn('All Products (No restrictions)');
    } else if (merchantItemMode === 'service') {
      setSelectedProductId('');
      setFreeProductId('');
      setOfferValidOn('All Services (No restrictions)');
    }
  }, [merchantItemMode]);

  useEffect(() => {
    const loadSubcategories = async () => {
      if (!authToken || !selectedCategoryId) {
        setSubcategories([]);
        setSelectedSubcategoryId('');
        return;
      }
      try {
        const response = await fetchSubcategoriesRequest(authToken, selectedCategoryId);
        const list = (response?.subcategories || []).filter((sub) => {
          if (!isBannerMode) return true;
          const id = sub._id || '';
          const label = (sub.label || sub.name || sub.value || '').trim().toLowerCase();
          const idAllowed = allowedSubcategoryIds.length ? allowedSubcategoryIds.includes(id) : false;
          const nameAllowed = allowedSubcategoryNames.length ? allowedSubcategoryNames.includes(label) : false;
          if (!allowedSubcategoryIds.length && !allowedSubcategoryNames.length) return true;
          return idAllowed || nameAllowed;
        });
        setSubcategories(list);
        if (isBannerMode) {
          if (!selectedSubcategoryId && list.length) {
            setSelectedSubcategoryId(list[0]._id || '');
          } else if (selectedSubcategoryId && !list.some((sub) => (sub._id || '') === selectedSubcategoryId)) {
            setSelectedSubcategoryId(list[0]?._id || '');
          }
        }
      } catch {
        setSubcategories([]);
      }
    };
    loadSubcategories();
  }, [authToken, selectedCategoryId, isBannerMode, allowedSubcategoryIds, allowedSubcategoryNames, selectedSubcategoryId]);

  const filteredProducts = useMemo(
    () => filterCatalogByCategory(products, selectedCategoryId, selectedSubcategoryId),
    [products, selectedCategoryId, selectedSubcategoryId],
  );

  const filteredServices = useMemo(
    () => filterCatalogByCategory(services, selectedCategoryId, selectedSubcategoryId),
    [services, selectedCategoryId, selectedSubcategoryId],
  );
  const selectableProducts = useMemo(
    () => (filteredProducts.length ? filteredProducts : products),
    [filteredProducts, products],
  );
  const selectableServices = useMemo(
    () => (filteredServices.length ? filteredServices : services),
    [filteredServices, services],
  );

  const selectedOfferTypeId = useMemo(() => {
    return rewardTypes.find((r) => (r.value || r._id) === rewardType)?._id || '';
  }, [rewardTypes, rewardType]);
  const selectedSubOfferType = useMemo(
    () => subOfferTypes.find((item) => item._id === selectedSubOfferTypeId) || null,
    [subOfferTypes, selectedSubOfferTypeId],
  );
  const autoOfferLabel = customerOfferLabel;

  useEffect(() => {
    const loadSubOfferTypes = async () => {
      if (!authToken || !selectedOfferTypeId) {
        setSubOfferTypes([]);
        setSelectedSubOfferTypeId('');
        return;
      }
      try {
        setIsLoadingSubOfferTypes(true);
        const response = await fetchMerchantSubOfferTypesRequest(authToken, selectedOfferTypeId);
        const list = response?.data || [];
        setSubOfferTypes(list);
        setSelectedSubOfferTypeId((prev) => (prev && list.some((item) => item._id === prev) ? prev : list[0]?._id || ''));
      } catch (error: any) {
        setSubOfferTypes([]);
        setSelectedSubOfferTypeId('');
        appAlert('Subtype error', error?.message || 'Unable to load offer subtypes.');
      } finally {
        setIsLoadingSubOfferTypes(false);
      }
    };

    loadSubOfferTypes();
  }, [authToken, selectedOfferTypeId]);

  const loadTemplates = async () => {
    if (!authToken) return;
    try {
      setIsLoadingTemplates(true);
      const response = await fetchDiscoverTemplatesRequest(authToken, {
        category_id: selectedCategoryId || undefined,
        subcategory_id: selectedSubcategoryId || undefined,
        offertype_id: selectedOfferTypeId || undefined,
      });
      const list = response?.data || [];
      setTemplates(list);
      if (list.length > 0) {
        setSelectedTemplateId((prev) => (prev && list.find((t) => t._id === prev) ? prev : list[0]._id));
        setTemplateSource('dynamic');
      } else {
        setSelectedTemplateId('');
      }
    } catch (error: any) {
      appAlert('Template error', error?.message || 'Unable to load templates.');
    } finally {
      setIsLoadingTemplates(false);
    }
  };

  useEffect(() => {
    if (step === 4) {
      loadTemplates();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, authToken, selectedCategoryId, selectedSubcategoryId, selectedOfferTypeId]);

  useEffect(() => {
    setEditedBannerUri('');
    setEditorLayers([]);
    setEditorOverlayOpacity(0.08);
  }, [selectedTemplateId, selectedGalleryTemplateId, templateSource]);

  const handleCreateCustomType = async () => {
    if (!authToken) {
      appAlert('Session expired', 'Please login again.');
      return;
    }
    if (!customLabel.trim()) {
      appAlert('Missing label', 'Please enter reward type label.');
      return;
    }
    const generatedValue = slugifyValue(customLabel);
    if (!generatedValue) {
      appAlert('Invalid label', 'Please enter a valid reward type label.');
      return;
    }

    try {
      setIsSubmittingCustomType(true);
      await createMerchantOfferTypeRequest(authToken, {
        value: generatedValue,
        label: customLabel.trim(),
        description: customDescription.trim(),
      });
      setShowAddCustomModal(false);
      setCustomLabel('');
      setCustomDescription('');
      await loadRewardTypes();
      setRewardType(generatedValue);
    } catch (error: any) {
      appAlert('Create type failed', error?.message || 'Unable to create custom reward type.');
    } finally {
      setIsSubmittingCustomType(false);
    }
  };

  const BannerPreview = () => (
    <View style={styles.bannerWrap}>
      {editedBannerUri || selectedTemplateUri ? (
        <Image source={{ uri: editedBannerUri || selectedTemplateUri }} style={styles.bannerImage} resizeMode="cover" />
      ) : (
        <View style={[styles.bannerImage, styles.bannerFallbackRed]} />
      )}
      {!editedBannerUri ? (
        <>
          <Text
            style={[
              styles.bannerTitle,
              {
                left: `${titleX}%`,
                top: `${titleY}%`,
                fontSize: titleSize,
                fontWeight,
                fontStyle: fontStyle === 'italic' ? 'italic' : 'normal',
              },
            ]}
          >
            {bannerTitleText || title.trim() || 'Offer Title'}
          </Text>
          <Text
            style={[
              styles.bannerSub,
              {
                left: `${subX}%`,
                top: `${subY}%`,
                fontSize: subSize,
                fontWeight: fontWeight === '800' ? '700' : fontWeight === '600' ? '600' : '500',
                fontStyle: fontStyle === 'italic' ? 'italic' : 'normal',
              },
            ]}
          >
            {bannerSubText || 'Custom text'}
          </Text>
          {customImageUri ? (
            <Image
              source={{ uri: customImageUri }}
              style={[
                styles.bannerCustomImage,
                {
                  left: `${imageX}%`,
                  top: `${imageY}%`,
                  width: imageSize,
                  height: imageSize,
                },
              ]}
            />
          ) : null}
        </>
      ) : null}
    </View>
  );

  const Toggle = ({ value, onToggle }: { value: boolean; onToggle: () => void }) => (
    <TouchableOpacity onPress={onToggle} style={[styles.toggle, value && styles.toggleOn]}>
      <View style={[styles.toggleDot, value && styles.toggleDotOn]} />
    </TouchableOpacity>
  );

  return (
    <ScreenSafeArea style={styles.container}> 
      <View style={styles.overlay} />
      <View style={styles.sheet}>
        <View style={styles.topRow}>
          <ScreenBackButton onPress={back} iconName={step === 1 ? 'close' : 'arrow-left'} />
          <View style={styles.headerCenter}>
            <Text style={styles.headerTitle}>Create Scratch Offer</Text>
            <Text style={styles.headerDate}>{headerSubtitle}</Text>
          </View>
          <TouchableOpacity style={styles.helpBtn}>
            <MaterialCommunityIcons name="help-circle-outline" size={16} color="#FF6B00" />
            <Text style={styles.helpBtnText}>Help</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.stepperRow}>
          {[1, 2, 3, 4, 5, 6].map((idx) => {
            const done = idx < step;
            const active = idx === step;
            return (
              <View style={styles.stepItem} key={idx}>
                <View style={[styles.stepDot, done && styles.stepDotDone, active && styles.stepDotActive]}>
                  {done ? (
                    <MaterialCommunityIcons name="check" size={12} color={colors.white} />
                  ) : (
                    <Text style={[styles.stepNo, active && styles.stepNoActive]}>{idx}</Text>
                  )}
                </View>
                {idx < 6 ? <View style={[styles.stepLine, done && styles.stepLineActive]} /> : null}
              </View>
            );
          })}
        </View>

        <Text style={styles.sectionTitle}>{stepTitle}</Text>

        {Object.keys(fieldErrors).length > 0 ? (
          <View style={styles.validationBanner}>
            <MaterialCommunityIcons name="alert-circle-outline" size={18} color="#DC2626" />
            <View style={{ flex: 1 }}>
              <Text style={styles.validationBannerTitle}>Please complete the required fields</Text>
              <Text style={styles.validationBannerText}>
                {getMissingFieldLabels(fieldErrors).join(' · ')}
              </Text>
            </View>
          </View>
        ) : null}

        <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
          {step === 1 ? (
            <View style={styles.gap10}>
              {fieldErrors.rewardType ? (
                <Text style={styles.inlineErrorText}>{fieldErrors.rewardType}</Text>
              ) : null}
              {isLoadingRewardTypes ? (
                <View style={styles.rewardLoadingWrap}>
                  <ActivityIndicator color={colors.orange} />
                  <Text style={styles.rewardLoadingText}>Loading reward types...</Text>
                </View>
              ) : (
                <>
                  {rewardTypes.map((item) => {
                    const selected = rewardType === (item.value || item._id);
                    const iconUri = resolveAssetUrl((item as any).icon);
                    return (
                      <TouchableOpacity
                        key={item._id}
                        style={[
                          styles.rewardCard,
                          selected && styles.rewardCardActive,
                          fieldErrors.rewardType && !selected && styles.fieldErrorCard,
                        ]}
                        onPress={() => {
                          setRewardType(item.value || item._id);
                          clearFieldError('rewardType');
                        }}
                      >
                        {iconUri ? (
                          <Image source={{ uri: iconUri }} style={styles.rewardIconImage} />
                        ) : (
                          <View style={[styles.rewardIcon, selected && styles.rewardIconActive]}>
                            <MaterialCommunityIcons
                              name={resolveRewardIcon(item.value) as any}
                              size={18}
                              color={selected ? colors.white : '#64748B'}
                            />
                          </View>
                        )}
                        <View style={{ flex: 1 }}>
                          <Text style={styles.rewardTitle}>{item.label}</Text>
                          <Text style={styles.rewardDesc}>{item.description || 'Custom reward type'}</Text>
                        </View>
                        {selected ? <MaterialCommunityIcons name="check-circle" size={18} color="#22C55E" /> : null}
                      </TouchableOpacity>
                    );
                  })}

                  <TouchableOpacity style={[styles.rewardCard, styles.customAddCard]} onPress={() => setShowAddCustomModal(true)}>
                    <View style={[styles.rewardIcon, styles.customAddIcon]}>
                      <MaterialCommunityIcons name="plus" size={18} color={colors.white} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.rewardTitle}>Add custom item</Text>
                      <Text style={styles.rewardDesc}>Create your custom reward type</Text>
                    </View>
                  </TouchableOpacity>

                </>
              )}
            </View>
          ) : null}

          {step === 2 ? (
            <OfferRewardSetupStep
              selectedRewardType={selectedRewardType}
              subOfferTypes={subOfferTypes}
              isLoadingSubOfferTypes={isLoadingSubOfferTypes}
              state={rewardSetupState}
              onChange={(patch) => {
                patchRewardSetup(patch);
                Object.keys(patch).forEach((key) => {
                  if (key === 'discountPercent') clearFieldError('discountPercent');
                  if (key === 'minimumPurchase') clearFieldError('minimumPurchase');
                  if (key === 'customRewardName') clearFieldError('customRewardName');
                  if (key === 'selectedSubOfferTypeId') clearFieldError('subOfferType');
                  if (key === 'selectedProductId' || key === 'selectedServiceId') {
                    clearFieldError('paidItem');
                    clearFieldError('rewardItem');
                    clearFieldError('flatDiscountProduct');
                  }
                  if (key === 'freeProductId' || key === 'freeServiceId') clearFieldError('freeItem');
                });
              }}
              selectableProducts={selectableProducts}
              selectableServices={selectableServices}
              isLoadingTargetData={isLoadingTargetData}
              resolveAssetUrl={resolveAssetUrl}
              onOfferLabelChange={setCustomerOfferLabel}
              merchantItemMode={merchantItemMode}
              fieldErrors={fieldErrors}
            />
          ) : null}

          {step === 3 ? (
            <View style={styles.gap12}>
              {selectedSubOfferType ? (
                <View style={styles.selectedSubtypeBanner}>
                  {!!resolveAssetUrl(selectedSubOfferType.icon) && (
                    <Image source={{ uri: resolveAssetUrl(selectedSubOfferType.icon) }} style={styles.selectedSubtypeImage} />
                  )}
                  <View style={{ flex: 1 }}>
                    <Text style={styles.selectedSubtypeTitle}>{selectedSubOfferType.label}</Text>
                    <Text style={styles.selectedSubtypeDesc}>{selectedSubOfferType.description || 'Selected sub offer type'}</Text>
                  </View>
                </View>
              ) : null}
              <Field
                label="Offer Title*"
                value={title}
                onChangeText={(v) => {
                  setTitle(v);
                  clearFieldError('title');
                }}
                placeholder="e.g., Flat ₹50 Off Today!"
                error={fieldErrors.title}
              />
              <Field
                label="Description*"
                value={description}
                onChangeText={(v) => {
                  setDescription(v);
                  clearFieldError('description');
                }}
                placeholder="Describe your offer in detail"
                multiline
                error={fieldErrors.description}
              />
              <TouchableOpacity style={styles.aiSuggestBtn} onPress={handleSuggestDescription} disabled={isGeneratingDescription}>
                {isGeneratingDescription ? (
                  <ActivityIndicator color={colors.white} size="small" />
                ) : (
                  <>
                    <MaterialCommunityIcons name="lightning-bolt-outline" size={16} color={colors.white} />
                    <Text style={styles.aiSuggestBtnText}>Suggest Description</Text>
                  </>
                )}
              </TouchableOpacity>
              <Text style={styles.fieldLabel}>
                {isBannerMode ? 'Banner Active Date (24h)*' : 'Valid Date Range*'}
              </Text>
              {isCalendarMode ? (
                <Text style={styles.modeHintText}>
                  Date is auto-selected from calendar and cannot be changed.
                </Text>
              ) : null}
              {isBannerMode ? (
                <Text style={styles.modeHintText}>
                  Banner allows only one day. End date is same as start date.
                </Text>
              ) : null}
              <View style={styles.row2}>
                <TouchableOpacity
                  style={[
                    styles.datePickBtn,
                    isCalendarMode && styles.datePickBtnDisabled,
                    fieldErrors.startDate && styles.fieldErrorInput,
                  ]}
                  onPress={() => openDatePicker('start')}
                  disabled={isCalendarMode}
                >
                  <MaterialCommunityIcons name="calendar-month-outline" size={16} color="#64748B" />
                  <Text style={[styles.datePickText, !startDate && styles.datePickPlaceholder]}>
                    {startDate || 'Start Date'}
                  </Text>
                </TouchableOpacity>
                <Text style={styles.toText}>to</Text>
                <TouchableOpacity
                  style={[
                    styles.datePickBtn,
                    (isCalendarMode || isBannerMode) && styles.datePickBtnDisabled,
                    fieldErrors.endDate && styles.fieldErrorInput,
                  ]}
                  onPress={() => openDatePicker('end')}
                  disabled={isCalendarMode || isBannerMode}
                >
                  <MaterialCommunityIcons name="calendar-month-outline" size={16} color="#64748B" />
                  <Text style={[styles.datePickText, !endDate && styles.datePickPlaceholder]}>
                    {endDate || 'End Date'}
                  </Text>
                </TouchableOpacity>
              </View>
              {fieldErrors.startDate ? <Text style={styles.inlineErrorText}>{fieldErrors.startDate}</Text> : null}
              {fieldErrors.endDate ? <Text style={styles.inlineErrorText}>{fieldErrors.endDate}</Text> : null}
              <Field
                label="Number of Winners (Limited Quantity)*"
                value={winnerLimit}
                onChangeText={(v) => {
                  setWinnerLimit(v);
                  clearFieldError('winnerLimit');
                }}
                placeholder="25"
                keyboardType="numeric"
                error={fieldErrors.winnerLimit}
              />
            </View>
          ) : null}

          {step === 4 ? (
            <View style={styles.gap12}>
              {fieldErrors.bannerImage ? (
                <View style={styles.validationInlineCard}>
                  <MaterialCommunityIcons name="image-off-outline" size={18} color="#DC2626" />
                  <Text style={styles.validationInlineText}>{fieldErrors.bannerImage}</Text>
                </View>
              ) : null}
              <View style={styles.optionalRow}>
                <Text style={styles.fieldLabel}>Dynamic Templates</Text>
                <TouchableOpacity style={styles.skipBtn} onPress={loadTemplates}>
                  <Text style={styles.skipBtnText}>Refresh</Text>
                </TouchableOpacity>
              </View>
              {isLoadingTemplates ? (
                <View style={styles.rewardLoadingWrap}>
                  <ActivityIndicator color={colors.orange} />
                  <Text style={styles.rewardLoadingText}>Loading templates...</Text>
                </View>
              ) : templates.length ? (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.imageRow}>
                  {templates.map((tpl) => (
                    <TouchableOpacity
                      key={tpl._id}
                      onPress={() => {
                        setSelectedTemplateId(tpl._id);
                        setTemplateSource('dynamic');
                        setPickedTemplateUri('');
                        clearFieldError('bannerImage');
                      }}
                      style={[
                        styles.scratchOption,
                        templateSource === 'dynamic' && selectedTemplateId === tpl._id && styles.scratchOptionActive,
                      ]}
                    >
                      <Image source={{ uri: resolveTemplateUrl(tpl.url) }} style={styles.scratchImage} />
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              ) : (
                <Text style={styles.emptyHint}>No dynamic templates found for selected filters.</Text>
              )}

              <Text style={styles.fieldLabel}>Pick Banner Image</Text>
              <View style={styles.imageSourceRow}>
                <TouchableOpacity style={styles.imageSourceBtn} onPress={pickBannerImageFromCamera}>
                  <MaterialCommunityIcons name="camera-outline" size={18} color={colors.white} />
                  <Text style={styles.imageSourceBtnText}>Camera</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.imageSourceBtn} onPress={pickBannerImageFromGallery}>
                  <MaterialCommunityIcons name="image-outline" size={18} color={colors.white} />
                  <Text style={styles.imageSourceBtnText}>Gallery</Text>
                </TouchableOpacity>
              </View>



              <TouchableOpacity style={styles.uploadBtn} onPress={openProfessionalEditor}>
                <MaterialCommunityIcons name="pencil-ruler" size={16} color={colors.white} />
                <Text style={styles.uploadBtnText}>Edit in Professional Editor</Text>
              </TouchableOpacity>

              <Text style={[styles.fieldLabel, { marginTop: 8 }]}>Live Template Preview</Text>
              <BannerPreview />
            </View>
          ) : null}

          {step === 5 ? (
            <View style={styles.gap12}>
              <Text style={styles.fieldLabel}>Terms & Conditions</Text>
              <TextInput
                style={[styles.input, styles.termsInput]}
                multiline
                value={termsText}
                onChangeText={setTermsText}
                placeholder="Offer terms"
                placeholderTextColor="#9CA3AF"
              />

              <RuleRow title="Only for Walk-in Customers" toggle={<Toggle value={onlyWalkIn} onToggle={() => setOnlyWalkIn((p) => !p)} />} />
              <RuleRow title="Scratch Card Rules: 1 per user" toggle={<Toggle value={ruleOnePerUser} onToggle={() => setRuleOnePerUser((p) => !p)} />} />
              <Text style={styles.fieldLabel}>Visible on app for (hours)</Text>
              <View style={styles.autoInfoCard}>
                <Text style={styles.autoInfoValue}>{autoVisibleHours} hrs</Text>
                <Text style={styles.autoInfoSub}>
                  {isBannerMode || isCalendarMode
                    ? 'Auto-set by selected date (single day)'
                    : 'Auto-set from selected start and end dates'}
                </Text>
              </View>
              <RuleRow title="QR redemption required" toggle={<Toggle value={qrRequired} onToggle={() => setQrRequired((p) => !p)} />} />
              <RuleRow title="Show to users nearby only" toggle={<Toggle value={nearbyOnly} onToggle={() => setNearbyOnly((p) => !p)} />} />
            </View>
          ) : null}

          {step === 6 ? (
            <OfferReviewStep
              title={title}
              description={description}
              startDate={startDate}
              endDate={endDate}
              winnerLimit={winnerLimit}
              selectedRewardType={selectedRewardType}
              selectedSubOfferType={selectedSubOfferType}
              discountPercent={discountPercent}
              minimumPurchase={minimumPurchase}
              maximumDiscountCap={maximumDiscountCap}
              autoOfferLabel={autoOfferLabel}
              autoVisibleHours={autoVisibleHours}
              termsText={termsText}
              onlyWalkIn={onlyWalkIn}
              ruleOnePerUser={ruleOnePerUser}
              qrRequired={qrRequired}
              nearbyOnly={nearbyOnly}
              freeItemQty={freeItemQty}
              maxFreeQtyPerOrder={maxFreeQtyPerOrder}
              offerValidOn={offerValidOn}
              bogoMinQty={bogoMinQty}
              bogoFreeQty={bogoFreeQty}
              paidProduct={products.find((p) => p._id === selectedProductId) || null}
              paidService={services.find((s) => s._id === selectedServiceId) || null}
              freeProduct={
                products.find((p) => p._id === (bogoMode === 'same' ? selectedProductId : freeProductId)) || null
              }
              freeService={
                services.find((s) => s._id === (bogoMode === 'same' ? selectedServiceId : freeServiceId)) || null
              }
              merchantItemMode={merchantItemMode}
              bannerPreview={<BannerPreview />}
              resolveAssetUrl={resolveAssetUrl}
            />
          ) : null}
        </ScrollView>

        <View style={styles.footer}>
          <TouchableOpacity style={styles.backBtn} onPress={back}>
            <Text style={styles.backBtnText}>{step === 1 ? 'Close' : 'Back'}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.nextBtn, step === 6 && styles.publishBtn]}
            onPress={step === 6 ? handlePublishOffer : next}
            disabled={isPublishing}
          >
            {step === 6 && isPublishing ? (
              <ActivityIndicator color={colors.white} />
            ) : (
              <Text style={styles.nextBtnText}>{step === 6 ? 'Publish Offer' : 'Next'}</Text>
            )}
          </TouchableOpacity>
        </View>
      </View>

      <Modal
        visible={showAddCustomModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowAddCustomModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Add Custom Reward Type</Text>
            <Text style={styles.modalSubTitle}>Label is required. Value will be auto-generated.</Text>

            <Text style={styles.fieldLabel}>Label*</Text>
            <TextInput
              style={styles.input}
              value={customLabel}
              onChangeText={setCustomLabel}
              placeholder="e.g. Flat Discount"
              placeholderTextColor="#9CA3AF"
            />

            <Text style={[styles.fieldLabel, { marginTop: 10 }]}>Description</Text>
            <TextInput
              style={[styles.input, styles.multilineInput]}
              value={customDescription}
              onChangeText={setCustomDescription}
              placeholder="e.g. hoyi hoyi"
              placeholderTextColor="#9CA3AF"
              multiline
            />

            <View style={styles.modalActionRow}>
              <TouchableOpacity style={styles.modalCancelBtn} onPress={() => setShowAddCustomModal(false)}>
                <Text style={styles.modalCancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalSaveBtn} onPress={handleCreateCustomType} disabled={isSubmittingCustomType}>
                {isSubmittingCustomType ? (
                  <ActivityIndicator color={colors.white} />
                ) : (
                  <Text style={styles.modalSaveBtnText}>Create</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={showDateModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowDateModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.calendarHeader}>
              <TouchableOpacity onPress={() => setCalendarMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1))}>
                <MaterialCommunityIcons name="chevron-left" size={20} color="#334155" />
              </TouchableOpacity>
              <Text style={styles.calendarTitle}>
                {calendarMonth.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}
              </Text>
              <TouchableOpacity onPress={() => setCalendarMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1))}>
                <MaterialCommunityIcons name="chevron-right" size={20} color="#334155" />
              </TouchableOpacity>
            </View>

            <View style={styles.weekRow}>
              {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d) => (
                <Text key={d} style={styles.weekDay}>{d}</Text>
              ))}
            </View>

            <View style={styles.calendarGrid}>
              {getMonthGrid(calendarMonth).map((d, idx) => {
                const today = normalizeDate(new Date());
                const isPast = d ? normalizeDate(d) < today : false;
                const isBeforeStart = d && dateTarget === 'end' && startDateValue
                  ? normalizeDate(d) < startDateValue
                  : false;
                const isDisabled = !d || isPast || isBeforeStart;
                return (
                <TouchableOpacity
                  key={`${idx}-${d ? d.toISOString() : 'blank'}`}
                  disabled={isDisabled}
                  style={styles.calendarCell}
                  onPress={() => d && selectDate(d)}
                >
                  <Text
                    style={[
                      styles.calendarCellText,
                      (!d || isDisabled) && styles.calendarCellTextDisabled,
                    ]}
                  >
                    {d ? d.getDate() : ''}
                  </Text>
                </TouchableOpacity>
              )})}
            </View>

            <View style={styles.modalActionRow}>
              <TouchableOpacity style={styles.modalCancelBtn} onPress={() => setShowDateModal(false)}>
                <Text style={styles.modalCancelBtnText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </ScreenSafeArea>
  );
};

const Field = ({
  label,
  value,
  onChangeText,
  placeholder,
  multiline = false,
  keyboardType = 'default',
  error,
}: {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  placeholder: string;
  multiline?: boolean;
  keyboardType?: 'default' | 'numeric';
  error?: string;
}) => (
  <View>
    <Text style={styles.fieldLabel}>{label}</Text>
    <TextInput
      style={[
        styles.input,
        multiline && styles.multilineInput,
        error && styles.fieldErrorInput,
      ]}
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor="#9CA3AF"
      multiline={multiline}
      keyboardType={keyboardType}
    />
    {error ? <Text style={styles.inlineErrorText}>{error}</Text> : null}
  </View>
);

const RuleRow = ({ title, toggle }: { title: string; toggle: React.ReactNode }) => (
  <View style={styles.ruleRow}>
    <Text style={styles.ruleTitle}>{title}</Text>
    {toggle}
  </View>
);

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F4F6FA' },
  overlay: { ...StyleSheet.absoluteFillObject, backgroundColor: '#F4F6FA' },
  sheet: {
    marginTop: 0,
    backgroundColor: '#FFFFFF',
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 10,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: '#EEF2F7',
    paddingBottom: 14,
    paddingTop: 4,
  },
  headerCenter: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
  headerDate: { marginTop: 2, fontSize: 11, fontWeight: '600', color: '#64748B' },
  helpBtn: {
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#FFE0CC',
    backgroundColor: '#FFF4EC',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
    flexDirection: 'row',
    gap: 4,
  },
  helpBtnText: { color: '#FF6B00', fontSize: 12, fontWeight: '700' },
  stepperRow: { marginTop: 14, flexDirection: 'row', alignItems: 'center' },
  stepItem: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  stepDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepDotDone: { backgroundColor: '#16A34A' },
  stepDotActive: { backgroundColor: '#FF6B00' },
  stepNo: { fontSize: 11, color: '#64748B', fontWeight: '700' },
  stepNoActive: { color: colors.white },
  stepLine: { flex: 1, height: 2, backgroundColor: '#E2E8F0', marginHorizontal: 2 },
  stepLineActive: { backgroundColor: '#16A34A' },
  sectionTitle: { marginTop: 16, fontSize: 20, fontWeight: '800', color: '#0F172A' },
  validationBanner: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 12,
    padding: 12,
  },
  validationBannerTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#991B1B',
    marginBottom: 2,
  },
  validationBannerText: {
    fontSize: 12,
    color: '#B91C1C',
    lineHeight: 18,
    fontWeight: '500',
  },
  validationInlineCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 10,
    padding: 10,
  },
  validationInlineText: {
    flex: 1,
    fontSize: 12,
    color: '#B91C1C',
    fontWeight: '600',
  },
  inlineErrorText: {
    fontSize: 12,
    color: '#DC2626',
    fontWeight: '600',
    marginTop: -4,
  },
  fieldErrorInput: {
    borderColor: '#FCA5A5',
    backgroundColor: '#FEF2F2',
  },
  fieldErrorCard: {
    borderColor: '#FCA5A5',
    backgroundColor: '#FEF2F2',
  },
  content: { marginTop: 12 },
  gap10: { gap: 10 },
  gap12: { gap: 12, paddingBottom: 8 },
  rewardCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: '#E7ECF5',
    borderRadius: 16,
    padding: 14,
    backgroundColor: '#fff',
  },
  rewardCardActive: { borderColor: '#FF6B00', backgroundColor: '#FFF4EC' },
  rewardIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rewardIconImage: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
  },
  rewardIconActive: { backgroundColor: colors.orange },
  rewardTitle: { fontSize: 14, fontWeight: '700', color: '#111827' },
  rewardDesc: { fontSize: 12, color: '#64748B' },
  customAddCard: {
    borderStyle: 'dashed',
    borderColor: '#93C5FD',
    backgroundColor: '#EFF6FF',
  },
  customAddIcon: {
    backgroundColor: colors.orange,
  },
  rewardLoadingWrap: {
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  rewardLoadingText: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '600',
  },
  optionalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  optionalHint: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '600',
  },
  skipBtn: {
    height: 30,
    borderRadius: 15,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
  },
  skipBtnText: {
    fontSize: 12,
    color: '#334155',
    fontWeight: '700',
  },
  chipRow: {
    gap: 8,
    paddingRight: 8,
    paddingBottom: 4,
  },
  categoryRow: {
    gap: 10,
    paddingRight: 8,
    paddingBottom: 6,
  },
  categoryCard: {
    width: 92,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#fff',
    padding: 8,
    alignItems: 'center',
    gap: 6,
  },
  categoryCardActive: {
    borderColor: '#93C5FD',
    backgroundColor: '#EFF6FF',
  },
  categoryImage: {
    width: 42,
    height: 42,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
  },
  categoryImageFallback: {
    width: 42,
    height: 42,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  categoryText: {
    fontSize: 11,
    color: '#334155',
    fontWeight: '700',
    textAlign: 'center',
  },
  categoryTextActive: {
    color: '#1D4ED8',
  },
  chip: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  chipActive: {
    backgroundColor: '#EFF6FF',
    borderColor: '#93C5FD',
  },
  chipText: {
    fontSize: 12,
    color: '#475569',
    fontWeight: '700',
  },
  chipTextActive: {
    color: '#1D4ED8',
  },
  subtypeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 10,
    backgroundColor: '#FFFFFF',
  },
  subtypeCardActive: {
    borderColor: '#93C5FD',
    backgroundColor: '#EFF6FF',
  },
  subtypeIconImage: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
  },
  subtypeIconFallback: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectedSubtypePill: {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E9D5FF',
    backgroundColor: '#F5F3FF',
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  selectedSubtypePillText: {
    color: '#6D28D9',
    fontSize: 12,
    fontWeight: '700',
  },
  selectedSubtypeBanner: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    padding: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  selectedSubtypeImage: {
    width: 52,
    height: 52,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
  },
  selectedSubtypeTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#111827',
  },
  selectedSubtypeDesc: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  choiceRow: {
    flexDirection: 'row',
    gap: 8,
  },
  choiceChip: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F8FAFC',
  },
  choiceChipActive: {
    borderColor: '#93C5FD',
    backgroundColor: '#EFF6FF',
  },
  choiceChipText: {
    fontSize: 12,
    color: '#475569',
    fontWeight: '700',
  },
  choiceChipTextActive: {
    color: '#1D4ED8',
  },
  profileLockCard: {
    minHeight: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 12,
    justifyContent: 'center',
  },
  profileLockText: {
    color: '#334155',
    fontSize: 13,
    fontWeight: '700',
  },
  productPickCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    padding: 10,
    backgroundColor: '#fff',
  },
  productPickCardActive: {
    borderColor: '#86EFAC',
    backgroundColor: '#F0FDF4',
  },
  productThumbWrap: {
    width: 64,
    height: 64,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: '#F1F5F9',
    position: 'relative',
  },
  productThumb: {
    width: '100%',
    height: '100%',
  },
  productThumbFallback: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  productSelectDot: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  productPickTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#111827',
  },
  productPickDesc: {
    marginTop: 2,
    fontSize: 11,
    color: '#64748B',
    lineHeight: 15,
  },
  productPriceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
  },
  productPickSub: {
    fontSize: 12,
    color: '#1D4ED8',
    fontWeight: '800',
  },
  productOriginalPrice: {
    fontSize: 11,
    color: '#94A3B8',
    textDecorationLine: 'line-through',
    fontWeight: '700',
  },
  emptyHint: {
    fontSize: 12,
    color: '#64748B',
  },
  fieldLabel: { fontSize: 12, fontWeight: '700', color: '#334155', marginBottom: 6 },
  input: {
    height: 52,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    paddingHorizontal: 14,
    color: '#111827',
    backgroundColor: '#FAFAFA',
  },
  multilineInput: { minHeight: 78, height: undefined, paddingTop: 10 },
  row2: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  toText: { fontSize: 13, color: '#64748B', fontWeight: '600' },
  datePickBtn: {
    flex: 1,
    height: 52,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    backgroundColor: '#FAFAFA',
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  datePickText: {
    color: '#111827',
    fontSize: 13,
    fontWeight: '600',
  },
  datePickPlaceholder: {
    color: '#9CA3AF',
    fontWeight: '500',
  },
  datePickBtnDisabled: {
    opacity: 0.65,
  },
  modeHintText: {
    fontSize: 11,
    color: '#64748B',
    marginBottom: 6,
    marginTop: -2,
  },
  autoInfoCard: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: '#F8FAFC',
    marginBottom: 2,
  },
  autoInfoValue: {
    color: '#0F172A',
    fontSize: 14,
    fontWeight: '800',
  },
  autoInfoSub: {
    color: '#64748B',
    fontSize: 11,
    marginTop: 2,
  },
  previewCard: {
    gap: 4,
    backgroundColor: '#F8FAFF',
    borderColor: '#DBEAFE',
  },
  previewTitle: {
    fontSize: 11,
    color: '#475569',
    fontWeight: '700',
    marginTop: 4,
  },
  previewValue: {
    fontSize: 14,
    color: '#0F172A',
    fontWeight: '800',
  },
  imageRow: { gap: 8, paddingRight: 8 },
  filterBtn: {
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.orange,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 6,
  },
  filterBtnText: {
    color: colors.white,
    fontWeight: '700',
    fontSize: 12,
  },
  scratchOption: {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
  },
  scratchOptionActive: { borderColor: colors.orange, borderWidth: 2 },
  scratchImage: { width: 102, height: 70, backgroundColor: '#E5E7EB' },
  imageSourceRow: { flexDirection: 'row', gap: 10 },
  imageSourceBtn: {
    flex: 1,
    height: 56,
    borderRadius: 16,
    backgroundColor: '#4F46E5',
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  imageSourceBtnText: { color: colors.white, fontSize: 13, fontWeight: '700' },
  pickBannerBtn: {
    height: 42,
    borderRadius: 12,
    backgroundColor: '#0F766E',
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  pickBannerBtnText: { color: colors.white, fontSize: 13, fontWeight: '700' },
  uploadBtn: {
    height: 54,
    borderRadius: 14,
    backgroundColor: '#F3F0FF',
    borderWidth: 1,
    borderColor: '#E9D5FF',
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 6,
  },
  uploadBtnText: { color: '#6D28D9', fontWeight: '800', fontSize: 14 },
  bannerWrap: {
    width: '100%',
    height: 170,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#E5E7EB',
    position: 'relative',
  },
  bannerImage: {
    width: '100%',
    height: '100%',
    position: 'absolute',
  },
  bannerFallbackRed: {
    backgroundColor: '#B91C1C',
  },
  bannerTitle: {
    position: 'absolute',
    color: '#FDE68A',
    textShadowColor: 'rgba(0,0,0,0.45)',
    textShadowOffset: { width: 1, height: 1 },
    textShadowRadius: 3,
  },
  bannerSub: {
    position: 'absolute',
    color: '#FFFFFF',
    textShadowColor: 'rgba(0,0,0,0.35)',
    textShadowOffset: { width: 1, height: 1 },
    textShadowRadius: 2,
  },
  bannerCustomImage: {
    position: 'absolute',
    width: 54,
    height: 54,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#fff',
    backgroundColor: '#fff',
  },
  adjustRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: '#fff',
  },
  adjustLabel: { fontSize: 12, fontWeight: '600', color: '#334155' },
  adjustControl: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  adjustBtn: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#EEF2F7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  adjustBtnText: { color: '#334155', fontWeight: '800' },
  adjustValue: { width: 28, textAlign: 'center', color: '#111827', fontWeight: '700' },
  fontRow: { flexDirection: 'row', gap: 8 },
  fontBtn: {
    flex: 1,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fontBtnActive: { borderColor: colors.orange, backgroundColor: '#EFF6FF' },
  fontBtnText: { color: '#475569', fontWeight: '600', textTransform: 'capitalize' },
  fontBtnTextActive: { color: '#1D4ED8' },
  termsInput: { minHeight: 80, height: undefined, textAlignVertical: 'top', paddingTop: 10 },
  ruleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: '#fff',
  },
  ruleTitle: { fontSize: 13, color: '#334155', fontWeight: '600', flex: 1, paddingRight: 12 },
  toggle: {
    width: 44,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#D1D5DB',
    padding: 2,
    justifyContent: 'center',
  },
  toggleOn: { backgroundColor: '#22C55E' },
  toggleDot: { width: 20, height: 20, borderRadius: 10, backgroundColor: '#fff' },
  toggleDotOn: { transform: [{ translateX: 20 }] },
  reviewCard: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#fff',
  },
  reviewTitle: { fontSize: 16, fontWeight: '800', color: '#111827', padding: 12, paddingBottom: 2 },
  reviewSub: { fontSize: 12, color: '#64748B', paddingHorizontal: 12, paddingBottom: 10 },
  reviewMeta: { padding: 12, gap: 6 },
  metaRow: { flexDirection: 'row', justifyContent: 'space-between' },
  metaLabel: { fontSize: 13, color: '#475569' },
  metaValue: { fontSize: 13, color: '#111827', fontWeight: '600' },
  reviewTerms: {
    marginHorizontal: 12,
    marginBottom: 12,
    borderRadius: 10,
    padding: 10,
    backgroundColor: '#F8FAFC',
  },
  reviewTermsTitle: { fontSize: 12, fontWeight: '700', color: '#334155', marginBottom: 4 },
  reviewTermsText: { fontSize: 12, color: '#64748B', lineHeight: 18 },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderTopColor: '#EEF2F7',
    backgroundColor: '#FFFFFF',
  },
  backBtn: {
    flex: 1,
    height: 50,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F8FAFC',
  },
  backBtnText: { color: '#334155', fontWeight: '700', fontSize: 15 },
  nextBtn: {
    flex: 1,
    height: 50,
    borderRadius: 14,
    backgroundColor: '#FF6B00',
    alignItems: 'center',
    justifyContent: 'center',
  },
  nextBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 15 },
  publishBtn: { backgroundColor: '#16A34A' },
  aiSuggestBtn: {
    marginTop: -2,
    marginBottom: 4,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: '#1E293B',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  aiSuggestBtnText: {
    color: colors.white,
    fontSize: 13,
    fontWeight: '700',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  modalCard: {
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: 14,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#111827',
  },
  modalSubTitle: {
    marginTop: 4,
    marginBottom: 10,
    color: '#64748B',
    fontSize: 12,
  },
  modalActionRow: {
    marginTop: 12,
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
  },
  calendarHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  calendarTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#111827',
  },
  weekRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  weekDay: {
    width: '14.2%',
    textAlign: 'center',
    fontSize: 12,
    color: '#64748B',
    fontWeight: '700',
  },
  calendarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginBottom: 10,
  },
  calendarCell: {
    width: '14.2%',
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
  },
  calendarCellText: {
    fontSize: 13,
    color: '#111827',
    fontWeight: '600',
  },
  calendarCellTextDisabled: {
    color: 'transparent',
  },
  modalCancelBtn: {
    height: 38,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCancelBtnText: {
    color: '#475569',
    fontWeight: '700',
    fontSize: 13,
  },
  modalSaveBtn: {
    height: 38,
    paddingHorizontal: 16,
    borderRadius: 10,
    backgroundColor: colors.orange,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalSaveBtnText: {
    color: colors.white,
    fontWeight: '800',
    fontSize: 13,
  },
});

export default AddOfferScreen;
