import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useNavigation } from '@react-navigation/native';
import ScreenSafeArea from '../../../../components/ScreenSafeArea';
import ScreenFooter from '../../../../components/ScreenFooter';
import ScreenHeader from '../../../../components/ScreenHeader';
import { useStickyFooterScrollPadding } from '../../../../helpers/safeArea';
import { colors } from '../../../../helpers/styles';
import { useAppContext } from '../../../../context/AppContext';
import { appAlert } from '../../../../services/dialogService';
import {
  createMerchantServiceFromSuggestionRequest,
  fetchServiceSuggestionsRequest,
  ServiceCatalogSuggestion,
  ServicePricingType,
} from '../../../../services/merchantApi';
import { API_HOST } from '../../../../config/env';

const MEDIA_BASE = API_HOST;
const SUGGESTION_DEBOUNCE_MS = 350;

const toAbsoluteMediaUrl = (value?: string) => {
  if (!value) return '';
  if (/^https?:\/\//i.test(value)) return value;
  return `${MEDIA_BASE}${value.startsWith('/') ? value : `/${value}`}`;
};

const resolveLabelList = (value: ServiceCatalogSuggestion['category_id']): string => {
  if (!value) return '';
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) {
    return value
      .map((entry) => (typeof entry === 'string' ? entry : entry?.label || entry?._id || ''))
      .filter(Boolean)
      .join(', ');
  }
  return '';
};

const PRICING_TYPES: { id: ServicePricingType; label: string; icon: string }[] = [
  { id: 'fixed', label: 'Fixed price', icon: 'currency-inr' },
  { id: 'hourly', label: 'Hourly', icon: 'clock-outline' },
  { id: 'variable', label: 'Variable', icon: 'chart-line-variant' },
  { id: 'per_visit', label: 'Per visit', icon: 'calendar-check-outline' },
];

const GENDER_OPTIONS = [
  { id: 'male', label: 'Male' },
  { id: 'female', label: 'Female' },
  { id: 'other', label: 'Other' },
];

