import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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
import ScreenSafeArea from '../../../../components/ScreenSafeArea';
import { TermsBulletField } from '../../../../components/TermsBulletField';
import ScreenFooter from '../../../../components/ScreenFooter';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { colors } from '../../../../helpers/styles';
import { ScreenBackButton } from '../../../../components/ScreenHeader';
import { useAppContext } from '../../../../context/AppContext';
import { appAlert } from '../../../../services/dialogService';
import { CroppedImageFile } from '../../../../helpers/cropImageToAspectRatio';
import { pickOfferSquareImageOrNull, squareOfferImageFromUri } from '../../../../helpers/pickOfferSquareImage';
import { openOfferCamera } from '../../../../helpers/offerCameraSession';
import { resolveStoreCoordinates } from '../../../../helpers/deviceLocation';
import OfferRewardSetupStep, { getRewardCategory } from './offerFlow/OfferRewardSetupStep';
import type { RewardSetupState } from './offerFlow/OfferRewardSetupStep';
import OfferReviewStep from './offerFlow/OfferReviewStep';
import {
  buildValidationMessage,
  getMaximumDiscountCapError,
  getMissingFieldLabels,
  OfferFieldErrors,
  validateOfferStep,
} from './offerFlow/offerFlowValidation';
import {
  getItemThumbnailUri,
  MerchantItemMode,
  resolveMerchantItemModeWithCategories,
  toCatalogWording,
} from './offerFlow/merchantItemMode';
import { toLocalYmd, validateCalendarOfferDate } from '../../../../helpers/offerCalendarRules';
import { generateAutoOfferTitle, isComboOfferType, isFirstOfferType } from './offerFlow/rewardTypeUtils';
import {
  getDefaultScratchOfferEndDate,
  getMaxScratchOfferEndDate,
  isFutureOfferStart,
  MAX_SCRATCH_OFFER_VALIDITY_DAYS,
  normalizeOfferDate,
} from './offerFlow/offerDateRules';
import OfferFeedbackModal from '../../../../components/OfferFeedbackModal';
import OfferPublishResultModal from '../../../../components/OfferPublishResultModal';
import { openFreshScratchOffer, resetToDashboard } from '../../../../navigation/dashboardNavigation';
import DisplayableImage from '../../../../components/DisplayableImage';
import { toAbsoluteMediaUrl } from '../../../../helpers/mediaUrl';
import {
  Category,
  createMerchantOfferRequest,
  saveOfferDraftRequest,
  deleteOfferDraftRequest,
  resolveOfferDraftId,
  extractPublishedOfferId,
  fetchAiAutofillDescriptionRequest,
  createMerchantOfferTypeRequest,
  deleteMerchantOfferTypeRequest,
  fetchDiscoverTemplatesRequest,
  filterDiscoverTemplatesByAspectRatio,
  MERCHANT_TEMPLATE_ASPECT_OFFER,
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

const isMerchantCreatedOfferType = (item: MerchantOfferType) =>
  String(item.created_by_type || '').toLowerCase() === 'merchant';

const resolveRewardVisual = (item: MerchantOfferType) => {
  if (isFirstOfferType(item)) {
    return { icon: 'percent', bg: '#FFE8D6', color: '#F97316' };
  }
  switch (getRewardCategory(item)) {
    case 'bogo':
      return { icon: 'gift-outline', bg: '#FDE7F3', color: '#DB2777' };
    case 'flat_discount':
      return { icon: 'tag-outline', bg: '#FEE2E2', color: '#EF4444' };
    case 'percentage':
      return { icon: 'percent', bg: '#DCFCE7', color: '#16A34A' };
    case 'flat_amount':
      return { icon: 'hand-coin-outline', bg: '#FFEDD5', color: '#F59E0B' };
    case 'custom':
      return { icon: 'medal-outline', bg: '#FEF3C7', color: '#D97706' };
    case 'free_item':
      return { icon: 'gift', bg: '#FEE2E2', color: '#EF4444' };
    default:
      return { icon: 'star-outline', bg: '#EEF2FF', color: '#4F46E5' };
  }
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

const resolveTemplateUrl = (url?: string) => toAbsoluteMediaUrl(url);

const resolveAssetUrl = (url?: string) => toAbsoluteMediaUrl(url);

const templateGallery = [
  { id: 'g1', uri: 'https://dummyimage.com/800x450/6b0000/f1d27a&text=60%25+OFF' },
  { id: 'g2', uri: 'https://dummyimage.com/800x450/3b0764/ffffff&text=MEGA+SALE' },
  { id: 'g3', uri: 'https://dummyimage.com/800x450/b45309/ffffff&text=80%25+OFF' },
  { id: 'g4', uri: 'https://dummyimage.com/800x450/14532d/ffffff&text=FESTIVE+DEAL' },
];

const OFFER_FLOW_TOTAL_STEPS = 4;
const REVIEW_STEP = 4;
const OFFER_IMAGE_ASPECT_RATIO = 1;
const PHONE_PREVIEW_WIDTH = Math.min(280, Dimensions.get('window').width - 72);
const DEFAULT_WINNER_LIMIT = 25;
const MIN_WINNER_LIMIT = 1;
const MAX_WINNER_LIMIT = 9999;

const normalizeWinnerLimit = (value: number) =>
  Math.min(MAX_WINNER_LIMIT, Math.max(MIN_WINNER_LIMIT, Math.round(value)));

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
  const routeDraftId = resolveOfferDraftId(route?.params?.draft);
  const isBannerMode = entryType === 'banner';
  const isCalendarMode = entryType === 'calendar';
  const isScratchOfferMode = entryType === 'offer';
  const [step, setStep] = useState(1);
  const contentScrollRef = useRef<ScrollView>(null);
  const [rewardType, setRewardType] = useState('');
  const [rewardTypes, setRewardTypes] = useState<MerchantOfferType[]>([]);
  const [isLoadingRewardTypes, setIsLoadingRewardTypes] = useState(false);
  const [showAddCustomModal, setShowAddCustomModal] = useState(false);
  const [customLabel, setCustomLabel] = useState('');
  const [customDescription, setCustomDescription] = useState('');
  const [isSubmittingCustomType, setIsSubmittingCustomType] = useState(false);
  const [deletingRewardTypeId, setDeletingRewardTypeId] = useState('');
  const [subOfferTypes, setSubOfferTypes] = useState<MerchantSubOfferType[]>([]);
  const [selectedSubOfferTypeId, setSelectedSubOfferTypeId] = useState('');
  const [isLoadingSubOfferTypes, setIsLoadingSubOfferTypes] = useState(false);
  const [selectedCategoryId, setSelectedCategoryId] = useState('');
  const [selectedSubcategoryId, setSelectedSubcategoryId] = useState('');
  const [selectedProductId, setSelectedProductId] = useState('');
  const [selectedServiceId, setSelectedServiceId] = useState('');
  const [extraProductIds, setExtraProductIds] = useState<string[]>([]);
  const [freeProductId, setFreeProductId] = useState('');
  const [freeServiceId, setFreeServiceId] = useState('');
  const [categories, setCategories] = useState<Category[]>([]);
  const [subcategories, setSubcategories] = useState<Subcategory[]>([]);
  const [products, setProducts] = useState<MerchantProduct[]>([]);
  const [services, setServices] = useState<MerchantService[]>([]);
  const [isLoadingTargetData, setIsLoadingTargetData] = useState(false);
  const [title, setTitle] = useState('');
  const [isTitleManuallyEdited, setIsTitleManuallyEdited] = useState(false);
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
  const w = (text: string) => toCatalogWording(text, merchantItemMode);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [startDateValue, setStartDateValue] = useState<Date | null>(null);
  const [endDateValue, setEndDateValue] = useState<Date | null>(null);
  const [winnerLimit, setWinnerLimit] = useState(DEFAULT_WINNER_LIMIT);
  const [winnerLimitInput, setWinnerLimitInput] = useState(String(DEFAULT_WINNER_LIMIT));
  const [isEditingWinnerLimit, setIsEditingWinnerLimit] = useState(false);
  const [isGeneratingDescription, setIsGeneratingDescription] = useState(false);
  const [dateTarget, setDateTarget] = useState<'start' | 'end'>('start');
  const [showDateModal, setShowDateModal] = useState(false);
  const [calendarMonth, setCalendarMonth] = useState(new Date());
  const scratchDatesInitialized = useRef(false);

  const [selectedTemplateId, setSelectedTemplateId] = useState('');
  const [templates, setTemplates] = useState<MerchantTemplate[]>([]);
  const [isLoadingTemplates, setIsLoadingTemplates] = useState(false);
  const [selectedGalleryTemplateId, setSelectedGalleryTemplateId] = useState(templateGallery[0].id);
  const [templateSource, setTemplateSource] = useState<'dynamic' | 'gallery' | 'upload'>('dynamic');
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
  const [pickedTemplateFile, setPickedTemplateFile] = useState<CroppedImageFile | null>(null);
  const [extraSlideFiles, setExtraSlideFiles] = useState<CroppedImageFile[]>([]);
  const [croppedByProductId, setCroppedByProductId] = useState<Record<string, string>>({});
  const [previewSlideIndex, setPreviewSlideIndex] = useState(0);
  const [isCustomImage, setIsCustomImage] = useState(false);
  const customOfferImageRef = useRef(false);
  const [editorLayers, setEditorLayers] = useState<any[]>([]);
  const [editorOverlayOpacity, setEditorOverlayOpacity] = useState(0.08);

  const [termsText, setTermsText] = useState('');
  const [attachTermsEnabled, setAttachTermsEnabled] = useState(false);
  const [dateRangeHintExpanded, setDateRangeHintExpanded] = useState(false);
  const [onlyWalkIn, setOnlyWalkIn] = useState(true);
  const [ruleOnePerUser, setRuleOnePerUser] = useState(true);
  const [qrRequired, setQrRequired] = useState(true);
  const [nearbyOnly, setNearbyOnly] = useState(true);
  const [isPublishing, setIsPublishing] = useState(false);
  const [feedbackOfferId, setFeedbackOfferId] = useState('');
  const [publishResultVisible, setPublishResultVisible] = useState(false);
  const [publishResultPending, setPublishResultPending] = useState(false);
  const [publishResultTitle, setPublishResultTitle] = useState('');
  const [feedbackOfferTitle, setFeedbackOfferTitle] = useState('');
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  const [isRemovingDraft, setIsRemovingDraft] = useState(false);
  const [activeDraftId, setActiveDraftId] = useState(routeDraftId);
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

  const catalogOfferImageUri = useMemo(() => {
    const ids = [
      merchantItemMode === 'service' ? selectedServiceId : selectedProductId,
      selectedProductId,
      selectedServiceId,
      ...extraProductIds,
    ].filter(Boolean);
    for (const id of ids) {
      const item = products.find((entry) => entry._id === id) || services.find((entry) => entry._id === id);
      const uri = item ? getItemThumbnailUri(item, resolveAssetUrl) : '';
      if (uri) return uri;
    }
    return '';
  }, [merchantItemMode, products, services, selectedProductId, selectedServiceId, extraProductIds]);

  const linkedProductIds = useMemo(() => {
    const ids = [
      selectedProductId,
      selectedServiceId,
      ...extraProductIds,
      bogoMode === 'different' ? freeProductId : '',
      bogoMode === 'different' ? freeServiceId : '',
    ]
      .map((id) => String(id || '').trim())
      .filter(Boolean);
    return Array.from(new Set(ids));
  }, [selectedProductId, selectedServiceId, extraProductIds, bogoMode, freeProductId, freeServiceId]);

  const offerPreviewUris = useMemo(() => {
    if (isCustomImage) {
      const customOnly = [
        editedBannerUri,
        pickedTemplateUri,
        ...extraSlideFiles.map((file) => file.uri),
      ].filter(Boolean);
      return Array.from(new Set(customOnly));
    }

    const catalogUris = linkedProductIds
      .map((id) => {
        const item = products.find((entry) => entry._id === id) || services.find((entry) => entry._id === id);
        return item ? getItemThumbnailUri(item, resolveAssetUrl) : '';
      })
      .filter(Boolean);
    const defaults = [catalogOfferImageUri, ...catalogUris].filter(Boolean);
    return Array.from(new Set(defaults));
  }, [
    isCustomImage,
    linkedProductIds,
    products,
    services,
    editedBannerUri,
    pickedTemplateUri,
    catalogOfferImageUri,
    extraSlideFiles,
  ]);

  const selectedTemplateUri = useMemo(() => {
    if (entryType === 'offer') {
      if (isCustomImage && pickedTemplateUri) return pickedTemplateUri;
      return catalogOfferImageUri || pickedTemplateUri;
    }
    if (pickedTemplateUri) return pickedTemplateUri;
    if (templateSource === 'dynamic' && selectedTemplate) {
      return resolveTemplateUrl(selectedTemplate.url);
    }
    return selectedGalleryTemplateUri;
  }, [
    isCustomImage,
    pickedTemplateUri,
    catalogOfferImageUri,
    templateSource,
    selectedTemplate,
    selectedGalleryTemplateUri,
    entryType,
  ]);

  const selectedRewardType = useMemo(
    () => rewardTypes.find((r) => (r.value || r._id) === rewardType) || null,
    [rewardTypes, rewardType],
  );

  const adminRewardTypes = useMemo(
    () => rewardTypes.filter((item) => !isMerchantCreatedOfferType(item)),
    [rewardTypes],
  );

  const merchantRewardTypes = useMemo(
    () => rewardTypes.filter((item) => isMerchantCreatedOfferType(item)),
    [rewardTypes],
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
      extraProductIds,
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
      extraProductIds,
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
    if (patch.extraProductIds !== undefined) setExtraProductIds(patch.extraProductIds);
  };

  const stepTitle = useMemo(() => {
    if (step === 1) return 'Select Discount Type';
    if (step === 2) return selectedRewardType?.label ? `${toCatalogWording(selectedRewardType.label, merchantItemMode)} Setup` : 'Reward Setup';
    if (step === 3) return isBannerMode ? 'Banner Details & Customize' : 'Offer Details & Customize';
    return 'Review & Preview';
  }, [step, isBannerMode, selectedRewardType?.label, merchantItemMode]);

  const headerSubtitle = useMemo(() => {
    const today = new Date();
    const dateLabel = today.toLocaleDateString('en-IN', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
    return `Step ${step - 1} of ${OFFER_FLOW_TOTAL_STEPS - 1} · ${dateLabel}`;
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
    winnerLimit: String(winnerLimit),
    editedBannerUri,
    customImageUri,
    selectedTemplateUri,
    catalogOfferImageUri,
    isCustomImage,
    enforceScratchOfferDateRules: isScratchOfferMode,
    isCalendarOffer: isCalendarMode,
  });

  const runStepValidation = (targetStep: number) => validateOfferStep(buildValidationContext(targetStep));

  const showValidationErrors = (errors: OfferFieldErrors) => {
    setFieldErrors(errors);
    const message = buildValidationMessage(errors, isCalendarMode);
    if (message) appAlert('Missing fields', message);
  };

  const applyMaximumDiscountCapValidation = (setupOverride: Partial<RewardSetupState> = {}) => {
    const mergedSetup = { ...rewardSetupState, ...setupOverride };
    const capError = getMaximumDiscountCapError({
      rewardCategory,
      subOfferTypes,
      selectedSubOfferTypeId: setupOverride.selectedSubOfferTypeId ?? selectedSubOfferTypeId,
      rewardSetup: mergedSetup,
    });
    setFieldErrors((prev) => {
      if (capError) return { ...prev, maximumDiscountCap: capError };
      if (!prev.maximumDiscountCap) return prev;
      const next = { ...prev };
      delete next.maximumDiscountCap;
      return next;
    });
  };

  const clearFieldError = (key: string) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const commitWinnerLimitInput = useCallback((raw = winnerLimitInput) => {
    const parsed = Number.parseInt(String(raw).trim(), 10);
    const nextValue = normalizeWinnerLimit(Number.isFinite(parsed) ? parsed : winnerLimit);
    setWinnerLimit(nextValue);
    setWinnerLimitInput(String(nextValue));
    setIsEditingWinnerLimit(false);
    clearFieldError('winnerLimit');
  }, [winnerLimit, winnerLimitInput]);

  const adjustWinnerLimit = useCallback((delta: number) => {
    if (isEditingWinnerLimit) {
      commitWinnerLimitInput();
    }
    setWinnerLimit((current) => {
      const nextValue = normalizeWinnerLimit(current + delta);
      setWinnerLimitInput(String(nextValue));
      clearFieldError('winnerLimit');
      return nextValue;
    });
  }, [commitWinnerLimitInput, isEditingWinnerLimit]);

  const startEditingWinnerLimit = useCallback(() => {
    setWinnerLimitInput(String(winnerLimit));
    setIsEditingWinnerLimit(true);
  }, [winnerLimit]);

  const isScheduledScratchOffer = useMemo(
    () =>
      isScratchOfferMode &&
      !!startDateValue &&
      isFutureOfferStart(startDateValue),
    [isScratchOfferMode, startDateValue],
  );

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
    if (step === 1 && isComboOfferType(selectedRewardType)) {
      navigation.navigate('CreateComboOfferScreen');
      return;
    }
    if (step === 1 && isFirstOfferType(selectedRewardType)) {
      navigation.navigate('CreateFirstOfferScreen', { offerType: selectedRewardType });
      return;
    }
    setFieldErrors({});
    setStep((prev) => Math.min(prev + 1, OFFER_FLOW_TOTAL_STEPS));
  };

  const back = () => {
    if (showDateModal) {
      setShowDateModal(false);
      return;
    }
    if (step === 1) {
      navigation.goBack();
      return;
    }
    setFieldErrors({});
    setStep((prev) => Math.max(prev - 1, 1));
  };

  useFocusEffect(
    useCallback(() => {
      const onHardwareBackPress = () => {
        if (showDateModal) {
          setShowDateModal(false);
          return true;
        }
        if (step > 1) {
          setFieldErrors({});
          setStep((prev) => Math.max(prev - 1, 1));
          return true;
        }
        return false;
      };
      const subscription = BackHandler.addEventListener('hardwareBackPress', onHardwareBackPress);
      return () => subscription.remove();
    }, [showDateModal, step]),
  );

  const getDateForApi = (value: Date | null) => {
    if (!value) return '';
    const y = value.getFullYear();
    const m = `${value.getMonth() + 1}`.padStart(2, '0');
    const d = `${value.getDate()}`.padStart(2, '0');
    return `${y}-${m}-${d}`;
  };

  const collectOfferPayload = () => {
    if (!authToken) {
      appAlert('Session expired', 'Please login again.');
      return null;
    }

    const mergedErrors: OfferFieldErrors = {
      ...runStepValidation(1),
      ...runStepValidation(2),
      ...runStepValidation(3),
    };
    if (Object.keys(mergedErrors).length > 0) {
      showValidationErrors(mergedErrors);
      const firstErrorStep =
        mergedErrors.rewardType ? 1 :
        mergedErrors.subOfferType || mergedErrors.discountPercent || mergedErrors.paidItem ||
        mergedErrors.freeItem || mergedErrors.rewardItem || mergedErrors.minimumPurchase ||
        mergedErrors.customRewardName || mergedErrors.flatDiscountProduct || mergedErrors.shopCategory ||
        mergedErrors.maximumDiscountCap ? 2 :
        3;
      setStep(firstErrorStep);
      return null;
    }

    const selectedOfferTypeId = rewardTypes.find((r) => (r.value || r._id) === rewardType)?._id || '';
    if (!selectedOfferTypeId) {
      appAlert('Missing reward type', 'Please select reward type.');
      setStep(1);
      return null;
    }
    if (!startDateValue || !endDateValue) {
      setStep(3);
      return null;
    }

    const rewardCategory = getRewardCategory(rewardTypes.find((r) => (r.value || r._id) === rewardType) || null);
    const minPurchaseNo = Number(minimumPurchase) || 0;
    const discountNo = Number(discountPercent);
    const winnersNo = winnerLimit;
    const isFlatDiscount =
      rewardCategory === 'flat_discount' || rewardCategory === 'flat_amount';
    const needsDiscountValue =
      rewardCategory === 'percentage' || isFlatDiscount;
    if (needsDiscountValue && (!Number.isFinite(discountNo) || discountNo <= 0)) {
      appAlert('Invalid discount', 'Please enter a valid discount value.');
      setStep(2);
      return null;
    }
    if (!Number.isFinite(winnersNo) || winnersNo <= 0) {
      appAlert(
        isCalendarMode ? 'Invalid winners' : 'Invalid stock',
        isCalendarMode ? 'Please enter a valid number of winners.' : 'Please enter a valid stock.',
      );
      setStep(3);
      return null;
    }

    const thumbnailUri = editedBannerUri || customImageUri || selectedTemplateUri;
    const thumbnailPayload: CroppedImageFile | { uri: string; name: string; type: string } | null =
      pickedTemplateFile ||
      (thumbnailUri
        ? {
            uri: thumbnailUri,
            name: 'offer-thumbnail.jpg',
            type: 'image/jpeg',
          }
        : null);
    if (!thumbnailPayload?.uri) {
      appAlert(
        'Missing offer image',
        catalogOfferImageUri
          ? w('Please keep the product image or add a camera/gallery photo.')
          : w('Please add a camera or gallery photo. No product image is available.'),
      );
      setStep(3);
      return null;
    }

    const coords = resolveStoreCoordinates({
      latitude: shopDraft.latitude,
      longitude: shopDraft.longitude,
    });

    if (!coords) {
      appAlert(
        'Shop location required',
        'Update your shop address and location in profile before saving this offer.',
      );
      return null;
    }

    const displayType = isCalendarMode ? 'calendar' : isBannerMode ? 'banner' : 'all';

    return {
      token: authToken,
      thumbnail: thumbnailPayload,
      displayType,
      offerTypeId: selectedOfferTypeId,
      subOfferTypeId: selectedSubOfferTypeId || undefined,
      title: title.trim(),
      description: description.trim(),
      startDate: getDateForApi(startDateValue),
      endDate: getDateForApi(endDateValue),
      minimumPurchaseAmount: minPurchaseNo,
      discountPercentage: isFlatDiscount ? 0 : needsDiscountValue ? discountNo : 1,
      discountValue: isFlatDiscount ? discountNo : undefined,
      numberOfWinners: winnersNo,
      onlyForWalkInCustomers: onlyWalkIn,
      qrRedemptionRequired: qrRequired,
      showToUsersNearbyOnly: nearbyOnly,
      termsAndConditions: attachTermsEnabled ? termsText.trim() : undefined,
      latitude: coords.latitude,
      longitude: coords.longitude,
      productId: linkedProductIds[0],
      productIds: linkedProductIds,
      extraThumbnails: [],
      categoryId: selectedCategoryId || shopDraft.categoryId || undefined,
      isCustomImage: Boolean(isCustomImage || customImageUri || editedBannerUri),
      redeemTimeHours: Number(autoVisibleHours) || undefined,
      claimLimit: winnersNo,
    };
  };

  const handleSaveDraft = async () => {
    const payload = collectOfferPayload();
    if (!payload) return;

    try {
      setIsSavingDraft(true);
      setFieldErrors({});
      const response = await saveOfferDraftRequest(payload);
      const draftId = resolveOfferDraftId(response.data);
      if (draftId) setActiveDraftId(draftId);
      appAlert('Draft saved', 'Your offer has been saved as a draft. You can publish it anytime from Offer Manager.', [
        { text: 'OK', onPress: () => navigation.navigate('BottomStack', { screen: 'BannerScreen', params: { initialTab: 'drafts' } }) },
      ]);
    } catch (error: any) {
      appAlert('Save draft failed', error?.message || 'Unable to save offer draft right now.');
    } finally {
      setIsSavingDraft(false);
    }
  };

  const handleRemoveDraft = () => {
    if (!authToken || !activeDraftId || isRemovingDraft) return;

    appAlert('Remove draft', 'Are you sure you want to remove this draft offer?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          try {
            setIsRemovingDraft(true);
            await deleteOfferDraftRequest(authToken, activeDraftId);
            setActiveDraftId('');
            appAlert('Draft removed', 'The draft offer has been deleted.', [
              { text: 'OK', onPress: () => navigation.navigate('BottomStack', { screen: 'BannerScreen', params: { initialTab: 'drafts' } }) },
            ]);
          } catch (error: any) {
            appAlert('Remove failed', error?.message || 'Unable to remove this draft right now.');
          } finally {
            setIsRemovingDraft(false);
          }
        },
      },
    ]);
  };

  const handlePublishOffer = async () => {
    try {
      setIsPublishing(true);
      setFieldErrors({});
      const payload = collectOfferPayload();
      if (!payload) {
        return;
      }
      if (isCalendarMode) {
        const playDateKey = payload.startDate;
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
      const response = await createMerchantOfferRequest(payload);
      if (isScheduledScratchOffer) {
        appAlert(
          'Success',
          `Offer saved as draft. It will automatically go live on ${startDate} and stay active until ${endDate}.`,
          [{ text: 'OK', onPress: () => navigation.navigate('BottomStack', { screen: 'BannerScreen' }) }],
        );
        return;
      }

      const approval = String((response as any)?.data?.approval_status || (response as any)?.approval_status || '').toLowerCase();
      const pending = isCalendarMode || payload.isCustomImage === true || approval.includes('pend');
      setPublishResultTitle(payload.title || title);
      setPublishResultPending(pending);
      setPublishResultVisible(true);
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

  const normalizeDate = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

  const openDatePicker = (target: 'start' | 'end') => {
    if (isCalendarMode) return;
    if (isBannerMode && target === 'end') return;
    setDateTarget(target);
    const today = normalizeDate(new Date());
    const anchorDate =
      target === 'end' && startDateValue
        ? normalizeDate(startDateValue)
        : startDateValue
          ? normalizeDate(startDateValue)
          : today;
    const monthAnchor = anchorDate >= today ? anchorDate : today;
    setCalendarMonth(new Date(monthAnchor.getFullYear(), monthAnchor.getMonth(), 1));
    setShowDateModal(true);
  };

  const selectDate = (date: Date) => {
    const picked = normalizeDate(date);
    const today = normalizeDate(new Date());

    if (picked < today) {
      appAlert('Invalid date', 'Past dates are not allowed.');
      return;
    }

    if (isScratchOfferMode && dateTarget === 'end' && startDateValue) {
      const maxEnd = getMaxScratchOfferEndDate(startDateValue);
      if (picked < normalizeDate(startDateValue)) {
        appAlert('Invalid end date', 'End date cannot be earlier than start date.');
        return;
      }
      if (picked > maxEnd) {
        appAlert(
          'Invalid end date',
          `Offer validity cannot exceed ${MAX_SCRATCH_OFFER_VALIDITY_DAYS} days from start date.`,
        );
        return;
      }
    } else if (!isBannerMode && !isScratchOfferMode && dateTarget === 'end' && startDateValue && picked < startDateValue) {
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
      if (isScratchOfferMode) {
        const defaultEnd = getDefaultScratchOfferEndDate(picked);
        setEndDate(formatDateLabel(defaultEnd));
        setEndDateValue(defaultEnd);
      } else if (endDateValue && endDateValue < picked) {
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

  const calendarToday = useMemo(() => normalizeDate(new Date()), []);
  const calendarTodayKey = useMemo(() => toLocalYmd(new Date()), []);

  const canGoToPreviousCalendarMonth = useMemo(() => {
    return (
      calendarMonth.getFullYear() > calendarToday.getFullYear() ||
      (calendarMonth.getFullYear() === calendarToday.getFullYear() &&
        calendarMonth.getMonth() > calendarToday.getMonth())
    );
  }, [calendarMonth, calendarToday]);
  const calendarTomorrowKey = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return toLocalYmd(d);
  }, []);

  useEffect(() => {
    contentScrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [step]);

  useEffect(() => {
    if (!isScratchOfferMode || scratchDatesInitialized.current) return;
    scratchDatesInitialized.current = true;
    const today = normalizeOfferDate(new Date());
    const defaultEnd = getDefaultScratchOfferEndDate(today);
    setStartDate(formatDateLabel(today));
    setEndDate(formatDateLabel(defaultEnd));
    setStartDateValue(today);
    setEndDateValue(defaultEnd);
  }, [isScratchOfferMode]);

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
        if (edited.editedBannerUri || edited.customImageUri) {
          customOfferImageRef.current = true;
          setIsCustomImage(true);
        }
      },
    });
  };

  const applyPickedOfferImage = (
    cropped: CroppedImageFile,
    extraFiles: CroppedImageFile[] = [],
    customImage = true,
  ) => {
    setExtraSlideFiles(extraFiles);
    setPreviewSlideIndex(0);
    setPickedTemplateFile(cropped);
    setPickedTemplateUri(cropped.uri);
    customOfferImageRef.current = customImage;
    setIsCustomImage(customImage);
    setCustomImageUri('');
    setTemplateSource('upload');
    setSelectedTemplateId('');
    setEditedBannerUri('');
    setEditorLayers([]);
    clearFieldError('bannerImage');
  };

  const useCatalogProductImage = () => {
    if (!catalogOfferImageUri) return;
    customOfferImageRef.current = false;
    setIsCustomImage(false);
    setPickedTemplateFile(null);
    setPickedTemplateUri(catalogOfferImageUri);
    setExtraSlideFiles([]);
    setPreviewSlideIndex(0);
    setCustomImageUri('');
    setEditedBannerUri('');
    setEditorLayers([]);
    clearFieldError('bannerImage');
  };

  const pickBannerImageFromGallery = async () => {
    try {
      const cropped = await pickOfferSquareImageOrNull('gallery', 'offer-banner.jpg');
      if (!cropped) return;
      applyPickedOfferImage(cropped);
    } catch (error: any) {
      appAlert('Image crop failed', error?.message || 'Unable to prepare image. Try another photo.');
    }
  };

  const pickBannerImageFromCamera = async () => {
    try {
      const cropped = await openOfferCamera(navigation, 'offer-banner.jpg');
      if (!cropped) return;
      applyPickedOfferImage(cropped);
    } catch (error: any) {
      appAlert('Image crop failed', error?.message || 'Unable to prepare image. Try again.');
    }
  };

  useEffect(() => {
    if (offerPreviewUris.length < 2) {
      setPreviewSlideIndex(0);
      return;
    }
    const timer = setInterval(() => {
      setPreviewSlideIndex((current) => (current + 1) % offerPreviewUris.length);
    }, 2800);
    return () => clearInterval(timer);
  }, [offerPreviewUris.length]);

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
          const adminList = list.filter((item) => !isMerchantCreatedOfferType(item));
          const merchantList = list.filter((item) => isMerchantCreatedOfferType(item));
          const defaultItem = adminList[0] || merchantList[0];
          if (defaultItem) {
            setRewardType(defaultItem.value || defaultItem._id);
          }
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
    setTitle('');
    setIsTitleManuallyEdited(false);
    customOfferImageRef.current = false;
    setIsCustomImage(false);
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
      appAlert('Target data error', error?.message || 'Unable to load category and item data.');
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

  const selectableProducts = products;
  const selectableServices = services;

  const selectedOfferTypeId = useMemo(() => {
    return rewardTypes.find((r) => (r.value || r._id) === rewardType)?._id || '';
  }, [rewardTypes, rewardType]);
  const selectedSubOfferType = useMemo(
    () => subOfferTypes.find((item) => item._id === selectedSubOfferTypeId) || null,
    [subOfferTypes, selectedSubOfferTypeId],
  );

  const autoTitlePaidItemName = useMemo(() => {
    const product = products.find((item) => item._id === selectedProductId);
    const service = services.find((item) => item._id === selectedServiceId);
    return product?.name || service?.name || '';
  }, [products, services, selectedProductId, selectedServiceId]);

  const autoTitleFreeItemName = useMemo(() => {
    const product = products.find((item) => item._id === freeProductId);
    const service = services.find((item) => item._id === freeServiceId);
    return product?.name || service?.name || '';
  }, [products, services, freeProductId, freeServiceId]);

  const autoGeneratedOfferTitle = useMemo(
    () =>
      generateAutoOfferTitle({
        merchantItemMode,
        category: rewardCategory,
        discountPercent,
        percentageMode,
        minimumPurchase,
        flatDiscountScope,
        customRewardName,
        selectedSubOfferType,
        bogoMode,
        paidItemName: autoTitlePaidItemName,
        freeItemName: bogoMode === 'same' ? autoTitlePaidItemName : autoTitleFreeItemName,
        freeItemConditionMode,
      }),
    [
      merchantItemMode,
      rewardCategory,
      discountPercent,
      percentageMode,
      minimumPurchase,
      flatDiscountScope,
      customRewardName,
      selectedSubOfferType,
      bogoMode,
      autoTitlePaidItemName,
      autoTitleFreeItemName,
      freeItemConditionMode,
    ],
  );

  useEffect(() => {
    if (isTitleManuallyEdited) return;
    setTitle(autoGeneratedOfferTitle);
  }, [autoGeneratedOfferTitle, isTitleManuallyEdited]);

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
        ratio: MERCHANT_TEMPLATE_ASPECT_OFFER,
      });
      const list = filterDiscoverTemplatesByAspectRatio(
        response?.data || [],
        MERCHANT_TEMPLATE_ASPECT_OFFER,
      );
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
    if (step === 3 && !isScratchOfferMode) {
      loadTemplates();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, authToken, selectedCategoryId, selectedSubcategoryId, selectedOfferTypeId, isScratchOfferMode]);

  useEffect(() => {
    if (!isScratchOfferMode) return;
    if (customOfferImageRef.current) return;
    setIsCustomImage(false);
    setPickedTemplateFile(null);
    setEditedBannerUri('');
  }, [selectedProductId, selectedServiceId, isScratchOfferMode]);

  const catalogTargets = useMemo(() => {
    const byUri = new Map<string, string[]>();
    linkedProductIds.forEach((id) => {
      const item = products.find((entry) => entry._id === id) || services.find((entry) => entry._id === id);
      const uri = item ? getItemThumbnailUri(item, resolveAssetUrl) : '';
      if (!uri) return;
      const ids = byUri.get(uri) || [];
      if (!ids.includes(id)) ids.push(id);
      byUri.set(uri, ids);
    });
    return Array.from(byUri.entries()).map(([uri, ids]) => ({ uri, ids }));
  }, [linkedProductIds, products, services]);

  const catalogImageKey = catalogTargets.map((target) => `${target.ids.join(',')}:${target.uri}`).join('|');

  useEffect(() => {
    if (!isScratchOfferMode || !catalogImageKey) return undefined;
    let cancelled = false;
    const prepare = async () => {
      const files: CroppedImageFile[] = [];
      const next: Record<string, string> = {};
      for (const [index, target] of catalogTargets.entries()) {
        if (cancelled) return;
        try {
          const square = await squareOfferImageFromUri(target.uri, `offer-banner-${index + 1}.jpg`);
          if (!square?.uri) continue;
          files.push(square);
          target.ids.forEach((id) => {
            next[id] = square.uri;
          });
          if (!cancelled) setCroppedByProductId({ ...next });
        } catch {
          // Keep going so every other product photo still opens its own cropper.
        }
      }
      if (cancelled || !files.length) return;
      if (customOfferImageRef.current) return;
      const [first, ...rest] = files;
      applyPickedOfferImage(first, rest, false);
    };
    prepare();
    return () => {
      cancelled = true;
    };
  }, [catalogImageKey, isScratchOfferMode]);

  useEffect(() => {
    setEditedBannerUri('');
    setEditorLayers([]);
    setEditorOverlayOpacity(0.08);
  }, [selectedTemplateId, selectedGalleryTemplateId, templateSource]);

  const handleDeleteRewardType = (item: MerchantOfferType) => {
    if (!authToken) {
      appAlert('Session expired', 'Please login again.');
      return;
    }
    Alert.alert(
      'Delete reward type',
      `Remove "${item.label}" from your list? This cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              setDeletingRewardTypeId(item._id);
              await deleteMerchantOfferTypeRequest(authToken, item._id);
              const itemKey = item.value || item._id;
              if (rewardType === itemKey) {
                setRewardType('');
              }
              await loadRewardTypes();
            } catch (error: any) {
              appAlert('Delete failed', error?.message || 'Unable to delete reward type.');
            } finally {
              setDeletingRewardTypeId('');
            }
          },
        },
      ],
    );
  };

  const renderRewardTypeCard = (item: MerchantOfferType, showDelete: boolean) => {
    const selected = rewardType === (item.value || item._id);
    const visual = resolveRewardVisual(item);
    const iconUri = resolveAssetUrl(item.icon);
    const isDeleting = deletingRewardTypeId === item._id;

    return (
      <TouchableOpacity
        key={item._id}
        activeOpacity={0.9}
        disabled={isDeleting}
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
          <Image source={{ uri: iconUri }} style={styles.rewardIconImage} resizeMode="contain" />
        ) : (
          <View style={[styles.rewardIcon, { backgroundColor: visual.bg }]}>
            <MaterialCommunityIcons name={visual.icon as any} size={22} color={visual.color} />
          </View>
        )}
        <View style={{ flex: 1 }}>
          <Text style={styles.rewardTitle}>{w(item.label)}</Text>
          <Text style={styles.rewardDesc}>{w(item.description || 'Custom reward type')}</Text>
        </View>
        {showDelete ? (
          <TouchableOpacity
            style={styles.rewardDeleteBtn}
            disabled={isDeleting}
            onPress={() => handleDeleteRewardType(item)}
          >
            {isDeleting ? (
              <ActivityIndicator size="small" color="#DC2626" />
            ) : (
              <MaterialCommunityIcons name="trash-can-outline" size={18} color="#DC2626" />
            )}
          </TouchableOpacity>
        ) : null}
        {selected ? (
          <MaterialCommunityIcons name="check-circle" size={22} color="#2563EB" />
        ) : (
          <MaterialCommunityIcons name="chevron-right" size={22} color="#94A3B8" />
        )}
      </TouchableOpacity>
    );
  };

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

  const showDynamicTemplateOverlays =
    !isScratchOfferMode && templateSource === 'dynamic' && !editedBannerUri;

  const OfferMobilePreview = () => (
    <View style={styles.phonePreviewOuter}>
      <View style={styles.phoneFrame}>
        <View style={styles.phoneTopBar}>
          <View style={styles.phoneSpeaker} />
        </View>
        <View style={styles.phoneScreen}>
          <View style={styles.offerWidePreview}>
            {offerPreviewUris[previewSlideIndex] ? (
              <Image
                source={{ uri: offerPreviewUris[previewSlideIndex] }}
                style={styles.offerWideImage}
                resizeMode="contain"
              />
            ) : editedBannerUri || selectedTemplateUri ? (
              editedBannerUri ? (
                <Image source={{ uri: editedBannerUri }} style={styles.offerWideImage} resizeMode="contain" />
              ) : (
                <DisplayableImage
                  uri={selectedTemplateUri}
                  style={styles.offerWideImage}
                  containerStyle={styles.offerWideImage}
                  resizeMode="contain"
                />
              )
            ) : (
              <View style={[styles.offerWideImage, styles.offerWideFallback]} />
            )}
            {showDynamicTemplateOverlays ? (
              <>
                <Text
                  style={[
                    styles.bannerTitle,
                    {
                      left: `${titleX}%`,
                      top: `${titleY}%`,
                      fontSize: Math.max(11, titleSize * 0.38),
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
                      fontSize: Math.max(8, subSize * 0.75),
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
          <Text style={styles.phoneOfferTitle} numberOfLines={2}>
            {title.trim() || 'Offer Title'}
          </Text>
          <Text style={styles.phoneOfferMeta} numberOfLines={1}>
            {w(selectedRewardType?.label || 'Discount')} · {isCalendarMode ? `${winnerLimit} winners` : `Stock: ${winnerLimit}`}
          </Text>
          {offerPreviewUris.length > 1 ? (
            <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: 8 }}>
              {offerPreviewUris.map((uri, index) => (
                <TouchableOpacity
                  key={`${uri}-${index}`}
                  onPress={() => setPreviewSlideIndex(index)}
                  style={{
                    width: index === previewSlideIndex ? 16 : 7,
                    height: 7,
                    borderRadius: 4,
                    backgroundColor: index === previewSlideIndex ? '#2563EB' : '#CBD5E1',
                  }}
                />
              ))}
            </View>
          ) : null}
        </View>
        <View style={styles.phoneHomeBar} />
      </View>
      <Text style={styles.phonePreviewCaption}>
        1:1 square preview — how customers see this offer
      </Text>
    </View>
  );

  const Toggle = ({ value, onToggle }: { value: boolean; onToggle: () => void }) => (
    <TouchableOpacity onPress={onToggle} style={[styles.toggle, value && styles.toggleOn]}>
      <View style={[styles.toggleDot, value && styles.toggleDotOn]} />
    </TouchableOpacity>
  );

  return (
    <ScreenSafeArea style={styles.container} edges={['top']}>
      <View style={styles.overlay} />
      <View style={styles.sheet}>
        <View style={styles.topRow}>
          <ScreenBackButton onPress={back} iconName={step === 1 ? 'close' : 'arrow-left'} />
          <View style={styles.headerCenter}>
            <Text style={styles.headerTitle}>{step === 1 ? 'Select Your Offer Type' : 'Create Scratch Offer'}</Text>
            {step > 1 ? <Text style={styles.headerDate}>{headerSubtitle}</Text> : null}
          </View>
          <TouchableOpacity style={styles.helpBtn} onPress={() => navigation.navigate('HelpCenterScreen')}>
            <MaterialCommunityIcons name="help-circle-outline" size={16} color={colors.primary} />
            <Text style={styles.helpBtnText}>Help</Text>
          </TouchableOpacity>
        </View>

        {step > 1 ? (
          <View style={styles.stepperRow}>
            {[1, 2, 3].map((idx, index) => {
              const flowStep = idx + 1;
              const done = flowStep < step;
              const active = flowStep === step;
              return (
                <React.Fragment key={idx}>
                  <View style={[styles.stepDot, done && styles.stepDotDone, active && styles.stepDotActive]}>
                    {done ? (
                      <MaterialCommunityIcons name="check" size={12} color={colors.white} />
                    ) : (
                      <Text style={[styles.stepNo, active && styles.stepNoActive]}>{idx}</Text>
                    )}
                  </View>
                  {index < OFFER_FLOW_TOTAL_STEPS - 2 ? (
                    <View style={[styles.stepLine, step > flowStep && styles.stepLineActive]} />
                  ) : null}
                </React.Fragment>
              );
            })}
          </View>
        ) : null}

        {step > 1 ? <Text style={styles.sectionTitle}>{stepTitle}</Text> : null}

        {Object.keys(fieldErrors).length > 0 ? (
          <View style={styles.validationBanner}>
            <MaterialCommunityIcons name="alert-circle-outline" size={18} color="#DC2626" />
            <View style={{ flex: 1 }}>
              <Text style={styles.validationBannerTitle}>Please complete the required fields</Text>
              <Text style={styles.validationBannerText}>
                {getMissingFieldLabels(fieldErrors, isCalendarMode).join(' · ')}
              </Text>
            </View>
          </View>
        ) : null}

        <ScrollView
          ref={contentScrollRef}
          style={styles.content}
          showsVerticalScrollIndicator={false}
        >
          {step === 1 ? (
            <View style={styles.gap10}>
              {fieldErrors.rewardType ? (
                <Text style={styles.inlineErrorText}>{fieldErrors.rewardType}</Text>
              ) : null}
              {isLoadingRewardTypes ? (
                <View style={styles.rewardLoadingWrap}>
                  <ActivityIndicator color={colors.primary} />
                  <Text style={styles.rewardLoadingText}>Loading reward types...</Text>
                </View>
              ) : (
                <>
                  {adminRewardTypes.length > 0 ? (
                    <View style={styles.rewardSection}>
                      {adminRewardTypes.map((item) => renderRewardTypeCard(item, false))}
                    </View>
                  ) : null}

                  <View style={styles.rewardSection}>
                    {merchantRewardTypes.map((item) => renderRewardTypeCard(item, true))}

                    <TouchableOpacity
                      style={[styles.rewardCard, styles.customAddCard]}
                      onPress={() => setShowAddCustomModal(true)}
                    >
                      <View style={[styles.rewardIcon, styles.customAddIcon]}>
                        <MaterialCommunityIcons name="plus" size={18} color={colors.white} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.rewardTitle}>Add custom item</Text>
                        <Text style={styles.rewardDesc}>Create your custom reward type</Text>
                      </View>
                    </TouchableOpacity>
                  </View>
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
                const shouldValidateCap = [
                  'maximumDiscountCap',
                  'discountPercent',
                  'minimumPurchase',
                  'percentageMode',
                  'selectedSubOfferTypeId',
                ].some((key) => key in patch);
                if (shouldValidateCap) {
                  applyMaximumDiscountCapValidation(patch);
                }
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
              productImages={croppedByProductId}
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
                    <Image source={{ uri: resolveAssetUrl(selectedSubOfferType.icon) }} style={styles.selectedSubtypeImage} resizeMode="contain" />
                  )}
                  <View style={{ flex: 1 }}>
                    <Text style={styles.selectedSubtypeTitle}>{w(selectedSubOfferType.label || '')}</Text>
                    <Text style={styles.selectedSubtypeDesc}>{w(selectedSubOfferType.description || 'Selected sub offer type')}</Text>
                  </View>
                </View>
              ) : null}
              <Field
                label="Offer Title*"
                value={title}
                onChangeText={(v) => {
                  setTitle(v);
                  setIsTitleManuallyEdited(true);
                  clearFieldError('title');
                }}
                placeholder="e.g., Flat ₹200 OFF"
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
              {isScratchOfferMode ? (
                <View style={styles.collapsibleHintWrap}>
                  {dateRangeHintExpanded ? (
                    <>
                      <Text style={styles.modeHintText}>
                        Start date is set to today. End date is auto-filled 7 days later when you change start date.
                      </Text>
                      <Text style={styles.modeHintText}>
                        You can adjust the end date, but offer validity cannot exceed 7 days from start.
                      </Text>
                      {isScheduledScratchOffer ? (
                        <Text style={styles.modeHintText}>
                          Future start date will save this offer as draft and it will go live automatically on that date.
                        </Text>
                      ) : null}
                    </>
                  ) : (
                    <Text style={styles.modeHintText}>
                      Start date defaults to today. End date auto-fills up to 7 days from start.
                      {isScheduledScratchOffer ? ' Future dates save as draft until start.' : ''}
                    </Text>
                  )}
                  <TouchableOpacity
                    onPress={() => setDateRangeHintExpanded((prev) => !prev)}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Text style={styles.seeMoreText}>{dateRangeHintExpanded ? 'See less' : 'See more'}</Text>
                  </TouchableOpacity>
                </View>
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
              <Text style={styles.fieldLabel}>
                {isCalendarMode ? 'Number of Winners' : 'Stock'} (Limited Quantity)*
              </Text>
              <View style={[styles.winnerStepperRow, fieldErrors.winnerLimit && styles.fieldErrorInput]}>
                <TouchableOpacity
                  style={styles.stepperBtn}
                  onPress={() => adjustWinnerLimit(-1)}
                  disabled={winnerLimit <= MIN_WINNER_LIMIT && !isEditingWinnerLimit}
                >
                  <MaterialCommunityIcons name="minus" size={18} color="#334155" />
                </TouchableOpacity>

                {isEditingWinnerLimit ? (
                  <TextInput
                    style={[
                      styles.winnerLimitInput,
                      { width: Math.max(56, Math.min(96, winnerLimitInput.length * 14 + 28)) },
                    ]}
                    value={winnerLimitInput}
                    onChangeText={(text) => setWinnerLimitInput(text.replace(/[^0-9]/g, ''))}
                    keyboardType="number-pad"
                    autoFocus
                    maxLength={4}
                    selectTextOnFocus
                    onBlur={() => commitWinnerLimitInput()}
                    onSubmitEditing={() => commitWinnerLimitInput()}
                  />
                ) : (
                  <TouchableOpacity style={styles.winnerLimitValueBtn} onPress={startEditingWinnerLimit}>
                    <Text style={styles.stepperValue}>{winnerLimit}</Text>
                  </TouchableOpacity>
                )}

                <TouchableOpacity
                  style={styles.stepperBtn}
                  onPress={() => adjustWinnerLimit(1)}
                  disabled={winnerLimit >= MAX_WINNER_LIMIT && !isEditingWinnerLimit}
                >
                  <MaterialCommunityIcons name="plus" size={18} color="#334155" />
                </TouchableOpacity>
              </View>
              {fieldErrors.winnerLimit ? (
                <Text style={styles.inlineErrorText}>{fieldErrors.winnerLimit}</Text>
              ) : null}

              <RuleRow
                title="Attach Terms & Conditions"
                toggle={
                  <Toggle
                    value={attachTermsEnabled}
                    onToggle={() => setAttachTermsEnabled((prev) => !prev)}
                  />
                }
              />
              {attachTermsEnabled ? (
                <View>
                  <Text style={styles.fieldLabel}>Add Terms</Text>
                  <TermsBulletField
                    style={[styles.input, styles.termsInput]}
                    value={termsText}
                    onChangeText={setTermsText}
                    placeholder="• Write a term, then press enter for the next"
                  />
                </View>
              ) : null}

              <View style={styles.sectionDivider} />
              <Text style={styles.sectionHeading}>Customize Offer</Text>

              {fieldErrors.bannerImage ? (
                <View style={styles.validationInlineCard}>
                  <MaterialCommunityIcons name="image-off-outline" size={18} color="#DC2626" />
                  <Text style={styles.validationInlineText}>{fieldErrors.bannerImage}</Text>
                </View>
              ) : null}

              {isScratchOfferMode ? (
                <>
                  <Text style={styles.fieldLabel}>Offer Image</Text>
                  <Text style={styles.previewHintText}>
                    {catalogOfferImageUri
                      ? w('Using the selected product image. You can replace it with a 1:1 camera or gallery photo.')
                      : w('No product image available. Add a 1:1 camera or gallery photo.')}
                  </Text>
                  <View style={styles.bannerSizeCompact}>
                    <View style={styles.bannerSizeCompactPreview} />
                    <Text style={styles.bannerSizeCompactText}>1:1 square · no title or text on the image</Text>
                  </View>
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
                  {isCustomImage && catalogOfferImageUri ? (
                    <TouchableOpacity style={styles.skipBtn} onPress={useCatalogProductImage}>
                      <Text style={styles.skipBtnText}>{w('Use product image')}</Text>
                    </TouchableOpacity>
                  ) : null}
                  <Text style={[styles.fieldLabel, { marginTop: 8 }]}>Live Offer Preview</Text>
                  {isCustomImage ? (
                    <Text style={styles.previewHintText}>
                      Camera and gallery photos are cropped to 1:1. Title and text are not shown on the image.
                    </Text>
                  ) : null}
                  <OfferMobilePreview />
                </>
              ) : (
                <>
              <View style={styles.optionalRow}>
                <Text style={styles.fieldLabel}>Suggested Templates</Text>
                <TouchableOpacity style={styles.skipBtn} onPress={loadTemplates}>
                  <Text style={styles.skipBtnText}>Refresh</Text>
                </TouchableOpacity>
              </View>
              {isLoadingTemplates ? (
                <View style={styles.rewardLoadingWrap}>
                  <ActivityIndicator color={colors.primary} />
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
                        setPickedTemplateFile(null);
                        clearFieldError('bannerImage');
                      }}
                      style={[
                        styles.scratchOption,
                        templateSource === 'dynamic' && selectedTemplateId === tpl._id && styles.scratchOptionActive,
                      ]}
                    >
                      <DisplayableImage
                        uri={resolveTemplateUrl(tpl.url)}
                        style={styles.scratchImage}
                        containerStyle={styles.scratchImage}
                        resizeMode="contain"
                      />
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              ) : (
                <Text style={styles.emptyHint}>No suggested templates found for selected filters.</Text>
              )}

              <Text style={styles.fieldLabel}>Pick Offer Image</Text>
              <View style={styles.bannerSizeCompact}>
                <View style={styles.bannerSizeCompactPreview} />
                <Text style={styles.bannerSizeCompactText}>1:1 square · best for offer cards</Text>
              </View>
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
                <Text style={styles.uploadBtnText}>Professional Editor</Text>
              </TouchableOpacity>

              <Text style={[styles.fieldLabel, { marginTop: 8 }]}>
                {showDynamicTemplateOverlays ? 'Live Template Preview' : 'Live Offer Preview'}
              </Text>
              {templateSource === 'upload' && pickedTemplateUri ? (
                <Text style={styles.previewHintText}>
                  Gallery and camera photos are cropped to 1:1. Non-square images open the crop tool so you can adjust before saving.
                </Text>
              ) : null}
              {showDynamicTemplateOverlays ? (
                <Text style={styles.previewHintText}>
                  Preview shows your offer title and custom text on the selected template.
                </Text>
              ) : null}
              <OfferMobilePreview />
                </>
              )}
            </View>
          ) : null}

          {step === REVIEW_STEP ? (
            <OfferReviewStep
              isCalendarOffer={isCalendarMode}
              title={title}
              description={description}
              startDate={startDate}
              endDate={endDate}
              winnerLimit={String(winnerLimit)}
              selectedRewardType={selectedRewardType}
              selectedSubOfferType={selectedSubOfferType}
              discountPercent={discountPercent}
              minimumPurchase={minimumPurchase}
              maximumDiscountCap={maximumDiscountCap}
              autoOfferLabel={autoOfferLabel}
              autoVisibleHours={autoVisibleHours}
              termsText={attachTermsEnabled ? termsText : ''}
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
              bannerPreview={<OfferMobilePreview />}
              resolveAssetUrl={resolveAssetUrl}
              productImages={croppedByProductId}
            />
          ) : null}
        </ScrollView>

        <ScreenFooter absolute={false} row style={styles.footer}>
          <TouchableOpacity style={styles.backBtn} onPress={back} disabled={isPublishing || isSavingDraft || isRemovingDraft}>
            <Text style={styles.backBtnText}>{step === 1 ? 'Close' : 'Back'}</Text>
          </TouchableOpacity>
          {step === REVIEW_STEP ? (
            <>
              {activeDraftId ? (
                <TouchableOpacity
                  style={styles.removeDraftBtn}
                  onPress={handleRemoveDraft}
                  disabled={isPublishing || isSavingDraft || isRemovingDraft}
                >
                  {isRemovingDraft ? (
                    <ActivityIndicator color="#DC2626" />
                  ) : (
                    <Text style={styles.removeDraftBtnText}>Remove Draft</Text>
                  )}
                </TouchableOpacity>
              ) : null}
              <TouchableOpacity
                style={styles.draftBtn}
                onPress={handleSaveDraft}
                disabled={isPublishing || isSavingDraft || isRemovingDraft}
              >
                {isSavingDraft ? (
                  <ActivityIndicator color={colors.primaryDark} />
                ) : (
                  <Text style={styles.draftBtnText}>{activeDraftId ? 'Update Draft' : 'Save Draft'}</Text>
                )}
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.nextBtn, styles.publishBtn]}
                onPress={handlePublishOffer}
                disabled={isPublishing || isSavingDraft || isRemovingDraft}
              >
                {isPublishing ? (
                  <ActivityIndicator color={colors.white} />
                ) : (
                  <Text style={styles.nextBtnText}>
                    {isScheduledScratchOffer ? 'Schedule Offer' : 'Publish Offer'}
                  </Text>
                )}
              </TouchableOpacity>
            </>
          ) : (
            <TouchableOpacity style={styles.nextBtn} onPress={next}>
              <Text style={styles.nextBtnText}>Next</Text>
              <MaterialCommunityIcons name="arrow-right" size={18} color="#fff" />
            </TouchableOpacity>
          )}
        </ScreenFooter>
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

            <Text style={styles.calendarHint}>
              {isScratchOfferMode && dateTarget === 'end' && startDateValue
                ? `End date must be within ${MAX_SCRATCH_OFFER_VALIDITY_DAYS} days from start. Gray dates cannot be selected.`
                : 'Gray dates are in the past and cannot be selected.'}
            </Text>

            <View style={styles.weekRow}>
              {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, dayIdx) => (
                <Text key={`${d}-${dayIdx}`} style={styles.weekDay}>{d}</Text>
              ))}
            </View>

            <View style={styles.calendarGrid}>
              {getMonthGrid(calendarMonth).map((d, idx) => {
                const isBlank = !d;
                const isPast = d ? normalizeDate(d) < calendarToday : false;
                const isToday = d ? normalizeDate(d).getTime() === calendarToday.getTime() : false;
                const isBeforeStart =
                  d && dateTarget === 'end' && startDateValue
                    ? normalizeDate(d) < normalizeDate(startDateValue)
                    : false;
                const maxEndDate =
                  isScratchOfferMode && dateTarget === 'end' && startDateValue
                    ? getMaxScratchOfferEndDate(startDateValue)
                    : null;
                const isAfterMax =
                  d && maxEndDate ? normalizeDate(d) > normalizeDate(maxEndDate) : false;
                const isUnavailable = isPast || isBeforeStart || isAfterMax;
                const isDisabled = isBlank || isUnavailable;

                return (
                  <TouchableOpacity
                    key={`${idx}-${d ? d.toISOString() : 'blank'}`}
                    disabled={isDisabled}
                    style={[
                      styles.calendarCell,
                      isBlank && styles.calendarCellBlank,
                      isPast && styles.calendarCellPast,
                      isBeforeStart && !isPast && styles.calendarCellBlocked,
                      isAfterMax && !isPast && styles.calendarCellBlocked,
                      isToday && !isUnavailable && styles.calendarCellToday,
                    ]}
                    onPress={() => d && selectDate(d)}
                  >
                    <Text
                      style={[
                        styles.calendarCellText,
                        isBlank && styles.calendarCellTextBlank,
                        isPast && styles.calendarCellTextPast,
                        isBeforeStart && !isPast && styles.calendarCellTextBlocked,
                        isAfterMax && !isPast && styles.calendarCellTextBlocked,
                        isToday && !isUnavailable && styles.calendarCellTextToday,
                      ]}
                    >
                      {d ? d.getDate() : ''}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.modalActionRow}>
              <TouchableOpacity style={styles.modalCancelBtn} onPress={() => setShowDateModal(false)}>
                <Text style={styles.modalCancelBtnText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <OfferPublishResultModal
        visible={publishResultVisible}
        pending={publishResultPending}
        offerTitle={publishResultTitle}
        onClose={() => resetToDashboard(navigation, 'HomeScreen')}
        onViewOffers={() => resetToDashboard(navigation, 'BannerScreen', 'offer')}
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
  headerTitle: { fontSize: 18, fontWeight: '800', color: '#1E1B4B' },
  headerDate: { marginTop: 2, fontSize: 11, fontWeight: '600', color: '#64748B' },
  helpBtn: {
    height: 34,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#DBEAFE',
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
    flexDirection: 'row',
    gap: 4,
  },
  helpBtnText: { color: '#2563EB', fontSize: 13, fontWeight: '700' },
  stepperRow: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
  },
  stepDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepDotDone: { backgroundColor: '#16A34A' },
  stepDotActive: { backgroundColor: colors.orange },
  stepNo: { fontSize: 11, color: '#64748B', fontWeight: '700' },
  stepNoActive: { color: colors.white },
  stepLine: { flex: 1, height: 2, backgroundColor: '#E2E8F0', marginHorizontal: 8 },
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
  rewardSection: { gap: 10, marginBottom: 4 },
  rewardSectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#64748B',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginTop: 4,
    marginBottom: 2,
  },
  rewardCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: '#E7ECF5',
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 12,
    backgroundColor: '#fff',
  },
  rewardDeleteBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rewardCardActive: { borderColor: '#3B82F6', backgroundColor: '#F8FBFF' },
  rewardIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rewardIconImage: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#F8FAFC',
  },
  rewardTitle: { fontSize: 15, fontWeight: '800', color: '#1E1B4B' },
  rewardDesc: { fontSize: 12, color: '#64748B', marginTop: 2, lineHeight: 17 },
  customAddCard: {
    borderStyle: 'dashed',
    borderColor: '#93C5FD',
    backgroundColor: '#EFF6FF',
  },
  customAddIcon: {
    backgroundColor: colors.primary,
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
    lineHeight: 16,
  },
  collapsibleHintWrap: {
    marginBottom: 4,
  },
  seeMoreText: {
    fontSize: 11,
    color: colors.primary,
    fontWeight: '700',
    marginTop: -2,
    marginBottom: 6,
  },
  winnerStepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: '#fff',
  },
  stepperBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  winnerLimitValueBtn: {
    minWidth: 56,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  winnerLimitInput: {
    minWidth: 56,
    height: 36,
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: 8,
    paddingHorizontal: 10,
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'center',
    paddingVertical: 0,
  },
  stepperValue: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'center',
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
    backgroundColor: colors.primary,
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
  scratchOptionActive: { borderColor: colors.primary, borderWidth: 2 },
  scratchImage: { width: 96, height: 96, backgroundColor: '#F1F5F9' },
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
  bannerSizeCompact: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#F8FAFC',
    alignSelf: 'flex-start',
  },
  bannerSizeCompactPreview: {
    width: 28,
    height: 28,
    borderRadius: 3,
    borderWidth: 1,
    borderColor: '#93C5FD',
    backgroundColor: '#DBEAFE',
  },
  bannerSizeCompactText: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '600',
  },
  previewHintText: {
    fontSize: 12,
    color: '#64748B',
    marginBottom: 4,
    lineHeight: 17,
  },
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
  phonePreviewOuter: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  phoneFrame: {
    width: PHONE_PREVIEW_WIDTH,
    borderRadius: 28,
    backgroundColor: '#111827',
    padding: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.18,
    shadowRadius: 16,
    elevation: 8,
  },
  phoneTopBar: {
    alignItems: 'center',
    paddingBottom: 6,
  },
  phoneSpeaker: {
    width: 56,
    height: 5,
    borderRadius: 3,
    backgroundColor: '#374151',
  },
  phoneScreen: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 12,
  },
  offerWidePreview: {
    width: '100%',
    aspectRatio: OFFER_IMAGE_ASPECT_RATIO,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: '#E5E7EB',
    position: 'relative',
  },
  offerWideImage: {
    width: '100%',
    height: '100%',
    position: 'absolute',
  },
  offerWideFallback: {
    backgroundColor: '#B91C1C',
  },
  phoneOfferTitle: {
    marginTop: 10,
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
  },
  phoneOfferMeta: {
    marginTop: 4,
    fontSize: 11,
    color: '#64748B',
    fontWeight: '600',
  },
  phoneHomeBar: {
    alignSelf: 'center',
    width: 96,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#4B5563',
    marginTop: 8,
  },
  phonePreviewCaption: {
    marginTop: 10,
    fontSize: 11,
    color: '#64748B',
    fontWeight: '600',
    textAlign: 'center',
  },
  sectionDivider: {
    height: 1,
    backgroundColor: '#E2E8F0',
    marginVertical: 16,
  },
  sectionHeading: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 4,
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
  fontBtnActive: { borderColor: colors.primary, backgroundColor: '#EFF6FF' },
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
    marginHorizontal: -16,
    paddingHorizontal: 16,
    gap: 12,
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
  draftBtn: {
    flex: 1,
    height: 50,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  draftBtnText: { color: colors.primaryDark, fontWeight: '800', fontSize: 14 },
  removeDraftBtn: {
    flex: 1,
    height: 50,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#FECACA',
    backgroundColor: '#FEF2F2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeDraftBtnText: { color: '#DC2626', fontWeight: '800', fontSize: 14 },
  nextBtn: {
    flex: 1.4,
    height: 50,
    borderRadius: 14,
    backgroundColor: '#2563EB',
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 6,
  },
  nextBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 15 },
  publishBtn: { backgroundColor: colors.orange },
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
  calendarNavBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F8FAFC',
  },
  calendarNavBtnDisabled: {
    backgroundColor: '#F1F5F9',
  },
  calendarTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#111827',
  },
  calendarHint: {
    fontSize: 11,
    color: '#94A3B8',
    textAlign: 'center',
    marginBottom: 8,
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
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    marginBottom: 4,
  },
  calendarCellBlank: {
    backgroundColor: 'transparent',
  },
  calendarCellPast: {
    backgroundColor: '#F1F5F9',
  },
  calendarCellBlocked: {
    backgroundColor: '#F8FAFC',
  },
  calendarCellToday: {
    borderWidth: 1.5,
    borderColor: colors.primary,
    backgroundColor: '#FFF7ED',
  },
  calendarCellText: {
    fontSize: 13,
    color: '#111827',
    fontWeight: '700',
  },
  calendarCellTextBlank: {
    color: 'transparent',
  },
  calendarCellTextPast: {
    color: '#94A3B8',
    textDecorationLine: 'line-through',
    fontWeight: '500',
  },
  calendarCellTextBlocked: {
    color: '#CBD5E1',
    fontWeight: '500',
  },
  calendarCellTextToday: {
    color: colors.primary,
    fontWeight: '800',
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
    backgroundColor: colors.primary,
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
