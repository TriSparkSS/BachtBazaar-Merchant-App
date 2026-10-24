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
import { useNavigation } from '@react-navigation/native';
import DeliveryTimePickerField from '../../../../components/DeliveryTimePickerField';
import ScreenSafeArea from '../../../../components/ScreenSafeArea';
import ScreenHeader from '../../../../components/ScreenHeader';
import { formatApiTime, isValidApiTime } from '../../../../helpers/deliveryTimeUtils';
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

  return (
    <ScreenSafeArea style={styles.container}>
      <ScreenHeader title="Delivery Settings" subtitle="Enable delivery and manage customer requests" />

      {isLoading ? (
        <View style={styles.centerWrap}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.heroBanner}>
            <View style={styles.heroGlow} />
            <View style={styles.heroContent}>
              <View style={styles.heroIconCircle}>
                <MaterialCommunityIcons name="truck-delivery" size={32} color="#fff" />
              </View>
              <Text style={styles.heroTitle}>Home Delivery</Text>
              <Text style={styles.heroSub}>
                Offer fast local delivery and grow sales from customers near your store.
              </Text>
              <View style={[styles.statusPill, enabled ? styles.statusPillOn : styles.statusPillOff]}>
                <View style={[styles.statusDot, enabled ? styles.statusDotOn : styles.statusDotOff]} />
                <Text style={[styles.statusPillText, enabled ? styles.statusPillTextOn : styles.statusPillTextOff]}>
                  {enabled ? 'Delivery is live' : 'Delivery is off'}
                </Text>
              </View>
            </View>
          </View>

          <View style={styles.card}>
            <View style={styles.row}>
              <View style={styles.iconWrap}>
                <MaterialCommunityIcons name="storefront-outline" size={22} color={deliveryTheme.primary} />
              </View>
              <View style={styles.body}>
                <Text style={styles.title}>Delivery service</Text>
                <Text style={styles.subtitle}>
                  {enabled
                    ? 'Your store is visible for home delivery orders.'
                    : 'Turn on home delivery to accept nearby customer requests.'}
                </Text>
              </View>
              {isSaving ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : (
                <Switch
                  value={enabled}
                  onValueChange={handleToggle}
                  trackColor={{ false: '#CBD5E1', true: '#93C5FD' }}
                  thumbColor={enabled ? deliveryTheme.primary : '#F8FAFC'}
                />
              )}
            </View>
          </View>

          {enabled ? (
            <TouchableOpacity
              style={styles.requestsBtn}
              activeOpacity={0.9}
              onPress={() => navigation.navigate('DeliveryOrdersScreen')}
            >
              <View style={styles.requestsBtnIcon}>
                <MaterialCommunityIcons name="clipboard-list-outline" size={24} color="#fff" />
              </View>
              <View style={styles.requestsBtnTextWrap}>
                <Text style={styles.requestsBtnTitle}>View Delivery Requests</Text>
                <Text style={styles.requestsBtnSub}>Accept, prepare and deliver customer orders</Text>
              </View>
              <MaterialCommunityIcons name="arrow-right" size={22} color="#fff" />
            </TouchableOpacity>
          ) : (
            <View style={styles.infoCard}>
              <MaterialCommunityIcons name="information-outline" size={20} color={deliveryTheme.primary} />
              <Text style={styles.infoText}>
                Enable home delivery to start receiving delivery requests from customers near your store.
              </Text>
            </View>
          )}

          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Set delivery price</Text>
            <Text style={styles.sectionSub}>
              Set your rate per kilometre. Optional night or peak rates can apply during selected hours.
            </Text>

            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>Rate per km (₹)</Text>
              <TextInput
                style={styles.input}
                keyboardType="decimal-pad"
                value={String(pricing.ratePerKm)}
                onChangeText={(text) => setPricing((p) => ({ ...p, ratePerKm: parseAmount(text) }))}
                placeholder="5"
                placeholderTextColor="#94A3B8"
              />
            </View>

            <View style={styles.subSection}>
              <View style={styles.subSectionRow}>
                <View style={styles.subSectionBody}>
                  <Text style={styles.subSectionTitle}>Night pricing</Text>
                  <Text style={styles.subSectionSub}>Higher per-km rate during night hours</Text>
                </View>
                <Switch
                  value={pricing.nightConfig.isEnabled}
                  onValueChange={(value) => updateTimeRateConfig('nightConfig', { isEnabled: value })}
                  trackColor={{ false: '#CBD5E1', true: '#93C5FD' }}
                  thumbColor={pricing.nightConfig.isEnabled ? deliveryTheme.primary : '#F8FAFC'}
                />
              </View>
              {pricing.nightConfig.isEnabled ? (
                <>
                  <View style={styles.fieldGroup}>
                    <Text style={styles.fieldLabel}>Night rate per km (₹)</Text>
                    <TextInput
                      style={styles.input}
                      keyboardType="decimal-pad"
                      value={String(pricing.nightConfig.ratePerKm)}
                      onChangeText={(text) =>
                        updateTimeRateConfig('nightConfig', { ratePerKm: parseAmount(text) })
                      }
                      placeholder="10"
                      placeholderTextColor="#94A3B8"
                    />
                  </View>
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

            <View style={styles.subSection}>
              <View style={styles.subSectionRow}>
                <View style={styles.subSectionBody}>
                  <Text style={styles.subSectionTitle}>Peak pricing</Text>
                  <Text style={styles.subSectionSub}>Optional rush-hour per-km rate</Text>
                </View>
                <Switch
                  value={Boolean(pricing.peakConfig?.isEnabled)}
                  onValueChange={(value) => updateTimeRateConfig('peakConfig', { isEnabled: value })}
                  trackColor={{ false: '#CBD5E1', true: '#93C5FD' }}
                  thumbColor={pricing.peakConfig?.isEnabled ? deliveryTheme.primary : '#F8FAFC'}
                />
              </View>
              {pricing.peakConfig?.isEnabled ? (
                <>
                  <View style={styles.fieldGroup}>
                    <Text style={styles.fieldLabel}>Peak rate per km (₹)</Text>
                    <TextInput
                      style={styles.input}
                      keyboardType="decimal-pad"
                      value={String(pricing.peakConfig.ratePerKm)}
                      onChangeText={(text) =>
                        updateTimeRateConfig('peakConfig', { ratePerKm: parseAmount(text) })
                      }
                      placeholder="14"
                      placeholderTextColor="#94A3B8"
                    />
                  </View>
                  <View style={styles.timeRow}>
                    <DeliveryTimePickerField
                      label="Start time"
                      value={pricing.peakConfig.startTime}
                      onChange={(startTime) => updateTimeRateConfig('peakConfig', { startTime })}
                    />
                    <DeliveryTimePickerField
                      label="End time"
                      value={pricing.peakConfig.endTime}
                      onChange={(endTime) => updateTimeRateConfig('peakConfig', { endTime })}
                    />
                  </View>
                </>
              ) : null}
            </View>

            <TouchableOpacity
              style={[styles.savePricingBtn, (!pricingChanged || isSavingPricing) && styles.savePricingBtnDisabled]}
              activeOpacity={0.9}
              disabled={!pricingChanged || isSavingPricing}
              onPress={handleSavePricing}
            >
              {isSavingPricing ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <>
                  <MaterialCommunityIcons name="content-save-outline" size={20} color="#fff" />
                  <Text style={styles.savePricingBtnText}>Save delivery prices</Text>
                </>
              )}
            </TouchableOpacity>
          </View>

          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>How it works</Text>
            {HOW_IT_WORKS.map((step, index) => (
              <View key={step.title} style={[styles.stepRow, index < HOW_IT_WORKS.length - 1 && styles.stepRowBorder]}>
                <View style={styles.stepNumber}>
                  <Text style={styles.stepNumberText}>{index + 1}</Text>
                </View>
                <View style={styles.stepIconWrap}>
                  <MaterialCommunityIcons name={step.icon as any} size={20} color={deliveryTheme.primary} />
                </View>
                <View style={styles.stepBody}>
                  <Text style={styles.stepTitle}>{step.title}</Text>
                  <Text style={styles.stepSub}>{step.subtitle}</Text>
                </View>
              </View>
            ))}
          </View>

          <View style={styles.tipCard}>
            <MaterialCommunityIcons name="lightbulb-on-outline" size={20} color={deliveryTheme.accent} />
            <Text style={styles.tipText}>
              Set realistic delivery times when accepting orders — happy customers leave better reviews.
            </Text>
          </View>
        </ScrollView>
      )}
    </ScreenSafeArea>
  );
};

