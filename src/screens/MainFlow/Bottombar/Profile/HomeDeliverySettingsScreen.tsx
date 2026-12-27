import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import LinearGradient from 'react-native-linear-gradient';
import { useNavigation } from '@react-navigation/native';
import DeliveryTimePickerField from '../../../../components/DeliveryTimePickerField';
import ScreenSafeArea from '../../../../components/ScreenSafeArea';
import ScreenHeader from '../../../../components/ScreenHeader';
import { formatApiTime, formatDisplayTime12h, isValidApiTime } from '../../../../helpers/deliveryTimeUtils';
import { colors } from '../../../../helpers/styles';
import { deliveryTheme } from '../../../../helpers/deliveryTheme';
import { useAppContext } from '../../../../context/AppContext';
import {
  DeliveryPricing,
  DeliveryTimeRateConfig,
  fetchDeliveryPricingRequest,
  fetchMerchantDeliveryStatusRequest,
  updateDeliveryPricingRequest,
  updateMerchantDeliveryStatusRequest,
} from '../../../../services/deliveryApi';
import { appAlert } from '../../../../services/dialogService';

const emptyPricing = (): DeliveryPricing => ({
  baseFee: 0,
  ratePerKm: 0,
  minimumDeliveryFee: 0,
  nightConfig: {
    isEnabled: false,
    ratePerKm: 0,
    flatSurcharge: 0,
    startTime: '20:00',
    endTime: '08:00',
  },
  peakConfig: {
    isEnabled: false,
    ratePerKm: 0,
    flatSurcharge: 0,
    startTime: '19:00',
    endTime: '21:30',
  },
});

const parseAmount = (value: string) => {
  const normalized = value.replace(/[^\d.]/g, '');
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
};

const HOW_IT_WORKS = [
  {
    icon: 'toggle-switch-outline',
    title: 'Enable delivery',
    subtitle: 'Turn on home delivery from your store profile settings.',
  },
  {
    icon: 'bell-badge-outline',
    title: 'Receive requests',
    subtitle: 'Nearby customers can place delivery orders to your shop.',
  },
  {
    icon: 'truck-check-outline',
    title: 'Accept & deliver',
    subtitle: 'Accept orders, set delivery time, and mark them delivered.',
  },
];

