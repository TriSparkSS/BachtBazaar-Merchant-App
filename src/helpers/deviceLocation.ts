import { NativeModules, PermissionsAndroid, Platform } from 'react-native';

export type Coordinates = {
  latitude: number;
  longitude: number;
};

type DeviceLocationNativeModule = {
  getCurrentPosition: () => Promise<Coordinates>;
};

const BachatDeviceLocation = NativeModules.BachatDeviceLocation as DeviceLocationNativeModule | undefined;

export const parseCoordinate = (value: unknown): number | null => {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === 'string') {
    const parsed = Number(value.trim());
    return Number.isFinite(parsed) ? parsed : null;
  }

  return null;
};

export const resolveStoreCoordinates = (
  store?: Partial<Coordinates>,
): Coordinates | null => {
  const latitude = parseCoordinate(store?.latitude);
  const longitude = parseCoordinate(store?.longitude);

  if (latitude === null || longitude === null) {
    return null;
  }

  return { latitude, longitude };
};

export const requestLocationPermission = async (): Promise<boolean> => {
  if (Platform.OS !== 'android') {
    return true;
  }

  const granted = await PermissionsAndroid.request(
    PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
    {
      title: 'Location access needed',
      message: 'We use your location to check offer slot availability in your area.',
      buttonPositive: 'Allow',
      buttonNegative: 'Deny',
    },
  );

  return granted === PermissionsAndroid.RESULTS.GRANTED;
};

const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

export const distanceMetersBetween = (
  from: Coordinates,
  to: Coordinates,
): number => {
  const earthRadiusMeters = 6371000;
  const dLat = toRadians(to.latitude - from.latitude);
  const dLon = toRadians(to.longitude - from.longitude);
  const lat1 = toRadians(from.latitude);
  const lat2 = toRadians(to.latitude);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return earthRadiusMeters * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

export const getCurrentPosition = async (): Promise<Coordinates> => {
  if (!BachatDeviceLocation?.getCurrentPosition) {
    throw new Error('Device location is not available on this platform.');
  }

  return BachatDeviceLocation.getCurrentPosition();
};

export const resolveOfferSlotCoordinates = async (
  fallback?: Partial<Coordinates>,
): Promise<Coordinates | null> => {
  const storeCoords = resolveStoreCoordinates(fallback);
  if (storeCoords) {
    return storeCoords;
  }

  const hasFallback =
    typeof fallback?.latitude === 'number' &&
    typeof fallback?.longitude === 'number' &&
    Number.isFinite(fallback.latitude) &&
    Number.isFinite(fallback.longitude);

  const hasPermission = await requestLocationPermission();
  if (hasPermission) {
    try {
      return await getCurrentPosition();
    } catch {
      // Fall back to saved shop coordinates when GPS is unavailable.
    }
  }

  if (hasFallback) {
    return {
      latitude: fallback.latitude as number,
      longitude: fallback.longitude as number,
    };
  }

  return null;
};
