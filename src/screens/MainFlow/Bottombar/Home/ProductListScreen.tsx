import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Dimensions,
  FlatList,
  Image,
  ListRenderItem,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import ScreenSafeArea from '../../../../components/ScreenSafeArea';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { colors } from '../../../../helpers/styles';
import ScreenHeader from '../../../../components/ScreenHeader';
import { useAppContext } from '../../../../context/AppContext';
import { appAlert } from '../../../../services/dialogService';
import {
  fetchCategoriesRequest,
  fetchMerchantProductsRequest,
  fetchSubcategoriesRequest,
  Category,
  MerchantProduct,
  Subcategory,
} from '../../../../services/merchantApi';
import { formatRupee } from '../../../../helpers/currency';
import {
  formatCatalogApprovalStatus,
  getCatalogApprovalDotColor,
} from '../../../../helpers/catalogApprovalStatus';
import {
  filterSubcategoriesForShop,
  productMatchesSubcategoryFilter,
  resolveCatalogRefId,
  resolveCatalogRefLabel,
  resolveCategoryIdFromDraft,
  ShopCategoryDraft,
} from '../../../../helpers/shopCategoryUtils';

const SIDEBAR_WIDTH = 92;
const GRID_GAP = 10;
const SCREEN_WIDTH = Dimensions.get('window').width;
const GRID_CARD_WIDTH = (SCREEN_WIDTH - SIDEBAR_WIDTH - GRID_GAP * 3) / 2;

type FilterOption = {
  id: string;
  label: string;
  count: number;
};

const resolveSubcategoryLabel = (sub: Subcategory) =>
  sub.label || sub.name || sub.value || 'Subcategory';

const ProductGridCard = ({
  item,
  onOpen,
  onEdit,
}: {
  item: MerchantProduct;
  onOpen: () => void;
  onEdit: () => void;
}) => {
  const statusLabel = formatCatalogApprovalStatus(item.approval_status);
  const dotColor = getCatalogApprovalDotColor(item.approval_status, item.is_active);
  const hasDiscount =
    item.discounted_price != null &&
    item.price != null &&
    item.discounted_price < item.price;

  return (
    <View style={styles.gridCard}>
      <TouchableOpacity activeOpacity={0.9} onPress={onOpen}>
        <View style={styles.gridImageWrap}>
          {item.thumbnail ? (
            <Image source={{ uri: item.thumbnail }} style={styles.gridImage} resizeMode="contain" />
          ) : (
            <View style={[styles.gridImage, styles.gridImagePlaceholder]}>
              <MaterialCommunityIcons name="image-outline" size={22} color="#94A3B8" />
            </View>
          )}
          <View style={[styles.liveDot, { backgroundColor: dotColor }]} />
          {item.is_featured ? (
            <View style={styles.featuredBadge}>
              <MaterialCommunityIcons name="star" size={10} color="#92400E" />
            </View>
          ) : null}
        </View>

        <View style={styles.gridBody}>
          <Text style={styles.gridName} numberOfLines={2}>
            {item.name || 'Untitled product'}
          </Text>
          <View style={styles.gridPriceRow}>
            <Text style={styles.gridPrice}>{formatRupee(item.discounted_price ?? item.price ?? 0)}</Text>
            {hasDiscount ? <Text style={styles.gridCutPrice}>{formatRupee(item.price)}</Text> : null}
          </View>
          <View style={styles.gridMetaRow}>
            <MaterialCommunityIcons name="package-variant-closed" size={11} color="#64748B" />
            <Text style={styles.gridMetaText}>{item.stock ?? 0}</Text>
            {statusLabel ? (
              <Text style={[styles.gridStatusText, { color: dotColor }]} numberOfLines={1}>
                {statusLabel}
              </Text>
            ) : null}
          </View>
        </View>
      </TouchableOpacity>

      <TouchableOpacity style={styles.editIconBtn} onPress={onEdit} hitSlop={8}>
        <MaterialCommunityIcons name="pencil-outline" size={13} color="#1D4ED8" />
      </TouchableOpacity>
    </View>
  );
};