const HomeDeliverySettingsScreen = () => {
  const navigation = useNavigation<any>();
  const { authToken, merchant } = useAppContext();
  const [enabled, setEnabled] = useState(false);
  const [pricing, setPricing] = useState<DeliveryPricing>(emptyPricing);
  const [savedPricing, setSavedPricing] = useState<DeliveryPricing>(emptyPricing);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isSavingPricing, setIsSavingPricing] = useState(false);
  const [panel, setPanel] = useState<'hub' | 'pricing' | 'timing' | 'partners'>('hub');

  const normalizePricingTimes = (next: DeliveryPricing): DeliveryPricing => ({
    ...next,
    nightConfig: {
      ...next.nightConfig,
      startTime: formatApiTime(next.nightConfig.startTime, '20:00'),
      endTime: formatApiTime(next.nightConfig.endTime, '08:00'),
    },
    peakConfig: next.peakConfig
      ? {
          ...next.peakConfig,
          startTime: formatApiTime(next.peakConfig.startTime, '19:00'),
          endTime: formatApiTime(next.peakConfig.endTime, '21:30'),
        }
      : next.peakConfig,
  });

  const applyPricing = (next: DeliveryPricing) => {
    const normalized = normalizePricingTimes(next);
    setPricing(normalized);
    setSavedPricing(normalized);
  };

  const loadStatus = useCallback(async () => {
    if (!authToken || !merchant?._id) {
      setIsLoading(false);
      return;
    }
    try {
      setIsLoading(true);
      const [statusResponse, pricingResponse] = await Promise.all([
        fetchMerchantDeliveryStatusRequest(authToken, merchant._id).catch(() => null),
        fetchDeliveryPricingRequest(authToken).catch(() => null),
      ]);

      const pricingData = pricingResponse?.data;
      if (pricingData?.deliveryPricing) {
        applyPricing(pricingData.deliveryPricing);
        setEnabled(Boolean(pricingData.isDeliveryEnabled));
      } else if (statusResponse?.data) {
        setEnabled(Boolean(statusResponse.data.isDeliveryEnabled));
      } else {
        setEnabled(Boolean((merchant as any)?.isDeliveryEnabled));
      }
    } catch {
      setEnabled(Boolean((merchant as any)?.isDeliveryEnabled));
    } finally {
      setIsLoading(false);
    }
  }, [authToken, merchant?._id, merchant]);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  const handleToggle = async (nextValue: boolean) => {
    if (!authToken || isSaving) return;
    try {
      setIsSaving(true);
      await updateMerchantDeliveryStatusRequest(authToken, nextValue);
      setEnabled(nextValue);
      appAlert(
        nextValue ? 'Home delivery enabled' : 'Home delivery disabled',
        nextValue
          ? 'You can now receive delivery requests from nearby customers.'
          : 'Delivery requests are turned off for your store.',
      );
    } catch (error: any) {
      appAlert('Delivery settings', error?.message || 'Unable to update delivery status.');
    } finally {
      setIsSaving(false);
    }
  };

  const updateTimeRateConfig = (
    key: 'nightConfig' | 'peakConfig',
    patch: Partial<DeliveryTimeRateConfig>,
  ) => {
    setPricing((prev) => {
      const current = prev[key] ?? emptyPricing()[key];
      return {
        ...prev,
        [key]: { ...current, ...patch },
      };
    });
  };

  const validatePricing = () => {
    if (pricing.ratePerKm < 0) {
      return 'Rate per km cannot be negative.';
    }
    if (pricing.nightConfig.isEnabled) {
      if (pricing.nightConfig.ratePerKm < 0) return 'Night rate per km cannot be negative.';
      if (
        !isValidApiTime(pricing.nightConfig.startTime) ||
        !isValidApiTime(pricing.nightConfig.endTime)
      ) {
        return 'Please select valid night start and end times.';
      }
    }
    if (pricing.peakConfig?.isEnabled) {
      if ((pricing.peakConfig.ratePerKm ?? 0) < 0) return 'Peak rate per km cannot be negative.';
      if (
        !isValidApiTime(pricing.peakConfig.startTime) ||
        !isValidApiTime(pricing.peakConfig.endTime)
      ) {
        return 'Please select valid peak start and end times.';
      }
    }
    return null;
  };

  const handleSavePricing = async () => {
    if (!authToken || isSavingPricing) return;
    const validationError = validatePricing();
    if (validationError) {
      appAlert('Delivery pricing', validationError);
      return;
    }
    try {
      setIsSavingPricing(true);
      const payload = {
        baseFee: 0,
        ratePerKm: pricing.ratePerKm,
        minimumDeliveryFee: 0,
        nightConfig: pricing.nightConfig,
        peakConfig: pricing.peakConfig,
      };
      const response = await updateDeliveryPricingRequest(authToken, payload);
      if (response.data?.deliveryPricing) {
        applyPricing(response.data.deliveryPricing);
      } else {
        setSavedPricing(pricing);
      }
      appAlert('Delivery pricing', response.message || 'Your delivery prices were saved.');
    } catch (error: any) {
      appAlert('Delivery pricing', error?.message || 'Unable to save delivery prices.');
    } finally {
      setIsSavingPricing(false);
    }
  };

  const pricingChanged = JSON.stringify(pricing) !== JSON.stringify(savedPricing);

  const headerTitle =
    panel === 'pricing' ? 'Delivery Pricing' : panel === 'timing' ? 'Delivery Timing' : panel === 'partners' ? 'Delivery Partners' : 'Delivery Settings';
  const headerSubtitle =
    panel === 'pricing'
      ? 'Set how you want to charge for delivery'
      : panel === 'timing'
        ? 'Set available hours for delivery'
        : panel === 'partners'
          ? 'How delivery orders are handled'
          : 'Enable delivery and manage your delivery service';

  const saveButton = (
    <TouchableOpacity
      style={[styles.saveBtn, (!pricingChanged || isSavingPricing) && styles.saveBtnDisabled]}
      activeOpacity={0.9}
      disabled={!pricingChanged || isSavingPricing}
      onPress={handleSavePricing}
    >
      {isSavingPricing ? (
        <ActivityIndicator size="small" color="#fff" />
      ) : (
        <Text style={styles.saveBtnText}>{panel === 'timing' ? 'Save Timing' : 'Save Changes'}</Text>
      )}
    </TouchableOpacity>
  );

  return (
    <ScreenSafeArea style={styles.container}>
      <ScreenHeader
        title={headerTitle}
        subtitle={headerSubtitle}
        onBack={panel === 'hub' ? undefined : () => setPanel('hub')}
      />

      {isLoading ? (
        <View style={styles.centerWrap}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <View style={styles.flex}>
        <ScrollView style={styles.flex} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          {panel === 'hub' ? (
            <>
              <LinearGradient colors={['#3B6EF5', '#2F5BEA']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
                <View style={styles.heroCopy}>
                  <Text style={styles.heroKicker}>GROW YOUR BUSINESS</Text>
                  <Text style={styles.heroTitle}>Start Home Delivery</Text>
                  <Text style={styles.heroSub}>Reach more customers and increase your sales in your local area.</Text>
                  <View style={[styles.livePill, !enabled && styles.livePillOff]}>
                    <View style={[styles.liveDot, !enabled && styles.liveDotOff]} />
                    <Text style={[styles.liveText, !enabled && styles.liveTextOff]}>
                      {enabled ? 'Delivery is live' : 'Delivery is off'}
                    </Text>
                  </View>
                </View>
                <View style={styles.heroArt}>
                  <MaterialCommunityIcons name="truck-fast" size={28} color="#2F5BEA" />
                  <MaterialCommunityIcons name="map-marker" size={16} color="#EF4444" style={styles.heroPin} />
                </View>
              </LinearGradient>

              <View style={styles.menuCard}>
                <View style={[styles.menuIcon, { backgroundColor: '#E8F1FF' }]}>
                  <MaterialCommunityIcons name="moped" size={16} color="#2563EB" />
                </View>
                <View style={styles.menuBody}>
                  <Text style={styles.menuTitle}>Delivery Service</Text>
                  <Text style={styles.menuSub}>Your store is visible for home delivery orders</Text>
                </View>
                {isSaving ? (
                  <ActivityIndicator size="small" color={colors.primary} />
                ) : (
                  <Switch
                    value={enabled}
                    onValueChange={handleToggle}
                    trackColor={{ false: '#E2E8F0', true: '#93B4FF' }}
                    thumbColor={enabled ? '#2F5BEA' : '#F8FAFC'}
                  />
                )}
              </View>

              <TouchableOpacity style={styles.menuCard} activeOpacity={0.85} onPress={() => navigation.navigate('DeliveryOrdersScreen')}>
                <View style={[styles.menuIcon, { backgroundColor: '#E9F9EF' }]}>
                  <MaterialCommunityIcons name="clipboard-text-outline" size={16} color="#16A34A" />
                </View>
                <View style={styles.menuBody}>
                  <Text style={styles.menuTitle}>View Delivery Requests</Text>
                  <Text style={styles.menuSub}>Accept, prepare and assign orders.</Text>
                </View>
                <MaterialCommunityIcons name="chevron-right" size={18} color="#94A3B8" />
              </TouchableOpacity>

              <TouchableOpacity style={styles.menuCard} activeOpacity={0.85} onPress={() => setPanel('pricing')}>
                <View style={[styles.menuIcon, { backgroundColor: '#FEE2E2' }]}>
                  <MaterialCommunityIcons name="currency-inr" size={16} color="#EF4444" />
                </View>
                <View style={styles.menuBody}>
                  <Text style={styles.menuTitle}>Delivery Pricing</Text>
                  <Text style={styles.menuSub}>Set your delivery charge per km and minimum order value for free delivery.</Text>
                </View>
                <MaterialCommunityIcons name="chevron-right" size={18} color="#94A3B8" />
              </TouchableOpacity>

              <TouchableOpacity style={styles.menuCard} activeOpacity={0.85} onPress={() => setPanel('partners')}>
                <View style={[styles.menuIcon, { backgroundColor: '#FFEDD5' }]}>
                  <MaterialCommunityIcons name="account-hard-hat" size={16} color="#F59E0B" />
                </View>
                <View style={styles.menuBody}>
                  <Text style={styles.menuTitle}>Delivery Partners</Text>
                  <Text style={styles.menuSub}>Manage your delivery partners.</Text>
                </View>
                <MaterialCommunityIcons name="chevron-right" size={18} color="#94A3B8" />
              </TouchableOpacity>

              <TouchableOpacity style={styles.menuCard} activeOpacity={0.85} onPress={() => setPanel('timing')}>
                <View style={[styles.menuIcon, { backgroundColor: '#FFEDD5' }]}>
                  <MaterialCommunityIcons name="clock-outline" size={16} color="#F59E0B" />
                </View>
                <View style={styles.menuBody}>
                  <Text style={styles.menuTitle}>Delivery Timing</Text>
                  <Text style={styles.menuSub}>Set available hours for delivery.</Text>
                </View>
                <MaterialCommunityIcons name="chevron-right" size={18} color="#94A3B8" />
              </TouchableOpacity>

              <View style={styles.tipCard}>
                <MaterialCommunityIcons name="information-outline" size={18} color="#2F5BEA" />
                <Text style={styles.tipText}>
                  Set a realistic delivery charge and timing to keep your customers happy and get better reviews.
                </Text>
              </View>
            </>
          ) : null}

          {panel === 'pricing' ? (
            <>
              <View style={styles.whiteCard}>
                <View style={styles.cardHead}>
                  <View style={[styles.menuIcon, { backgroundColor: '#E8F0FF' }]}>
                    <MaterialCommunityIcons name="currency-inr" size={16} color="#2F5BEA" />
                  </View>
                  <View style={styles.menuBody}>
                    <Text style={styles.menuTitle}>Delivery Charge (Per KM)</Text>
                    <Text style={styles.menuSub}>Set the delivery fee that will be charged to customers based on distance.</Text>
                  </View>
                </View>
                <Text style={styles.fieldLabel}>Price per km</Text>
                <View style={styles.amountBox}>
                  <Text style={styles.rupee}>₹</Text>
                  <TextInput
                    style={styles.amountInput}
                    keyboardType="decimal-pad"
                    value={String(pricing.ratePerKm)}
                    onChangeText={(text) => setPricing((p) => ({ ...p, ratePerKm: parseAmount(text) }))}
                    placeholder="0"
                    placeholderTextColor="#94A3B8"
                  />
                  <Text style={styles.perKm}>/ km</Text>
                </View>
                <View style={styles.infoBlue}>
                  <Text style={styles.infoBlueText}>
                    Delivery fee will be calculated automatically. Example: 3.5 km × ₹{pricing.ratePerKm || 0} = ₹{Math.round(Number(pricing.ratePerKm || 0) * 3.5)}
                  </Text>
                </View>
              </View>

              <View style={styles.whiteCard}>
                <View style={styles.cardHead}>
                  <View style={[styles.menuIcon, { backgroundColor: '#DCFCE7' }]}>
                    <MaterialCommunityIcons name="gift-outline" size={16} color="#22C55E" />
                  </View>
                  <View style={styles.menuBody}>
                    <Text style={styles.menuTitle}>Free Delivery</Text>
                    <Text style={styles.menuSub}>Offer free delivery on orders above a certain amount.</Text>
                  </View>
                  <Switch value={false} disabled trackColor={{ false: '#E2E8F0', true: '#93B4FF' }} thumbColor="#F8FAFC" />
                </View>
                <Text style={styles.fieldLabel}>Minimum order value for free delivery</Text>
                <View style={styles.amountBox}>
                  <Text style={styles.rupee}>₹</Text>
                  <Text style={styles.staticAmount}>—</Text>
                </View>
                <View style={styles.infoGreen}>
                  <Text style={styles.infoGreenText}>
                    Orders of ₹200 or more will get free delivery. For orders below ₹200, normal delivery charges (per km) will apply.
                  </Text>
                </View>
              </View>
            </>
          ) : null}

          {panel === 'timing' ? (
            <>
              <View style={styles.timingBanner}>
                <View style={styles.menuBody}>
                  <View style={styles.bannerTitleRow}>
                    <MaterialCommunityIcons name="clock-outline" size={18} color="#2F5BEA" />
                    <Text style={styles.menuTitle}>Set your delivery hours</Text>
                  </View>
                  <Text style={styles.menuSub}>Let customers know when they can place delivery orders from your store.</Text>
                </View>
                <View style={styles.heroArt}>
                  <MaterialCommunityIcons name="moped" size={26} color="#2F5BEA" />
                </View>
              </View>
              <View style={styles.whiteCard}>
                <View style={styles.slotRow}>
                  <View style={[styles.menuIcon, { backgroundColor: '#EEF2FF' }]}>
                    <MaterialCommunityIcons name="weather-night" size={16} color="#4F46E5" />
                  </View>
                  <View style={styles.menuBody}>
                    <Text style={styles.menuTitle}>Night</Text>
                    <Text style={styles.menuSub}>
                      {formatDisplayTime12h(pricing.nightConfig.startTime)} - {formatDisplayTime12h(pricing.nightConfig.endTime)}
                    </Text>
                  </View>
                  <Switch
                    value={pricing.nightConfig.isEnabled}
                    onValueChange={(value) => updateTimeRateConfig('nightConfig', { isEnabled: value })}
                    trackColor={{ false: '#E2E8F0', true: '#93C5FD' }}
                    thumbColor={pricing.nightConfig.isEnabled ? '#2563EB' : '#F8FAFC'}
                  />
                </View>
                {pricing.nightConfig.isEnabled ? (
                  <>
                    <Text style={styles.fieldLabel}>Night rate per km (₹)</Text>
                    <TextInput
                      style={styles.input}
                      keyboardType="decimal-pad"
                      value={String(pricing.nightConfig.ratePerKm)}
                      onChangeText={(text) => updateTimeRateConfig('nightConfig', { ratePerKm: parseAmount(text) })}
                      placeholder="10"
                      placeholderTextColor="#94A3B8"
                    />
                    <View style={styles.timeRow}>
                      <DeliveryTimePickerField
                        label="Start time"
                        value={pricing.nightConfig.startTime}
                        onChange={(startTime) => updateTimeRateConfig('nightConfig', { startTime })}
                      />
                      <DeliveryTimePickerField
                        label="End time"
                        value={pricing.nightConfig.endTime}
                        onChange={(endTime) => updateTimeRateConfig('nightConfig', { endTime })}
                      />
                    </View>
                  </>
                ) : null}
              </View>

              <View style={styles.whiteCard}>
                <View style={styles.slotRow}>
                  <View style={[styles.menuIcon, { backgroundColor: '#FFF7ED' }]}>
                    <MaterialCommunityIcons name="weather-sunset" size={16} color="#EA580C" />
                  </View>
                  <View style={styles.menuBody}>
                    <Text style={styles.menuTitle}>Peak</Text>
                    <Text style={styles.menuSub}>
                      {formatDisplayTime12h(pricing.peakConfig?.startTime)} - {formatDisplayTime12h(pricing.peakConfig?.endTime)}
                    </Text>
                  </View>
                  <Switch
                    value={Boolean(pricing.peakConfig?.isEnabled)}
                    onValueChange={(value) => updateTimeRateConfig('peakConfig', { isEnabled: value })}
                    trackColor={{ false: '#E2E8F0', true: '#93C5FD' }}
                    thumbColor={pricing.peakConfig?.isEnabled ? '#2563EB' : '#F8FAFC'}
                  />
                </View>
                {pricing.peakConfig?.isEnabled ? (
                  <>
                    <Text style={styles.fieldLabel}>Peak rate per km (₹)</Text>
                    <TextInput
                      style={styles.input}
                      keyboardType="decimal-pad"
                      value={String(pricing.peakConfig?.ratePerKm ?? 0)}
                      onChangeText={(text) => updateTimeRateConfig('peakConfig', { ratePerKm: parseAmount(text) })}
                      placeholder="14"
                      placeholderTextColor="#94A3B8"
                    />
                    <View style={styles.timeRow}>
                      <DeliveryTimePickerField
                        label="Start time"
                        value={pricing.peakConfig?.startTime || '19:00'}
                        onChange={(startTime) => updateTimeRateConfig('peakConfig', { startTime })}
                      />
                      <DeliveryTimePickerField
                        label="End time"
                        value={pricing.peakConfig?.endTime || '21:30'}
                        onChange={(endTime) => updateTimeRateConfig('peakConfig', { endTime })}
                      />
                    </View>
                  </>
                ) : null}
              </View>
            </>
          ) : null}

          {panel === 'partners' ? (
            <View style={styles.whiteCard}>
              {HOW_IT_WORKS.map((step, index) => (
                <View key={step.title} style={[styles.stepRow, index < HOW_IT_WORKS.length - 1 && styles.stepBorder]}>
                  <View style={[styles.menuIcon, { backgroundColor: '#F3EEFF' }]}>
                    <MaterialCommunityIcons name={step.icon as any} size={16} color="#7C3AED" />
                  </View>
                  <View style={styles.menuBody}>
                    <Text style={styles.menuTitle}>{step.title}</Text>
                    <Text style={styles.menuSub}>{step.subtitle}</Text>
                  </View>
                </View>
              ))}
            </View>
          ) : null}
        </ScrollView>
        {panel === 'pricing' || panel === 'timing' ? <View style={styles.footer}>{saveButton}</View> : null}
        </View>
      )}
    </ScreenSafeArea>
  );
};

