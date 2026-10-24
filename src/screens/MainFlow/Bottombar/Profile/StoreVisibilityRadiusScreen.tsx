import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Slider from '@react-native-community/slider';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import ScreenSafeArea from '../../../../components/ScreenSafeArea';
import ScreenHeader from '../../../../components/ScreenHeader';
import MerchantBlueTick from '../../../../components/MerchantBlueTick';
import { colors } from '../../../../helpers/styles';
import { useAppContext } from '../../../../context/AppContext';
import {
  fetchShopVisibilityRadiusRequest,
  updateShopVisibilityRadiusRequest,
} from '../../../../services/merchantApi';
import { appAlert } from '../../../../services/dialogService';

const MIN_RADIUS = 1;
const MAX_RADIUS = 50;

const StoreVisibilityRadiusScreen = () => {
  const { authToken } = useAppContext();
  const [radiusKm, setRadiusKm] = useState(5);
  const [savedRadiusKm, setSavedRadiusKm] = useState(5);
  const [shopName, setShopName] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  const loadRadius = useCallback(async () => {
    if (!authToken) {
      setIsLoading(false);
      return;
    }
    try {
      setIsLoading(true);
      const response = await fetchShopVisibilityRadiusRequest(authToken);
      const nextRadius = Number(response.data?.visibilityRadiusKm ?? 5);
      setRadiusKm(nextRadius);
      setSavedRadiusKm(nextRadius);
      setShopName(response.data?.shopName || '');
    } catch (error: any) {
      appAlert('Could not load radius', error?.message || 'Please try again.');
    } finally {
      setIsLoading(false);
    }
  }, [authToken]);

  useEffect(() => {
    loadRadius();
  }, [loadRadius]);

  const handleSave = async () => {
    if (!authToken || isSaving) return;
    try {
      setIsSaving(true);
      const response = await updateShopVisibilityRadiusRequest(authToken, Math.round(radiusKm));
      const nextRadius = Number(response.data?.visibilityRadiusKm ?? radiusKm);
      setRadiusKm(nextRadius);
      setSavedRadiusKm(nextRadius);
      appAlert('Radius updated', `Store visibility is now ${nextRadius} km.`);
    } catch (error: any) {
      appAlert('Update failed', error?.message || 'Could not update visibility radius.');
    } finally {
      setIsSaving(false);
    }
  };

  const hasChanges = Math.round(radiusKm) !== Math.round(savedRadiusKm);

  return (
    <ScreenSafeArea style={styles.container}>
      <ScreenHeader title="Store Visibility" subtitle="Control how far customers can discover your shop" />

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.heroCard}>
          <View style={styles.heroIconWrap}>
            <MaterialCommunityIcons name="map-marker-radius" size={28} color={colors.primary} />
          </View>
          <View style={styles.heroBody}>
            <View style={styles.nameRow}>
              <Text style={styles.heroTitle}>{shopName || 'Your Store'}</Text>
              <MerchantBlueTick size={16} />
            </View>
            <Text style={styles.heroSub}>
              Offers and store visibility reach customers within this radius from your shop location.
            </Text>
          </View>
        </View>

        <View style={styles.card}>
          {isLoading ? (
            <ActivityIndicator size="small" color={colors.primary} style={styles.loader} />
          ) : (
            <>
              <Text style={styles.valueLabel}>Visibility Radius</Text>
              <Text style={styles.valueText}>{Math.round(radiusKm)} km</Text>

              <Slider
                value={radiusKm}
                onValueChange={setRadiusKm}
                minimumValue={MIN_RADIUS}
                maximumValue={MAX_RADIUS}
                step={1}
                minimumTrackTintColor={colors.orange}
                maximumTrackTintColor="#E2E8F0"
                thumbTintColor={colors.orange}
              />

              <View style={styles.rangeRow}>
                <Text style={styles.rangeText}>{MIN_RADIUS} km</Text>
                <Text style={styles.rangeText}>{MAX_RADIUS} km</Text>
              </View>

              <View style={styles.tipCard}>
                <MaterialCommunityIcons name="lightbulb-on-outline" size={18} color="#EA580C" />
                <Text style={styles.tipText}>
                  Increase radius to reach more nearby customers. Lower it to focus on very local footfall.
                </Text>
              </View>
            </>
          )}
        </View>

        <TouchableOpacity
          style={[styles.saveBtn, (!hasChanges || isSaving || isLoading) && styles.saveBtnDisabled]}
          activeOpacity={0.85}
          disabled={!hasChanges || isSaving || isLoading}
          onPress={handleSave}
        >
          {isSaving ? (
            <ActivityIndicator color="#fff" size="small" />
          ) : (
            <Text style={styles.saveBtnText}>Save Radius</Text>
          )}
        </TouchableOpacity>
      </ScrollView>
    </ScreenSafeArea>
  );
};

export default StoreVisibilityRadiusScreen;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  content: { padding: 14, paddingBottom: 28, gap: 12 },
  heroCard: {
    flexDirection: 'row',
    gap: 12,
    backgroundColor: '#fff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
    alignItems: 'center',
  },
  heroIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroBody: { flex: 1, gap: 4 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  heroTitle: { flexShrink: 1, fontSize: 16, fontWeight: '800', color: '#0F172A' },
  heroSub: { fontSize: 13, color: '#64748B', lineHeight: 18 },
  card: {
    backgroundColor: '#fff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 18,
  },
  loader: { paddingVertical: 24 },
  valueLabel: { fontSize: 13, fontWeight: '700', color: '#64748B' },
  valueText: {
    marginTop: 4,
    marginBottom: 8,
    fontSize: 34,
    fontWeight: '800',
    color: colors.orange,
  },
  rangeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  rangeText: { fontSize: 12, color: '#94A3B8', fontWeight: '600' },
  tipCard: {
    marginTop: 16,
    flexDirection: 'row',
    gap: 10,
    backgroundColor: '#FFF7ED',
    borderRadius: 12,
    padding: 12,
    alignItems: 'flex-start',
  },
  tipText: { flex: 1, fontSize: 12, lineHeight: 18, color: '#9A3412' },
  saveBtn: {
    height: 48,
    borderRadius: 14,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtnDisabled: { opacity: 0.55 },
  saveBtnText: { color: '#fff', fontSize: 15, fontWeight: '800' },
});
