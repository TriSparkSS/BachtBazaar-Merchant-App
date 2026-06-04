import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  RefreshControl,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import Feather from 'react-native-vector-icons/Feather';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useNavigation, useRoute } from '@react-navigation/native';
import { colors, safeTop } from '../../../../helpers/styles';
import { useAppContext } from '../../../../context/AppContext';
import { appAlert } from '../../../../services/dialogService';
import {
  createMerchantProductRequest,
  deleteMerchantProductRequest,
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

type PickMode = 'camera' | 'gallery';

const MAX_PRODUCT_IMAGES = 10;
const OBJECT_ID_REGEX = /^[a-f\d]{24}$/i;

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
  const [isActive, setIsActive] = useState(editingProduct?.is_active ?? true);
  const [isFeatured, setIsFeatured] = useState(editingProduct?.is_featured ?? false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [categories, setCategories] = useState<Category[]>([]);
  const [subcategories, setSubcategories] = useState<Subcategory[]>([]);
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

  const parsedTags = useMemo(
    () => tagsText.split(',').map((item) => item.trim()).filter(Boolean),
    [tagsText],
  );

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

  const resolvedCategoryId = useMemo(() => {
    if (OBJECT_ID_REGEX.test(categoryId.trim())) {
      return categoryId.trim();
    }
    const fromDraftName = (shopDraft.category || '').trim().toLowerCase();
    const matched = categories.find((cat) => (cat.label || '').trim().toLowerCase() === fromDraftName);
    return matched?._id || '';
  }, [categoryId, categories, shopDraft.category]);

  const resolvedSubcategoryId = useMemo(() => {
    if (OBJECT_ID_REGEX.test(subcategoryId.trim())) {
      return subcategoryId.trim();
    }
    if (OBJECT_ID_REGEX.test((shopDraft.subCategoryId || '').trim())) {
      return shopDraft.subCategoryId.trim();
    }
    const fromDraftName = (shopDraft.subCategory || '').trim().toLowerCase();
    const matched = subcategories.find((sub) => {
      const label = (sub.label || sub.name || sub.value || '').trim().toLowerCase();
      return label === fromDraftName;
    });
    return matched?._id || '';
  }, [subcategoryId, subcategories, shopDraft.subCategoryId, shopDraft.subCategory]);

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
      if (!authToken || !categoryId) {
        setSubcategories([]);
        return;
      }
      try {
        const response = await fetchSubcategoriesRequest(authToken, categoryId);
        const list = (response?.subcategories || []).filter((sub) => {
          const id = sub._id || '';
          const label = (sub.label || sub.name || sub.value || '').trim().toLowerCase();
          const idAllowed = allowedSubcategoryIds.length ? allowedSubcategoryIds.includes(id) : false;
          const nameAllowed = allowedSubcategoryNames.length ? allowedSubcategoryNames.includes(label) : false;
          if (!allowedSubcategoryIds.length && !allowedSubcategoryNames.length) return true;
          return idAllowed || nameAllowed;
        });
        setSubcategories(list);

        if (!subcategoryId && list.length) {
          setSubcategoryId(list[0]._id || '');
        } else if (subcategoryId && !list.some((sub) => (sub._id || '') === subcategoryId)) {
          setSubcategoryId(list[0]?._id || '');
        }
      } catch (error: any) {
        setSubcategories([]);
      }
    };

    loadSubcategories();
  }, [authToken, categoryId, shopDraft.subCategoryId, shopDraft.subCategory, subcategoryId, allowedSubcategoryIds, allowedSubcategoryNames]);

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
            await deleteMerchantProductRequest(authToken, editingProduct._id as string);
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
      appAlert('Incomplete details', 'Please fill name and description. Category/Subcategory comes from your profile.');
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

    if (!thumbnail.trim()) {
      appAlert('Missing thumbnail', 'Please select thumbnail image.');
      return;
    }

    if (!images.length) {
      appAlert('Missing images', 'Please add at least one product image.');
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
        is_active: isActive,
        is_featured: isFeatured,
      };

      if (isEditMode && editingProduct?._id) {
        await updateMerchantProductRequest(authToken, editingProduct._id, payload);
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

  const Toggle = ({ label, value, onToggle }: { label: string; value: boolean; onToggle: () => void }) => (
    <TouchableOpacity style={styles.toggleRow} onPress={onToggle}>
      <Text style={styles.toggleLabel}>{label}</Text>
      <View style={[styles.togglePill, value && styles.togglePillActive]}>
        <View style={[styles.toggleDot, value && styles.toggleDotActive]} />
      </View>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={[styles.container, { paddingTop: safeTop }]}> 
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.headerIcon}>
          <Feather name="arrow-left" size={22} color={colors.darkGray} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{isEditMode ? 'Edit Product' : 'Add Product'}</Text>
        <View style={{ width: 36 }} />
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        <Text style={styles.subtitle}>
          {isEditMode
            ? 'Update product details and save changes.'
            : 'Fill product details. Category and subcategory are auto-selected from your profile.'}
        </Text>

        <View style={styles.card}>
          <Field label="Product Name" value={name} onChangeText={setName} placeholder="Organic Green Tea" />
          <Field label="Description" value={description} onChangeText={setDescription} placeholder="Product description" multiline />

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

          <Field label="Price" value={price} onChangeText={setPrice} placeholder="499" keyboardType="numeric" />
          <Field label="Discounted Price" value={discountedPrice} onChangeText={setDiscountedPrice} placeholder="399" keyboardType="numeric" />
          <Field label="Stock" value={stock} onChangeText={setStock} placeholder="50" keyboardType="numeric" />
          <Field label="SKU" value={sku} onChangeText={setSku} placeholder="TEA-GRN-001" />

          <View style={styles.fieldWrap}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.fieldLabel}>Thumbnail Image</Text>
              {thumbnail ? (
                <TouchableOpacity onPress={() => setThumbnail('')}>
                  <Text style={styles.clearText}>Remove</Text>
                </TouchableOpacity>
              ) : null}
            </View>
            <View style={styles.imagePickerRow}>
              <TouchableOpacity style={styles.imagePickerBtn} onPress={() => selectThumbnail('camera')}>
                <MaterialCommunityIcons name="camera-outline" size={16} color={colors.orange} />
                <Text style={styles.imagePickerText}>Camera</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.imagePickerBtn} onPress={() => selectThumbnail('gallery')}>
                <MaterialCommunityIcons name="image-outline" size={16} color={colors.orange} />
                <Text style={styles.imagePickerText}>Gallery</Text>
              </TouchableOpacity>
            </View>
            {thumbnail ? <Image source={{ uri: thumbnail }} style={styles.thumbnailPreview} /> : null}
          </View>

          <View style={styles.fieldWrap}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.fieldLabel}>Product Images</Text>
              <Text style={styles.countHint}>{images.length}/{MAX_PRODUCT_IMAGES}</Text>
            </View>
            <View style={styles.imagePickerRow}>
              <TouchableOpacity style={styles.imagePickerBtn} onPress={() => addProductImage('camera')}>
                <MaterialCommunityIcons name="camera-plus-outline" size={16} color={colors.orange} />
                <Text style={styles.imagePickerText}>Add Camera</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.imagePickerBtn} onPress={() => addProductImage('gallery')}>
                <MaterialCommunityIcons name="image-plus-outline" size={16} color={colors.orange} />
                <Text style={styles.imagePickerText}>Add Gallery</Text>
              </TouchableOpacity>
            </View>

            {!!images.length && (
              <View style={styles.previewGrid}>
                {images.map((uri, index) => (
                  <View key={`${uri}-${index}`} style={styles.previewCard}>
                    <Image source={{ uri }} style={styles.previewImage} />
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
              </View>
            )}
          </View>

          <Field
            label="Tags (comma separated)"
            value={tagsText}
            onChangeText={setTagsText}
            placeholder="organic, tea, beverage"
          />

          <Toggle label="Active Product" value={isActive} onToggle={() => setIsActive((prev) => !prev)} />
          <Toggle label="Featured Product" value={isFeatured} onToggle={() => setIsFeatured((prev) => !prev)} />

          <TouchableOpacity style={styles.submitButton} onPress={handleSubmit} disabled={isSubmitting}>
            {isSubmitting ? (
              <ActivityIndicator color={colors.white} />
            ) : (
              <>
                <MaterialCommunityIcons
                  name={isEditMode ? 'content-save-outline' : 'plus-circle-outline'}
                  size={18}
                  color={colors.white}
                />
                <Text style={styles.submitButtonText}>{isEditMode ? 'Update Product' : 'Save Product'}</Text>
              </>
            )}
          </TouchableOpacity>

          {isEditMode ? (
            <TouchableOpacity style={styles.deleteProductBtn} onPress={handleDelete} disabled={isSubmitting}>
              <MaterialCommunityIcons name="trash-can-outline" size={18} color="#DC2626" />
              <Text style={styles.deleteProductText}>Delete Product</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const Field = ({
  label,
  value,
  onChangeText,
  placeholder,
  multiline = false,
  keyboardType = 'default',
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  multiline?: boolean;
  keyboardType?: 'default' | 'numeric';
}) => (
  <View style={styles.fieldWrap}>
    <Text style={styles.fieldLabel}>{label}</Text>
    <TextInput
      style={[styles.input, multiline && styles.inputMultiline]}
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor={colors.lighterGray}
      multiline={multiline}
      keyboardType={keyboardType}
      textAlignVertical={multiline ? 'top' : 'center'}
    />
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

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FBFBFB',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: colors.white,
  },
  headerIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F8FAFC',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#111827',
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 100,
  },
  subtitle: {
    fontSize: 13,
    color: '#64748B',
    marginBottom: 12,
  },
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
    backgroundColor: '#FFF7ED',
    borderColor: '#FDBA74',
  },
  chipText: {
    fontSize: 12,
    color: '#475569',
    fontWeight: '600',
  },
  chipTextActive: {
    color: '#C2410C',
  },
  fieldWrap: {
    marginBottom: 12,
  },
  fieldLabel: {
    fontSize: 12,
    color: '#334155',
    fontWeight: '700',
    marginBottom: 6,
  },
  input: {
    height: 46,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 12,
    color: '#0F172A',
    backgroundColor: '#FCFCFD',
  },
  inputMultiline: {
    minHeight: 90,
    paddingTop: 10,
    height: undefined,
  },
  readonlyWrap: {
    minHeight: 46,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 12,
    justifyContent: 'center',
    backgroundColor: '#F8FAFC',
  },
  readonlyText: {
    color: '#334155',
    fontWeight: '600',
  },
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
    backgroundColor: '#FFF7ED',
    borderWidth: 1,
    borderColor: '#FDBA74',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  imagePickerText: {
    fontSize: 12,
    color: '#C2410C',
    fontWeight: '700',
  },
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
  toggleLabel: {
    color: '#334155',
    fontSize: 13,
    fontWeight: '600',
  },
  togglePill: {
    width: 46,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#CBD5E1',
    padding: 3,
    justifyContent: 'center',
  },
  togglePillActive: {
    backgroundColor: '#FDBA74',
  },
  toggleDot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
  },
  toggleDotActive: {
    transform: [{ translateX: 20 }],
    backgroundColor: colors.orange,
  },
  submitButton: {
    marginTop: 10,
    backgroundColor: colors.orange,
    height: 46,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  submitButtonText: {
    color: colors.white,
    fontWeight: '700',
    fontSize: 14,
  },
  deleteProductBtn: {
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
  deleteProductText: {
    color: '#DC2626',
    fontWeight: '700',
    fontSize: 14,
  },
});

export default AddProductScreen;
