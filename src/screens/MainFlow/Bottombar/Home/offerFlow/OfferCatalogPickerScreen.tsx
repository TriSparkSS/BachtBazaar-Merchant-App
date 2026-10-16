import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import ScreenSafeArea from '../../../../../components/ScreenSafeArea';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useNavigation, useRoute } from '@react-navigation/native';
import { colors } from '../../../../../helpers/styles';
import ScreenHeader from '../../../../../components/ScreenHeader';
import { useAppContext } from '../../../../../context/AppContext';
import {
  fetchMerchantProductsRequest,
  fetchMerchantServicesRequest,
  MerchantProduct,
  MerchantService,
} from '../../../../../services/merchantApi';
import { getItemThumbnailUri, resolveCatalogKind } from './merchantItemMode';
import { formatRupee } from './rewardTypeUtils';
import { appAlert } from '../../../../../services/dialogService';

export type CatalogPickerResult = {
  kind: 'product' | 'service';
  id: string;
  name?: string;
  thumbnail?: string;
  price?: number;
  description?: string;
};

type CatalogItem = {
  kind: 'product' | 'service';
  id: string;
  name: string;
  price: number;
  thumbnail?: string;
  description?: string;
};

const mapProduct = (product: MerchantProduct): CatalogItem => ({
  kind: 'product',
  id: product._id,
  name: product.name || 'Untitled product',
  price: product.discounted_price ?? product.price ?? 0,
  thumbnail: product.thumbnail,
  description: product.description,
});

const mapService = (service: MerchantService): CatalogItem => ({
  kind: 'service',
  id: service._id,
  name: service.name || 'Untitled service',
  price: service.discounted_price ?? service.price ?? 0,
  thumbnail: service.thumbnail,
  description: service.description,
});

