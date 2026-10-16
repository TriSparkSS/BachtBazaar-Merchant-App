import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import ScreenSafeArea from '../../../components/ScreenSafeArea';
import { useSafeBottomPadding } from '../../../helpers/safeArea';
import MapView, { Region } from 'react-native-maps';
import Feather from 'react-native-vector-icons/Feather';
import { GooglePlacesAutocomplete } from 'react-native-google-places-autocomplete';
import { useNavigation } from '@react-navigation/native';
import { colors } from '../../../helpers/styles';
import ScreenHeader from '../../../components/ScreenHeader';
import { GOOGLE_MAPS_API_KEY } from '../../../config/maps';
import { appAlert } from '../../../services/dialogService';
import { useAppContext } from '../../../context/AppContext';
import { parseGooglePlaceDetails } from '../../../helpers/addressPlaceUtils';
import { getCurrentPosition, requestLocationPermission } from '../../../helpers/deviceLocation';

const DEFAULT_REGION: Region = {
  latitude: 18.5204,
  longitude: 73.8567,
  latitudeDelta: 0.01,
  longitudeDelta: 0.01,
};

const MAP_STYLE = [
  { elementType: 'geometry', stylers: [{ color: '#F2F4F8' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#667085' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#FFFFFF' }] },
  {
    featureType: 'road',
    elementType: 'geometry',
    stylers: [{ color: '#D4DCE8' }],
  },
  {
    featureType: 'road',
    elementType: 'labels.text.fill',
    stylers: [{ color: '#5F6B7A' }],
  },
  {
    featureType: 'road.arterial',
    elementType: 'geometry',
    stylers: [{ color: '#C9D3E1' }],
  },
  {
    featureType: 'road.highway',
    elementType: 'geometry',
    stylers: [{ color: '#C1CBD8' }],
  },
  {
    featureType: 'poi',
    elementType: 'geometry',
    stylers: [{ color: '#F7F3EA' }],
  },
  {
    featureType: 'poi.business',
    elementType: 'labels.text.fill',
    stylers: [{ color: '#D9822B' }],
  },
  {
    featureType: 'poi.business',
    elementType: 'labels.icon',
    stylers: [{ visibility: 'on' }],
  },
  {
    featureType: 'transit',
    elementType: 'geometry',
    stylers: [{ color: '#E8EDF5' }],
  },
  {
    featureType: 'water',
    elementType: 'geometry',
    stylers: [{ color: '#CFE3F5' }],
  },
  {
    featureType: 'landscape',
    elementType: 'geometry',
    stylers: [{ color: '#F5F6FA' }],
  },
];

const findCityFromComponents = (components: any[] = []) => {
  const locality = components.find((c) => c.types?.includes('locality'))?.long_name;
  const admin2 = components.find((c) => c.types?.includes('administrative_area_level_2'))?.long_name;
  const admin1 = components.find((c) => c.types?.includes('administrative_area_level_1'))?.long_name;
  return locality || admin2 || admin1 || '';
};

const MapPickerView = () => {
  const navigation = useNavigation<any>();
  const { shopDraft, saveShopDraft } = useAppContext();
  const mapRef = useRef<MapView | null>(null);
  const reverseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isProgrammaticMoveRef = useRef(false);
  const lastResolvedRef = useRef<{ latitude: number; longitude: number } | null>(null);
  const initialLat = typeof shopDraft.latitude === 'number' ? shopDraft.latitude : DEFAULT_REGION.latitude;
  const initialLng = typeof shopDraft.longitude === 'number' ? shopDraft.longitude : DEFAULT_REGION.longitude;
  const [marker, setMarker] = useState({ latitude: initialLat, longitude: initialLng });
  const [userLocation, setUserLocation] = useState<{ latitude: number; longitude: number } | null>(null);
  const [hasLocationPermission, setHasLocationPermission] = useState(false);
  const [address, setAddress] = useState(shopDraft.address || '');
  const [city, setCity] = useState(shopDraft.city || '');
  const [shopNumber, setShopNumber] = useState('');
  const [parsedPlace, setParsedPlace] = useState(() => ({
    area: shopDraft.area || '',
    address: shopDraft.address || '',
    address1: shopDraft.address1 || '',
    city: shopDraft.city || '',
    state: shopDraft.state || '',
    pincode: shopDraft.pincode || '',
    landmark: shopDraft.landmark || '',
  }));
  const [isResolving, setIsResolving] = useState(false);
  const [isLocating, setIsLocating] = useState(true);
  const [isMapMoving, setIsMapMoving] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const bottomSafePadding = useSafeBottomPadding(16);

  const applyPlaceResult = (details: Record<string, any>, latitude: number, longitude: number, label?: string) => {
    const parsed = parseGooglePlaceDetails(details);
    lastResolvedRef.current = { latitude, longitude };
    setMarker({ latitude, longitude });
    setAddress(label || details.formatted_address || parsed.address || '');
    setCity(parsed.city || findCityFromComponents(details.address_components));
    setParsedPlace({
      area: parsed.area,
      address: parsed.address || details.formatted_address || '',
      address1: parsed.address1,
      city: parsed.city,
      state: parsed.state,
      pincode: parsed.pincode,
      landmark: parsed.landmark,
    });
  };

  const reverseGeocode = async (latitude: number, longitude: number) => {
    try {
      setIsResolving(true);
      const response = await fetch(
        `https://maps.googleapis.com/maps/api/geocode/json?latlng=${latitude},${longitude}&key=${GOOGLE_MAPS_API_KEY}`,
      );
      const data = await response.json();
      const firstResult = data?.results?.[0];
      if (firstResult) {
        applyPlaceResult(firstResult, latitude, longitude, firstResult.formatted_address);
      }
    } catch (error) {
      appAlert('Address error', 'Unable to fetch address for selected location.');
    } finally {
      setIsResolving(false);
    }
  };

  const moveMapTo = (latitude: number, longitude: number, delta = 0.004) => {
    const nextRegion: Region = {
      latitude,
      longitude,
      latitudeDelta: delta,
      longitudeDelta: delta,
    };
    isProgrammaticMoveRef.current = true;
    mapRef.current?.animateToRegion(nextRegion, 500);
    setTimeout(() => {
      isProgrammaticMoveRef.current = false;
    }, 700);
  };

  const locateCurrentPosition = async (showError = false) => {
    const granted = await requestLocationPermission();
    setHasLocationPermission(granted);
    if (!granted) {
      if (showError) {
        appAlert('Permission required', 'Please allow location access so we can pin your current location.');
      }
      return null;
    }
    try {
      const coords = await getCurrentPosition();
      setUserLocation(coords);
      return coords;
    } catch (error: any) {
      if (showError) {
        appAlert('Location not ready', error?.message || 'Unable to read your current location. Drag the map to your shop.');
      }
      return userLocation;
    }
  };

  useEffect(() => {
    const bootstrap = async () => {
      setIsLocating(true);
      const coords = await locateCurrentPosition(false);
      const target = coords || (typeof shopDraft.latitude === 'number' && typeof shopDraft.longitude === 'number'
        ? { latitude: shopDraft.latitude, longitude: shopDraft.longitude }
        : null);
      if (target) {
        moveMapTo(target.latitude, target.longitude);
        await reverseGeocode(target.latitude, target.longitude);
      } else {
        await reverseGeocode(DEFAULT_REGION.latitude, DEFAULT_REGION.longitude);
      }
      setIsLocating(false);
    };
    void bootstrap();
    return () => {
      if (reverseTimerRef.current) {
        clearTimeout(reverseTimerRef.current);
      }
    };
  }, []);

  const onMapPick = async (latitude: number, longitude: number) => {
    setMarker({ latitude, longitude });
    await reverseGeocode(latitude, longitude);
  };

  const hasMeaningfulMove = (latitude: number, longitude: number) => {
    const prev = lastResolvedRef.current;
    if (!prev) return true;
    const diffLat = Math.abs(prev.latitude - latitude);
    const diffLng = Math.abs(prev.longitude - longitude);
    return diffLat > 0.00005 || diffLng > 0.00005;
  };

  const centerToCurrentLocation = async () => {
    const coords = await locateCurrentPosition(true);
    if (!coords) {
      return;
    }
    moveMapTo(coords.latitude, coords.longitude);
    await onMapPick(coords.latitude, coords.longitude);
  };

  const confirmLocation = async () => {
    if (!address.trim()) {
      appAlert('Address required', 'Please wait for the address to load, or search and drop the pin on your shop.');
      return;
    }
    try {
      setIsSaving(true);
      const street = shopNumber.trim()
        ? `${shopNumber.trim()}, ${parsedPlace.address || address}`
        : parsedPlace.address || address;
      await saveShopDraft({
        area: parsedPlace.area || city,
        pincode: parsedPlace.pincode,
        address: street,
        address1: parsedPlace.address1,
        landmark: parsedPlace.landmark,
        city: parsedPlace.city || city,
        state: parsedPlace.state,
        latitude: marker.latitude,
        longitude: marker.longitude,
      });
      if (navigation.canGoBack()) {
        navigation.goBack();
        return;
      }
      navigation.navigate('ShopDetails');
    } catch (error: any) {
      appAlert('Address', error?.message || 'Unable to save this location. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <ScreenSafeArea style={styles.container} edges={['top']}>
      <ScreenHeader title="Set shop location" subtitle="Search, drag the map, or use current location" />

      <View style={styles.searchContainer}>
        <GooglePlacesAutocomplete
          placeholder="Search area, shop, or landmark"
          minLength={2}
          debounce={250}
          listViewDisplayed="auto"
          enablePoweredByContainer={false}
          keyboardShouldPersistTaps="handled"
          fetchDetails
          query={{
            key: GOOGLE_MAPS_API_KEY,
            language: 'en',
            components: 'country:in',
          }}
          onFail={(error) => {
            appAlert('Search error', typeof error === 'string' ? error : 'Unable to load address suggestions.');
          }}
          onPress={(data, details = null) => {
            const location = details?.geometry?.location;
            if (!location) return;
            moveMapTo(location.lat, location.lng);
            if (details) {
              applyPlaceResult(details, location.lat, location.lng, details.formatted_address || data.description);
            } else {
              setMarker({ latitude: location.lat, longitude: location.lng });
              setAddress(data.description || '');
              lastResolvedRef.current = { latitude: location.lat, longitude: location.lng };
            }
          }}
          styles={{
            textInput: styles.searchInput,
            container: styles.searchInputContainer,
            listView: styles.searchList,
            row: styles.searchRow,
            description: styles.searchDescription,
          }}
        />
      </View>

      <MapView
        ref={mapRef}
        style={styles.map}
        provider="google"
        customMapStyle={MAP_STYLE}
        initialRegion={DEFAULT_REGION}
        showsUserLocation
        showsMyLocationButton={false}
        onUserLocationChange={(event) => {
          const coords = event.nativeEvent.coordinate;
          if (coords?.latitude && coords?.longitude) {
            setUserLocation({ latitude: coords.latitude, longitude: coords.longitude });
          }
        }}
        onRegionChange={() => setIsMapMoving(true)}
        onRegionChangeComplete={(nextRegion) => {
          setIsMapMoving(false);
          if (isProgrammaticMoveRef.current) return;
          if (!hasMeaningfulMove(nextRegion.latitude, nextRegion.longitude)) return;
          if (reverseTimerRef.current) clearTimeout(reverseTimerRef.current);
          reverseTimerRef.current = setTimeout(() => {
            onMapPick(nextRegion.latitude, nextRegion.longitude);
          }, 400);
        }}
      />

      <View pointerEvents="none" style={styles.centerPinWrapper}>
        <View style={[styles.pinShadow, isMapMoving && styles.pinShadowLifted]} />
        <View style={[styles.pinBody, isMapMoving && styles.pinBodyLifted]}>
          <Feather name="map-pin" size={22} color={colors.white} />
        </View>
      </View>

      <View style={styles.mapHintBubble}>
        <Text style={styles.mapHintText}>
          {isLocating
            ? 'Finding your current location…'
            : isMapMoving
              ? 'Release to drop the pin here'
              : 'Drag the map to place the pin on your shop'}
        </Text>
      </View>

      <TouchableOpacity style={styles.currentLocationBtn} onPress={centerToCurrentLocation}>
        <Feather name="crosshair" size={18} color={colors.white} />
        <Text style={styles.currentLocationText}>
          {hasLocationPermission ? 'Use current location' : 'Allow location'}
        </Text>
      </TouchableOpacity>

      <View style={[styles.bottomCard, { paddingBottom: bottomSafePadding }]}>
        <View style={styles.addressRow}>
          <Feather name="map-pin" size={18} color={colors.primary} />
          <View style={{ flex: 1 }}>
            <Text style={styles.addressTitle}>Pinned location</Text>
            <Text style={styles.addressText}>{address || 'Move the map to your shop'}</Text>
            <Text style={styles.cityText}>
              {city ? `${city}${parsedPlace.pincode ? ` · ${parsedPlace.pincode}` : ''}` : 'Detecting area…'}
            </Text>
          </View>
          {isResolving || isLocating ? <ActivityIndicator color={colors.primary} /> : null}
        </View>

        <TextInput
          style={styles.shopNumberInput}
          value={shopNumber}
          onChangeText={setShopNumber}
          placeholder="Shop no. / floor / landmark (optional)"
          placeholderTextColor="#94A3B8"
        />

        <TouchableOpacity
          style={[styles.confirmBtn, (!address || isSaving) && styles.confirmBtnDisabled]}
          onPress={confirmLocation}
          disabled={!address || isSaving}
          activeOpacity={0.9}
        >
          {isSaving ? (
            <ActivityIndicator color={colors.white} />
          ) : (
            <Text style={styles.confirmText}>Confirm location</Text>
          )}
        </TouchableOpacity>
        <Text style={styles.nextHint}>Next: capture your shop front photo from this spot (within 100 m).</Text>
      </View>
    </ScreenSafeArea>
  );
};

export default MapPickerView;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.white,
  },
  searchContainer: {
    zIndex: 10,
    elevation: 20,
    paddingHorizontal: 14,
    paddingBottom: 8,
  },
  searchInputContainer: {
    flex: 0,
  },
  searchInput: {
    height: 48,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    fontSize: 14,
    color: colors.black,
  },
  searchList: {
    marginTop: 6,
    maxHeight: 240,
    backgroundColor: colors.white,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  searchRow: {
    paddingVertical: 12,
    paddingHorizontal: 12,
  },
  searchDescription: {
    color: '#1E293B',
    fontSize: 13,
  },
  map: {
    flex: 1,
  },
  centerPinWrapper: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    transform: [{ translateX: -16 }, { translateY: -40 }],
    alignItems: 'center',
    justifyContent: 'center',
  },
  pinShadow: {
    width: 20,
    height: 8,
    borderRadius: 10,
    backgroundColor: 'rgba(15,23,42,0.25)',
    marginTop: 42,
  },
  pinBody: {
    position: 'absolute',
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 8,
  },
  pinBodyLifted: {
    transform: [{ translateY: -10 }],
  },
  pinShadowLifted: {
    opacity: 0.35,
    transform: [{ scaleX: 1.2 }],
  },
  shopNumberInput: {
    marginTop: 12,
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 12,
    fontSize: 14,
    color: '#0F172A',
    backgroundColor: '#F8FAFC',
  },
  confirmBtnDisabled: { opacity: 0.6 },
  nextHint: {
    marginTop: 8,
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
    fontWeight: '600',
  },
  mapHintBubble: {
    position: 'absolute',
    alignSelf: 'center',
    top: 145,
    backgroundColor: 'rgba(15,23,42,0.85)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
  },
  mapHintText: {
    color: colors.white,
    fontSize: 12,
    fontWeight: '600',
  },
  currentLocationBtn: {
    position: 'absolute',
    right: 14,
    top: 190,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.primary,
    borderRadius: 24,
    paddingHorizontal: 14,
    paddingVertical: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 6,
  },
  currentLocationText: {
    color: colors.white,
    fontSize: 12,
    fontWeight: '700',
  },
  bottomCard: {
    backgroundColor: colors.white,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    padding: 16,
    borderTopWidth: 1,
    borderColor: '#E2E8F0',
  },
  addressRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  addressTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.darkGray,
    marginBottom: 4,
  },
  addressText: {
    fontSize: 13,
    color: '#334155',
    lineHeight: 18,
  },
  cityText: {
    fontSize: 12,
    color: colors.lightGray,
    marginTop: 4,
  },
  confirmBtn: {
    marginTop: 14,
    backgroundColor: colors.primary,
    borderRadius: 12,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmText: {
    color: colors.white,
    fontSize: 15,
    fontWeight: '700',
  },
});
