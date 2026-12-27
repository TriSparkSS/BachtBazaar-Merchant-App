import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import ScreenSafeArea from '../../../../components/ScreenSafeArea';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useNavigation, useRoute } from '@react-navigation/native';
import { colors } from '../../../../helpers/styles';
import { API_HOST } from '../../../../config/env';
import { formatRupee } from '../../../../helpers/currency';
import {
  formatCatalogApprovalStatus,
  getCatalogApprovalBannerColors,
} from '../../../../helpers/catalogApprovalStatus';
import ScreenHeader from '../../../../components/ScreenHeader';
import { useAppContext } from '../../../../context/AppContext';
import { appAlert } from '../../../../services/dialogService';
import {
  Category,
  deleteMerchantProductWithOfferCheckRequest,
  fetchCategoriesRequest,
  fetchMerchantProductByIdRequest,
  fetchSubcategoriesRequest,
  MerchantProduct,
  Subcategory,
} from '../../../../services/merchantApi';

const resolveImageUri = (value: any): string => {
  const toAbsolute = (uri: string) => {
    if (!uri) return '';
    if (/^(https?:|file:|content:|data:)/i.test(uri)) return uri;
    if (uri.startsWith('/')) return `${API_HOST}${uri}`;
    return `${API_HOST}/${uri}`;
  };
  const normalize = (uri: string) => encodeURI(uri.trim());
  if (!value) return '';
  if (typeof value === 'string') return normalize(toAbsolute(value));
  if (typeof value?.img?.data === 'string' && value.img.data.length > 0) {
    const mime = value?.contentType || 'image/jpeg';
    return `data:${mime};base64,${value.img.data}`;
  }
  if (typeof value?.data === 'string' && value.data.length > 0) {
    const mime = value?.contentType || 'image/jpeg';
    return `data:${mime};base64,${value.data}`;
  }
  if (typeof value?.uri === 'string') return normalize(toAbsolute(value.uri));
  if (typeof value?.url === 'string') return normalize(toAbsolute(value.url));
  if (typeof value?.path === 'string') return normalize(toAbsolute(value.path));
  return '';
};

