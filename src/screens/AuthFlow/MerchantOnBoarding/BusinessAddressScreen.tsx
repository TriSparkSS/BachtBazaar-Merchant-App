import React, { useEffect, useRef, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { GooglePlacesAutocomplete } from 'react-native-google-places-autocomplete';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useNavigation } from '@react-navigation/native';
import ScreenSafeArea from '../../../components/ScreenSafeArea';
import ScreenHeader from '../../../components/ScreenHeader';
import ScreenFooter from '../../../components/ScreenFooter';
import { colors } from '../../../helpers/styles';
import { GOOGLE_MAPS_API_KEY } from '../../../config/maps';
import { useAppContext } from '../../../context/AppContext';
import { appAlert } from '../../../services/dialogService';
import { fetchGooglePlaceDetails, parseGooglePlaceDetails } from '../../../helpers/addressPlaceUtils';
import {
  clearFieldError,
  formatMissingFieldsAlert,
  FORM_VALIDATION_COLORS,
  validateFieldChecks,
} from '../../../helpers/formValidationUtils';

const BusinessAddressScreen = () => {
  const navigation = useNavigation<any>();
  const { shopDraft, saveShopDraft } = useAppContext();
  const placesRef = useRef<any>(null);

  const [area, setArea] = useState(shopDraft.area || '');
  const [pincode, setPincode] = useState(shopDraft.pincode || '');
  const [address, setAddress] = useState(shopDraft.address || '');
  const [address1, setAddress1] = useState(shopDraft.address1 || '');
  const [landmark, setLandmark] = useState(shopDraft.landmark || '');
  const [city, setCity] = useState(shopDraft.city || '');
  const [stateName, setStateName] = useState(shopDraft.state || '');
  const [latitude, setLatitude] = useState<number | undefined>(shopDraft.latitude);
  const [longitude, setLongitude] = useState<number | undefined>(shopDraft.longitude);
  const [areaSelected, setAreaSelected] = useState(Boolean(shopDraft.area && shopDraft.address));
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (shopDraft.area) {
      setArea(shopDraft.area);
    }
    if (shopDraft.pincode) {
      setPincode(shopDraft.pincode);
    }
    if (shopDraft.address) {
      setAddress(shopDraft.address);
    }
    if (shopDraft.address1) {
      setAddress1(shopDraft.address1);
    }
    if (shopDraft.landmark) {
      setLandmark(shopDraft.landmark);
    }
    if (shopDraft.city) {
      setCity(shopDraft.city);
    }
    if (shopDraft.state) {
      setStateName(shopDraft.state);
    }
    if (typeof shopDraft.latitude === 'number') {
      setLatitude(shopDraft.latitude);
    }
    if (typeof shopDraft.longitude === 'number') {
      setLongitude(shopDraft.longitude);
    }
    if (shopDraft.address?.trim()) {
      setAreaSelected(true);
      const searchLabel = shopDraft.area?.trim() || shopDraft.address.trim();
      placesRef.current?.setAddressText(searchLabel);
    }
  }, [
    shopDraft.area,
    shopDraft.pincode,
    shopDraft.address,
    shopDraft.address1,
    shopDraft.landmark,
    shopDraft.city,
    shopDraft.state,
    shopDraft.latitude,
    shopDraft.longitude,
  ]);

  const validateAddressForm = () => {
    const result = validateFieldChecks([
      {
        key: 'area',
        label: 'Area',
        valid: Boolean(area.trim()) && areaSelected,
        message: 'Select your area from search results',
      },
      { key: 'address', label: 'Address line 1', valid: Boolean(address.trim()) },
      { key: 'city', label: 'City', valid: Boolean(city.trim()) },
    ]);
    if (!result.isValid) {
      setFieldErrors(result.errors);
      appAlert('Business address', formatMissingFieldsAlert(result.missingLabels));
    }
    return result.isValid;
  };

  const applyPlaceDetails = (details: Record<string, any>, label?: string) => {
    const parsed = parseGooglePlaceDetails(details);
    const nextArea = label || parsed.area || details.name || area;
    setArea(nextArea);
    setPincode(parsed.pincode);
    setAddress(parsed.address);
    setAddress1(parsed.address1);
    setLandmark(parsed.landmark);
    setCity(parsed.city);
    setStateName(parsed.state);
    if (Number.isFinite(parsed.latitude) && Number.isFinite(parsed.longitude) && parsed.latitude !== 0) {
      setLatitude(parsed.latitude);
      setLongitude(parsed.longitude);
    }
    setAreaSelected(true);
    placesRef.current?.setAddressText(nextArea);
    setFieldErrors((prev) => clearFieldError(clearFieldError(prev, 'area'), 'address'));
  };

  const handlePlaceSelect = async (data: { description?: string; place_id?: string }, details: Record<string, any> | null) => {
    try {
      let resolvedDetails = details;
      if ((!resolvedDetails?.address_components || !resolvedDetails?.geometry) && data.place_id) {
        resolvedDetails = await fetchGooglePlaceDetails(data.place_id);
      }
      if (!resolvedDetails) {
        appAlert('Address', 'Could not load address details for this place. Try another result.');
        return;
      }
      applyPlaceDetails(resolvedDetails, data.description);
    } catch (error: any) {
      appAlert('Address', error?.message || 'Unable to apply selected address.');
    }
  };

  const persistAddressDraft = async () => {
    await saveShopDraft({
      area: area.trim(),
      pincode: pincode.trim(),
      address: address.trim(),
      address1: address1.trim() || address.trim(),
      landmark: landmark.trim(),
      city: city.trim(),
      state: stateName.trim(),
      ...(typeof latitude === 'number' ? { latitude } : {}),
      ...(typeof longitude === 'number' ? { longitude } : {}),
    });
  };

  const handleSave = async () => {
    if (!validateAddressForm()) {
      return;
    }
    setFieldErrors({});
    await persistAddressDraft();
    navigation.goBack();
  };

  const handleOpenPremisePhoto = async () => {
    if (!validateAddressForm()) {
      return;
    }
    setFieldErrors({});
    await persistAddressDraft();
    navigation.navigate('StoreFrontPhoto');
  };

  return (
    <ScreenSafeArea style={styles.container}>
      <ScreenHeader title="Business Address" subtitle="Customers will use this to find your store" />

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="always">
        <View style={styles.infoCard}>
          <MaterialCommunityIcons name="information-outline" size={18} color={colors.primary} />
          <Text style={styles.infoText}>
            Search your area, pick one result from the list, and we will auto-fill the address fields.
          </Text>
        </View>

        <Text style={styles.label}>Area</Text>
        <View style={[styles.areaPickerWrap, fieldErrors.area ? styles.inputError : null]}>
          <GooglePlacesAutocomplete
            ref={placesRef}
            placeholder="Search area, locality, or landmark"
            minLength={2}
            debounce={300}
            fetchDetails
            listViewDisplayed="auto"
            enablePoweredByContainer={false}
            keyboardShouldPersistTaps="handled"
            query={{
              key: GOOGLE_MAPS_API_KEY,
              language: 'en',
              components: 'country:in',
            }}
            textInputProps={{
              defaultValue: area,
              placeholderTextColor: '#94A3B8',
              onChangeText: () => setAreaSelected(false),
            }}
            onFail={(error) => {
              appAlert('Search error', typeof error === 'string' ? error : 'Unable to load address suggestions.');
            }}
            onPress={(data, details = null) => {
              handlePlaceSelect(data, (details || null) as Record<string, any> | null);
            }}
            styles={{
              container: styles.placesContainer,
              textInput: styles.placesInput,
              listView: styles.placesList,
              row: styles.placesRow,
              description: styles.placesDescription,
              separator: styles.placesSeparator,
            }}
          />
        </View>
        {fieldErrors.area ? <Text style={styles.errorText}>{fieldErrors.area}</Text> : null}

        {areaSelected ? (
          <>
            <Text style={styles.label}>Pincode</Text>
            <TextInput style={styles.input} value={pincode} onChangeText={setPincode} placeholder="Pincode" placeholderTextColor="#94A3B8" keyboardType="number-pad" />

            <Text style={styles.label}>Address Line 1</Text>
            <TextInput
              style={[styles.input, fieldErrors.address && styles.inputErrorField]}
              value={address}
              onChangeText={(value) => {
                setAddress(value);
                if (value.trim()) setFieldErrors((prev) => clearFieldError(prev, 'address'));
              }}
              placeholder="Plot No. / Bldg No. / Wing / Shop No. / Floor"
              placeholderTextColor="#94A3B8"
            />
            {fieldErrors.address ? <Text style={styles.errorText}>{fieldErrors.address}</Text> : null}

            <Text style={styles.label}>Building / Colony</Text>
            <TextInput
              style={styles.input}
              value={address1}
              onChangeText={setAddress1}
              placeholder="Building Name / Market / Colony / Society"
              placeholderTextColor="#94A3B8"
            />

            <Text style={styles.label}>Street / Road Name</Text>
            <TextInput style={styles.input} value={landmark} onChangeText={setLandmark} placeholder="Street / Road / Landmark" placeholderTextColor="#94A3B8" />

            <View style={styles.cityStateRow}>
              <View style={[styles.cityStateCol, fieldErrors.city && styles.inputErrorField]}>
                <Text style={styles.metaLabel}>City</Text>
                <Text style={[styles.metaValue, fieldErrors.city && styles.errorText]}>{city || '—'}</Text>
              </View>
              <View style={styles.cityStateCol}>
                <Text style={styles.metaLabel}>State</Text>
                <Text style={styles.metaValue}>{stateName || '—'}</Text>
              </View>
            </View>
            {fieldErrors.city ? <Text style={styles.errorText}>{fieldErrors.city}</Text> : null}
          </>
        ) : null}
      </ScrollView>

      <ScreenFooter absolute={false}>
        <View style={styles.footerActions}>
          <TouchableOpacity style={styles.premiseBtn} activeOpacity={0.9} onPress={handleOpenPremisePhoto}>
            <MaterialCommunityIcons name="camera-outline" size={18} color={colors.primaryDark} />
            <Text style={styles.premiseBtnText}>Upload Business Premise Photo</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.saveBtn} activeOpacity={0.9} onPress={handleSave}>
            <Text style={styles.saveBtnText}>Save Address</Text>
          </TouchableOpacity>
        </View>
      </ScreenFooter>
    </ScreenSafeArea>
  );
};

