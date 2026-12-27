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
import ScreenHeader from '../../../../components/ScreenHeader';
import { useAppContext } from '../../../../context/AppContext';
import { appAlert } from '../../../../services/dialogService';
import {
  Category,
  deleteMerchantServiceRequest,
  fetchCategoriesRequest,
  fetchMerchantServiceByIdRequest,
  fetchSubcategoriesRequest,
  MerchantCatalogServiceRef,
  MerchantService,
  Subcategory,
} from '../../../../services/merchantApi';
import { parseSpecificationsFromProduct } from '../../../../helpers/catalogSpecificationsUtils';
import {
  formatCatalogApprovalStatus,
  getCatalogApprovalBannerColors,
} from '../../../../helpers/catalogApprovalStatus';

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

const ServiceGalleryImage = ({ uri }: { uri: string }) => {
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

const formatDateTime = (value?: string) => {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString();
};

const titleCase = (value?: string) => {
  if (!value) return '-';
  return value
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(' ');
};

const resolveCatalogServiceRef = (value: MerchantService['service_id']): MerchantCatalogServiceRef | undefined => {
  if (!value || typeof value === 'string') return undefined;
  return value as MerchantCatalogServiceRef;
};

const ServiceDetailScreen = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { authToken } = useAppContext();
  const routeService = route?.params?.service as MerchantService | undefined;
  const [serviceData, setServiceData] = useState<MerchantService | undefined>(routeService);
  const [isDeleting, setIsDeleting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [categories, setCategories] = useState<Category[]>([]);
  const [subcategories, setSubcategories] = useState<Subcategory[]>([]);

  const categoryId = useMemo(() => resolveIdValue(serviceData?.category_id), [serviceData?.category_id]);
  const subcategoryId = useMemo(() => resolveIdValue(serviceData?.subcategory_id), [serviceData?.subcategory_id]);
  const thumbnailUri = useMemo(() => resolveImageUri(serviceData?.thumbnail), [serviceData?.thumbnail]);
  const imageList = useMemo(
    () => (Array.isArray(serviceData?.images) ? serviceData.images.map((item) => resolveImageUri(item)).filter(Boolean) : []),
    [serviceData?.images],
  );

  useEffect(() => {
    const loadCategories = async () => {
      if (!authToken) return;
      try {
        const response = await fetchCategoriesRequest(authToken);
        setCategories(response?.categories || []);
      } catch {
        setCategories([]);
      }
    };
    loadCategories();
  }, [authToken]);

  useEffect(() => {
    const loadSubcategories = async () => {
      if (!authToken || !categoryId) {
        setSubcategories([]);
        return;
      }
      try {
        const response = await fetchSubcategoriesRequest(authToken, categoryId);
        setSubcategories(response?.subcategories || []);
      } catch {
        setSubcategories([]);
      }
    };
    loadSubcategories();
  }, [authToken, categoryId]);

  const categoryName = useMemo(() => {
    const fromApi = categories.find((cat) => cat._id === categoryId)?.label;
    return fromApi || resolveLabelValue(serviceData?.category_id) || '-';
  }, [categories, categoryId, serviceData?.category_id]);

  const subcategoryName = useMemo(() => {
    const fromApi = subcategories.find((sub) => (sub._id || sub.value || sub.name || '') === subcategoryId);
    return fromApi?.label || fromApi?.name || fromApi?.value || resolveLabelValue(serviceData?.subcategory_id) || '-';
  }, [subcategories, subcategoryId, serviceData?.subcategory_id]);

  const catalogServiceRef = useMemo(() => resolveCatalogServiceRef(serviceData?.service_id), [serviceData?.service_id]);
  const catalogServiceId = useMemo(() => resolveIdValue(serviceData?.service_id), [serviceData?.service_id]);
  const specificationRows = useMemo(
    () => parseSpecificationsFromProduct(serviceData?.specifications),
    [serviceData?.specifications],
  );
  const provider = serviceData?.service_provider;
  const providerSpecialisation = useMemo(() => {
    if (!Array.isArray(provider?.specialisation) || !provider.specialisation.length) return '-';
    return provider.specialisation.filter(Boolean).join(', ');
  }, [provider?.specialisation]);

  useEffect(() => {
    const loadService = async () => {
      if (!authToken || !routeService?._id) return;
      try {
        const response = await fetchMerchantServiceByIdRequest(authToken, routeService._id);
        if (response?.service) {
          setServiceData(response.service);
        }
      } catch {
        // Keep list payload if detail fetch fails.
      }
    };
    loadService();
  }, [authToken, routeService?._id]);

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      if (authToken && serviceData?._id) {
        const response = await fetchMerchantServiceByIdRequest(authToken, serviceData._id);
        if (response?.service) {
          setServiceData(response.service);
        }
      }
    } finally {
      setRefreshing(false);
    }
  };

  const handleDelete = () => {
    if (!authToken || !serviceData?._id) {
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
            setIsDeleting(true);
            await deleteMerchantServiceRequest(authToken, serviceData._id);
            appAlert('Deleted', 'Service deleted successfully.', [
              { text: 'OK', onPress: () => navigation.goBack() },
            ]);
          } catch (error: any) {
            appAlert('Delete failed', error?.message || 'Unable to delete service right now.');
          } finally {
            setIsDeleting(false);
          }
        },
      },
    ]);
  };

  if (!serviceData) {
    return (
      <ScreenSafeArea style={styles.container}>
        <View style={styles.centerWrap}>
          <Text style={styles.emptyText}>Service details not found.</Text>
        </View>
      </ScreenSafeArea>
    );
  }

  return (
    <ScreenSafeArea style={styles.container}>
      <ScreenHeader
        title="Service Detail"
        rightElement={
          <TouchableOpacity style={styles.editBtn} onPress={() => navigation.navigate('AddServiceScreen', { service: serviceData })}>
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

        {formatCatalogApprovalStatus(serviceData.approval_status) ? (
          <View
            style={[
              styles.statusBanner,
              {
                backgroundColor: getCatalogApprovalBannerColors(serviceData.approval_status).bg,
                borderColor: getCatalogApprovalBannerColors(serviceData.approval_status).border,
              },
            ]}
          >
            <MaterialCommunityIcons
              name="information-outline"
              size={18}
              color={getCatalogApprovalBannerColors(serviceData.approval_status).icon}
            />
            <Text
              style={[
                styles.statusBannerText,
                { color: getCatalogApprovalBannerColors(serviceData.approval_status).color },
              ]}
            >
              Status: {formatCatalogApprovalStatus(serviceData.approval_status)}
              {serviceData.rejection_reason ? ` — ${serviceData.rejection_reason}` : ''}
            </Text>
          </View>
        ) : null}

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Overview</Text>
          <Row label="Service Name" value={String(serviceData.name || '-')} />
          <Row label="Description" value={String(serviceData.description || '-')} multiline />
          <Row label="Type" value={titleCase(serviceData.type || 'service')} />
          <Row label="Category" value={categoryName} />
          <Row label="Subcategory" value={subcategoryName} />
          <Row label="Price" value={formatRupee(serviceData.price ?? 0)} />
          <Row label="Offer / Discounted Price" value={formatRupee(serviceData.discounted_price ?? 0)} />
          <Row label="Pricing Type" value={titleCase(serviceData.pricing_type || 'fixed')} />
          <Row
            label="Status"
            value={formatCatalogApprovalStatus(serviceData.approval_status) || '-'}
          />
          <Row label="Active" value={serviceData.is_active ? 'Yes' : 'No'} />
          <Row label="Featured" value={serviceData.is_featured ? 'Yes' : 'No'} />
          <Row
            label="Rating"
            value={
              serviceData.ratings
                ? `${serviceData.ratings.average ?? 0} (${serviceData.ratings.count ?? 0} reviews)`
                : '-'
            }
          />
          <Row label="Tags" value={Array.isArray(serviceData.tags) && serviceData.tags.length ? serviceData.tags.join(', ') : '-'} multiline />
          <Row label="Created" value={formatDateTime(serviceData.createdAt)} />
          <Row label="Last Updated" value={formatDateTime(serviceData.updatedAt)} />
        </View>

        {catalogServiceId ? (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Catalog Service</Text>
            <Row label="Catalog ID" value={catalogServiceId} />
            <Row label="Catalog Name" value={String(catalogServiceRef?.name || serviceData.name || '-')} />
            <Row label="Catalog Status" value={titleCase(catalogServiceRef?.status || '-')} />
          </View>
        ) : null}

        {provider?.name || provider?.designation || provider?.experience != null ? (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Service Provider</Text>
            <Row label="Name" value={String(provider?.name || '-')} />
            <Row label="Designation" value={String(provider?.designation || '-')} />
            <Row
              label="Experience"
              value={provider?.experience != null ? `${provider.experience} year(s)` : '-'}
            />
            <Row label="Gender" value={titleCase(provider?.gender || '-')} />
            <Row label="Specialisation" value={providerSpecialisation} multiline />
          </View>
        ) : null}

        {specificationRows.length ? (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Specifications</Text>
            {specificationRows.map((spec) => (
              <Row key={`${spec.key}-${spec.value}`} label={spec.key} value={spec.value} />
            ))}
          </View>
        ) : null}

        {imageList.length ? (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Service Images</Text>
            <View style={styles.imageGrid}>
              {imageList.map((uri, index) => (
                <ServiceGalleryImage key={`${uri}-${index}`} uri={uri} />
              ))}
            </View>
          </View>
        ) : null}

        <TouchableOpacity style={styles.updateBtn} onPress={() => navigation.navigate('AddServiceScreen', { service: serviceData })}>
          <MaterialCommunityIcons name="content-save-edit-outline" size={18} color={colors.white} />
          <Text style={styles.updateBtnText}>Edit & Update Service</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.deleteBtn} onPress={handleDelete} disabled={isDeleting}>
          {isDeleting ? (
            <ActivityIndicator color="#DC2626" />
          ) : (
            <>
              <MaterialCommunityIcons name="trash-can-outline" size={18} color="#DC2626" />
              <Text style={styles.deleteBtnText}>Delete Service</Text>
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
  content: { paddingHorizontal: 16, paddingBottom: 28, gap: 12 },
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
  statusBannerPending: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
  },
  statusBannerText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: '#92400E',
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

export default ServiceDetailScreen;
