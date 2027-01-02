import React, { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import ScreenSafeArea from '../../../../../components/ScreenSafeArea';
import ScreenHeader from '../../../../../components/ScreenHeader';
import { colors } from '../../../../../helpers/styles';
import { useAppContext } from '../../../../../context/AppContext';
import { appAlert } from '../../../../../services/dialogService';
import { buildRasterDisplayUrl } from '../../../../../helpers/resolveDisplayableImageUri';
import {
  ComboOffer,
  deleteComboOfferRequest,
  fetchComboOffersRequest,
  getComboOfferItems,
  toggleComboOfferStatusRequest,
} from '../../../../../services/comboOfferApi';

const resolveUri = (value?: string | null) => {
  if (!value) return '';
  return buildRasterDisplayUrl(value) || value;
};

const ComboOffersScreen = () => {
  const navigation = useNavigation<any>();
  const { authToken } = useAppContext();
  const [offers, setOffers] = useState<ComboOffer[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const loadOffers = useCallback(async () => {
    if (!authToken) return;
    try {
      setIsLoading(true);
      const response = await fetchComboOffersRequest(authToken);
      setOffers(response.data || []);
    } catch (error: any) {
      appAlert('Combo offers', error?.message || 'Unable to load combo offers.');
    } finally {
      setIsLoading(false);
    }
  }, [authToken]);

  useFocusEffect(
    useCallback(() => {
      loadOffers();
    }, [loadOffers]),
  );

  const handleToggle = async (offer: ComboOffer) => {
    if (!authToken) return;
    try {
      await toggleComboOfferStatusRequest(authToken, offer._id);
      loadOffers();
    } catch (error: any) {
      appAlert('Update failed', error?.message || 'Unable to update this combo offer.');
    }
  };

  const handleDelete = (offer: ComboOffer) => {
    if (!authToken) return;
    appAlert('Delete combo', `Delete "${offer.name}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteComboOfferRequest(authToken, offer._id);
            loadOffers();
          } catch (error: any) {
            appAlert('Delete failed', error?.message || 'Unable to delete this combo offer.');
          }
        },
      },
    ]);
  };

  return (
    <ScreenSafeArea style={styles.container}>
      <ScreenHeader title="Combo Offers" />
      <TouchableOpacity style={styles.createBtn} onPress={() => navigation.navigate('CreateComboOfferScreen')}>
        <MaterialCommunityIcons name="plus" size={18} color="#fff" />
        <Text style={styles.createBtnText}>Create Combo Offer</Text>
      </TouchableOpacity>
      {isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={offers}
          keyExtractor={(item) => item._id}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <View style={styles.emptyWrap}>
              <MaterialCommunityIcons name="food-variant" size={36} color="#93C5FD" />
              <Text style={styles.empty}>No combo offers yet</Text>
              <Text style={styles.emptySub}>Create a combo from Add Offer → Combo Offer.</Text>
            </View>
          }
          renderItem={({ item }) => {
            const comboItems = getComboOfferItems(item);
            const original = comboItems.reduce((sum, product) => sum + (Number(product.original_price) || 0), 0);
            const combo = comboItems.reduce((sum, product) => sum + (Number(product.combo_price) || 0), 0);
            const thumbs = [
              resolveUri(item.banner),
              ...comboItems.map((product) => resolveUri(product.image)),
            ].filter(Boolean).slice(0, 4);
            const pending = String(item.approval_status || '').toLowerCase().includes('pend');
            return (
              <View style={styles.card}>
                <View style={styles.previewGrid}>
                  {(thumbs.length ? thumbs : ['']).slice(0, 4).map((uri, index) =>
                    uri ? (
                      <Image key={`${item._id}-${index}`} source={{ uri }} style={styles.previewTile} />
                    ) : (
                      <View key={`${item._id}-empty-${index}`} style={[styles.previewTile, styles.tileFallback]}>
                        <MaterialCommunityIcons name="image-outline" size={18} color="#94A3B8" />
                      </View>
                    ),
                  )}
                </View>
                <View style={styles.cardHeader}>
                  <Text style={styles.name}>{item.name}</Text>
                  <View style={[styles.badge, pending ? styles.pending : item.is_active ? styles.live : styles.paused]}>
                    <Text style={[styles.badgeText, pending && styles.pendingText, !item.is_active && !pending && styles.pausedText]}>
                      {pending ? 'Pending' : item.is_active ? 'Live' : 'Paused'}
                    </Text>
                  </View>
                </View>
                <Text style={styles.meta}>
                  {comboItems.length} items  •  Qty {item.offer_quantity || 0}
                </Text>
                <View style={styles.priceRow}>
                  {original > 0 ? <Text style={styles.strike}>₹{original}</Text> : null}
                  {combo > 0 ? <Text style={styles.comboPrice}>₹{combo}</Text> : null}
                </View>
                <View style={styles.actions}>
                  <TouchableOpacity style={styles.actionBtn} onPress={() => handleToggle(item)}>
                    <Text style={styles.actionText}>{item.is_active ? 'Deactivate' : 'Activate'}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.deleteBtn} onPress={() => handleDelete(item)}>
                    <Text style={styles.deleteText}>Delete</Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          }}
        />
      )}
    </ScreenSafeArea>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FBFF' },
  createBtn: {
    marginHorizontal: 14,
    marginTop: 8,
    minHeight: 48,
    borderRadius: 16,
    backgroundColor: colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  createBtnText: { color: '#fff', fontWeight: '800' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  list: { padding: 14, gap: 12, paddingBottom: 28 },
  emptyWrap: { alignItems: 'center', marginTop: 48, gap: 8 },
  empty: { textAlign: 'center', color: '#0F172A', fontWeight: '800', fontSize: 16 },
  emptySub: { textAlign: 'center', color: '#64748B' },
  card: { backgroundColor: '#fff', borderRadius: 22, padding: 12, borderWidth: 1, borderColor: '#E2E8F0', gap: 8 },
  previewGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  previewTile: { width: '48%', height: 72, borderRadius: 12, backgroundColor: '#E2E8F0' },
  tileFallback: { alignItems: 'center', justifyContent: 'center' },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  name: { fontSize: 16, fontWeight: '800', color: '#0F172A', flex: 1, marginRight: 8 },
  badge: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 4 },
  live: { backgroundColor: '#DCFCE7' },
  paused: { backgroundColor: '#FEE2E2' },
  pending: { backgroundColor: '#FFEDD5' },
  badgeText: { fontSize: 11, fontWeight: '800', color: '#166534' },
  pendingText: { color: '#C2410C' },
  pausedText: { color: '#B91C1C' },
  meta: { color: '#64748B', fontSize: 12 },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  strike: { textDecorationLine: 'line-through', color: '#94A3B8', fontWeight: '700' },
  comboPrice: { color: '#EA580C', fontWeight: '800', fontSize: 18 },
  actions: { flexDirection: 'row', gap: 8, marginTop: 4 },
  actionBtn: { flex: 1, minHeight: 42, borderRadius: 12, backgroundColor: '#EFF6FF', alignItems: 'center', justifyContent: 'center' },
  actionText: { color: '#1D4ED8', fontWeight: '800' },
  deleteBtn: { flex: 1, minHeight: 42, borderRadius: 12, backgroundColor: '#FEF2F2', alignItems: 'center', justifyContent: 'center' },
  deleteText: { color: '#DC2626', fontWeight: '800' },
});

export default ComboOffersScreen;
