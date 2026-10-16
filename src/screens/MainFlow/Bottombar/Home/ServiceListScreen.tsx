import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Dimensions,
  FlatList,
  Image,
  ListRenderItem,
  RefreshControl,
  StyleSheet,
  Text,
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
  fetchMerchantServicesRequest,
  fetchSubcategoriesRequest,
  Category,
  MerchantService,
  Subcategory,
} from '../../../../services/merchantApi';
import { formatRupee } from '../../../../helpers/currency';
import {
  formatCatalogApprovalStatus,
  getCatalogApprovalDotColor,
} from '../../../../helpers/catalogApprovalStatus';
import {
  catalogMatchesSubcategoryFilter,
  filterSubcategoriesForShop,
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

const ServiceGridCard = ({
  item,
  onOpen,
  onEdit,
}: {
  item: MerchantService;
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
            {item.name || 'Untitled service'}
          </Text>
          <View style={styles.gridPriceRow}>
            <Text style={styles.gridPrice}>{formatRupee(item.discounted_price ?? item.price ?? 0)}</Text>
            {hasDiscount ? <Text style={styles.gridCutPrice}>{formatRupee(item.price)}</Text> : null}
          </View>
          <View style={styles.gridMetaRow}>
            <MaterialCommunityIcons name="clock-outline" size={11} color="#64748B" />
            <Text style={styles.gridMetaText}>{item.pricing_type || 'fixed'}</Text>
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

const ServiceListScreen = () => {
  const navigation = useNavigation<any>();
  const { authToken, shopDraft } = useAppContext();
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [services, setServices] = useState<MerchantService[]>([]);
  const [subcategories, setSubcategories] = useState<Subcategory[]>([]);
  const [selectedFilterId, setSelectedFilterId] = useState('all');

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
        setServices([]);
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

        const [servicesResponse, categoryResponse] = await Promise.all([
          fetchMerchantServicesRequest(authToken),
          fetchCategoriesRequest(authToken).catch(() => ({ categories: [] as Category[] })),
        ]);

        const nextServices = servicesResponse?.services || [];
        setServices(nextServices);

        const categories = categoryResponse?.categories || [];
        const categoryId = resolveCategoryIdFromDraft('', categories, shopCategoryDraft);

        if (!categoryId) {
          setSubcategories([]);
          return;
        }

        const subResponse = await fetchSubcategoriesRequest(authToken, categoryId);
        setSubcategories(filterSubcategoriesForShop(subResponse?.subcategories || [], shopCategoryDraft));
      } catch (error: any) {
        appAlert('Services error', error?.message || 'Unable to load services right now.');
      } finally {
        setIsLoading(false);
        setRefreshing(false);
      }
    },
    [authToken, shopCategoryDraft],
  );

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData]),
  );

  const filterOptions = useMemo(() => {
    const subFilters: FilterOption[] = subcategories.map((sub) => {
      const id = sub._id || '';
      const label = resolveSubcategoryLabel(sub);
      const count = services.filter((service) =>
        catalogMatchesSubcategoryFilter(service, id, label),
      ).length;
      return { id, label, count };
    });

    const knownIds = new Set(subFilters.map((item) => item.id));
    const knownLabels = new Set(subFilters.map((item) => item.label.trim().toLowerCase()));

    services.forEach((service) => {
      const refs = Array.isArray(service.subcategory_id)
        ? service.subcategory_id
        : [service.subcategory_id];

      refs.forEach((ref) => {
        const id = resolveCatalogRefId(ref);
        const label = resolveCatalogRefLabel(ref) || 'Other';
        const labelKey = label.trim().toLowerCase();
        if ((id && knownIds.has(id)) || knownLabels.has(labelKey)) {
          return;
        }
        if (id) knownIds.add(id);
        if (labelKey) knownLabels.add(labelKey);
        subFilters.push({
          id: id || labelKey,
          label,
          count: services.filter((item) =>
            catalogMatchesSubcategoryFilter(item, id || labelKey, label),
          ).length,
        });
      });
    });

    return [{ id: 'all', label: 'All', count: services.length }, ...subFilters];
  }, [services, subcategories]);

  const selectedFilterLabel = useMemo(
    () => filterOptions.find((option) => option.id === selectedFilterId)?.label || '',
    [filterOptions, selectedFilterId],
  );

  const filteredServices = useMemo(() => {
    if (selectedFilterId === 'all') {
      return services;
    }
    return services.filter((service) =>
      catalogMatchesSubcategoryFilter(service, selectedFilterId, selectedFilterLabel),
    );
  }, [services, selectedFilterId, selectedFilterLabel]);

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

  const renderServiceItem: ListRenderItem<MerchantService> = useCallback(
    ({ item }) => (
      <ServiceGridCard
        item={item}
        onOpen={() => navigation.navigate('ServiceDetailScreen', { service: item })}
        onEdit={() => navigation.navigate('AddServiceScreen', { service: item })}
      />
    ),
    [navigation],
  );

  return (
    <ScreenSafeArea style={styles.container}>
      <ScreenHeader
        title="Services"
        subtitle={`${services.length} items in catalog`}
        rightElement={
          <TouchableOpacity style={styles.addBtn} onPress={() => navigation.navigate('AddServiceScreen')}>
            <MaterialCommunityIcons name="plus" size={16} color={colors.white} />
          </TouchableOpacity>
        }
      />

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
            data={filteredServices}
            extraData={selectedFilterId}
            numColumns={2}
            keyExtractor={(item, index) => item._id || `service-${index}`}
            columnWrapperStyle={styles.gridRow}
            contentContainerStyle={styles.gridContent}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl refreshing={refreshing} onRefresh={() => loadData(true)} tintColor={colors.primary} />
            }
            ListEmptyComponent={
              <View style={styles.emptyWrap}>
                <MaterialCommunityIcons name="briefcase-outline" size={28} color="#94A3B8" />
                <Text style={styles.emptyTitle}>No services here</Text>
                <Text style={styles.emptyText}>
                  {selectedFilterId === 'all'
                    ? 'Add your first service to start offering.'
                    : 'No services in this subcategory yet.'}
                </Text>
                <TouchableOpacity
                  style={styles.emptyBtn}
                  onPress={() => navigation.navigate('AddServiceScreen')}
                >
                  <Text style={styles.emptyBtnText}>Add Service</Text>
                </TouchableOpacity>
              </View>
            }
            renderItem={renderServiceItem}
          />
        </View>
      )}
    </ScreenSafeArea>
  );
};

export default ServiceListScreen;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F4F7FB' },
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
    textTransform: 'capitalize',
  },
  gridStatusText: {
    flex: 1,
    fontSize: 9,
    fontWeight: '800',
    textAlign: 'right',
    textTransform: 'none',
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