const ProductListScreen = () => {
  const navigation = useNavigation<any>();
  const { authToken, shopDraft } = useAppContext();
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [products, setProducts] = useState<MerchantProduct[]>([]);
  const [totalProducts, setTotalProducts] = useState(0);
  const pageRef = useRef(1);
  const hasMoreRef = useRef(false);
  const loadingMoreRef = useRef(false);
  const [subcategories, setSubcategories] = useState<Subcategory[]>([]);
  const [selectedFilterId, setSelectedFilterId] = useState('all');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const shopCategoryDraft = useMemo<ShopCategoryDraft>(
    () => ({
      categoryId: shopDraft.categoryId,
      category: shopDraft.category,
      subCategoryId: shopDraft.subCategoryId,
      subCategory: shopDraft.subCategory,
      subCategoryIds: shopDraft.subCategoryIds,
      subCategories: shopDraft.subCategories,
    }),
    [
      shopDraft.categoryId,
      shopDraft.category,
      shopDraft.subCategoryId,
      shopDraft.subCategory,
      shopDraft.subCategoryIds,
      shopDraft.subCategories,
    ],
  );

  const loadData = useCallback(
    async (isPullToRefresh = false) => {
      if (!authToken) {
        setProducts([]);
        setSubcategories([]);
        setIsLoading(false);
        return;
      }

      try {
        if (isPullToRefresh) {
          setRefreshing(true);
        } else {
          setIsLoading(true);
        }

        const [productsResponse, categoryResponse] = await Promise.all([
          fetchMerchantProductsRequest(authToken, { page: 1, limit: 10 }),
          fetchCategoriesRequest(authToken).catch(() => ({ categories: [] as Category[] })),
        ]);

        const nextProducts = productsResponse?.products || [];
        const currentPage = Number(productsResponse?.currentPage || 1);
        const pages = Number(productsResponse?.pages || 1);
        pageRef.current = currentPage;
        hasMoreRef.current = currentPage < pages;
        setTotalProducts(Number(productsResponse?.total || nextProducts.length));
        setProducts(nextProducts);

        const categories = categoryResponse?.categories || [];
        const categoryId = resolveCategoryIdFromDraft('', categories, shopCategoryDraft);

        if (!categoryId) {
          setSubcategories([]);
          return;
        }

        const subResponse = await fetchSubcategoriesRequest(authToken, categoryId);
        setSubcategories(filterSubcategoriesForShop(subResponse?.subcategories || [], shopCategoryDraft));
      } catch (error: any) {
        appAlert('Products error', error?.message || 'Unable to load products right now.');
      } finally {
        setIsLoading(false);
        setRefreshing(false);
      }
    },
    [authToken, shopCategoryDraft],
  );

  const loadMoreProducts = useCallback(async () => {
    if (!authToken || !hasMoreRef.current || loadingMoreRef.current) {
      return;
    }

    loadingMoreRef.current = true;
    setLoadingMore(true);
    try {
      const nextPage = pageRef.current + 1;
      const response = await fetchMerchantProductsRequest(authToken, { page: nextPage, limit: 10 });
      const nextProducts = response.products || [];
      const currentPage = Number(response.currentPage || nextPage);
      const pages = Number(response.pages || currentPage);
      pageRef.current = currentPage;
      hasMoreRef.current = currentPage < pages;
      setTotalProducts(Number(response.total || 0));
      setProducts((current) => {
        const seen = new Set(current.map((item) => item._id).filter(Boolean));
        const added = nextProducts.filter((item) => item._id && !seen.has(item._id));
        if (!added.length) {
          hasMoreRef.current = false;
        }
        return added.length ? [...current, ...added] : current;
      });
    } catch (error: any) {
      appAlert('Products error', error?.message || 'Unable to load more products right now.');
    } finally {
      loadingMoreRef.current = false;
      setLoadingMore(false);
    }
  }, [authToken]);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData]),
  );

  const filterOptions = useMemo(() => {
    const subFilters: FilterOption[] = subcategories.map((sub) => {
      const id = sub._id || '';
      const label = resolveSubcategoryLabel(sub);
      const count = products.filter((product) => productMatchesSubcategoryFilter(product, id, label)).length;
      return { id, label, count };
    });

    const knownIds = new Set(subFilters.map((item) => item.id));
    const knownLabels = new Set(subFilters.map((item) => item.label.trim().toLowerCase()));

    products.forEach((product) => {
      const id = resolveCatalogRefId(product.subcategory_id);
      const label = resolveCatalogRefLabel(product.subcategory_id) || 'Other';
      const labelKey = label.trim().toLowerCase();
      if ((id && knownIds.has(id)) || knownLabels.has(labelKey)) {
        return;
      }
      if (id) knownIds.add(id);
      if (labelKey) knownLabels.add(labelKey);
      subFilters.push({
        id: id || labelKey,
        label,
        count: products.filter((item) => productMatchesSubcategoryFilter(item, id || labelKey, label)).length,
      });
    });

    return [{ id: 'all', label: 'All', count: products.length }, ...subFilters];
  }, [products, subcategories]);

  const selectedFilterLabel = useMemo(
    () => filterOptions.find((option) => option.id === selectedFilterId)?.label || '',
    [filterOptions, selectedFilterId],
  );

  const filteredProducts = useMemo(() => {
    let list =
      selectedFilterId === 'all'
        ? products
        : products.filter((product) =>
            productMatchesSubcategoryFilter(product, selectedFilterId, selectedFilterLabel),
          );

    const query = searchQuery.trim().toLowerCase();
    if (!query) {
      return list;
    }

    return list.filter((product) => {
      const haystack = [
        product.name,
        product.description,
        product.sku,
        Array.isArray(product.tags) ? product.tags.join(' ') : '',
        resolveCatalogRefLabel(product.subcategory_id),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(query);
    });
  }, [products, searchQuery, selectedFilterId, selectedFilterLabel]);

  const renderFilterItem: ListRenderItem<FilterOption> = useCallback(
    ({ item }) => {
      const active = selectedFilterId === item.id;
      return (
        <TouchableOpacity
          style={[styles.filterItem, active && styles.filterItemActive]}
          activeOpacity={0.85}
          onPress={() => setSelectedFilterId(item.id)}
        >
          {active ? <View style={styles.filterActiveBar} /> : null}
          <Text style={[styles.filterLabel, active && styles.filterLabelActive]} numberOfLines={2}>
            {item.label}
          </Text>
          <Text style={[styles.filterCount, active && styles.filterCountActive]}>{item.count}</Text>
        </TouchableOpacity>
      );
    },
    [selectedFilterId],
  );

  const renderProductItem: ListRenderItem<MerchantProduct> = useCallback(
    ({ item }) => (
      <ProductGridCard
        item={item}
        onOpen={() => navigation.navigate('ProductDetailScreen', { product: item })}
        onEdit={() => navigation.navigate('AddProductScreen', { product: item })}
      />
    ),
    [navigation],
  );

  return (
    <ScreenSafeArea style={styles.container}>
      <ScreenHeader
        title="Products"
        subtitle={`${totalProducts || products.length} items in catalog`}
        rightElement={
          <View style={styles.headerActions}>
            <TouchableOpacity
              style={[styles.iconBtn, searchOpen && styles.iconBtnActive]}
              onPress={() => {
                setSearchOpen((prev) => {
                  if (prev) setSearchQuery('');
                  return !prev;
                });
              }}
              hitSlop={8}
            >
              <MaterialCommunityIcons
                name={searchOpen ? 'close' : 'magnify'}
                size={18}
                color={searchOpen ? colors.primaryDark : '#334155'}
              />
            </TouchableOpacity>
            <TouchableOpacity style={styles.addBtn} onPress={() => navigation.navigate('AddProductScreen')}>
              <MaterialCommunityIcons name="plus" size={16} color={colors.white} />
            </TouchableOpacity>
          </View>
        }
      />

      {searchOpen ? (
        <View style={styles.searchBarWrap}>
          <MaterialCommunityIcons name="magnify" size={20} color="#64748B" />
          <TextInput
            style={styles.searchInput}
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search products on this list..."
            placeholderTextColor="#94A3B8"
            autoFocus
            returnKeyType="search"
          />
          {searchQuery.length ? (
            <TouchableOpacity onPress={() => setSearchQuery('')} hitSlop={8}>
              <MaterialCommunityIcons name="close-circle" size={18} color="#94A3B8" />
            </TouchableOpacity>
          ) : null}
        </View>
      ) : null}

      {isLoading ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <View style={styles.body}>
          <View style={styles.sidebarWrap}>
            <FlatList
              data={filterOptions}
              keyExtractor={(item) => item.id}
              renderItem={renderFilterItem}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.sidebarContent}
            />
          </View>

          <FlatList
            data={filteredProducts}
            extraData={selectedFilterId}
            numColumns={2}
            keyExtractor={(item, index) => item._id || `product-${index}`}
            columnWrapperStyle={styles.gridRow}
            contentContainerStyle={styles.gridContent}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl refreshing={refreshing} onRefresh={() => loadData(true)} tintColor={colors.primary} />
            }
            onEndReached={loadMoreProducts}
            onEndReachedThreshold={0.4}
            ListFooterComponent={
              loadingMore ? (
                <ActivityIndicator color={colors.primary} style={styles.loadMore} />
              ) : null
            }
            ListEmptyComponent={
              <View style={styles.emptyWrap}>
                <MaterialCommunityIcons name="package-variant" size={28} color="#94A3B8" />
                <Text style={styles.emptyTitle}>No products here</Text>
                <Text style={styles.emptyText}>
                  {searchQuery.trim()
                    ? 'No products match your search.'
                    : selectedFilterId === 'all'
                      ? 'Add your first product to start selling.'
                      : 'No products in this subcategory yet.'}
                </Text>
                <TouchableOpacity
                  style={styles.emptyBtn}
                  onPress={() => navigation.navigate('AddProductScreen')}
                >
                  <Text style={styles.emptyBtnText}>Add Product</Text>
                </TouchableOpacity>
              </View>
            }
            renderItem={renderProductItem}
          />
        </View>
      )}
    </ScreenSafeArea>
  );
};