export default HomeDeliverySettingsScreen;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F7F8FA' },
  flex: { flex: 1 },
  centerWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  content: { padding: 12, paddingBottom: 16, gap: 8 },
  hero: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    padding: 12,
    gap: 10,
  },
  heroCopy: { flex: 1, gap: 4 },
  heroKicker: { fontSize: 10, fontWeight: '800', color: 'rgba(255,255,255,0.8)', letterSpacing: 0.5 },
  heroTitle: { fontSize: 16, fontWeight: '800', color: '#fff' },
  heroSub: { fontSize: 11, color: 'rgba(255,255,255,0.9)', lineHeight: 15 },
  livePill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#22C55E',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginTop: 2,
  },
  livePillOff: { backgroundColor: 'rgba(255,255,255,0.2)' },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#fff' },
  liveDotOff: { backgroundColor: '#F8FAFC' },
  liveText: { fontSize: 10, fontWeight: '700', color: '#fff' },
  liveTextOff: { color: '#fff' },
  heroArt: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  heroPin: { position: 'absolute', top: 8, right: 8 },
  menuCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 10,
    ...deliveryTheme.shadow,
  },
  menuIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuBody: { flex: 1, gap: 1 },
  menuTitle: { fontSize: 13, fontWeight: '800', color: '#0F172A' },
  menuSub: { fontSize: 11, color: '#64748B', lineHeight: 15 },
  pageLead: { fontSize: 13, color: '#64748B', lineHeight: 18, marginBottom: 2 },
  whiteCard: {
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 12,
    gap: 8,
    ...deliveryTheme.shadow,
  },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  amountBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 10,
    minHeight: 40,
  },
  rupee: { fontSize: 14, fontWeight: '800', color: '#94A3B8' },
  amountInput: { flex: 1, fontSize: 15, fontWeight: '800', color: '#0F172A', paddingVertical: 6 },
  perKm: { fontSize: 14, fontWeight: '700', color: '#94A3B8' },
  slotRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  fieldLabel: { fontSize: 12, fontWeight: '700', color: '#64748B' },
  input: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
    backgroundColor: '#F8FAFC',
  },
  timeRow: { flexDirection: 'row', gap: 10 },
  saveBtn: {
    backgroundColor: '#2F5BEA',
    borderRadius: 10,
    minHeight: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtnDisabled: { opacity: 0.5 },
  saveBtnText: { fontSize: 14, fontWeight: '800', color: '#fff' },
  footer: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 16,
    backgroundColor: '#F7F8FA',
  },
  tipCard: {
    flexDirection: 'row',
    gap: 10,
    backgroundColor: '#E8F0FF',
    borderRadius: 16,
    padding: 14,
  },
  tipText: { flex: 1, fontSize: 12, color: '#1E3A8A', lineHeight: 18, fontWeight: '600' },
  infoBlue: { backgroundColor: '#E8F0FF', borderRadius: 12, padding: 12 },
  infoBlueText: { fontSize: 12, color: '#1D4ED8', lineHeight: 18, fontWeight: '600' },
  infoGreen: { backgroundColor: '#DCFCE7', borderRadius: 12, padding: 12 },
  infoGreenText: { fontSize: 12, color: '#166534', lineHeight: 18, fontWeight: '600' },
  staticAmount: { flex: 1, fontSize: 18, fontWeight: '800', color: '#94A3B8', paddingVertical: 10 },
  timingBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#E8F0FF',
    borderRadius: 16,
    padding: 14,
  },
  bannerTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  stepBorder: { borderBottomWidth: 1, borderBottomColor: '#EEF2F7', paddingBottom: 14, marginBottom: 6 },
});
