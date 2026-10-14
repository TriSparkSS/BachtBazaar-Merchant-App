import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import ScreenSafeArea from '../../../../components/ScreenSafeArea';
import ScreenFooter from '../../../../components/ScreenFooter';
import { useStickyFooterScrollPadding } from '../../../../helpers/safeArea';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useNavigation, useRoute } from '@react-navigation/native';
import { colors } from '../../../../helpers/styles';
import ScreenHeader from '../../../../components/ScreenHeader';
import TagSuggestionsEditor from '../../../../components/TagSuggestionsEditor';
import { appAlert } from '../../../../services/dialogService';
import { useAppContext } from '../../../../context/AppContext';
import {
  Category,
  createMerchantServiceFromSuggestionRequest,
  createMerchantServiceRequest,
  deleteMerchantServiceRequest,
  fetchCategoriesRequest,
  fetchServiceSuggestionsRequest,
  fetchSubcategoriesRequest,
  MerchantService,
  ServiceCatalogSuggestion,
  ServicePricingType,
  Subcategory,
  updateMerchantServiceRequest,
} from '../../../../services/merchantApi';
import { launchCamera, launchImageLibrary } from 'react-native-image-picker';
import { validateImageUnderOneMb } from '../../../../helpers/fileValidation';
import ImageResizer from 'react-native-image-resizer';
import {
  buildCategoryValidationMessage,
  filterSubcategoriesForShop,
  OBJECT_ID_REGEX,
  resolveCategoryIdFromDraft,
  resolveSubcategoryIdFromDraft,
} from '../../../../helpers/shopCategoryUtils';
import CatalogSpecificationsEditor from '../../../../components/CatalogSpecificationsEditor';
import {
  parseSpecificationsFromProduct,
  resolveSpecificationsForSubmit,
  type CatalogSpecification,
} from '../../../../helpers/catalogSpecificationsUtils';

type PickMode = 'camera' | 'gallery';
const MAX_SERVICE_IMAGES = 10;
const SUGGESTION_DEBOUNCE_MS = 350;
const MEDIA_BASE = 'https://bachatbazaar.tech';