export default ProductListScreen;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F4F7FB' },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  iconBtnActive: {
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
  },
  searchBarWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
    marginBottom: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  searchInput: { flex: 1, fontSize: 15, color: '#0F172A', padding: 0 },
  addBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingWrap: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  body: {
    flex: 1,
    flexDirection: 'row',
  },
  sidebarWrap: {
    width: SIDEBAR_WIDTH,
    backgroundColor: '#fff',
    borderRightWidth: 1,
    borderRightColor: '#E8ECF2',
  },
  sidebarContent: {
    paddingVertical: 8,
    paddingHorizontal: 6,
    gap: 6,
  },
  filterItem: {
    minHeight: 58,
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 8,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#EEF2F7',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    overflow: 'hidden',
    marginBottom: 6,
  },
  filterItemActive: {
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
  },
  filterActiveBar: {
    position: 'absolute',
    left: 0,
    top: 8,
    bottom: 8,
    width: 3,
    borderRadius: 999,
    backgroundColor: colors.primary,
  },
  filterLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 13,
  },
  filterLabelActive: {
    color: colors.primaryDark,
  },
  filterCount: {
    marginTop: 3,
    fontSize: 9,
    fontWeight: '800',
    color: '#94A3B8',
  },
  filterCountActive: {
    color: colors.primary,
  },
  loadMore: {
    marginVertical: 16,
  },
  gridContent: {
    paddingHorizontal: GRID_GAP,
    paddingTop: 8,
    paddingBottom: 20,
    flexGrow: 1,
  },
  gridRow: {
    gap: GRID_GAP,
    marginBottom: GRID_GAP,
  },
  gridCard: {
    width: GRID_CARD_WIDTH,
    backgroundColor: '#fff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E8ECF2',
    overflow: 'hidden',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
    position: 'relative',
  },
  gridImageWrap: {
    width: '100%',
    height: 96,
    backgroundColor: '#EEF2F7',
    position: 'relative',
  },
  gridImage: {
    width: '100%',
    height: '100%',
  },
  gridImagePlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  liveDot: {
    position: 'absolute',
    top: 6,
    left: 6,
    width: 8,
    height: 8,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: '#fff',
  },
  liveDotOn: {
    backgroundColor: '#22C55E',
  },
  liveDotOff: {
    backgroundColor: '#EF4444',
  },
  liveDotPending: {
    backgroundColor: '#2563EB',
  },
  featuredBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  editIconBtn: {
    position: 'absolute',
    right: 6,
    top: 68,
    width: 24,
    height: 24,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.92)',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  gridBody: {
    paddingHorizontal: 8,
    paddingVertical: 8,
    gap: 4,
  },
  gridName: {
    fontSize: 11,
    fontWeight: '800',
    color: '#0F172A',
    minHeight: 28,
    lineHeight: 14,
  },
  gridPriceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flexWrap: 'wrap',
  },
  gridPrice: {
    fontSize: 12,
    fontWeight: '800',
    color: colors.primary,
  },
  gridCutPrice: {
    fontSize: 9,
    color: '#94A3B8',
    textDecorationLine: 'line-through',
    fontWeight: '700',
  },
  gridMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  gridMetaText: {
    fontSize: 10,
    color: '#64748B',
    fontWeight: '700',
  },
  gridStatusText: {
    flex: 1,
    fontSize: 9,
    fontWeight: '800',
    textAlign: 'right',
  },
  emptyWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingTop: 48,
    gap: 8,
  },
  emptyTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
  },
  emptyText: {
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 18,
  },
  emptyBtn: {
    marginTop: 6,
    backgroundColor: colors.primary,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  emptyBtnText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '800',
  },
});
