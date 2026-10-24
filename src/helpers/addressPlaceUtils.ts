import { GOOGLE_MAPS_API_KEY } from '../config/maps';

export type ParsedBusinessAddress = {
  area: string;
  address: string;
  address1: string;
  city: string;
  state: string;
  pincode: string;
  landmark: string;
  latitude: number;
  longitude: number;
};

const pickComponent = (components: any[] = [], type: string) =>
  components.find((entry) => Array.isArray(entry.types) && entry.types.includes(type))?.long_name || '';

export const parseGooglePlaceDetails = (details: Record<string, any>): ParsedBusinessAddress => {
  const components = details.address_components || [];
  const area =
    pickComponent(components, 'sublocality_level_1') ||
    pickComponent(components, 'sublocality') ||
    pickComponent(components, 'neighborhood') ||
    pickComponent(components, 'locality') ||
    details.name ||
    '';

  const streetNumber = pickComponent(components, 'street_number');
  const route = pickComponent(components, 'route');
  const premise = pickComponent(components, 'premise');
  const subpremise = pickComponent(components, 'subpremise');

  const addressLine = [streetNumber, route].filter(Boolean).join(' ').trim();
  const buildingLine = [premise, subpremise].filter(Boolean).join(', ').trim();
  const formatted = String(details.formatted_address || '');
  const formattedPrimary = formatted.split(',')[0]?.trim() || '';

  const city =
    pickComponent(components, 'locality') ||
    pickComponent(components, 'administrative_area_level_2') ||
    area;

  const streetOrLandmark =
    route ||
    pickComponent(components, 'point_of_interest') ||
    pickComponent(components, 'establishment') ||
    pickComponent(components, 'administrative_area_level_3') ||
    '';

  return {
    area: area || formattedPrimary,
    address: addressLine || formattedPrimary || formatted,
    address1:
      buildingLine ||
      pickComponent(components, 'sublocality_level_2') ||
      pickComponent(components, 'neighborhood') ||
      pickComponent(components, 'sublocality') ||
      '',
    city,
    state: pickComponent(components, 'administrative_area_level_1'),
    pincode: pickComponent(components, 'postal_code'),
    landmark: streetOrLandmark,
    latitude: Number(details.geometry?.location?.lat ?? 0),
    longitude: Number(details.geometry?.location?.lng ?? 0),
  };
};

export const fetchGooglePlaceDetails = async (placeId: string): Promise<Record<string, any>> => {
  const fields = encodeURIComponent('address_components,formatted_address,geometry,name');
  const url = `https://maps.googleapis.com/maps/api/place/details/json?place_id=${encodeURIComponent(placeId)}&fields=${fields}&key=${GOOGLE_MAPS_API_KEY}`;
  const response = await fetch(url);
  const payload = await response.json();
  if (payload?.status !== 'OK' || !payload?.result) {
    throw new Error(payload?.error_message || 'Unable to load selected address details.');
  }
  return payload.result;
};