const toAbsoluteMediaUrl = (value?: string) => {
  if (!value) return '';
  if (/^https?:\/\//i.test(value)) return value;
  return `${MEDIA_BASE}${value.startsWith('/') ? value : `/${value}`}`;
};

const PRICING_TYPES: { id: ServicePricingType; label: string }[] = [
  { id: 'fixed', label: 'Fixed' },
  { id: 'hourly', label: 'Hourly' },
  { id: 'variable', label: 'Variable' },
  { id: 'per_visit', label: 'Per visit' },
];

const GENDER_OPTIONS = [
  { id: 'male', label: 'Male' },
  { id: 'female', label: 'Female' },
  { id: 'other', label: 'Other' },
] as const;

const normalizeProviderGender = (value?: string): string => {
  const raw = (value || 'male').trim().toLowerCase();
  if (raw === 'female' || raw === 'other') return raw;
  return 'male';
};

const resolveIdValue = (value: any): string => {
  if (!value) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number') return String(value);
  if (Array.isArray(value)) return resolveIdValue(value[0]);
  if (typeof value?.id === 'string') return value.id;
  if (typeof value?._id === 'string') return value._id;
  if (typeof value?.value === 'string') return value.value;
  return '';
};

const resolveTextValue = (value: any): string => {
  if (!value) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number') return String(value);
  if (Array.isArray(value)) return resolveTextValue(value[0]);
  if (typeof value?.label === 'string') return value.label;
  if (typeof value?.name === 'string') return value.name;
  if (typeof value?.value === 'string') return value.value;
  return '';
};

const resolveImageUri = (value: any): string => {
  if (!value) return '';
  if (typeof value === 'string') return value;
  if (typeof value?.img?.data === 'string' && value.img.data.length > 0) {
    const mime = value?.contentType || 'image/jpeg';
    return `data:${mime};base64,${value.img.data}`;
  }
  if (typeof value?.data === 'string' && value.data.length > 0) {
    const mime = value?.contentType || 'image/jpeg';
    return `data:${mime};base64,${value.data}`;
  }
  if (typeof value?.uri === 'string') return value.uri;
  if (typeof value?.url === 'string') return value.url;
  if (typeof value?.path === 'string') return value.path;
  return '';
};

const initProviderFromService = (service?: MerchantService) => {
  const sp = service?.service_provider;
  const specialisationList = Array.isArray(sp?.specialisation) ? sp.specialisation.filter(Boolean) : [];
  return {
    name: sp?.name?.trim() || '',
    designation: sp?.designation?.trim() || '',
    experience: sp?.experience != null && Number.isFinite(sp.experience) ? String(sp.experience) : '',
    gender: normalizeProviderGender(sp?.gender),
    specialisation: specialisationList.join(', '),
    image: resolveImageUri(sp?.profile_image || sp?.provider_image),
  };
};

const AddServiceScreen = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { authToken, shopDraft } = useAppContext();
  const editingService = route?.params?.service as MerchantService | undefined;
  const isEditMode = Boolean(editingService?._id);
  const initialProvider = useMemo(() => initProviderFromService(editingService), [editingService]);

  const [name, setName] = useState(String(editingService?.name || ''));
  const [description, setDescription] = useState(String(editingService?.description || ''));
  const [categoryId, setCategoryId] = useState(resolveIdValue(editingService?.category_id) || shopDraft.categoryId || '');
  const [subcategoryId, setSubcategoryId] = useState(
    resolveIdValue(editingService?.subcategory_id) || shopDraft.subCategoryId || shopDraft.subCategory || '',
  );
  const [price, setPrice] = useState(String(editingService?.price ?? ''));
  const [discountedPrice, setDiscountedPrice] = useState(String(editingService?.discounted_price ?? ''));
  const [pricingType, setPricingType] = useState<ServicePricingType>(editingService?.pricing_type || 'fixed');
  const [thumbnail, setThumbnail] = useState(resolveImageUri(editingService?.thumbnail));
  const [images, setImages] = useState<string[]>(
    Array.isArray(editingService?.images)
      ? editingService.images.map((item) => resolveImageUri(item)).filter(Boolean)
      : [],
  );
  const [tagsText, setTagsText] = useState(Array.isArray(editingService?.tags) ? editingService.tags.join(', ') : '');
  const [specifications, setSpecifications] = useState<CatalogSpecification[]>(
    parseSpecificationsFromProduct((editingService as any)?.specifications),
  );
  const [specDraftKey, setSpecDraftKey] = useState('');
  const [specDraftValue, setSpecDraftValue] = useState('');
  const [isActive, setIsActive] = useState(editingService?.is_active ?? true);
  const [isFeatured, setIsFeatured] = useState(editingService?.is_featured ?? false);
  const [providerName, setProviderName] = useState(initialProvider.name);
  const [providerDesignation, setProviderDesignation] = useState(initialProvider.designation);
  const [providerExperience, setProviderExperience] = useState(initialProvider.experience);
  const [providerGender, setProviderGender] = useState(initialProvider.gender);
  const [providerSpecialisation, setProviderSpecialisation] = useState(initialProvider.specialisation);
  const [providerImage, setProviderImage] = useState(initialProvider.image);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const scrollBottomPadding = useStickyFooterScrollPadding();
  const [refreshing, setRefreshing] = useState(false);
  const [categories, setCategories] = useState<Category[]>([]);
  const [subcategories, setSubcategories] = useState<Subcategory[]>([]);
  const [selectedSuggestionId, setSelectedSuggestionId] = useState(resolveIdValue(editingService?.service_id) || '');
  const [nameSuggestions, setNameSuggestions] = useState<ServiceCatalogSuggestion[]>([]);
  const [isNameSuggestionsLoading, setIsNameSuggestionsLoading] = useState(false);
  const [showNameSuggestions, setShowNameSuggestions] = useState(false);
  const [suggestPanelOpen, setSuggestPanelOpen] = useState(false);
  const [suggestSearch, setSuggestSearch] = useState('');
  const [panelSuggestions, setPanelSuggestions] = useState<ServiceCatalogSuggestion[]>([]);
  const [isPanelSuggestionsLoading, setIsPanelSuggestionsLoading] = useState(false);
  const nameSuggestTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const panelSuggestTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const parsedTags = useMemo(
    () => tagsText.split(',').map((item) => item.trim()).filter(Boolean),
    [tagsText],
  );

  const clearSelectedSuggestion = useCallback(() => {
    setSelectedSuggestionId('');
  }, []);

  const applyCatalogSuggestion = useCallback((suggestion: ServiceCatalogSuggestion) => {
    setSelectedSuggestionId(suggestion._id);
    setName(suggestion.name || '');
    setDescription(suggestion.description || '');

    const nextCategoryId = resolveIdValue(suggestion.category_id);
    const nextSubcategoryId = resolveIdValue(suggestion.subcategory_id);
    if (nextCategoryId) setCategoryId(nextCategoryId);
    if (nextSubcategoryId) setSubcategoryId(nextSubcategoryId);

    if (suggestion.suggested_price != null && Number.isFinite(Number(suggestion.suggested_price))) {
      const suggested = String(suggestion.suggested_price);
      setPrice(suggested);
      setDiscountedPrice(suggested);
    }

    const thumb = toAbsoluteMediaUrl(suggestion.image || suggestion.thumbnail);
    if (thumb) {
      setThumbnail(thumb);
      setImages([thumb]);
    }

    setShowNameSuggestions(false);
    setNameSuggestions([]);
    setSuggestPanelOpen(false);
    setSuggestSearch('');
    setPanelSuggestions([]);
  }, []);

  const loadSuggestions = useCallback(
    async (query: string, target: 'name' | 'panel') => {
      if (!authToken || isEditMode) return;
      const trimmed = query.trim();
      if (trimmed.length < 1) {
        if (target === 'name') {
          setNameSuggestions([]);
          setShowNameSuggestions(false);
        } else {
          setPanelSuggestions([]);
        }
        return;
      }

      try {
        if (target === 'name') setIsNameSuggestionsLoading(true);
        else setIsPanelSuggestionsLoading(true);
        const response = await fetchServiceSuggestionsRequest(authToken, trimmed);
        const list = response.suggestions || [];
        if (target === 'name') {
          setNameSuggestions(list);
          setShowNameSuggestions(list.length > 0);
        } else {
          setPanelSuggestions(list);
        }
      } catch {
        if (target === 'name') setNameSuggestions([]);
        else setPanelSuggestions([]);
      } finally {
        if (target === 'name') setIsNameSuggestionsLoading(false);
        else setIsPanelSuggestionsLoading(false);
      }
    },
    [authToken, isEditMode],
  );

  useEffect(() => {
    if (isEditMode || !authToken) return undefined;
    if (nameSuggestTimerRef.current) clearTimeout(nameSuggestTimerRef.current);
    nameSuggestTimerRef.current = setTimeout(() => {
      void loadSuggestions(name, 'name');
    }, SUGGESTION_DEBOUNCE_MS);
    return () => {
      if (nameSuggestTimerRef.current) clearTimeout(nameSuggestTimerRef.current);
    };
  }, [authToken, isEditMode, loadSuggestions, name]);

  useEffect(() => {
    if (!suggestPanelOpen || isEditMode || !authToken) return undefined;
    if (panelSuggestTimerRef.current) clearTimeout(panelSuggestTimerRef.current);
    panelSuggestTimerRef.current = setTimeout(() => {
      void loadSuggestions(suggestSearch, 'panel');
    }, SUGGESTION_DEBOUNCE_MS);
    return () => {
      if (panelSuggestTimerRef.current) clearTimeout(panelSuggestTimerRef.current);
    };
  }, [authToken, isEditMode, loadSuggestions, suggestPanelOpen, suggestSearch]);

  const handleNameChange = (text: string) => {
    setName(text);
    clearSelectedSuggestion();
  };

  const handleDescriptionChange = (text: string) => {
    setDescription(text);
    clearSelectedSuggestion();
  };

  const selectedCategoryName = useMemo(() => {
    const matched = categories.find((cat) => cat._id === categoryId);
    return matched?.label || resolveTextValue(editingService?.category_id) || shopDraft.category || 'Not selected';
  }, [categories, categoryId, editingService?.category_id, shopDraft.category]);

  const selectedSubcategoryName = useMemo(() => {
    const matched = subcategories.find(
      (sub) => (sub._id || sub.value || sub.name || '') === subcategoryId,
    );
    return matched?.label || matched?.name || matched?.value || resolveTextValue(editingService?.subcategory_id) || shopDraft.subCategory || 'Not selected';
  }, [subcategories, subcategoryId, editingService?.subcategory_id, shopDraft.subCategory]);

  const resolvedCategoryId = useMemo(
    () => resolveCategoryIdFromDraft(categoryId, categories, shopDraft),
    [categoryId, categories, shopDraft],
  );

  const resolvedSubcategoryId = useMemo(
    () => resolveSubcategoryIdFromDraft(subcategoryId, subcategories, shopDraft),
    [subcategoryId, subcategories, shopDraft],
  );

  const formProgress = useMemo(() => {
    const checks = [
      Boolean(name.trim()),
      Boolean(description.trim()),
      Boolean(resolvedCategoryId),
      Boolean(resolvedSubcategoryId),
      Boolean(price.trim()),
      Boolean(selectedSuggestionId || thumbnail),
      Boolean(selectedSuggestionId || images.length),
      Boolean(providerName.trim() || selectedSuggestionId),
    ];
    return Math.round((checks.filter(Boolean).length / checks.length) * 100);
  }, [
    description,
    images.length,
    name,
    price,
    providerName,
    resolvedCategoryId,
    resolvedSubcategoryId,
    selectedSuggestionId,
    thumbnail,
  ]);

  useEffect(() => {
    const loadCategories = async () => {
      if (!authToken) return;
      try {
        const response = await fetchCategoriesRequest(authToken);
        const list = response?.categories || [];
        setCategories(list);
        if (shopDraft.categoryId && OBJECT_ID_REGEX.test(shopDraft.categoryId)) {
          if (categoryId !== shopDraft.categoryId) {
            setCategoryId(shopDraft.categoryId);
          }
        } else {
          const fromName = list.find(
            (cat) => (cat.label || '').trim().toLowerCase() === (shopDraft.category || '').trim().toLowerCase(),
          );
          if (fromName?._id && categoryId !== fromName._id) {
            setCategoryId(fromName._id);
          }
        }
      } catch (error: any) {
        appAlert('Category error', error?.message || 'Unable to load categories.');
      }
    };
    loadCategories();
  }, [authToken, shopDraft.categoryId, shopDraft.category, categoryId]);

  useEffect(() => {
    const loadSubcategories = async () => {
      if (!authToken || !resolvedCategoryId) {
        setSubcategories([]);
        return;
      }
      try {
        const response = await fetchSubcategoriesRequest(authToken, resolvedCategoryId);
        const list = filterSubcategoriesForShop(response?.subcategories || [], shopDraft);
        setSubcategories(list);

        const resolvedFromDraft = resolveSubcategoryIdFromDraft(subcategoryId, list, shopDraft);
        if (resolvedFromDraft && resolvedFromDraft !== subcategoryId) {
          setSubcategoryId(resolvedFromDraft);
        } else if (!subcategoryId && list.length) {
          setSubcategoryId(list[0]._id || '');
        } else if (
          subcategoryId &&
          !OBJECT_ID_REGEX.test(subcategoryId) &&
          !list.some((sub) => (sub._id || sub.value || sub.name || '') === subcategoryId)
        ) {
          setSubcategoryId(list[0]?._id || resolvedFromDraft || '');
        }
      } catch (error) {
        setSubcategories([]);
      }
    };
    loadSubcategories();
  }, [authToken, resolvedCategoryId, shopDraft, subcategoryId]);

  const pickSingleImage = async (mode: PickMode) => {
    const pickerFn = mode === 'camera' ? launchCamera : launchImageLibrary;
    const result = await pickerFn({
      mediaType: 'photo',
      selectionLimit: 1,
      quality: 1,
      includeBase64: false,
    });
    const asset = result.assets?.[0];
    if (!asset?.uri) return null;

    const normalizedImage = {
      uri: asset.uri,
      type: asset.type || 'image/jpeg',
      name: asset.fileName || `service-${Date.now()}.jpg`,
      fileSize: asset.fileSize,
    };
    const validation = validateImageUnderOneMb(normalizedImage);
    if (!validation.valid) {
      appAlert('Image too large', validation.message || 'Please select image less than 1 MB.');
      return null;
    }
    try {
      const resized = await ImageResizer.createResizedImage(asset.uri, 1280, 1280, 'JPEG', 75, 0);
      return resized.uri;
    } catch {
      return asset.uri;
    }
  };

  const addServiceImage = async (mode: PickMode) => {
    if (images.length >= MAX_SERVICE_IMAGES) {
      appAlert('Maximum images', `You can upload maximum ${MAX_SERVICE_IMAGES} service images.`);
      return;
    }
    const uri = await pickSingleImage(mode);
    if (!uri) return;
    setImages((prev) => [...prev, uri]);
  };

  const replaceServiceImage = async (index: number, mode: PickMode) => {
    const uri = await pickSingleImage(mode);
    if (!uri) return;
    setImages((prev) => prev.map((item, idx) => (idx === index ? uri : item)));
  };

  const removeServiceImage = (index: number) => {
    setImages((prev) => prev.filter((_, idx) => idx !== index));
  };

  const selectThumbnail = async (mode: PickMode) => {
    const uri = await pickSingleImage(mode);
    if (uri) setThumbnail(uri);
  };

  const selectProviderImage = async (mode: PickMode) => {
    const uri = await pickSingleImage(mode);
    if (uri) setProviderImage(uri);
  };

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      if (authToken) {
        const categoryResponse = await fetchCategoriesRequest(authToken);
        setCategories(categoryResponse?.categories || []);
        if (resolvedCategoryId) {
          const subcategoryResponse = await fetchSubcategoriesRequest(authToken, resolvedCategoryId);
          setSubcategories(subcategoryResponse?.subcategories || []);
        }
      }
    } finally {
      setRefreshing(false);
    }
  };

  const submit = async () => {
    if (!authToken) {
      appAlert('Session expired', 'Please login again.');
      return;
    }
    if (!name.trim() || !description.trim() || !resolvedCategoryId || !resolvedSubcategoryId) {
      const message = buildCategoryValidationMessage({
        name,
        description,
        categoryId: resolvedCategoryId,
        subcategoryId: resolvedSubcategoryId,
      });
      appAlert('Missing details', message || 'Please fill all required service details.');
      return;
    }
    if (!OBJECT_ID_REGEX.test(resolvedCategoryId) || !OBJECT_ID_REGEX.test(resolvedSubcategoryId)) {
      appAlert('Invalid category', 'Category or subcategory is invalid.');
      return;
    }

    const priceNo = Number(price);
    if (!Number.isFinite(priceNo) || priceNo <= 0) {
      appAlert('Invalid price', 'Please enter valid price.');
      return;
    }

    const discountRaw = discountedPrice.trim();
    let discountNo = priceNo;
    if (discountRaw) {
      discountNo = Number(discountRaw);
      if (!Number.isFinite(discountNo) || discountNo <= 0 || discountNo > priceNo) {
        appAlert('Invalid offer price', 'Offer price must be greater than 0 and not above base price.');
        return;
      }
    }

    if (!selectedSuggestionId) {
      if (!thumbnail.trim()) {
        appAlert('Missing thumbnail', 'Please select thumbnail image.');
        return;
      }
      if (!images.length) {
        appAlert('Missing images', 'Please add at least one service image.');
        return;
      }
    }

    const specResult = resolveSpecificationsForSubmit(specifications, specDraftKey, specDraftValue);
    if (specResult.error) {
      appAlert('Specifications', specResult.error);
      return;
    }

    const payload = {
      merchant_id: editingService?.merchant_id,
      name: name.trim(),
      description: description.trim(),
      category_id: [resolvedCategoryId],
      subcategory_id: [resolvedSubcategoryId],
      service_id: resolveIdValue(editingService?.service_id) || selectedSuggestionId || undefined,
      price: priceNo,
      discounted_price: discountNo,
      pricing_type: pricingType,
      thumbnail: thumbnail.trim(),
      images,
      tags: parsedTags,
      specifications: specResult.specs,
      is_active: isActive,
      is_featured: isFeatured,
      provider_name: providerName.trim(),
      provider_designation: providerDesignation.trim(),
      provider_experience: providerExperience.trim(),
      provider_gender: normalizeProviderGender(providerGender),
      provider_specialisation: providerSpecialisation.trim(),
      provider_image: providerImage.trim(),
    };

    try {
      setIsSubmitting(true);
      if (isEditMode && editingService?._id) {
        await updateMerchantServiceRequest(authToken, editingService._id, payload);
      } else if (selectedSuggestionId) {
        await createMerchantServiceFromSuggestionRequest(authToken, {
          service_id: selectedSuggestionId,
          price: priceNo,
          discounted_price: discountRaw ? discountNo : undefined,
          pricing_type: pricingType,
          provider_name: providerName.trim(),
          provider_designation: providerDesignation.trim(),
          provider_experience: providerExperience.trim(),
          provider_gender: normalizeProviderGender(providerGender),
          provider_specialisation: providerSpecialisation.trim(),
          provider_image: providerImage.trim(),
          tags: parsedTags,
          is_active: isActive,
          is_featured: isFeatured,
        });
      } else {
        await createMerchantServiceRequest(authToken, payload);
      }
      appAlert('Success', isEditMode ? 'Service updated successfully.' : 'Service added successfully.', [
        { text: 'OK', onPress: () => navigation.goBack() },
      ]);
    } catch (error: any) {
      appAlert(isEditMode ? 'Update failed' : 'Create failed', error?.message || 'Unable to save service now.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = () => {
    if (!authToken || !editingService?._id) {
      appAlert('Invalid service', 'Unable to delete this service.');
      return;
    }
    appAlert('Delete service', 'Are you sure you want to delete this service?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            setIsSubmitting(true);
            await deleteMerchantServiceRequest(authToken, editingService._id as string);
            appAlert('Deleted', 'Service deleted successfully.', [
              { text: 'OK', onPress: () => navigation.goBack() },
            ]);
          } catch (error: any) {
            appAlert('Delete failed', error?.message || 'Unable to delete service right now.');
          } finally {
            setIsSubmitting(false);
          }
        },
      },
    ]);
  };

  return (
    <ScreenSafeArea style={styles.container} edges={['top']}>
      <ScreenHeader
        title={isEditMode ? 'Edit Service' : 'Add Service'}
        subtitle={isEditMode ? 'Update listing details' : 'Catalog suggestion or manual service'}
        rightElement={
          !isEditMode ? (
            <View style={styles.headerActions}>
              <TouchableOpacity
                style={styles.suggestHeaderBtn}
                onPress={() => {
                  setSuggestPanelOpen(true);
                  setSuggestSearch(name.trim());
                }}
              >
                <MaterialCommunityIcons name="lightbulb-on-outline" size={16} color={colors.primaryDark} />
                <Text style={styles.suggestHeaderBtnText}>Suggest</Text>
              </TouchableOpacity>
              <View style={styles.progressBadge}>
                <Text style={styles.progressBadgeText}>{formProgress}%</Text>
              </View>
            </View>
          ) : undefined
        }
      />

      {!isEditMode ? (
        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${formProgress}%` }]} />
        </View>
      ) : null}

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={[styles.scrollContent, { paddingBottom: scrollBottomPadding }]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        >
          {!isEditMode ? (
            <View style={styles.heroCard}>
              <MaterialCommunityIcons name="briefcase-outline" size={26} color={colors.primary} />
              <View style={styles.heroBody}>
                <Text style={styles.heroTitle}>List a service</Text>
                <Text style={styles.heroText}>
                  Type a name to see catalog matches, or fill the form manually with photos, tags, and provider details.
                </Text>
              </View>
            </View>
          ) : null}

        <View style={styles.card}>
          <Text style={styles.cardSectionTitle}>Basic information</Text>
          <Field
            label="Service Name"
            value={name}
            onChangeText={handleNameChange}
            onFocus={() => {
              if (nameSuggestions.length) setShowNameSuggestions(true);
            }}
            placeholder="Start typing to search catalog…"
          />
          {!isEditMode && (showNameSuggestions || isNameSuggestionsLoading) ? (
            <View style={styles.suggestionList}>
              {isNameSuggestionsLoading ? (
                <ActivityIndicator size="small" color={colors.primary} style={styles.suggestionLoader} />
              ) : null}
              {nameSuggestions.map((item) => (
                <TouchableOpacity
                  key={item._id}
                  style={styles.suggestionRow}
                  activeOpacity={0.85}
                  onPress={() => applyCatalogSuggestion(item)}
                >
                  {item.image || item.thumbnail ? (
                    <Image
                      source={{ uri: toAbsoluteMediaUrl(item.image || item.thumbnail) }}
                      style={styles.suggestionThumb}
                    />
                  ) : (
                    <View style={[styles.suggestionThumb, styles.suggestionThumbPlaceholder]}>
                      <MaterialCommunityIcons name="hammer-wrench" size={18} color="#94A3B8" />
                    </View>
                  )}
                  <View style={styles.suggestionBody}>
                    <Text style={styles.suggestionName} numberOfLines={1}>
                      {item.name}
                    </Text>
                    <Text style={styles.suggestionMeta} numberOfLines={1}>
                      {item.description || 'Catalog service'}
                    </Text>
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          ) : null}
          {selectedSuggestionId ? (
            <View style={styles.suggestionAppliedPill}>
              <MaterialCommunityIcons name="check-decagram" size={16} color="#166534" />
              <Text style={styles.suggestionAppliedText}>
                Catalog service selected — image comes from master list. Adjust price, provider, tags, then publish.
              </Text>
              <TouchableOpacity onPress={clearSelectedSuggestion} hitSlop={8}>
                <Text style={styles.clearSuggestionText}>Clear</Text>
              </TouchableOpacity>
            </View>
          ) : null}
          <Field label="Description" value={description} onChangeText={handleDescriptionChange} placeholder="Service description" multiline />

          <ReadonlyField label="Category" value={selectedCategoryName} />
          <ReadonlyField label="Subcategory" value={selectedSubcategoryName} />
          {!!subcategories.length && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipWrap}>
              {subcategories.map((sub) => {
                const subId = sub._id || sub.value || sub.name || '';
                const subLabel = sub.label || sub.name || sub.value || 'Subcategory';
                return (
                  <TouchableOpacity
                    key={`${subId}-${subLabel}`}
                    style={[styles.chip, resolvedSubcategoryId === subId && styles.chipActive]}
                    onPress={() => setSubcategoryId(subId)}
                  >
                    <Text style={[styles.chipText, resolvedSubcategoryId === subId && styles.chipTextActive]}>{subLabel}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          )}

          <Text style={styles.cardSectionTitle}>Pricing</Text>
          <View style={styles.pricingTypeRow}>
            {PRICING_TYPES.map((type) => {
              const active = pricingType === type.id;
              return (
                <TouchableOpacity
                  key={type.id}
                  style={[styles.pricingChip, active && styles.pricingChipActive]}
                  onPress={() => setPricingType(type.id)}
                >
                  <Text style={[styles.pricingChipText, active && styles.pricingChipTextActive]}>{type.label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
          <Field label="Base price" prefix="₹" value={price} onChangeText={setPrice} placeholder="2500" keyboardType="numeric" />
          <Field label="Offer price (optional)" prefix="₹" value={discountedPrice} onChangeText={setDiscountedPrice} placeholder="1999" keyboardType="numeric" />

          <Text style={styles.groupTitle}>Service provider</Text>
          <View style={styles.fieldWrap}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.fieldLabel}>Provider photo</Text>
              {providerImage ? (
                <TouchableOpacity onPress={() => setProviderImage('')}>
                  <Text style={styles.clearText}>Remove</Text>
                </TouchableOpacity>
              ) : null}
            </View>
            <View style={styles.imagePickerRow}>
              <TouchableOpacity style={styles.imagePickerBtn} onPress={() => selectProviderImage('camera')}>
                <MaterialCommunityIcons name="camera-outline" size={16} color={colors.primary} />
                <Text style={styles.imagePickerText}>Camera</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.imagePickerBtn} onPress={() => selectProviderImage('gallery')}>
                <MaterialCommunityIcons name="image-outline" size={16} color={colors.primary} />
                <Text style={styles.imagePickerText}>Gallery</Text>
              </TouchableOpacity>
            </View>
            {providerImage ? (
              <Image source={{ uri: providerImage }} style={styles.providerPhotoPreview} />
            ) : (
              <Text style={styles.manualMediaHint}>Add a photo of the person who will deliver this service.</Text>
            )}
          </View>
          <Field label="Provider name" value={providerName} onChangeText={setProviderName} placeholder="Full name" />
          <Field label="Designation" value={providerDesignation} onChangeText={setProviderDesignation} placeholder="Specialist title" />
          <Field label="Experience (years)" value={providerExperience} onChangeText={setProviderExperience} placeholder="5" keyboardType="numeric" />
          <View style={styles.fieldWrap}>
            <Text style={styles.fieldLabel}>Gender</Text>
            <View style={styles.genderRow}>
              {GENDER_OPTIONS.map((opt) => {
                const active = providerGender === opt.id;
                return (
                  <TouchableOpacity
                    key={opt.id}
                    style={[styles.genderChip, active && styles.genderChipActive]}
                    onPress={() => setProviderGender(opt.id)}
                  >
                    <Text style={[styles.genderChipText, active && styles.genderChipTextActive]}>{opt.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
          <Field label="Specialisation" value={providerSpecialisation} onChangeText={setProviderSpecialisation} placeholder="Skills & focus areas" multiline />

          <View style={styles.fieldWrap}>
            <CatalogSpecificationsEditor
              specifications={specifications}
              onChange={setSpecifications}
              onDraftChange={(draftKey, draftValue) => {
                setSpecDraftKey(draftKey);
                setSpecDraftValue(draftValue);
              }}
              hint="Add fixed service details (both fields required per row)."
            />
          </View>

          {selectedSuggestionId ? (
            <Text style={styles.manualMediaHint}>
              Thumbnail is taken from the catalog entry. Clear the suggestion above to upload your own photos.
            </Text>
          ) : null}

          <View style={[styles.fieldWrap, selectedSuggestionId && styles.fieldDisabled]}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.fieldLabel}>Background Image (Thumbnail)</Text>
              {thumbnail ? (
                <TouchableOpacity onPress={() => setThumbnail('')}>
                  <Text style={styles.clearText}>Remove</Text>
                </TouchableOpacity>
              ) : null}
            </View>
            <View style={styles.imagePickerRow}>
              <TouchableOpacity
                style={styles.imagePickerBtn}
                disabled={Boolean(selectedSuggestionId)}
                onPress={() => selectThumbnail('camera')}
              >
                <MaterialCommunityIcons name="camera-outline" size={16} color={colors.primary} />
                <Text style={styles.imagePickerText}>Camera</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.imagePickerBtn}
                disabled={Boolean(selectedSuggestionId)}
                onPress={() => selectThumbnail('gallery')}
              >
                <MaterialCommunityIcons name="image-outline" size={16} color={colors.primary} />
                <Text style={styles.imagePickerText}>Gallery</Text>
              </TouchableOpacity>
            </View>
            {thumbnail ? <Image source={{ uri: thumbnail }} style={styles.thumbnailPreview} /> : null}
          </View>

          <View style={[styles.fieldWrap, selectedSuggestionId && styles.fieldDisabled]}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.fieldLabel}>Service Images</Text>
              <Text style={styles.countHint}>{images.length}/{MAX_SERVICE_IMAGES}</Text>
            </View>
            <View style={styles.imagePickerRow}>
              <TouchableOpacity
                style={styles.imagePickerBtn}
                disabled={Boolean(selectedSuggestionId)}
                onPress={() => addServiceImage('camera')}
              >
                <MaterialCommunityIcons name="camera-plus-outline" size={16} color={colors.primary} />
                <Text style={styles.imagePickerText}>Add Camera</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.imagePickerBtn}
                disabled={Boolean(selectedSuggestionId)}
                onPress={() => addServiceImage('gallery')}
              >
                <MaterialCommunityIcons name="image-plus-outline" size={16} color={colors.primary} />
                <Text style={styles.imagePickerText}>Add Gallery</Text>
              </TouchableOpacity>
            </View>
            {!!images.length && (
              <View style={styles.previewGrid}>
                {images.map((uri, index) => (
                  <View key={`${uri}-${index}`} style={styles.previewCard}>
                    <Image source={{ uri }} style={styles.previewImage} />
                    <View style={styles.previewActions}>
                      <TouchableOpacity style={styles.smallActionBtn} onPress={() => replaceServiceImage(index, 'gallery')}>
                        <MaterialCommunityIcons name="pencil-outline" size={14} color={colors.white} />
                      </TouchableOpacity>
                      <TouchableOpacity style={[styles.smallActionBtn, styles.deleteBtn]} onPress={() => removeServiceImage(index)}>
                        <MaterialCommunityIcons name="trash-can-outline" size={14} color={colors.white} />
                      </TouchableOpacity>
                    </View>
                  </View>
                ))}
              </View>
            )}
          </View>

          <Text style={styles.cardSectionTitle}>Tags & discovery</Text>
          <TagSuggestionsEditor
            authToken={authToken}
            categoryId={resolvedCategoryId}
            subcategoryId={resolvedSubcategoryId}
            value={tagsText}
            onChangeText={setTagsText}
            label="Tags"
            placeholder="cleaning, home service, ac repair"
          />

          <Text style={styles.cardSectionTitle}>Visibility</Text>
          <Toggle label="Active service" value={isActive} onToggle={() => setIsActive((v) => !v)} />
          <Toggle label="Featured service" value={isFeatured} onToggle={() => setIsFeatured((v) => !v)} />

          {isEditMode ? (
            <TouchableOpacity style={styles.deleteServiceBtn} onPress={handleDelete} disabled={isSubmitting}>
              <MaterialCommunityIcons name="trash-can-outline" size={18} color="#DC2626" />
              <Text style={styles.deleteServiceText}>Delete Service</Text>
            </TouchableOpacity>
          ) : null}
        </View>
        </ScrollView>

        <ScreenFooter>
          <TouchableOpacity style={styles.submitButton} onPress={submit} disabled={isSubmitting}>
            {isSubmitting ? (
              <ActivityIndicator color={colors.white} />
            ) : (
              <>
                <MaterialCommunityIcons
                  name={isEditMode ? 'content-save-check-outline' : 'check-circle-outline'}
                  size={20}
                  color={colors.white}
                />
                <Text style={styles.submitButtonText}>
                  {isEditMode ? 'Save changes' : selectedSuggestionId ? 'Publish from catalog' : 'Publish service'}
                </Text>
              </>
            )}
          </TouchableOpacity>
        </ScreenFooter>
      </KeyboardAvoidingView>

      <Modal visible={suggestPanelOpen} transparent animationType="slide" onRequestClose={() => setSuggestPanelOpen(false)}>
        <Pressable style={styles.suggestModalBackdrop} onPress={() => setSuggestPanelOpen(false)} />
        <View style={styles.suggestModalSheet}>
          <View style={styles.suggestModalHeader}>
            <Text style={styles.suggestModalTitle}>Suggest service</Text>
            <TouchableOpacity onPress={() => setSuggestPanelOpen(false)} hitSlop={10}>
              <MaterialCommunityIcons name="close" size={22} color="#64748B" />
            </TouchableOpacity>
          </View>
          <Text style={styles.suggestModalSub}>Search the master catalog and auto-fill your form.</Text>
          <View style={styles.suggestSearchWrap}>
            <MaterialCommunityIcons name="magnify" size={20} color="#64748B" />
            <TextInput
              style={styles.suggestSearchInput}
              value={suggestSearch}
              onChangeText={setSuggestSearch}
              placeholder="Type service name..."
              placeholderTextColor="#94A3B8"
              autoFocus
            />
          </View>
          {isPanelSuggestionsLoading ? (
            <ActivityIndicator size="small" color={colors.primary} style={styles.suggestionLoader} />
          ) : null}
          <ScrollView style={styles.suggestModalList} keyboardShouldPersistTaps="handled">
            {panelSuggestions.map((item) => (
              <TouchableOpacity
                key={`panel-${item._id}`}
                style={styles.suggestionRow}
                activeOpacity={0.85}
                onPress={() => applyCatalogSuggestion(item)}
              >
                {item.image || item.thumbnail ? (
                  <Image source={{ uri: toAbsoluteMediaUrl(item.image || item.thumbnail) }} style={styles.suggestionThumb} />
                ) : (
                  <View style={[styles.suggestionThumb, styles.suggestionThumbPlaceholder]}>
                    <MaterialCommunityIcons name="hammer-wrench" size={18} color="#94A3B8" />
                  </View>
                )}
                <View style={styles.suggestionBody}>
                  <Text style={styles.suggestionName} numberOfLines={1}>
                    {item.name}
                  </Text>
                  <Text style={styles.suggestionMeta} numberOfLines={2}>
                    {item.description || 'Catalog suggestion'}
                  </Text>
                </View>
              </TouchableOpacity>
            ))}
            {!isPanelSuggestionsLoading && suggestSearch.trim().length >= 1 && panelSuggestions.length === 0 ? (
              <Text style={styles.suggestEmptyText}>No suggestions for “{suggestSearch.trim()}”.</Text>
            ) : null}
            {!isPanelSuggestionsLoading && suggestSearch.trim().length < 1 ? (
              <Text style={styles.suggestEmptyText}>Start typing to see related catalog services.</Text>
            ) : null}
          </ScrollView>
        </View>
      </Modal>
    </ScreenSafeArea>
  );
};

const Field = ({
  label,
  value,
  onChangeText,
  onFocus,
  placeholder,
  multiline = false,
  keyboardType = 'default',
  prefix,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  onFocus?: () => void;
  placeholder: string;
  multiline?: boolean;
  keyboardType?: 'default' | 'numeric';
  prefix?: string;
}) => (
  <View style={styles.fieldWrap}>
    <Text style={styles.fieldLabel}>{label}</Text>
    <View style={[styles.inputWrap, multiline && styles.inputWrapMultiline]}>
      {prefix ? <Text style={styles.inputPrefix}>{prefix}</Text> : null}
      <TextInput
        style={[styles.input, multiline && styles.inputMultiline, prefix ? styles.inputWithPrefix : null]}
        value={value}
        onChangeText={onChangeText}
        onFocus={onFocus}
        placeholder={placeholder}
        placeholderTextColor={colors.lighterGray}
        multiline={multiline}
        keyboardType={keyboardType}
        textAlignVertical={multiline ? 'top' : 'center'}
      />
    </View>
  </View>
);

const ReadonlyField = ({ label, value }: { label: string; value: string }) => (
  <View style={styles.fieldWrap}>
    <Text style={styles.fieldLabel}>{label}</Text>
    <View style={styles.readonlyWrap}>
      <Text style={styles.readonlyText}>{value || '-'}</Text>
    </View>
  </View>
);

const Toggle = ({ label, value, onToggle }: { label: string; value: boolean; onToggle: () => void }) => (
  <TouchableOpacity style={styles.toggleRow} onPress={onToggle}>
    <Text style={styles.toggleLabel}>{label}</Text>
    <View style={[styles.togglePill, value && styles.togglePillActive]}>
      <View style={[styles.toggleDot, value && styles.toggleDotActive]} />
    </View>
  </TouchableOpacity>
);

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F4F7FB' },
  flex: { flex: 1 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  suggestHeaderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 32,
    paddingHorizontal: 10,
    borderRadius: 999,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  suggestHeaderBtnText: { fontSize: 12, fontWeight: '800', color: colors.primaryDark },
  progressBadge: {
    minWidth: 48,
    height: 32,
    borderRadius: 999,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  progressBadgeText: { fontSize: 12, fontWeight: '800', color: colors.primaryDark },
  progressTrack: { height: 4, backgroundColor: '#E2E8F0' },
  progressFill: { height: '100%', backgroundColor: colors.primary },
  scrollContent: { padding: 16, gap: 12 },
  heroCard: {
    flexDirection: 'row',
    gap: 12,
    backgroundColor: '#EFF6FF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    marginBottom: 4,
  },
  heroBody: { flex: 1 },
  heroTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
  heroText: { fontSize: 12, lineHeight: 18, color: '#475569', marginTop: 4 },
  card: {
    backgroundColor: colors.white,
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: '#EEF2F7',
  },
  chipWrap: {
    gap: 8,
    paddingBottom: 8,
    marginTop: -4,
    marginBottom: 10,
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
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
    fontWeight: '600',
  },
  chipTextActive: {
    color: '#1D4ED8',
  },
  fieldWrap: { marginBottom: 12 },
  cardSectionTitle: { fontSize: 14, fontWeight: '800', color: '#0F172A', marginBottom: 10, marginTop: 6 },
  groupTitle: { fontSize: 14, fontWeight: '800', color: '#0F172A', marginBottom: 8, marginTop: 4 },
  fieldLabel: { fontSize: 12, color: '#334155', fontWeight: '700', marginBottom: 6 },
  fieldDisabled: { opacity: 0.55 },
  manualMediaHint: { fontSize: 12, color: '#64748B', marginBottom: 8, lineHeight: 17 },
  pricingTypeRow: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  pricingChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
  },
  pricingChipActive: { borderColor: colors.primary, backgroundColor: '#EFF6FF' },
  pricingChipText: { fontSize: 12, fontWeight: '700', color: '#64748B' },
  pricingChipTextActive: { color: colors.primary },
  tagPreviewWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  tagChip: {
    backgroundColor: '#EFF6FF',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  tagChipText: { fontSize: 12, fontWeight: '700', color: colors.primaryDark },
  tagHint: { fontSize: 12, color: '#94A3B8', marginBottom: 8 },
  suggestionList: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    backgroundColor: '#fff',
    overflow: 'hidden',
    marginBottom: 8,
  },
  suggestionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  suggestionThumb: { width: 44, height: 44, borderRadius: 10, backgroundColor: '#F8FAFC' },
  suggestionThumbPlaceholder: { alignItems: 'center', justifyContent: 'center' },
  suggestionBody: { flex: 1 },
  suggestionName: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
  suggestionMeta: { fontSize: 12, color: '#64748B' },
  suggestionLoader: { paddingVertical: 10 },
  suggestionAppliedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#ECFDF3',
    borderColor: '#BBF7D0',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 8,
  },
  suggestionAppliedText: { flex: 1, fontSize: 12, color: '#166534', fontWeight: '600', lineHeight: 17 },
  clearSuggestionText: { fontSize: 12, fontWeight: '800', color: '#15803d' },
  suggestModalBackdrop: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.45)' },
  suggestModalSheet: {
    maxHeight: '72%',
    backgroundColor: '#fff',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 20,
  },
  suggestModalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  suggestModalTitle: { fontSize: 17, fontWeight: '800', color: '#0F172A' },
  suggestModalSub: { fontSize: 13, color: '#64748B', marginTop: 6, marginBottom: 12 },
  suggestSearchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: '#F8FAFC',
    marginBottom: 8,
  },
  suggestSearchInput: { flex: 1, fontSize: 15, color: '#0F172A', padding: 0 },
  suggestModalList: { marginTop: 4 },
  suggestEmptyText: { textAlign: 'center', color: '#64748B', fontSize: 13, paddingVertical: 20 },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    backgroundColor: '#FCFCFD',
  },
  inputWrapMultiline: { alignItems: 'flex-start' },
  inputPrefix: {
    marginLeft: 12,
    fontSize: 15,
    fontWeight: '700',
    color: '#64748B',
  },
  input: {
    flex: 1,
    height: 46,
    paddingHorizontal: 12,
    color: '#0F172A',
    backgroundColor: 'transparent',
  },
  inputWithPrefix: { paddingLeft: 8 },
  inputMultiline: { minHeight: 90, paddingTop: 10, height: undefined },
  readonlyWrap: {
    minHeight: 46,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 12,
    justifyContent: 'center',
    backgroundColor: '#F8FAFC',
  },
  readonlyText: { color: '#334155', fontWeight: '600' },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  clearText: {
    color: '#DC2626',
    fontWeight: '700',
    fontSize: 12,
  },
  countHint: {
    color: '#64748B',
    fontWeight: '700',
    fontSize: 12,
  },
  imagePickerRow: {
    flexDirection: 'row',
    gap: 10,
  },
  imagePickerBtn: {
    flex: 1,
    height: 42,
    borderRadius: 10,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#93C5FD',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  imagePickerText: {
    fontSize: 12,
    color: '#1D4ED8',
    fontWeight: '700',
  },
  providerPhotoPreview: {
    marginTop: 10,
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: '#F1F5F9',
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  genderRow: { flexDirection: 'row', gap: 8, marginTop: 8 },
  genderChip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
  },
  genderChipActive: { borderColor: colors.primary, backgroundColor: '#EFF6FF' },
  genderChipText: { fontSize: 13, fontWeight: '600', color: '#64748B' },
  genderChipTextActive: { color: colors.primary },
  thumbnailPreview: {
    marginTop: 10,
    width: '100%',
    height: 150,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
  },
  previewGrid: {
    marginTop: 10,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  previewCard: {
    width: '31%',
    aspectRatio: 1,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: '#F1F5F9',
    position: 'relative',
  },
  previewImage: {
    width: '100%',
    height: '100%',
  },
  previewActions: {
    position: 'absolute',
    right: 6,
    bottom: 6,
    flexDirection: 'row',
    gap: 6,
  },
  smallActionBtn: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  deleteBtn: {
    backgroundColor: 'rgba(220, 38, 38, 0.85)',
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
  },
  toggleLabel: { color: '#334155', fontSize: 13, fontWeight: '600' },
  togglePill: {
    width: 46,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#CBD5E1',
    padding: 3,
    justifyContent: 'center',
  },
  togglePillActive: { backgroundColor: '#93C5FD' },
  toggleDot: { width: 20, height: 20, borderRadius: 10, backgroundColor: '#FFFFFF' },
  toggleDotActive: { transform: [{ translateX: 20 }], backgroundColor: colors.primary },
  submitButton: {
    backgroundColor: colors.primary,
    height: 50,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  submitButtonText: { color: colors.white, fontWeight: '700', fontSize: 14 },
  deleteServiceBtn: {
    marginTop: 10,
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#FECACA',
    backgroundColor: '#FEF2F2',
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  deleteServiceText: {
    color: '#DC2626',
    fontWeight: '700',
    fontSize: 14,
  },
});

export default AddServiceScreen;