export default BusinessAddressScreen;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  content: { padding: 16, paddingBottom: 24 },
  infoCard: {
    flexDirection: 'row',
    gap: 10,
    backgroundColor: '#EFF6FF',
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  infoText: { flex: 1, fontSize: 13, color: '#334155', lineHeight: 18 },
  label: { fontSize: 13, fontWeight: '700', color: '#334155', marginBottom: 8, marginTop: 4 },
  areaPickerWrap: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    zIndex: 20,
    marginBottom: 6,
  },
  inputError: { borderColor: FORM_VALIDATION_COLORS.errorBorder },
  inputErrorField: { borderColor: FORM_VALIDATION_COLORS.errorBorder },
  errorText: { color: '#DC2626', fontSize: 12, marginBottom: 10 },
  placesContainer: { flex: 0 },
  placesInput: {
    height: 48,
    fontSize: 15,
    color: '#0F172A',
    backgroundColor: '#fff',
    margin: 0,
    paddingHorizontal: 12,
    borderRadius: 12,
  },
  placesList: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    marginTop: 6,
    maxHeight: 240,
    backgroundColor: '#fff',
  },
  placesRow: { paddingVertical: 12, paddingHorizontal: 12 },
  placesDescription: { color: '#334155' },
  placesSeparator: { height: 1, backgroundColor: '#F1F5F9' },
  input: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: '#0F172A',
    marginBottom: 12,
    backgroundColor: '#fff',
  },
  cityStateRow: { flexDirection: 'row', gap: 12, marginTop: 4 },
  cityStateCol: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 12,
    backgroundColor: '#F8FAFC',
  },
  metaLabel: { fontSize: 12, color: '#64748B', fontWeight: '600' },
  metaValue: { fontSize: 15, color: '#0F172A', fontWeight: '800', marginTop: 4 },
  footerActions: { gap: 10, width: '100%' },
  premiseBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 14,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    backgroundColor: '#EFF6FF',
  },
  premiseBtnText: { fontSize: 14, fontWeight: '800', color: colors.primaryDark },
  saveBtn: {
    backgroundColor: colors.primary,
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
  },
  saveBtnText: { color: '#fff', fontSize: 16, fontWeight: '800' },
});