const ProductGalleryImage = ({ uri }: { uri: string }) => {
  const buildCandidates = (value: string) => {
    const list: string[] = [];
    if (value) list.push(value);
    if (value.startsWith('http://')) list.push(value.replace(/^http:\/\//i, 'https://'));
    if (value.startsWith('https://')) list.push(value.replace(/^https:\/\//i, 'http://'));
    return Array.from(new Set(list.filter(Boolean)));
  };

  const [candidateIndex, setCandidateIndex] = useState(0);
  const candidates = useMemo(() => buildCandidates(uri), [uri]);
  const currentUri = candidates[candidateIndex] || '';

  return (
    <View style={styles.gridImageWrap}>
      <Image
        source={{ uri: currentUri }}
        style={styles.gridImage}
        resizeMode="contain"
        onError={() => {
          if (candidateIndex < candidates.length - 1) {
            setCandidateIndex((prev) => prev + 1);
          }
        }}
      />
    </View>
  );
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

const resolveLabelValue = (value: any): string => {
  if (!value) return '';
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return resolveLabelValue(value[0]);
  if (typeof value?.label === 'string') return value.label;
  if (typeof value?.name === 'string') return value.name;
  if (typeof value?.value === 'string') return value.value;
  return '';
};

const ProductDetailScreen = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { authToken } = useAppContext();
  const routeProduct = route?.params?.product as MerchantProduct | undefined;
  const [productData, setProductData] = useState<MerchantProduct | undefined>(routeProduct);
  const [isDeleting, setIsDeleting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [categories, setCategories] = useState<Category[]>([]);
  const [subcategories, setSubcategories] = useState<Subcategory[]>([]);

  const categoryId = useMemo(() => resolveIdValue(productData?.category_id), [productData?.category_id]);
  const subcategoryId = useMemo(() => resolveIdValue(productData?.subcategory_id), [productData?.subcategory_id]);
  const thumbnailUri = useMemo(() => resolveImageUri(productData?.thumbnail), [productData?.thumbnail]);
  const imageList = useMemo(
    () => (Array.isArray(productData?.images) ? productData.images.map((item) => resolveImageUri(item)).filter(Boolean) : []),
    [productData?.images],
  );

  useEffect(() => {
    const loadCategoryData = async () => {
      if (!authToken) return;
      try {
        const categoryResponse = await fetchCategoriesRequest(authToken);
        const loadedCategories = categoryResponse?.categories || [];
        setCategories(loadedCategories);
      } catch (error) {
        setCategories([]);
      }
    };
    loadCategoryData();
  }, [authToken]);

  useEffect(() => {
    const loadSubcategoryData = async () => {
      if (!authToken || !categoryId) {
        setSubcategories([]);
        return;
      }
      try {
        const response = await fetchSubcategoriesRequest(authToken, categoryId);
        setSubcategories(response?.subcategories || []);
      } catch (error) {
        setSubcategories([]);
      }
    };
    loadSubcategoryData();
  }, [authToken, categoryId]);

  const categoryName = useMemo(() => {
    const fromApi = categories.find((cat) => cat._id === categoryId)?.label;
    return fromApi || resolveLabelValue(productData?.category_id) || '-';
  }, [categories, categoryId, productData?.category_id]);

  const subcategoryName = useMemo(() => {
    const fromApi = subcategories.find((sub) => (sub._id || sub.value || sub.name || '') === subcategoryId);
    return fromApi?.label || fromApi?.name || fromApi?.value || resolveLabelValue(productData?.subcategory_id) || '-';
  }, [subcategories, subcategoryId, productData?.subcategory_id]);

  const handleDelete = () => {
    if (!authToken || !productData?._id) {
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
            setIsDeleting(true);
            await deleteMerchantProductWithOfferCheckRequest(authToken, productData._id);
            appAlert('Deleted', 'Product deleted successfully.', [
              { text: 'OK', onPress: () => navigation.goBack() },
            ]);
          } catch (error: any) {
            appAlert('Delete failed', error?.message || 'Unable to delete product right now.');
          } finally {
            setIsDeleting(false);
          }
        },
      },
    ]);
  };

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      if (authToken && productData?._id) {
        const response = await fetchMerchantProductByIdRequest(authToken, productData._id);
        if (response?.product) {
          setProductData(response.product);
        }
      }
    } finally {
      setRefreshing(false);
    }
  };

  if (!productData) {
    return (
      <ScreenSafeArea style={styles.container}>
        <View style={styles.centerWrap}>
          <Text style={styles.emptyText}>Product details not found.</Text>
        </View>
      </ScreenSafeArea>
    );
  }

  return (
    <ScreenSafeArea style={styles.container}>
      <ScreenHeader
        title="Product Detail"
        rightElement={
          <TouchableOpacity style={styles.editBtn} onPress={() => navigation.navigate('AddProductScreen', { product: productData })}>
            <MaterialCommunityIcons name="pencil-outline" size={16} color="#1D4ED8" />
            <Text style={styles.editBtnText}>Edit</Text>
          </TouchableOpacity>
        }
      />

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        {thumbnailUri ? <Image source={{ uri: thumbnailUri }} style={styles.thumb} resizeMode="contain" /> : null}

        {formatCatalogApprovalStatus(productData.approval_status) ? (
          <View
            style={[
              styles.statusBanner,
              {
                backgroundColor: getCatalogApprovalBannerColors(productData.approval_status).bg,
                borderColor: getCatalogApprovalBannerColors(productData.approval_status).border,
              },
            ]}
          >
            <MaterialCommunityIcons
              name="information-outline"
              size={18}
              color={getCatalogApprovalBannerColors(productData.approval_status).icon}
            />
            <Text
              style={[
                styles.statusBannerText,
                { color: getCatalogApprovalBannerColors(productData.approval_status).color },
              ]}
            >
              Status: {formatCatalogApprovalStatus(productData.approval_status)}
              {productData.rejection_reason ? ` — ${productData.rejection_reason}` : ''}
            </Text>
          </View>
        ) : null}

        <View style={styles.card}>
          <Row label="Product Name" value={String(productData.name || '-')} />
          <Row label="Description" value={String(productData.description || '-')} multiline />
          <Row label="Category" value={categoryName} />
          <Row label="Subcategory" value={subcategoryName} />
          <Row label="Price" value={formatRupee(productData.price ?? 0)} />
          <Row label="Discounted Price" value={formatRupee(productData.discounted_price ?? 0)} />
          <Row label="Stock" value={String(productData.stock ?? 0)} />
          <Row label="SKU" value={String(productData.sku || '-')} />
          <Row
            label="Status"
            value={formatCatalogApprovalStatus(productData.approval_status) || '-'}
          />
          <Row label="Active" value={productData.is_active ? 'Yes' : 'No'} />
          <Row label="Featured" value={productData.is_featured ? 'Yes' : 'No'} />
          <Row label="Tags" value={Array.isArray(productData.tags) && productData.tags.length ? productData.tags.join(', ') : '-'} multiline />
        </View>

        {imageList.length ? (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Product Images</Text>
            <View style={styles.imageGrid}>
              {imageList.map((uri, index) => (
                <ProductGalleryImage key={`${uri}-${index}`} uri={uri} />
              ))}
            </View>
          </View>
        ) : null}

        <TouchableOpacity style={styles.updateBtn} onPress={() => navigation.navigate('AddProductScreen', { product: productData })}>
          <MaterialCommunityIcons name="content-save-edit-outline" size={18} color={colors.white} />
          <Text style={styles.updateBtnText}>Edit & Update Product</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.deleteBtn} onPress={handleDelete} disabled={isDeleting}>
          {isDeleting ? (
            <ActivityIndicator color="#DC2626" />
          ) : (
            <>
              <MaterialCommunityIcons name="trash-can-outline" size={18} color="#DC2626" />
              <Text style={styles.deleteBtnText}>Delete Product</Text>
            </>
          )}
        </TouchableOpacity>
      </ScrollView>
    </ScreenSafeArea>
  );
};