export default HomeDeliverySettingsScreen;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: deliveryTheme.bg },
  centerWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  content: { padding: 14, paddingBottom: 28, gap: 14 },
  heroBanner: {
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: deliveryTheme.primary,
    ...deliveryTheme.shadow,
  },
  heroGlow: {
    position: 'absolute',
    width: 180,
    height: 180,
    borderRadius: 90,
    backgroundColor: 'rgba(255,255,255,0.12)',
    top: -40,
    right: -30,
  },
  heroContent: { padding: 22, alignItems: 'center', gap: 10 },
  heroIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  heroTitle: { fontSize: 22, fontWeight: '800', color: '#fff' },
  heroSub: { fontSize: 13, color: 'rgba(255,255,255,0.88)', textAlign: 'center', lineHeight: 20, paddingHorizontal: 8 },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    marginTop: 4,
  },
  statusPillOn: { backgroundColor: 'rgba(255,255,255,0.22)' },
  statusPillOff: { backgroundColor: 'rgba(0,0,0,0.15)' },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  statusDotOn: { backgroundColor: '#4ADE80' },
  statusDotOff: { backgroundColor: '#FCA5A5' },
  statusPillText: { fontSize: 12, fontWeight: '800' },
  statusPillTextOn: { color: '#fff' },
  statusPillTextOff: { color: 'rgba(255,255,255,0.9)' },
  card: {
    backgroundColor: deliveryTheme.surface,
    borderRadius: deliveryTheme.cardRadius,
    borderWidth: 1,
    borderColor: deliveryTheme.border,
    padding: 16,
    ...deliveryTheme.shadow,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconWrap: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: deliveryTheme.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { flex: 1, gap: 4 },
  title: { fontSize: 16, fontWeight: '800', color: deliveryTheme.text },
  subtitle: { fontSize: 13, color: deliveryTheme.textMuted, lineHeight: 18 },
  requestsBtn: {
    backgroundColor: deliveryTheme.success,
    borderRadius: deliveryTheme.cardRadius,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    ...deliveryTheme.shadow,
  },
  requestsBtnIcon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  requestsBtnTextWrap: { flex: 1, gap: 2 },
  requestsBtnTitle: { fontSize: 16, fontWeight: '800', color: '#fff' },
  requestsBtnSub: { fontSize: 12, color: 'rgba(255,255,255,0.85)', fontWeight: '600' },
  infoCard: {
    flexDirection: 'row',
    gap: 10,
    backgroundColor: deliveryTheme.primaryLight,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    padding: 14,
  },
  infoText: { flex: 1, fontSize: 13, color: deliveryTheme.textMuted, lineHeight: 19 },
  sectionCard: {
    backgroundColor: deliveryTheme.surface,
    borderRadius: deliveryTheme.cardRadius,
    borderWidth: 1,
    borderColor: deliveryTheme.border,
    padding: 16,
    gap: 4,
    ...deliveryTheme.shadow,
  },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: deliveryTheme.text, marginBottom: 8 },
  sectionSub: { fontSize: 12, color: deliveryTheme.textMuted, lineHeight: 18, marginBottom: 12 },
  fieldGroup: { marginBottom: 12, gap: 6 },
  fieldLabel: { fontSize: 12, fontWeight: '700', color: deliveryTheme.textMuted },
  input: {
    borderWidth: 1,
    borderColor: deliveryTheme.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    fontWeight: '600',
    color: deliveryTheme.text,
    backgroundColor: deliveryTheme.bg,
  },
  subSection: {
    marginTop: 4,
    marginBottom: 8,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: deliveryTheme.borderLight,
    gap: 4,
  },
  subSectionRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 8 },
  subSectionBody: { flex: 1, gap: 2 },
  subSectionTitle: { fontSize: 14, fontWeight: '800', color: deliveryTheme.text },
  subSectionSub: { fontSize: 12, color: deliveryTheme.textMuted, lineHeight: 17 },
  timeRow: { flexDirection: 'row', gap: 10 },
  timeField: { flex: 1 },
  savePricingBtn: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: deliveryTheme.primary,
    borderRadius: 14,
    paddingVertical: 14,
  },
  savePricingBtnDisabled: { opacity: 0.5 },
  savePricingBtnText: { fontSize: 15, fontWeight: '800', color: '#fff' },
  stepRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 12 },
  stepRowBorder: { borderBottomWidth: 1, borderBottomColor: deliveryTheme.borderLight },
  stepNumber: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: deliveryTheme.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNumberText: { fontSize: 11, fontWeight: '800', color: deliveryTheme.primary },
  stepIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: deliveryTheme.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBody: { flex: 1, gap: 2 },
  stepTitle: { fontSize: 14, fontWeight: '800', color: deliveryTheme.text },
  stepSub: { fontSize: 12, color: deliveryTheme.textMuted, lineHeight: 17 },
  tipCard: {
    flexDirection: 'row',
    gap: 10,
    backgroundColor: deliveryTheme.accentLight,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#FED7AA',
    padding: 14,
  },
  tipText: { flex: 1, fontSize: 12, color: '#9A3412', lineHeight: 18, fontWeight: '600' },
});
