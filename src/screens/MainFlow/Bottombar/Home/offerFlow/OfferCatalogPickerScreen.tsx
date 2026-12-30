import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  InteractionManager,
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
import { filterCatalogByCategory, getItemThumbnailUri, resolveCatalogKind } from './merchantItemMode';
import { formatRupee } from './rewardTypeUtils';
import { appAlert } from '../../../../../services/dialogService';
import { API_HOST } from '../../../../../config/env';

export type CatalogPickerResult = {
  kind: 'product' | 'service';
  id: string;
  masterServiceId?: string;
  name?: string;
  thumbnail?: string;
  price?: number;
  sellingPrice?: number;
  offerPrice?: number;
  description?: string;
};

type CatalogItem = {
  kind: 'product' | 'service';
  id: string;
  masterServiceId?: string;
  name: string;
  price: number;
  sellingPrice: number;
  offerPrice: number;
  thumbnail?: string;
  description?: string;
  category_id?: any;
  subcategory_id?: any;
};

const readPrices = (price?: number, discounted?: number) => {
  const selling = Number(price);
  const offer = Number(discounted);
  const sellingPrice = Number.isFinite(selling) && selling > 0
    ? selling
    : (Number.isFinite(offer) && offer > 0 ? offer : 0);
  const offerPrice = Number.isFinite(offer) && offer > 0 ? offer : sellingPrice;
  return { sellingPrice, offerPrice, price: offerPrice || sellingPrice };
};

const mapProduct = (product: MerchantProduct): CatalogItem => ({
  kind: 'product',
  id: String(product._id || (product as { id?: string }).id || ''),
  name: product.name || 'Untitled product',
  ...readPrices(product.price, product.discounted_price),
  thumbnail: product.thumbnail,
  description: product.description,
  category_id: product.category_id,
  subcategory_id: (product as any).subcategory_id,
});

const mapService = (service: MerchantService): CatalogItem => ({
  kind: 'service',
  id: service._id,
  masterServiceId:
    typeof service.service_id === 'string'
      ? service.service_id
      : service.service_id?._id,
  name: service.name || 'Untitled service',
  ...readPrices(service.price, service.discounted_price),
  thumbnail: service.thumbnail,
  description: service.description,
  category_id: (service as any).category_id,
  subcategory_id: (service as any).subcategory_id,
});

const resolveAssetUrl = (url?: string) => {
  if (!url) return '';
  if (/^https?:\/\//i.test(url)) return url;
  return `${API_HOST}${url.startsWith('/') ? '' : '/'}${url}`;
};

const OfferCatalogPickerScreen = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { authToken, shopDraft } = useAppContext();

  const catalogType = (route?.params?.catalogType || resolveCatalogKind(shopDraft)) as 'product' | 'service';
  const selectedId = String(route?.params?.selectedId || '');
  const allowMultiple = Boolean(route?.params?.allowMultiple);
  const title = route?.params?.title || (catalogType === 'service' ? 'Select Service' : 'Select Product');
  const onSelect = route?.params?.onSelect as ((result: CatalogPickerResult) => void) | undefined;
  const onSelectMany = route?.params?.onSelectMany as ((results: CatalogPickerResult[]) => void) | undefined;
  const categoryFilterId = String(route?.params?.categoryId || shopDraft.categoryId || '');

  const [search, setSearch] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>(
    Array.isArray(route?.params?.selectedIds)
      ? route.params.selectedIds.map(String)
      : selectedId
        ? [selectedId]
        : [],
  );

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
          const mapped = filterCatalogByCategory(services.map(mapService), categoryFilterId);
          setItems(mapped);
          return;
        }

        const response = await fetchMerchantProductsRequest(authToken);
        if (cancelled) return;
        const products = response?.products?.length ? response.products : preloadedProducts;
        const mapped = filterCatalogByCategory(products.map(mapProduct), categoryFilterId);
        setItems(mapped);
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

  const toResult = (item: CatalogItem): CatalogPickerResult => ({
    kind: item.kind,
    id: item.id,
    masterServiceId: item.masterServiceId,
    name: item.name,
    thumbnail: getItemThumbnailUri(item as any, resolveAssetUrl) || undefined,
    price: item.price,
    sellingPrice: item.sellingPrice,
    offerPrice: item.offerPrice,
    description: item.description,
  });

  const returnWith = (callback: () => void) => {
    navigation.goBack();
    InteractionManager.runAfterInteractions(() => {
      setTimeout(callback, 280);
    });
  };

  const handleSelect = (item: CatalogItem) => {
    if (allowMultiple) {
      setSelectedIds((prev) => (prev.includes(item.id) ? prev.filter((id) => id !== item.id) : [...prev, item.id]));
      return;
    }
    const result = toResult(item);
    returnWith(() => onSelect?.(result));
  };

  const confirmMultiple = () => {
    const selected = items.filter((item) => selectedIds.includes(item.id)).map(toResult);
    returnWith(() => {
      onSelectMany?.(selected);
      if (!onSelectMany && selected[0]) {
        onSelect?.(selected[0]);
      }
    });
  };

  const renderItem = ({ item }: { item: CatalogItem }) => {
    const isSelected = selectedIds.includes(item.id);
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
          <View style={styles.priceLine}>
            <Text style={[styles.rowPrice, item.offerPrice < item.sellingPrice && styles.rowPriceStrike]}>
              {formatRupee(item.sellingPrice)}
            </Text>
            <Text style={styles.rowOfferPrice}>{formatRupee(item.offerPrice)}</Text>
          </View>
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
                  : `No ${catalogType === 'service' ? 'services' : 'products'} in ${shopDraft.category || 'your category'}`}
              </Text>
              <Text style={styles.emptySub}>
                Only items from your shop category are shown. Add matching catalog items, then come back to select.
              </Text>
            </View>
          }
        />
      )}
      {allowMultiple ? (
        <TouchableOpacity style={styles.confirmBtn} onPress={confirmMultiple}>
          <Text style={styles.confirmBtnText}>
            {selectedIds.length ? `Add ${selectedIds.length} selected` : 'Done'}
          </Text>
        </TouchableOpacity>
      ) : null}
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
  priceLine: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  rowPrice: { fontSize: 13, fontWeight: '800', color: '#64748B' },
  rowPriceStrike: { textDecorationLine: 'line-through', color: '#94A3B8', fontWeight: '700' },
  rowOfferPrice: { fontSize: 13, fontWeight: '800', color: '#2563EB' },
  confirmBtn: {
    margin: 14,
    minHeight: 48,
    borderRadius: 14,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmBtnText: { color: '#fff', fontWeight: '800', fontSize: 15 },
  emptyWrap: { alignItems: 'center', paddingTop: 60, paddingHorizontal: 24, gap: 8 },
  emptyTitle: { fontSize: 16, fontWeight: '800', color: '#334155', textAlign: 'center' },
  emptySub: { fontSize: 13, color: '#64748B', textAlign: 'center', lineHeight: 20 },
});
