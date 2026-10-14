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
import ProductBoxIcon from '../../../../assets/icons/product-box.svg';
import ProductPriceIcon from '../../../../assets/icons/product-price.svg';
import ProductCameraIcon from '../../../../assets/icons/product-camera.svg';
import ProductTagIcon from '../../../../assets/icons/product-tag.svg';
import ProductSettingsIcon from '../../../../assets/icons/product-settings.svg';
import ProductCategoryIcon from '../../../../assets/icons/product-category.svg';
import { useAppContext } from '../../../../context/AppContext';
import { appAlert } from '../../../../services/dialogService';
import {
  createMerchantProductRequest,
  createMerchantProductFromSuggestionRequest,
  deleteMerchantProductWithOfferCheckRequest,
  fetchProductSuggestionsRequest,
  ProductCatalogSuggestion,
  fetchCategoriesRequest,
  fetchSubcategoriesRequest,
  Category,
  MerchantProduct,
  Subcategory,
  updateMerchantProductRequest,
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

const MAX_PRODUCT_IMAGES = 10;
const SUGGESTION_DEBOUNCE_MS = 350;
const MEDIA_BASE = 'https://bachatbazaar.tech';

const toAbsoluteMediaUrl = (value?: string) => {
  if (!value) return '';
  if (/^https?:\/\//i.test(value)) return value;
  return `${MEDIA_BASE}${value.startsWith('/') ? value : `/${value}`}`;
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

const AddProductScreen = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { authToken, shopDraft } = useAppContext();
  const editingProduct = route?.params?.product as MerchantProduct | undefined;
  const isEditMode = Boolean(editingProduct?._id);

  const [name, setName] = useState(String(editingProduct?.name || ''));
  const [description, setDescription] = useState(String(editingProduct?.description || ''));
  const [categoryId, setCategoryId] = useState(
    resolveIdValue(editingProduct?.category_id) || shopDraft.categoryId || '',
  );
  const [subcategoryId, setSubcategoryId] = useState(
    resolveIdValue(editingProduct?.subcategory_id) || shopDraft.subCategoryId || shopDraft.subCategory || '',
  );
  const [price, setPrice] = useState(String(editingProduct?.price ?? ''));
  const [discountedPrice, setDiscountedPrice] = useState(String(editingProduct?.discounted_price ?? ''));
  const [stock, setStock] = useState(String(editingProduct?.stock ?? ''));
  const [sku, setSku] = useState(String(editingProduct?.sku || ''));
  const [thumbnail, setThumbnail] = useState(resolveImageUri(editingProduct?.thumbnail));
  const [images, setImages] = useState<string[]>(
    Array.isArray(editingProduct?.images)
      ? editingProduct.images.map((item) => resolveImageUri(item)).filter(Boolean)
      : [],
  );
  const [tagsText, setTagsText] = useState(Array.isArray(editingProduct?.tags) ? editingProduct.tags.join(', ') : '');
  const [specifications, setSpecifications] = useState<CatalogSpecification[]>(
    parseSpecificationsFromProduct((editingProduct as any)?.specifications),
  );
  const [specDraftKey, setSpecDraftKey] = useState('');
  const [specDraftValue, setSpecDraftValue] = useState('');
  const [isActive, setIsActive] = useState(editingProduct?.is_active ?? true);
  const [isFeatured, setIsFeatured] = useState(editingProduct?.is_featured ?? false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const scrollBottomPadding = useStickyFooterScrollPadding();
  const [refreshing, setRefreshing] = useState(false);
  const [categories, setCategories] = useState<Category[]>([]);
  const [subcategories, setSubcategories] = useState<Subcategory[]>([]);
  const [selectedSuggestionId, setSelectedSuggestionId] = useState('');
  const [nameSuggestions, setNameSuggestions] = useState<ProductCatalogSuggestion[]>([]);
  const [isNameSuggestionsLoading, setIsNameSuggestionsLoading] = useState(false);
  const [showNameSuggestions, setShowNameSuggestions] = useState(false);
  const [suggestPanelOpen, setSuggestPanelOpen] = useState(false);
  const [suggestSearch, setSuggestSearch] = useState('');
  const [panelSuggestions, setPanelSuggestions] = useState<ProductCatalogSuggestion[]>([]);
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

  const applyCatalogSuggestion = useCallback((suggestion: ProductCatalogSuggestion) => {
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

    const thumb = toAbsoluteMediaUrl(suggestion.thumbnail);
    if (thumb) {
      setThumbnail(thumb);
    }

    const gallery = (suggestion.images || []).map((item) => toAbsoluteMediaUrl(item)).filter(Boolean);
    if (gallery.length) {
      setImages(gallery.slice(0, MAX_PRODUCT_IMAGES));
    } else if (thumb) {
      setImages([thumb]);
    }

    if (Array.isArray(suggestion.tags) && suggestion.tags.length) {
      setTagsText(suggestion.tags.join(', '));
    }

    setShowNameSuggestions(false);
    setNameSuggestions([]);
    setSuggestPanelOpen(false);
    setSuggestSearch('');
    setPanelSuggestions([]);
  }, []);

  const loadSuggestions = useCallback(
    async (query: string, target: 'name' | 'panel') => {
      if (!authToken || isEditMode) {
        return;
      }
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
        if (target === 'name') {
          setIsNameSuggestionsLoading(true);
        } else {
          setIsPanelSuggestionsLoading(true);
        }
        const response = await fetchProductSuggestionsRequest(authToken, trimmed);
        const list = response.data || [];
        if (target === 'name') {
          setNameSuggestions(list);
          setShowNameSuggestions(list.length > 0);
        } else {
          setPanelSuggestions(list);
        }
      } catch {
        if (target === 'name') {
          setNameSuggestions([]);
        } else {
          setPanelSuggestions([]);
        }
      } finally {
        if (target === 'name') {
          setIsNameSuggestionsLoading(false);
        } else {
          setIsPanelSuggestionsLoading(false);
        }
      }
    },
    [authToken, isEditMode],
  );

  useEffect(() => {
    if (isEditMode || !authToken) return undefined;
    if (nameSuggestTimerRef.current) clearTimeout(nameSuggestTimerRef.current);
    nameSuggestTimerRef.current = setTimeout(() => {
      loadSuggestions(name, 'name');
    }, SUGGESTION_DEBOUNCE_MS);
    return () => {
      if (nameSuggestTimerRef.current) clearTimeout(nameSuggestTimerRef.current);
    };
  }, [authToken, isEditMode, loadSuggestions, name]);

  useEffect(() => {
    if (!suggestPanelOpen || isEditMode || !authToken) return undefined;
    if (panelSuggestTimerRef.current) clearTimeout(panelSuggestTimerRef.current);
    panelSuggestTimerRef.current = setTimeout(() => {
      loadSuggestions(suggestSearch, 'panel');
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
    return matched?.label || resolveTextValue(editingProduct?.category_id) || shopDraft.category || 'Not selected';
  }, [categories, categoryId, editingProduct?.category_id, shopDraft.category]);

  const selectedSubcategoryName = useMemo(() => {
    const matched = subcategories.find(
      (sub) => (sub._id || sub.value || sub.name || '') === subcategoryId,
    );
    return matched?.label || matched?.name || matched?.value || resolveTextValue(editingProduct?.subcategory_id) || shopDraft.subCategory || 'Not selected';
  }, [subcategories, subcategoryId, editingProduct?.subcategory_id, shopDraft.subCategory]);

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
      Boolean(discountedPrice.trim()),
      Boolean(stock.trim()),
      Boolean(sku.trim()),
      Boolean(thumbnail),
      images.length > 0,
    ];
    const done = checks.filter(Boolean).length;
    return Math.round((done / checks.length) * 100);
  }, [
    name,
    description,
    resolvedCategoryId,
    resolvedSubcategoryId,
    price,
    discountedPrice,
    stock,
    sku,
    thumbnail,
    images.length,
  ]);

  const savingsPercent = useMemo(() => {
    const original = Number(price);
    const sale = Number(discountedPrice);
    if (!Number.isFinite(original) || !Number.isFinite(sale) || original <= 0 || sale >= original) {
      return 0;
    }
    return Math.round(((original - sale) / original) * 100);
  }, [price, discountedPrice]);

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
      } catch (error: any) {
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
    if (!asset?.uri) {
      return null;
    }

    const normalizedImage = {
      uri: asset.uri,
      type: asset.type || 'image/jpeg',
      name: asset.fileName || `product-${Date.now()}.jpg`,
      fileSize: asset.fileSize,
    };

    const validation = validateImageUnderOneMb(normalizedImage);
    if (!validation.valid) {
      appAlert('Image too large', validation.message || 'Please select image less than 1 MB.');
      return null;
    }

    try {
      const resized = await ImageResizer.createResizedImage(
        asset.uri,
        1280,
        1280,
        'JPEG',
        75,
        0,
      );
      return resized.uri;
    } catch (error) {
      return asset.uri;
    }
  };

  const addProductImage = async (mode: PickMode) => {
    if (images.length >= MAX_PRODUCT_IMAGES) {
      appAlert('Maximum images', `You can upload maximum ${MAX_PRODUCT_IMAGES} product images.`);
      return;
    }

    const imageUri = await pickSingleImage(mode);
    if (!imageUri) {
      return;
    }

    setImages((prev) => {
      if (prev.length >= MAX_PRODUCT_IMAGES) {
        return prev;
      }
      return [...prev, imageUri];
    });
  };

  const replaceProductImage = async (index: number, mode: PickMode) => {
    const imageUri = await pickSingleImage(mode);
    if (!imageUri) {
      return;
    }

    setImages((prev) => prev.map((item, idx) => (idx === index ? imageUri : item)));
  };

  const removeProductImage = (index: number) => {
    setImages((prev) => prev.filter((_, idx) => idx !== index));
  };

  const selectThumbnail = async (mode: PickMode) => {
    const imageUri = await pickSingleImage(mode);
    if (imageUri) {
      setThumbnail(imageUri);
    }
  };

  const handleDelete = () => {
    if (!authToken || !editingProduct?._id) {
      appAlert('Invalid product', 'Unable to delete this product.');
      return;
    }
    appAlert('Delete product', 'Are you sure you want to delete this product?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            setIsSubmitting(true);
            await deleteMerchantProductWithOfferCheckRequest(authToken, editingProduct._id as string);
            appAlert('Deleted', 'Product deleted successfully.', [
              { text: 'OK', onPress: () => navigation.goBack() },
            ]);
          } catch (error: any) {
            appAlert('Delete failed', error?.message || 'Unable to delete product right now.');
          } finally {
            setIsSubmitting(false);
          }
        },
      },
    ]);
  };

  const handleSubmit = async () => {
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
      appAlert('Incomplete details', message || 'Please complete all required product details.');
      return;
    }
    if (!OBJECT_ID_REGEX.test(resolvedCategoryId) || !OBJECT_ID_REGEX.test(resolvedSubcategoryId)) {
      appAlert('Invalid category', 'Category or subcategory is invalid. Please update your shop category first.');
      return;
    }

    const priceNumber = Number(price);
    const discountedPriceNumber = Number(discountedPrice);
    const stockNumber = Number(stock);

    if (!Number.isFinite(priceNumber) || priceNumber <= 0) {
      appAlert('Invalid price', 'Please enter a valid product price.');
      return;
    }

    if (!Number.isFinite(discountedPriceNumber) || discountedPriceNumber <= 0 || discountedPriceNumber > priceNumber) {
      appAlert('Invalid discounted price', 'Discounted price must be valid and less than or equal to price.');
      return;
    }

    if (!Number.isFinite(stockNumber) || stockNumber < 0) {
      appAlert('Invalid stock', 'Please enter a valid stock value.');
      return;
    }

    if (!sku.trim()) {
      appAlert('Missing SKU', 'Please enter SKU.');
      return;
    }

    if (!selectedSuggestionId) {
      if (!thumbnail.trim()) {
        appAlert('Missing thumbnail', 'Please select thumbnail image.');
        return;
      }

      if (!images.length) {
        appAlert('Missing images', 'Please add at least one product image.');
        return;
      }
    }

    const specResult = resolveSpecificationsForSubmit(specifications, specDraftKey, specDraftValue);
    if (specResult.error) {
      appAlert('Specifications', specResult.error);
      return;
    }

    try {
      setIsSubmitting(true);
      const payload = {
        name: name.trim(),
        description: description.trim(),
        category_id: resolvedCategoryId,
        subcategory_id: resolvedSubcategoryId,
        price: priceNumber,
        discounted_price: discountedPriceNumber,
        stock: stockNumber,
        sku: sku.trim(),
        thumbnail: thumbnail.trim(),
        images,
        tags: parsedTags,
        specifications: specResult.specs,
        is_active: isActive,
        is_featured: isFeatured,
      };

      if (isEditMode && editingProduct?._id) {
        await updateMerchantProductRequest(authToken, editingProduct._id, payload);
      } else if (selectedSuggestionId) {
        await createMerchantProductFromSuggestionRequest(authToken, {
          suggestion_id: selectedSuggestionId,
          price: priceNumber,
          stock: stockNumber,
          sku: sku.trim(),
        });
      } else {
        await createMerchantProductRequest(authToken, payload);
      }

      appAlert('Success', isEditMode ? 'Product updated successfully.' : 'Product listed successfully.', [
        {
          text: 'OK',
          onPress: () => navigation.goBack(),
        },
      ]);
    } catch (error: any) {
      appAlert('Product creation failed', error?.message || 'Unable to create product right now.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      if (authToken) {
        const categoryResponse = await fetchCategoriesRequest(authToken);
        setCategories(categoryResponse?.categories || []);
        if (categoryId) {
          const subcategoryResponse = await fetchSubcategoriesRequest(authToken, categoryId);
          setSubcategories(subcategoryResponse?.subcategories || []);
        }
      }
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <ScreenSafeArea style={styles.container} edges={['top']}>
      <ScreenHeader
        title={isEditMode ? 'Edit Product' : 'Add Product'}
        subtitle={isEditMode ? 'Update your listing details' : 'Create a new product listing'}
        rightElement={
          <View style={styles.headerActions}>
            {!isEditMode ? (
              <TouchableOpacity
                style={styles.suggestHeaderBtn}
                activeOpacity={0.85}
                onPress={() => {
                  setSuggestPanelOpen(true);
                  setSuggestSearch(name.trim());
                }}
              >
                <MaterialCommunityIcons name="lightbulb-on-outline" size={16} color={colors.primaryDark} />
                <Text style={styles.suggestHeaderBtnText}>Suggest</Text>
              </TouchableOpacity>
            ) : null}
            <View style={styles.progressBadge}>
              <Text style={styles.progressBadgeText}>{formProgress}%</Text>
            </View>
          </View>
        }
      />

      <View style={styles.progressTrack}>
        <View style={[styles.progressFill, { width: `${formProgress}%` }]} />
      </View>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 8 : 0}
      >
        <ScrollView
          contentContainerStyle={[styles.scrollContent, { paddingBottom: scrollBottomPadding }]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
        >
          <View style={styles.heroCard}>
            <View style={styles.heroIconWrap}>
              <ProductBoxIcon width={26} height={26} color={colors.primary} />
            </View>
            <View style={styles.heroBody}>
              <Text style={styles.heroTitle}>List your product in minutes</Text>
              <Text style={styles.heroText}>
                Add clear photos, pricing, and stock. Category is auto-filled from your shop profile.
              </Text>
            </View>
          </View>

          <SectionCard
            icon={<ProductBoxIcon width={20} height={20} color={colors.primary} />}
            title="Basic Information"
            subtitle="Tell customers what you are selling"
          >
            <Field
              label="Product Name"
              required
              icon="text-box-outline"
              value={name}
              onChangeText={handleNameChange}
              onFocus={() => {
                if (nameSuggestions.length) setShowNameSuggestions(true);
              }}
              placeholder="e.g. Organic Green Tea"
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
                    {item.thumbnail ? (
                      <Image source={{ uri: toAbsoluteMediaUrl(item.thumbnail) }} style={styles.suggestionThumb} />
                    ) : (
                      <View style={[styles.suggestionThumb, styles.suggestionThumbPlaceholder]}>
                        <MaterialCommunityIcons name="package-variant" size={18} color="#94A3B8" />
                      </View>
                    )}
                    <View style={styles.suggestionBody}>
                      <Text style={styles.suggestionName} numberOfLines={1}>
                        {item.name}
                      </Text>
                      <Text style={styles.suggestionMeta} numberOfLines={1}>
                        {item.description || 'Catalog suggestion'}
                        {item.suggested_price != null ? ` · ₹${item.suggested_price}` : ''}
                      </Text>
                    </View>
                    <MaterialCommunityIcons name="chevron-right" size={18} color="#94A3B8" />
                  </TouchableOpacity>
                ))}
              </View>
            ) : null}
            {selectedSuggestionId ? (
              <View style={styles.suggestionAppliedPill}>
                <MaterialCommunityIcons name="check-decagram" size={16} color="#166534" />
                <Text style={styles.suggestionAppliedText}>
                  Catalog suggestion selected — edit any field or publish to auto-approve.
                </Text>
              </View>
            ) : null}
            <Field
              label="Description"
              required
              icon="text-long"
              value={description}
              onChangeText={handleDescriptionChange}
              placeholder="Describe quality, size, ingredients, and benefits"
              multiline
            />
          </SectionCard>

          <SectionCard
            icon={<ProductCategoryIcon width={20} height={20} color={colors.primary} />}
            title="Category"
            subtitle="Matched from your shop profile"
          >
            <InfoPill icon="shape-outline" label="Category" value={selectedCategoryName} />
            <InfoPill icon="tag-multiple-outline" label="Subcategory" value={selectedSubcategoryName} />
            {!!subcategories.length && (
              <>
                <Text style={styles.helperLabel}>Change subcategory</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipWrap}>
                  {subcategories.map((sub) => {
                    const subId = sub._id || sub.value || sub.name || '';
                    const subLabel = sub.label || sub.name || sub.value || 'Subcategory';
                    const active = resolvedSubcategoryId === subId;
                    return (
                      <TouchableOpacity
                        key={`${subId}-${subLabel}`}
                        style={[styles.chip, active && styles.chipActive]}
                        onPress={() => setSubcategoryId(subId)}
                      >
                        {active ? (
                          <MaterialCommunityIcons name="check-circle" size={14} color={colors.primaryDark} />
                        ) : null}
                        <Text style={[styles.chipText, active && styles.chipTextActive]}>{subLabel}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </>
            )}
          </SectionCard>

          <SectionCard
            icon={<ProductPriceIcon width={20} height={20} color={colors.primary} />}
            title="Pricing & Inventory"
            subtitle="Set price, discount, and stock"
          >
            <View style={styles.priceRow}>
              <View style={styles.priceCol}>
                <Field
                  label="MRP"
                  required
                  prefix="₹"
                  value={price}
                  onChangeText={setPrice}
                  placeholder="499"
                  keyboardType="numeric"
                />
              </View>
              <View style={styles.priceCol}>
                <Field
                  label="Selling Price"
                  required
                  prefix="₹"
                  value={discountedPrice}
                  onChangeText={setDiscountedPrice}
                  placeholder="399"
                  keyboardType="numeric"
                />
              </View>
            </View>

            {savingsPercent > 0 ? (
              <View style={styles.savingsBanner}>
                <MaterialCommunityIcons name="trending-down" size={18} color="#166534" />
                <Text style={styles.savingsText}>
                  Customers save <Text style={styles.savingsStrong}>{savingsPercent}%</Text> on this product
                </Text>
              </View>
            ) : null}

            <View style={styles.priceRow}>
              <View style={styles.priceCol}>
                <Field
                  label="Stock Qty"
                  required
                  icon="package-variant-closed"
                  value={stock}
                  onChangeText={setStock}
                  placeholder="50"
                  keyboardType="numeric"
                />
              </View>
              <View style={styles.priceCol}>
                <Field
                  label="SKU Code"
                  required
                  icon="barcode"
                  value={sku}
                  onChangeText={setSku}
                  placeholder="TEA-GRN-001"
                />
              </View>
            </View>
          </SectionCard>

          <SectionCard
            icon={<ProductCameraIcon width={20} height={20} color={colors.primary} />}
            title="Product Photos"
            subtitle="Cover image + gallery for better sales"
          >
            <Text style={styles.helperLabel}>Cover Thumbnail</Text>
            {thumbnail ? (
              <View style={styles.thumbnailCard}>
                <Image source={{ uri: thumbnail }} style={styles.thumbnailPreview} />
                <View style={styles.thumbnailOverlay}>
                  <TouchableOpacity style={styles.overlayBtn} onPress={() => selectThumbnail('gallery')}>
                    <MaterialCommunityIcons name="image-edit-outline" size={16} color="#fff" />
                    <Text style={styles.overlayBtnText}>Change</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[styles.overlayBtn, styles.overlayBtnDanger]} onPress={() => setThumbnail('')}>
                    <MaterialCommunityIcons name="trash-can-outline" size={16} color="#fff" />
                    <Text style={styles.overlayBtnText}>Remove</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ) : (
              <UploadZone
                title="Add cover photo"
                hint="This image appears in product cards"
                onCamera={() => selectThumbnail('camera')}
                onGallery={() => selectThumbnail('gallery')}
              />
            )}

            <View style={styles.galleryHeader}>
              <Text style={styles.helperLabel}>Gallery Images</Text>
              <View style={styles.countBadge}>
                <Text style={styles.countBadgeText}>
                  {images.length}/{MAX_PRODUCT_IMAGES}
                </Text>
              </View>
            </View>

            <View style={styles.previewGrid}>
              {images.map((uri, index) => (
                <View key={`${uri}-${index}`} style={styles.previewCard}>
                  <Image source={{ uri }} style={styles.previewImage} />
                  <View style={styles.previewIndex}>
                    <Text style={styles.previewIndexText}>{index + 1}</Text>
                  </View>
                  <View style={styles.previewActions}>
                    <TouchableOpacity style={styles.smallActionBtn} onPress={() => replaceProductImage(index, 'gallery')}>
                      <MaterialCommunityIcons name="pencil-outline" size={14} color={colors.white} />
                    </TouchableOpacity>
                    <TouchableOpacity style={[styles.smallActionBtn, styles.deleteBtn]} onPress={() => removeProductImage(index)}>
                      <MaterialCommunityIcons name="trash-can-outline" size={14} color={colors.white} />
                    </TouchableOpacity>
                  </View>
                </View>
              ))}

              {images.length < MAX_PRODUCT_IMAGES ? (
                <TouchableOpacity style={styles.addImageTile} onPress={() => addProductImage('gallery')}>
                  <MaterialCommunityIcons name="plus" size={24} color={colors.primary} />
                  <Text style={styles.addImageText}>Add</Text>
                </TouchableOpacity>
              ) : null}
            </View>

            <View style={styles.quickUploadRow}>
              <TouchableOpacity style={styles.quickUploadBtn} onPress={() => addProductImage('camera')}>
                <MaterialCommunityIcons name="camera-outline" size={18} color={colors.primaryDark} />
                <Text style={styles.quickUploadText}>Camera</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.quickUploadBtn} onPress={() => addProductImage('gallery')}>
                <MaterialCommunityIcons name="image-multiple-outline" size={18} color={colors.primaryDark} />
                <Text style={styles.quickUploadText}>Gallery</Text>
              </TouchableOpacity>
            </View>
          </SectionCard>

          <SectionCard
            icon={<ProductSettingsIcon width={20} height={20} color={colors.primary} />}
            title="Specifications"
            subtitle="Optional key-value details for this product"
          >
            <CatalogSpecificationsEditor
              specifications={specifications}
              onChange={setSpecifications}
              onDraftChange={(draftKey, draftValue) => {
                setSpecDraftKey(draftKey);
                setSpecDraftValue(draftValue);
              }}
            />
          </SectionCard>

          <SectionCard
            icon={<ProductTagIcon width={20} height={20} color={colors.primary} />}
            title="Tags"
            subtitle="Help customers discover your product"
          >
            <TagSuggestionsEditor
              authToken={authToken}
              categoryId={resolvedCategoryId}
              subcategoryId={resolvedSubcategoryId}
              value={tagsText}
              onChangeText={setTagsText}
              label="Search Tags"
              placeholder="organic, tea, beverage"
              inputIcon="pound"
            />
          </SectionCard>

          <SectionCard
            icon={<ProductSettingsIcon width={20} height={20} color={colors.primary} />}
            title="Visibility"
            subtitle="Control how this product appears"
          >
            <ToggleRow
              icon="eye-outline"
              label="Active Product"
              hint="Visible to customers in your shop"
              value={isActive}
              onToggle={() => setIsActive((prev) => !prev)}
            />
            <ToggleRow
              icon="star-outline"
              label="Featured Product"
              hint="Highlight this item in listings"
              value={isFeatured}
              onToggle={() => setIsFeatured((prev) => !prev)}
            />
          </SectionCard>

          {isEditMode ? (
            <TouchableOpacity style={styles.deleteProductBtn} onPress={handleDelete} disabled={isSubmitting}>
              <MaterialCommunityIcons name="trash-can-outline" size={18} color="#DC2626" />
              <Text style={styles.deleteProductText}>Delete Product</Text>
            </TouchableOpacity>
          ) : null}
        </ScrollView>

        <ScreenFooter>
          <TouchableOpacity style={styles.submitButton} onPress={handleSubmit} disabled={isSubmitting}>
            {isSubmitting ? (
              <ActivityIndicator color={colors.white} />
            ) : (
              <>
                <MaterialCommunityIcons
                  name={isEditMode ? 'content-save-check-outline' : 'check-circle-outline'}
                  size={20}
                  color={colors.white}
                />
                <Text style={styles.submitButtonText}>{isEditMode ? 'Save Changes' : 'Publish Product'}</Text>
              </>
            )}
          </TouchableOpacity>
        </ScreenFooter>
      </KeyboardAvoidingView>

      <Modal visible={suggestPanelOpen} transparent animationType="slide" onRequestClose={() => setSuggestPanelOpen(false)}>
        <Pressable style={styles.suggestModalBackdrop} onPress={() => setSuggestPanelOpen(false)} />
        <View style={styles.suggestModalSheet}>
          <View style={styles.suggestModalHeader}>
            <Text style={styles.suggestModalTitle}>Suggest product</Text>
            <TouchableOpacity onPress={() => setSuggestPanelOpen(false)} hitSlop={10}>
              <MaterialCommunityIcons name="close" size={22} color="#64748B" />
            </TouchableOpacity>
          </View>
          <Text style={styles.suggestModalSub}>Search the catalog and auto-fill your product form.</Text>
          <View style={styles.suggestSearchWrap}>
            <MaterialCommunityIcons name="magnify" size={20} color="#64748B" />
            <TextInput
              style={styles.suggestSearchInput}
              value={suggestSearch}
              onChangeText={setSuggestSearch}
              placeholder="Type product name..."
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
                {item.thumbnail ? (
                  <Image source={{ uri: toAbsoluteMediaUrl(item.thumbnail) }} style={styles.suggestionThumb} />
                ) : (
                  <View style={[styles.suggestionThumb, styles.suggestionThumbPlaceholder]}>
                    <MaterialCommunityIcons name="package-variant" size={18} color="#94A3B8" />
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
          </ScrollView>
        </View>
      </Modal>
    </ScreenSafeArea>
  );
};

const SectionCard = ({
  icon,
  title,
  subtitle,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) => (
  <View style={styles.sectionCard}>
    <View style={styles.sectionHeader}>
      <View style={styles.sectionIconWrap}>{icon}</View>
      <View style={styles.sectionHeaderText}>
        <Text style={styles.sectionTitle}>{title}</Text>
        <Text style={styles.sectionSubtitle}>{subtitle}</Text>
      </View>
    </View>
    <View style={styles.sectionBody}>{children}</View>
  </View>
);

const InfoPill = ({ icon, label, value }: { icon: string; label: string; value: string }) => (
  <View style={styles.infoPill}>
    <View style={styles.infoPillIcon}>
      <MaterialCommunityIcons name={icon as any} size={16} color={colors.primaryDark} />
    </View>
    <View style={styles.infoPillBody}>
      <Text style={styles.infoPillLabel}>{label}</Text>
      <Text style={styles.infoPillValue}>{value || '-'}</Text>
    </View>
  </View>
);

const UploadZone = ({
  title,
  hint,
  onCamera,
  onGallery,
}: {
  title: string;
  hint: string;
  onCamera: () => void;
  onGallery: () => void;
}) => (
  <View style={styles.uploadZone}>
    <View style={styles.uploadZoneIcon}>
      <ProductCameraIcon width={28} height={28} color={colors.primary} />
    </View>
    <Text style={styles.uploadZoneTitle}>{title}</Text>
    <Text style={styles.uploadZoneHint}>{hint}</Text>
    <View style={styles.uploadZoneActions}>
      <TouchableOpacity style={styles.uploadActionBtn} onPress={onCamera}>
        <MaterialCommunityIcons name="camera-outline" size={16} color={colors.primaryDark} />
        <Text style={styles.uploadActionText}>Camera</Text>
      </TouchableOpacity>
      <TouchableOpacity style={[styles.uploadActionBtn, styles.uploadActionBtnPrimary]} onPress={onGallery}>
        <MaterialCommunityIcons name="image-outline" size={16} color="#fff" />
        <Text style={[styles.uploadActionText, styles.uploadActionTextPrimary]}>Gallery</Text>
      </TouchableOpacity>
    </View>
  </View>
);

const ToggleRow = ({
  icon,
  label,
  hint,
  value,
  onToggle,
}: {
  icon: string;
  label: string;
  hint: string;
  value: boolean;
  onToggle: () => void;
}) => (
  <TouchableOpacity style={styles.toggleRow} onPress={onToggle} activeOpacity={0.85}>
    <View style={styles.toggleLeft}>
      <View style={styles.toggleIconWrap}>
        <MaterialCommunityIcons name={icon as any} size={18} color={colors.primaryDark} />
      </View>
      <View style={styles.toggleTextWrap}>
        <Text style={styles.toggleLabel}>{label}</Text>
        <Text style={styles.toggleHint}>{hint}</Text>
      </View>
    </View>
    <View style={[styles.togglePill, value && styles.togglePillActive]}>
      <View style={[styles.toggleDot, value && styles.toggleDotActive]} />
    </View>
  </TouchableOpacity>
);

const Field = ({
  label,
  value,
  onChangeText,
  onFocus,
  placeholder,
  multiline = false,
  keyboardType = 'default',
  icon,
  prefix,
  required = false,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  onFocus?: () => void;
  placeholder: string;
  multiline?: boolean;
  keyboardType?: 'default' | 'numeric';
  icon?: string;
  prefix?: string;
  required?: boolean;
}) => (
  <View style={styles.fieldWrap}>
    <View style={styles.fieldLabelRow}>
      <Text style={styles.fieldLabel}>
        {label}
        {required ? <Text style={styles.requiredMark}> *</Text> : null}
      </Text>
    </View>
    <View style={[styles.inputWrap, multiline && styles.inputWrapMultiline]}>
      {prefix ? <Text style={styles.inputPrefix}>{prefix}</Text> : null}
      {icon ? (
        <MaterialCommunityIcons name={icon as any} size={18} color="#94A3B8" style={styles.inputIcon} />
      ) : null}
      <TextInput
        style={[
          styles.input,
          multiline && styles.inputMultiline,
          (icon || prefix) ? styles.inputWithIcon : null,
        ]}
        value={value}
        onChangeText={onChangeText}
        onFocus={onFocus}
        placeholder={placeholder}
        placeholderTextColor="#94A3B8"
        multiline={multiline}
        keyboardType={keyboardType}
        textAlignVertical={multiline ? 'top' : 'center'}
      />
    </View>
  </View>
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
  progressTrack: {
    height: 4,
    backgroundColor: '#E2E8F0',
  },
  progressFill: {
    height: '100%',
    backgroundColor: colors.primary,
    borderRadius: 999,
  },
  scrollContent: { padding: 16, gap: 14 },
  suggestionList: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    backgroundColor: '#fff',
    overflow: 'hidden',
    marginTop: -4,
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
  suggestionBody: { flex: 1, gap: 2 },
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
  heroCard: {
    flexDirection: 'row',
    gap: 12,
    backgroundColor: '#EFF6FF',
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  heroIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#DBEAFE',
  },
  heroBody: { flex: 1 },
  heroTitle: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
  heroText: { fontSize: 12, color: '#475569', marginTop: 4, lineHeight: 18 },
  sectionCard: {
    backgroundColor: colors.white,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E8EDF4',
    overflow: 'hidden',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 10,
    elevation: 2,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: '#F8FAFC',
    borderBottomWidth: 1,
    borderBottomColor: '#EEF2F7',
  },
  sectionIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#DBEAFE',
  },
  sectionHeaderText: { flex: 1 },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
  sectionSubtitle: { fontSize: 11, color: '#64748B', marginTop: 2 },
  sectionBody: { padding: 14 },
  infoPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 10,
    marginBottom: 10,
  },
  infoPillIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoPillBody: { flex: 1 },
  infoPillLabel: { fontSize: 11, color: '#64748B', fontWeight: '600' },
  infoPillValue: { fontSize: 14, color: '#0F172A', fontWeight: '700', marginTop: 2 },
  helperLabel: {
    fontSize: 12,
    color: '#334155',
    fontWeight: '700',
    marginBottom: 8,
  },
  chipWrap: { gap: 8, paddingBottom: 4 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  chipActive: {
    backgroundColor: '#EFF6FF',
    borderColor: '#93C5FD',
  },
  chipText: { fontSize: 12, color: '#475569', fontWeight: '700' },
  chipTextActive: { color: colors.primaryDark },
  fieldWrap: { marginBottom: 12 },
  fieldLabelRow: { marginBottom: 6 },
  fieldLabel: { fontSize: 12, color: '#334155', fontWeight: '700' },
  requiredMark: { color: '#EF4444' },
  inputWrap: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    backgroundColor: '#FCFDFF',
    flexDirection: 'row',
    alignItems: 'center',
  },
  inputWrapMultiline: { alignItems: 'flex-start', minHeight: 110 },
  inputIcon: { marginLeft: 12 },
  inputPrefix: {
    marginLeft: 12,
    fontSize: 15,
    fontWeight: '700',
    color: '#64748B',
  },
  input: {
    flex: 1,
    height: 48,
    paddingHorizontal: 12,
    color: '#0F172A',
    fontSize: 14,
    fontWeight: '500',
  },
  inputWithIcon: { paddingLeft: 8 },
  inputMultiline: {
    minHeight: 100,
    paddingTop: 12,
    height: undefined,
    textAlignVertical: 'top',
  },
  priceRow: { flexDirection: 'row', gap: 10 },
  priceCol: { flex: 1 },
  savingsBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#ECFDF3',
    borderWidth: 1,
    borderColor: '#86EFAC',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
  },
  savingsText: { fontSize: 12, color: '#166534', fontWeight: '600', flex: 1 },
  savingsStrong: { fontWeight: '800' },
  uploadZone: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#93C5FD',
    borderRadius: 16,
    backgroundColor: '#F8FBFF',
    alignItems: 'center',
    paddingVertical: 20,
    paddingHorizontal: 16,
    marginBottom: 14,
  },
  uploadZoneIcon: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#DBEAFE',
    marginBottom: 10,
  },
  uploadZoneTitle: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
  uploadZoneHint: { fontSize: 12, color: '#64748B', marginTop: 4, textAlign: 'center' },
  uploadZoneActions: { flexDirection: 'row', gap: 10, marginTop: 14 },
  uploadActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  uploadActionBtnPrimary: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  uploadActionText: { fontSize: 12, fontWeight: '700', color: colors.primaryDark },
  uploadActionTextPrimary: { color: colors.white },
  thumbnailCard: {
    borderRadius: 16,
    overflow: 'hidden',
    marginBottom: 14,
    backgroundColor: '#E2E8F0',
    position: 'relative',
  },
  thumbnailPreview: { width: '100%', height: 180 },
  thumbnailOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    gap: 8,
    padding: 10,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
  },
  overlayBtn: {
    flex: 1,
    height: 36,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.18)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  overlayBtnDanger: { backgroundColor: 'rgba(220, 38, 38, 0.55)' },
  overlayBtnText: { color: colors.white, fontSize: 12, fontWeight: '700' },
  galleryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  countBadge: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  countBadgeText: { fontSize: 11, fontWeight: '800', color: colors.primaryDark },
  previewGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 10,
  },
  previewCard: {
    width: '31%',
    aspectRatio: 1,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#E2E8F0',
    position: 'relative',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  previewImage: { width: '100%', height: '100%' },
  previewIndex: {
    position: 'absolute',
    top: 6,
    left: 6,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(15, 23, 42, 0.7)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewIndexText: { color: colors.white, fontSize: 10, fontWeight: '800' },
  previewActions: {
    position: 'absolute',
    right: 6,
    bottom: 6,
    flexDirection: 'row',
    gap: 6,
  },
  smallActionBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(15, 23, 42, 0.78)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  deleteBtn: { backgroundColor: 'rgba(220, 38, 38, 0.88)' },
  addImageTile: {
    width: '31%',
    aspectRatio: 1,
    borderRadius: 12,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#93C5FD',
    backgroundColor: '#F8FBFF',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  addImageText: { fontSize: 11, fontWeight: '700', color: colors.primaryDark },
  quickUploadRow: { flexDirection: 'row', gap: 10 },
  quickUploadBtn: {
    flex: 1,
    height: 42,
    borderRadius: 12,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  quickUploadText: { fontSize: 12, fontWeight: '700', color: colors.primaryDark },
  tagPreviewWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tagChip: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  tagChipText: { fontSize: 12, color: colors.primaryDark, fontWeight: '700' },
  tagHint: { fontSize: 11, color: '#94A3B8', marginTop: -4 },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  toggleLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, paddingRight: 12 },
  toggleIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  toggleTextWrap: { flex: 1 },
  toggleLabel: { color: '#0F172A', fontSize: 14, fontWeight: '700' },
  toggleHint: { color: '#64748B', fontSize: 11, marginTop: 2 },
  togglePill: {
    width: 50,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#CBD5E1',
    padding: 3,
    justifyContent: 'center',
  },
  togglePillActive: { backgroundColor: '#93C5FD' },
  toggleDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.white,
  },
  toggleDotActive: {
    transform: [{ translateX: 22 }],
    backgroundColor: colors.primary,
  },
  submitButton: {
    backgroundColor: colors.primary,
    height: 52,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
    shadowColor: colors.primaryDark,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 4,
  },
  submitButtonText: { color: colors.white, fontWeight: '800', fontSize: 15 },
  deleteProductBtn: {
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#FECACA',
    backgroundColor: '#FEF2F2',
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  deleteProductText: { color: '#DC2626', fontWeight: '700', fontSize: 14 },
});

export default AddProductScreen;