const Row = ({ label, value, multiline = false }: { label: string; value: string; multiline?: boolean }) => (
  <View style={styles.row}>
    <Text style={styles.rowLabel}>{label}</Text>
    <Text style={[styles.rowValue, multiline && styles.rowValueMultiline]}>{value}</Text>
  </View>
);

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  editBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#93C5FD',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  editBtnText: { fontSize: 12, fontWeight: '700', color: '#1D4ED8' },
  content: {
    paddingHorizontal: 16,
    paddingBottom: 28,
    gap: 12,
  },
  thumb: {
    width: '100%',
    height: 210,
    borderRadius: 14,
    backgroundColor: '#E5E7EB',
  },
  card: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    padding: 12,
  },
  row: {
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  rowLabel: {
    fontSize: 12,
    color: '#64748B',
    marginBottom: 4,
    fontWeight: '700',
  },
  rowValue: {
    fontSize: 14,
    color: '#111827',
    fontWeight: '600',
  },
  rowValueMultiline: {
    lineHeight: 20,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#111827',
    marginBottom: 10,
  },
  statusBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  statusBannerText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
  },
  imageGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  gridImage: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: 10,
    backgroundColor: '#E5E7EB',
  },
  gridImageWrap: {
    width: '31%',
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: '#E5E7EB',
  },
  updateBtn: {
    height: 46,
    borderRadius: 12,
    backgroundColor: colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  updateBtnText: {
    color: colors.white,
    fontSize: 14,
    fontWeight: '700',
  },
  deleteBtn: {
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#FECACA',
    backgroundColor: '#FEF2F2',
    justifyContent: 'center',
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  deleteBtnText: {
    color: '#DC2626',
    fontSize: 14,
    fontWeight: '700',
  },
  centerWrap: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyText: { color: '#6B7280' },
});

export default ProductDetailScreen;