const AddCatalogServiceScreen = () => {
  const navigation = useNavigation<any>();
  const { authToken } = useAppContext();
  const scrollBottomPadding = useStickyFooterScrollPadding();

  const [search, setSearch] = useState('');
  const [suggestions, setSuggestions] = useState<ServiceCatalogSuggestion[]>([]);
  const [isLoadingSuggestions, setIsLoadingSuggestions] = useState(false);
  const [selected, setSelected] = useState<ServiceCatalogSuggestion | null>(null);

  const [price, setPrice] = useState('');
  const [discountedPrice, setDiscountedPrice] = useState('');
  const [pricingType, setPricingType] = useState<ServicePricingType>('fixed');

  const [providerName, setProviderName] = useState('');
  const [providerDesignation, setProviderDesignation] = useState('');
  const [providerExperience, setProviderExperience] = useState('');
  const [providerGender, setProviderGender] = useState('male');
  const [providerSpecialisation, setProviderSpecialisation] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadSuggestions = useCallback(
    async (query: string) => {
      if (!authToken) return;
      try {
        setIsLoadingSuggestions(true);
        const response = await fetchServiceSuggestionsRequest(authToken, query);
        setSuggestions(response.suggestions || []);
      } catch (error: any) {
        appAlert('Unable to load services', error?.message || 'Please try again.');
        setSuggestions([]);
      } finally {
        setIsLoadingSuggestions(false);
      }
    },
    [authToken],
  );

  useEffect(() => {
    if (!authToken) return undefined;
    if (search.trim().length < 1) {
      setSuggestions([]);
      return undefined;
    }
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    searchTimerRef.current = setTimeout(() => {
      void loadSuggestions(search);
    }, SUGGESTION_DEBOUNCE_MS);
    return () => {
      if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    };
  }, [authToken, loadSuggestions, search]);

  const selectSuggestion = (item: ServiceCatalogSuggestion) => {
    setSelected(item);
    if (item.suggested_price != null && Number.isFinite(Number(item.suggested_price))) {
      const value = String(item.suggested_price);
      setPrice(value);
      setDiscountedPrice(value);
    }
  };

  const selectedImage = useMemo(
    () => toAbsoluteMediaUrl(selected?.image || selected?.thumbnail),
    [selected],
  );

  const submit = async () => {
    if (!authToken) {
      appAlert('Session expired', 'Please login again.');
      return;
    }
    if (!selected?._id) {
      appAlert('Select a service', 'Choose a service from the catalog list first.');
      return;
    }
    const priceNo = Number(price);
    if (!Number.isFinite(priceNo) || priceNo <= 0) {
      appAlert('Invalid price', 'Enter a valid service price.');
      return;
    }
    const discountRaw = discountedPrice.trim();
    let discountNo: number | undefined;
    if (discountRaw) {
      discountNo = Number(discountRaw);
      if (!Number.isFinite(discountNo) || discountNo <= 0 || discountNo > priceNo) {
        appAlert('Invalid offer price', 'Discounted price must be greater than 0 and not above base price.');
        return;
      }
    }
    if (!providerName.trim()) {
      appAlert('Provider name required', 'Enter the name of the person who will deliver this service.');
      return;
    }

    try {
      setIsSubmitting(true);
      await createMerchantServiceFromSuggestionRequest(authToken, {
        service_id: selected._id,
        price: priceNo,
        discounted_price: discountNo,
        pricing_type: pricingType,
        provider_name: providerName.trim(),
        provider_designation: providerDesignation.trim(),
        provider_experience: providerExperience.trim(),
        provider_gender: providerGender,
        provider_specialisation: providerSpecialisation.trim(),
      });
      appAlert('Service published', 'Your service is live from the master catalog.', [
        { text: 'OK', onPress: () => navigation.goBack() },
      ]);
    } catch (error: any) {
      appAlert('Could not add service', error?.message || 'Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <ScreenSafeArea style={styles.container} edges={['top']}>
      <ScreenHeader
        title="Add Service"
        subtitle="Pick from catalog, set pricing & provider details"
        rightElement={
          <TouchableOpacity
            style={styles.manualLinkBtn}
            onPress={() => navigation.navigate('AddServiceScreen')}
            hitSlop={8}
          >
            <Text style={styles.manualLinkText}>Custom</Text>
          </TouchableOpacity>
        }
      />

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={[styles.scroll, { paddingBottom: scrollBottomPadding }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.heroCard}>
            <MaterialCommunityIcons name="briefcase-search-outline" size={28} color={colors.primary} />
            <Text style={styles.heroTitle}>Service catalog</Text>
            <Text style={styles.heroSub}>
              Select an approved master service. We copy name, description, and image — you set price and who provides it.
            </Text>
          </View>

          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>1. Find service</Text>
            <View style={styles.searchWrap}>
              <MaterialCommunityIcons name="magnify" size={20} color="#64748B" />
              <TextInput
                style={styles.searchInput}
                value={search}
                onChangeText={setSearch}
                placeholder="Search service name..."
                placeholderTextColor="#94A3B8"
              />
            </View>
            {isLoadingSuggestions ? (
              <ActivityIndicator size="small" color={colors.primary} style={styles.loader} />
            ) : null}
            <View style={styles.suggestionList}>
              {suggestions.map((item) => {
                const active = selected?._id === item._id;
                const thumb = toAbsoluteMediaUrl(item.image || item.thumbnail);
                return (
                  <TouchableOpacity
                    key={item._id}
                    style={[styles.suggestionRow, active && styles.suggestionRowActive]}
                    activeOpacity={0.85}
                    onPress={() => selectSuggestion(item)}
                  >
                    {thumb ? (
                      <Image source={{ uri: thumb }} style={styles.suggestionThumb} resizeMode="contain" />
                    ) : (
                      <View style={[styles.suggestionThumb, styles.suggestionThumbPlaceholder]}>
                        <MaterialCommunityIcons name="hammer-wrench" size={20} color="#94A3B8" />
                      </View>
                    )}
                    <View style={styles.suggestionBody}>
                      <Text style={styles.suggestionName} numberOfLines={1}>
                        {item.name}
                      </Text>
                      <Text style={styles.suggestionMeta} numberOfLines={2}>
                        {item.description || resolveLabelList(item.category_id) || 'Catalog service'}
                      </Text>
                    </View>
                    {active ? (
                      <MaterialCommunityIcons name="check-circle" size={22} color={colors.primary} />
                    ) : (
                      <MaterialCommunityIcons name="chevron-right" size={22} color="#CBD5E1" />
                    )}
                  </TouchableOpacity>
                );
              })}
              {!isLoadingSuggestions && suggestions.length === 0 ? (
                <Text style={styles.emptyText}>No catalog services found. Try another search or add a custom service.</Text>
              ) : null}
            </View>
          </View>

          {selected ? (
            <>
              <View style={styles.sectionCard}>
                <Text style={styles.sectionTitle}>2. Selected service</Text>
                <View style={styles.selectedCard}>
                  {selectedImage ? (
                    <Image source={{ uri: selectedImage }} style={styles.selectedImage} resizeMode="contain" />
                  ) : (
                    <View style={[styles.selectedImage, styles.suggestionThumbPlaceholder]}>
                      <MaterialCommunityIcons name="image-outline" size={32} color="#94A3B8" />
                    </View>
                  )}
                  <View style={styles.selectedBody}>
                    <Text style={styles.selectedName}>{selected.name}</Text>
                    <Text style={styles.selectedDesc}>{selected.description || 'No description'}</Text>
                    {resolveLabelList(selected.category_id) ? (
                      <View style={styles.tagRow}>
                        <MaterialCommunityIcons name="shape-outline" size={14} color="#64748B" />
                        <Text style={styles.tagText}>{resolveLabelList(selected.category_id)}</Text>
                      </View>
                    ) : null}
                  </View>
                </View>
              </View>

              <View style={styles.sectionCard}>
                <Text style={styles.sectionTitle}>3. Pricing</Text>
                <View style={styles.pricingTypeRow}>
                  {PRICING_TYPES.map((type) => {
                    const active = pricingType === type.id;
                    return (
                      <TouchableOpacity
                        key={type.id}
                        style={[styles.pricingChip, active && styles.pricingChipActive]}
                        onPress={() => setPricingType(type.id)}
                      >
                        <MaterialCommunityIcons
                          name={type.icon as any}
                          size={16}
                          color={active ? colors.primary : '#64748B'}
                        />
                        <Text style={[styles.pricingChipText, active && styles.pricingChipTextActive]}>{type.label}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
                <Field label="Service price (₹) *" value={price} onChangeText={setPrice} keyboardType="numeric" placeholder="2000" />
                <Field
                  label="Offer price (₹)"
                  value={discountedPrice}
                  onChangeText={setDiscountedPrice}
                  keyboardType="numeric"
                  placeholder="Optional — lower than base price"
                />
              </View>

              <View style={styles.sectionCard}>
                <Text style={styles.sectionTitle}>4. Service provider</Text>
                <Text style={styles.sectionSub}>Who will perform this service for your customers?</Text>
                <Field label="Full name *" value={providerName} onChangeText={setProviderName} placeholder="Rajesh Sharma" />
                <Field
                  label="Designation"
                  value={providerDesignation}
                  onChangeText={setProviderDesignation}
                  placeholder="Senior HVAC Specialist"
                />
                <Field
                  label="Experience (years)"
                  value={providerExperience}
                  onChangeText={setProviderExperience}
                  keyboardType="numeric"
                  placeholder="5"
                />
                <Text style={styles.fieldLabel}>Gender</Text>
                <View style={styles.genderRow}>
                  {GENDER_OPTIONS.map((opt) => {
                    const active = providerGender === opt.id;
                    return (
                      <TouchableOpacity
                        key={opt.id}
                        style={[styles.genderChip, active && styles.genderChipActive]}
                        onPress={() => setProviderGender(opt.id)}
                      >
                        <Text style={[styles.genderChipText, active && styles.genderChipTextActive]}>{opt.label}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
                <Field
                  label="Specialisation"
                  value={providerSpecialisation}
                  onChangeText={setProviderSpecialisation}
                  placeholder="Deep cleaning, gas leak detection"
                  multiline
                />
              </View>
            </>
          ) : null}
        </ScrollView>

        <ScreenFooter>
          <TouchableOpacity
            style={[styles.publishBtn, (!selected || isSubmitting) && styles.publishBtnDisabled]}
            onPress={submit}
            disabled={!selected || isSubmitting}
          >
            {isSubmitting ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <>
                <MaterialCommunityIcons name="check-decagram-outline" size={20} color="#fff" />
                <Text style={styles.publishBtnText}>Publish service</Text>
              </>
            )}
          </TouchableOpacity>
        </ScreenFooter>
      </KeyboardAvoidingView>
    </ScreenSafeArea>
  );
};

const Field = ({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType = 'default',
  multiline = false,
}: {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  placeholder?: string;
  keyboardType?: 'default' | 'numeric';
  multiline?: boolean;
}) => (
  <View style={styles.fieldWrap}>
    <Text style={styles.fieldLabel}>{label}</Text>
    <TextInput
      style={[styles.input, multiline && styles.inputMultiline]}
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor="#94A3B8"
      keyboardType={keyboardType}
      multiline={multiline}
      textAlignVertical={multiline ? 'top' : 'center'}
    />
  </View>
);

export default AddCatalogServiceScreen;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  flex: { flex: 1 },
  scroll: { padding: 16, gap: 14 },
  manualLinkBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: '#EFF6FF',
  },
  manualLinkText: { color: colors.primary, fontWeight: '700', fontSize: 13 },
  heroCard: {
    backgroundColor: '#EFF6FF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    gap: 6,
  },
  heroTitle: { fontSize: 18, fontWeight: '800', color: '#0F172A' },
  heroSub: { fontSize: 13, lineHeight: 19, color: '#475569' },
  sectionCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: '#0F172A', marginBottom: 10 },
  sectionSub: { fontSize: 12, color: '#64748B', marginBottom: 10, marginTop: -4 },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 12,
    backgroundColor: '#F8FAFC',
  },
  searchInput: { flex: 1, height: 44, color: '#0F172A', fontSize: 15 },
  loader: { marginVertical: 8 },
  suggestionList: { gap: 8 },
  suggestionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FAFAFA',
  },
  suggestionRowActive: {
    borderColor: colors.primary,
    backgroundColor: '#F0F9FF',
  },
  suggestionThumb: { width: 52, height: 52, borderRadius: 10, backgroundColor: '#E2E8F0' },
  suggestionThumbPlaceholder: { alignItems: 'center', justifyContent: 'center' },
  suggestionBody: { flex: 1 },
  suggestionName: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
  suggestionMeta: { fontSize: 12, color: '#64748B', marginTop: 2 },
  emptyText: { fontSize: 13, color: '#64748B', textAlign: 'center', paddingVertical: 12 },
  selectedCard: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'flex-start',
  },
  selectedImage: { width: 88, height: 88, borderRadius: 12, backgroundColor: '#E2E8F0' },
  selectedBody: { flex: 1 },
  selectedName: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
  selectedDesc: { fontSize: 13, color: '#475569', marginTop: 4, lineHeight: 18 },
  tagRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 8 },
  tagText: { fontSize: 12, color: '#64748B', fontWeight: '600' },
  pricingTypeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  pricingChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
  },
  pricingChipActive: { borderColor: colors.primary, backgroundColor: '#EFF6FF' },
  pricingChipText: { fontSize: 12, fontWeight: '600', color: '#64748B' },
  pricingChipTextActive: { color: colors.primary },
  fieldWrap: { marginBottom: 12 },
  fieldLabel: { fontSize: 12, fontWeight: '700', color: '#334155', marginBottom: 6 },
  input: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 46,
    backgroundColor: '#FCFCFD',
    color: '#0F172A',
    fontSize: 15,
  },
  inputMultiline: { minHeight: 80, height: undefined, paddingTop: 10, paddingBottom: 10 },
  genderRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  genderChip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
  },
  genderChipActive: { borderColor: colors.primary, backgroundColor: '#EFF6FF' },
  genderChipText: { fontSize: 13, fontWeight: '600', color: '#64748B' },
  genderChipTextActive: { color: colors.primary },
  publishBtn: {
    backgroundColor: colors.primary,
    borderRadius: 14,
    height: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  publishBtnDisabled: { opacity: 0.55 },
  publishBtnText: { color: '#fff', fontWeight: '800', fontSize: 15 },
});
