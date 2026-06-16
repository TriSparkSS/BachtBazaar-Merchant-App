import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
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
import { fetchMerchantServicesRequest, MerchantService } from '../../../../services/merchantApi';
import { formatRupee } from '../../../../helpers/currency';

const ServiceListScreen = () => {
  const navigation = useNavigation<any>();
  const { authToken } = useAppContext();
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [services, setServices] = useState<MerchantService[]>([]);

  const loadServices = useCallback(async (isPullToRefresh = false) => {
    if (!authToken) {
      setIsLoading(false);
      return;
    }

    try {
      if (isPullToRefresh) {
        setRefreshing(true);
      } else {
        setIsLoading(true);
      }
      const response = await fetchMerchantServicesRequest(authToken);
      setServices(response?.services || []);
    } catch (error: any) {
      appAlert('Services error', error?.message || 'Unable to load services right now.');
    } finally {
      setRefreshing(false);
      setIsLoading(false);
    }
  }, [authToken]);

  useEffect(() => {
    loadServices();
  }, [loadServices]);

  useFocusEffect(
    useCallback(() => {
      loadServices();
    }, [loadServices]),
  );

  return (
    <ScreenSafeArea style={styles.container}> 
      <ScreenHeader
        title="Services"
        rightElement={
          <TouchableOpacity style={styles.addBtn} onPress={() => navigation.navigate('AddServiceScreen')}>
            <MaterialCommunityIcons name="plus" size={18} color={colors.white} />
            <Text style={styles.addBtnText}>Add Service</Text>
          </TouchableOpacity>
        }
      />

      {isLoading ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color={colors.orange} />
        </View>
      ) : (
        <FlatList
          data={services}
          keyExtractor={(item) => item._id}
          contentContainerStyle={styles.listContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => loadServices(true)} />}
          ListEmptyComponent={<Text style={styles.emptyText}>No services found.</Text>}
          renderItem={({ item }) => (
            <View style={styles.card}>
              <TouchableOpacity
                style={styles.cardMain}
                onPress={() => navigation.navigate('ServiceDetailScreen', { service: item })}
              >
                <View style={styles.imageWrap}>
                  {item.thumbnail ? (
                    <Image source={{ uri: item.thumbnail }} style={styles.thumb} />
                  ) : (
                    <View style={[styles.thumb, styles.thumbPlaceholder]}>
                      <MaterialCommunityIcons name="image-outline" size={28} color="#9CA3AF" />
                    </View>
                  )}
                  <View style={styles.badgeRow}>
                    <View style={[styles.statusBadge, (item.is_active ?? true) ? styles.liveBadge : styles.offBadge]}>
                      <Text style={[styles.statusBadgeText, (item.is_active ?? true) ? styles.liveBadgeText : styles.offBadgeText]}>
                        {(item.is_active ?? true) ? 'Available' : 'Inactive'}
                      </Text>
                    </View>
                  </View>
                </View>

                <View style={styles.infoWrap}>
                  <Text style={styles.name} numberOfLines={1}>{item.name || 'Untitled service'}</Text>
                  {!!item.description && <Text style={styles.desc} numberOfLines={2}>{item.description}</Text>}

                  <View style={styles.priceRow}>
                    <Text style={styles.mainPrice}>
                      {formatRupee(item.discounted_price ?? item.price ?? 0)}
                    </Text>
                    {item.discounted_price && item.price && item.discounted_price < item.price ? (
                      <Text style={styles.cutPrice}>{formatRupee(item.price)}</Text>
                    ) : null}
                  </View>

                  <View style={styles.metaRow}>
                    <View style={styles.metaPill}>
                      <MaterialCommunityIcons name="clock-outline" size={14} color="#1D4ED8" />
                      <Text style={styles.metaPillText}>{item.pricing_type || 'fixed'}</Text>
                    </View>
                    <View style={[styles.metaPill, styles.metaPillAlt]}>
                      <MaterialCommunityIcons name="tag-outline" size={14} color="#64748B" />
                      <Text style={styles.metaPillAltText}>
                        {Array.isArray(item.tags) && item.tags.length ? `${item.tags.length} tags` : 'No tags'}
                      </Text>
                    </View>
                  </View>
                </View>
                <MaterialCommunityIcons name="chevron-right" size={22} color="#9CA3AF" style={styles.chevron} />
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.editBtn}
                onPress={() => navigation.navigate('AddServiceScreen', { service: item })}
              >
                <MaterialCommunityIcons name="pencil-outline" size={16} color="#1D4ED8" />
                <Text style={styles.editBtnText}>Edit</Text>
              </TouchableOpacity>
            </View>
          )}
        />
      )}
    </ScreenSafeArea>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F4F6FA' },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.orange,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
  },
  addBtnText: { color: colors.white, fontWeight: '700', fontSize: 12 },
  loadingWrap: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  listContent: { paddingHorizontal: 16, paddingBottom: 24, gap: 14 },
  emptyText: { marginTop: 24, textAlign: 'center', color: '#6B7280' },
  card: {
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: 10,
    borderWidth: 1,
    borderColor: '#E8EDF4',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 2,
  },
  cardMain: {
    position: 'relative',
  },
  imageWrap: {
    width: '100%',
    height: 170,
    borderRadius: 12,
    overflow: 'hidden',
    marginBottom: 10,
    backgroundColor: '#E5E7EB',
  },
  thumb: { width: '100%', height: '100%', backgroundColor: '#E5E7EB' },
  thumbPlaceholder: { justifyContent: 'center', alignItems: 'center' },
  badgeRow: {
    position: 'absolute',
    top: 10,
    left: 10,
    right: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  statusBadge: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: 1,
  },
  liveBadge: {
    backgroundColor: '#ECFDF3',
    borderColor: '#86EFAC',
  },
  offBadge: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FCA5A5',
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: '800',
  },
  liveBadgeText: {
    color: '#166534',
  },
  offBadgeText: {
    color: '#B91C1C',
  },
  infoWrap: {},
  name: { fontSize: 16, fontWeight: '800', color: '#111827' },
  desc: { fontSize: 12, color: '#6B7280', marginTop: 4, lineHeight: 17 },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
  },
  mainPrice: {
    fontSize: 17,
    fontWeight: '800',
    color: colors.orange,
  },
  cutPrice: {
    fontSize: 12,
    color: '#94A3B8',
    textDecorationLine: 'line-through',
    fontWeight: '700',
  },
  metaRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
  },
  metaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#93C5FD',
  },
  metaPillAlt: {
    backgroundColor: '#F8FAFC',
    borderColor: '#E2E8F0',
  },
  metaPillText: {
    fontSize: 11,
    color: '#1D4ED8',
    fontWeight: '700',
    textTransform: 'capitalize',
  },
  metaPillAltText: {
    fontSize: 11,
    color: '#475569',
    fontWeight: '700',
  },
  chevron: {
    position: 'absolute',
    right: 0,
    bottom: 10,
  },
  editBtn: {
    marginTop: 10,
    alignSelf: 'flex-end',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#93C5FD',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  editBtnText: {
    fontSize: 12,
    color: '#1D4ED8',
    fontWeight: '700',
  },
});

export default ServiceListScreen;
