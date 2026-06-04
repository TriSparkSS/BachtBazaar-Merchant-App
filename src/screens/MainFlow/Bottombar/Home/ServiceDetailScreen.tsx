import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  RefreshControl,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useNavigation, useRoute } from '@react-navigation/native';
import { colors, safeTop } from '../../../../helpers/styles';
import { useAppContext } from '../../../../context/AppContext';
import { appAlert } from '../../../../services/dialogService';
import {
  Category,
  deleteMerchantServiceRequest,
  fetchCategoriesRequest,
  fetchMerchantServiceByIdRequest,
  fetchSubcategoriesRequest,
  MerchantService,
  Subcategory,
} from '../../../../services/merchantApi';

const resolveImageUri = (value: any): string => {
  const toAbsolute = (uri: string) => {
    if (!uri) return '';
    if (/^(https?:|file:|content:|data:)/i.test(uri)) return uri;
    if (uri.startsWith('/')) return `https://bachatbazaar.tech${uri}`;
    return `https://bachatbazaar.tech/${uri}`;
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
      <SafeAreaView style={[styles.container, { paddingTop: safeTop }]}>
        <View style={styles.centerWrap}>
          <Text style={styles.emptyText}>Service details not found.</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { paddingTop: safeTop }]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <MaterialCommunityIcons name="arrow-left" size={24} color={colors.darkGray} />
        </TouchableOpacity>
        <Text style={styles.title}>Service Detail</Text>
        <TouchableOpacity style={styles.editBtn} onPress={() => navigation.navigate('AddServiceScreen', { service: serviceData })}>
          <MaterialCommunityIcons name="pencil-outline" size={16} color="#C2410C" />
          <Text style={styles.editBtnText}>Edit</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        {thumbnailUri ? <Image source={{ uri: thumbnailUri }} style={styles.thumb} /> : null}

        <View style={styles.card}>
          <Row label="Service Name" value={String(serviceData.name || '-')} />
          <Row label="Description" value={String(serviceData.description || '-')} multiline />
          <Row label="Category" value={categoryName} />
          <Row label="Subcategory" value={subcategoryName} />
          <Row label="Price" value={`Rs ${serviceData.price ?? 0}`} />
          <Row label="Discounted Price" value={`Rs ${serviceData.discounted_price ?? 0}`} />
          <Row label="Pricing Type" value={String(serviceData.pricing_type || 'fixed')} />
          <Row label="Active" value={serviceData.is_active ? 'Yes' : 'No'} />
          <Row label="Featured" value={serviceData.is_featured ? 'Yes' : 'No'} />
          <Row label="Tags" value={Array.isArray(serviceData.tags) && serviceData.tags.length ? serviceData.tags.join(', ') : '-'} multiline />
        </View>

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
    </SafeAreaView>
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
  header: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#EEF2F7',
    justifyContent: 'center',
    alignItems: 'center',
  },
  title: { flex: 1, fontSize: 20, fontWeight: '800', color: '#0F172A' },
  editBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFF7ED',
    borderWidth: 1,
    borderColor: '#FDBA74',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  editBtnText: { fontSize: 12, fontWeight: '700', color: '#C2410C' },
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
    backgroundColor: colors.orange,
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