const resolveAssetUrl = (url?: string) => {
  if (!url) return '';
  if (/^https?:\/\//i.test(url)) return url;
  return `https://bachatbazaar.tech${url.startsWith('/') ? '' : '/'}${url}`;
};

const OfferCatalogPickerScreen = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { authToken, shopDraft } = useAppContext();

  const catalogType = (route?.params?.catalogType || resolveCatalogKind(shopDraft)) as 'product' | 'service';
  const selectedId = String(route?.params?.selectedId || '');
  const title = route?.params?.title || (catalogType === 'service' ? 'Select Service' : 'Select Product');
  const onSelect = route?.params?.onSelect as ((result: CatalogPickerResult) => void) | undefined;

  const [search, setSearch] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [items, setItems] = useState<CatalogItem[]>([]);

  useEffect(() => {
    let cancelled = false;

    const loadCatalog = async () => {
      if (!authToken) {
        if (!cancelled) {
          setItems([]);
          setIsLoading(false);
        }
        return;
      }

      const preloadedProducts = Array.isArray(route?.params?.preloadedProducts)
        ? (route.params.preloadedProducts as MerchantProduct[])
        : [];
      const preloadedServices = Array.isArray(route?.params?.preloadedServices)
        ? (route.params.preloadedServices as MerchantService[])
        : [];

      try {
        if (!cancelled) {
          setIsLoading(true);
        }

        if (catalogType === 'service') {
          const response = await fetchMerchantServicesRequest(authToken);
          if (cancelled) return;
          const services = response?.services?.length ? response.services : preloadedServices;
          setItems(services.map(mapService));
          return;
        }

        const response = await fetchMerchantProductsRequest(authToken);
        if (cancelled) return;
        const products = response?.products?.length ? response.products : preloadedProducts;
        setItems(products.map(mapProduct));
      } catch (error: any) {
        if (cancelled) return;
        setItems([]);
        appAlert(
          catalogType === 'service' ? 'Services error' : 'Products error',
          error?.message || `Unable to load ${catalogType === 'service' ? 'services' : 'products'} right now.`,
        );
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    };

    loadCatalog();
    return () => {
      cancelled = true;
    };
  }, [authToken, catalogType, route?.params?.preloadedProducts, route?.params?.preloadedServices]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) => {
      const name = item.name.toLowerCase();
      const desc = String(item.description || '').toLowerCase();
      return name.includes(q) || desc.includes(q);
    });
  }, [items, search]);

  const handleSelect = (item: CatalogItem) => {
    onSelect?.({
      kind: item.kind,
      id: item.id,
      name: item.name,
      thumbnail: getItemThumbnailUri(item as any, resolveAssetUrl) || undefined,
      price: item.price,
      description: item.description,
    });
    navigation.goBack();
  };

  const renderItem = ({ item }: { item: CatalogItem }) => {
    const isSelected = item.id === selectedId;
    const thumb = getItemThumbnailUri(item as any, resolveAssetUrl);

    return (
      <TouchableOpacity
        style={[styles.row, isSelected && styles.rowSelected]}
        onPress={() => handleSelect(item)}
        activeOpacity={0.85}
      >
        {thumb ? (
          <Image source={{ uri: thumb }} style={styles.thumb} resizeMode="contain" />
        ) : (
          <View style={styles.thumbFallback}>
            <MaterialCommunityIcons
              name={item.kind === 'service' ? 'briefcase-outline' : 'package-variant'}
              size={22}
              color="#94A3B8"
            />
          </View>
        )}
        <View style={styles.rowBody}>
          <Text style={styles.rowTitle} numberOfLines={2}>
            {item.name}
          </Text>
          {!!item.description ? (
            <Text style={styles.rowDesc} numberOfLines={1}>
              {item.description}
            </Text>
          ) : null}
          <Text style={styles.rowPrice}>{formatRupee(item.price)}</Text>
        </View>
        {isSelected ? (
          <View style={styles.selectedChip}>
            <MaterialCommunityIcons name="check" size={12} color="#fff" />
            <Text style={styles.selectedChipText}>Selected</Text>
          </View>
        ) : (
          <MaterialCommunityIcons name="chevron-right" size={20} color="#CBD5E1" />
        )}
      </TouchableOpacity>
    );
  };

  return (
    <ScreenSafeArea style={styles.container}>
      <ScreenHeader title={title} />

      <View style={styles.searchWrap}>
        <MaterialCommunityIcons name="magnify" size={20} color="#64748B" />
        <TextInput
          style={styles.searchInput}
          value={search}
          onChangeText={setSearch}
          placeholder={catalogType === 'service' ? 'Search services' : 'Search products'}
          placeholderTextColor="#94A3B8"
          autoCapitalize="none"
          autoCorrect={false}
        />
        {search ? (
          <TouchableOpacity onPress={() => setSearch('')}>
            <MaterialCommunityIcons name="close-circle" size={18} color="#94A3B8" />
          </TouchableOpacity>
        ) : null}
      </View>

      {isLoading ? (
        <View style={styles.loaderWrap}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.loaderText}>Loading {catalogType === 'service' ? 'services' : 'products'}...</Text>
        </View>
      ) : (
        <FlatList
          data={filteredItems}
          keyExtractor={(item, index) => `${item.kind}-${item.id || index}`}
          renderItem={renderItem}
          contentContainerStyle={styles.listContent}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            <View style={styles.emptyWrap}>
              <MaterialCommunityIcons
                name={catalogType === 'service' ? 'briefcase-search-outline' : 'package-variant-closed'}
                size={40}
                color="#CBD5E1"
              />
              <Text style={styles.emptyTitle}>
                {search.trim()
                  ? `No ${catalogType === 'service' ? 'services' : 'products'} match your search`
                  : `No ${catalogType === 'service' ? 'services' : 'products'} found`}
              </Text>
              <Text style={styles.emptySub}>
                Add items from your catalog first, then come back to select.
              </Text>
            </View>
          }
        />
      )}
    </ScreenSafeArea>
  );
};

export default OfferCatalogPickerScreen;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  searchWrap: {
    marginHorizontal: 14,
    marginTop: 12,
    marginBottom: 8,
    minHeight: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#fff',
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 15, color: '#111827', paddingVertical: 8 },
  loaderWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  loaderText: { fontSize: 13, color: '#64748B', fontWeight: '600' },
  listContent: { paddingHorizontal: 14, paddingBottom: 24, gap: 10 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    backgroundColor: '#fff',
    padding: 12,
  },
  rowSelected: { borderColor: '#93C5FD', backgroundColor: '#EFF6FF' },
  thumb: { width: 64, height: 64, borderRadius: 14, backgroundColor: '#E2E8F0' },
  thumbFallback: {
    width: 64,
    height: 64,
    borderRadius: 14,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectedChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#2563EB',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  selectedChipText: { fontSize: 10, fontWeight: '800', color: '#fff' },
  rowBody: { flex: 1 },
  rowTitle: { fontSize: 15, fontWeight: '800', color: '#111827' },
  rowDesc: { fontSize: 12, color: '#64748B', marginTop: 2, lineHeight: 16 },
  rowPrice: { fontSize: 13, fontWeight: '800', color: '#2563EB', marginTop: 6 },
  emptyWrap: { alignItems: 'center', paddingTop: 60, paddingHorizontal: 24, gap: 8 },
  emptyTitle: { fontSize: 16, fontWeight: '800', color: '#334155', textAlign: 'center' },
  emptySub: { fontSize: 13, color: '#64748B', textAlign: 'center', lineHeight: 20 },
});
