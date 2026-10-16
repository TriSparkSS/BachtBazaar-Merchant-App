import { apiRequest, createFilePart, isLocalUploadableFileUri } from './apiClient';
import { Merchant } from './authApi';
import { normalizeMerchantOfferMedia } from '../helpers/offerMediaUtils';
import { findActiveOffersUsingProduct } from '../helpers/productOfferUtils';
import {
  appendCompressedImageArrayField,
  appendCompressedImageField,
  compressImageIfNeeded,
} from '../helpers/imageCompression';
import { Platform } from 'react-native';
import RNFetchBlob from 'react-native-blob-util';
import Config from 'react-native-config';

const API_ROOT = 'https://bachatbazaar.tech/api';
const MERCHANT_API_BASE = 'https://bachatbazaar.tech/api/merchant';
const CATEGORY_API_URL = 'https://bachatbazaar.tech/api/categories';
const normalizePhoneForApi = (phone: string) => phone.replace(/\D/g, '').slice(-10);

export const updateMerchantProfileRequest = async ({
  token,
  name,
  gender,
  city,
  phone,
  email,
  profileImage,
}: {
  token: string;
  name: string;
  gender: string;
  city: string;
  phone: string;
  email?: string;
  profileImage?: any;
}) => {
  const formData = new FormData();
  formData.append('name', name);
  formData.append('gender', gender);
  formData.append('city', city);
  formData.append('phone', normalizePhoneForApi(phone));

  if (email) {
    formData.append('email', email);
  }

  if (profileImage?.uri && isLocalUploadableFileUri(profileImage.uri)) {
    const compressedProfileImage = await compressImageIfNeeded(profileImage, 'profile-image.jpg');
    formData.append('profileImage', createFilePart(compressedProfileImage, 'profile-image.jpg') as any);
  }

  return apiRequest<{ success: boolean; merchant: Merchant }>(`${MERCHANT_API_BASE}/profile`, {
    method: 'PUT',
    body: formData,
    token,
    isFormData: true,
  });
};

const getPersonalDocsExtraHeaders = (): Record<string, string> => {
  const headers: Record<string, string> = {};
  const accountId = Config.OTP_ACCOUNT_ID || Config.MSG91_ACCOUNT_ID;
  if (accountId) {
    headers['account-id'] = accountId;
  }
  return headers;
};

export const uploadMerchantDocumentsRequest = async ({
  token,
  documentType,
  documentNumber,
  documentFile,
  panName,
  dob,
}: {
  token: string;
  documentType: 'Aadhaar' | 'PAN';
  documentNumber: string;
  documentFile: any;
  panName?: string;
  dob?: string;
}) => {
  const formData = new FormData();
  const compressedDocumentFile = await compressImageIfNeeded(
    documentFile,
    documentType === 'Aadhaar' ? 'aadhar-image.jpg' : 'pan-image.jpg',
  );

  if (documentType === 'Aadhaar') {
    formData.append('aadharNumber', documentNumber);
    formData.append('aadharImage', createFilePart(compressedDocumentFile, 'aadhar-image.jpg') as any);
  } else {
    formData.append('panNumber', documentNumber.trim().toUpperCase());
    formData.append('name', (panName || '').trim());
    formData.append('dob', (dob || '').trim());
    formData.append('panImage', createFilePart(compressedDocumentFile, 'pan-image.jpg') as any);
  }

  return apiRequest<{
    success: boolean;
    message: string;
    personalDocsId?: string;
    personalDocs?: Record<string, unknown>;
    kycStatus?: string;
  }>(`${MERCHANT_API_BASE}/personal-docs`, {
    method: 'POST',
    body: formData,
    token,
    isFormData: true,
    extraHeaders: getPersonalDocsExtraHeaders(),
  });
};

export type BusinessDocumentUploadType = 'GST' | 'PAN' | 'Aadhaar' | 'FSSAI' | 'TRADE' | 'SHOP';

export const uploadBusinessDocumentsRequest = async ({
  token,
  documentType,
  documentNumber,
  documentFile,
}: {
  token: string;
  documentType: BusinessDocumentUploadType;
  documentNumber: string;
  documentFile: any;
}) => {
  const formData = new FormData();
  const fallbackName =
    documentType === 'PAN'
      ? 'pan-image.jpg'
      : documentType === 'Aadhaar'
        ? 'aadhar-image.jpg'
        : documentType === 'FSSAI'
          ? 'fssai-image.jpg'
          : documentType === 'TRADE'
            ? 'trade-license.jpg'
            : documentType === 'SHOP'
              ? 'shop-registration.jpg'
              : 'gst-image.jpg';
  const compressedBusinessDoc = await compressImageIfNeeded(documentFile, fallbackName);

  if (documentType === 'PAN') {
    formData.append('panNumber', documentNumber);
    formData.append('panImage', createFilePart(compressedBusinessDoc, 'pan-image.jpg') as any);
  } else if (documentType === 'Aadhaar') {
    formData.append('aadharNumber', documentNumber);
    formData.append('aadhaarNumber', documentNumber);
    formData.append('aadharImage', createFilePart(compressedBusinessDoc, 'aadhar-image.jpg') as any);
    formData.append('aadhaarImage', createFilePart(compressedBusinessDoc, 'aadhar-image.jpg') as any);
  } else if (documentType === 'FSSAI') {
    formData.append('fssaiNumber', documentNumber);
    formData.append('fssaiImage', createFilePart(compressedBusinessDoc, 'fssai-image.jpg') as any);
  } else if (documentType === 'TRADE') {
    formData.append('tradeLicenseNumber', documentNumber);
    formData.append('tradeLicenseImage', createFilePart(compressedBusinessDoc, 'trade-license.jpg') as any);
  } else if (documentType === 'SHOP') {
    formData.append('shopRegistrationNumber', documentNumber);
    formData.append('shopRegistrationImage', createFilePart(compressedBusinessDoc, 'shop-registration.jpg') as any);
  } else {
    formData.append('gstNumber', documentNumber);
    formData.append('gstImage', createFilePart(compressedBusinessDoc, 'gst-image.jpg') as any);
  }

  return apiRequest<{
    success: boolean;
    message: string;
    businessDocs?: Record<string, unknown>;
    kycStatus?: string;
  }>(`${MERCHANT_API_BASE}/business-docs`, {
    method: 'POST',
    body: formData,
    token,
    isFormData: true,
  });
};

export type Category = {
  _id: string;
  value: string;
  label: string;
  description?: string;
  isActive?: boolean;
  image?: string;
  type?: string;
};

export type Subcategory = {
  _id: string;
  name: string;
  slug?: string;
  label?: string;
  value?: string;
  isActive?: boolean;
  type?: string;
};

export type ShopHourDayValue = {
  open?: string;
  close?: string;
  isClosed: boolean;
};

export type ShopOpeningHours = {
  monday: ShopHourDayValue;
  tuesday: ShopHourDayValue;
  wednesday: ShopHourDayValue;
  thursday: ShopHourDayValue;
  friday: ShopHourDayValue;
  saturday: ShopHourDayValue;
  sunday: ShopHourDayValue;
};

export const fetchCategoriesRequest = (token: string) =>
  apiRequest<{ success: boolean; count: number; categories: Category[] }>(CATEGORY_API_URL, {
    method: 'GET',
    token,
  });

export const fetchSubcategoriesRequest = (token: string, categoryId: string) =>
  apiRequest<{ success: boolean; subcategories: Subcategory[]; count?: number }>(
    `${CATEGORY_API_URL}/${categoryId}/subcategories`,
    {
      method: 'GET',
      token,
    },
  );

export type CalendarAvailableDate = {
  date: string;
  max_allowed_offers: number | string;
  current_booked_count: number | string;
  slots_remaining?: number | string;
  notes?: string;
  is_locked?: boolean;
};

type CalendarAvailableDatesApiResponse = {
  success: boolean;
  resolved_area?: { _id?: string; name?: string; radius_km?: number };
  totalDaysTracked?: number;
  schedule?: Array<{
    date: string;
    dateString?: string;
    is_locked?: boolean;
    max_slots?: number | string;
    booked_slots?: number | string;
    slots_remaining?: number | string;
  }>;
  data?: CalendarAvailableDate[];
};

export const normalizeCalendarAvailableDates = (
  response: CalendarAvailableDatesApiResponse,
): CalendarAvailableDate[] => {
  if (Array.isArray(response.schedule) && response.schedule.length > 0) {
    return response.schedule.map((item) => ({
      date: item.dateString || item.date,
      is_locked: item.is_locked,
      max_allowed_offers: item.max_slots ?? 0,
      current_booked_count: item.booked_slots ?? 0,
      slots_remaining: item.slots_remaining,
    }));
  }

  return response.data || [];
};

export const fetchCalendarAvailableDatesRequest = async (
  token: string,
  start: string,
  end: string,
  latitude: number,
  longitude: number,
) => {
  const response = await apiRequest<CalendarAvailableDatesApiResponse>(
    `${API_ROOT}/calendar-config/available-dates?start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}&lat=${latitude}&lng=${longitude}`,
    {
      method: 'GET',
      token,
      extraHeaders: {
        'x-client-id': PRODUCT_CLIENT_ID,
        'x-client-secret': PRODUCT_CLIENT_SECRET,
      },
    },
  );

  return {
    ...response,
    data: normalizeCalendarAvailableDates(response),
  };
};

export type MerchantSlotStatusResponse = {
  success: boolean;
  meta?: {
    resolved_area?: { _id?: string; name?: string };
    coordinates_evaluated?: { latitude: number; longitude: number };
    date?: string;
    is_locked?: boolean;
    resolved_via?: string;
  };
  data?: {
    max_slots?: number;
    total_booked?: number;
    slots_remaining?: number;
    merchant_booked_count?: number;
  };
};

export const fetchMerchantSlotStatusRequest = (
  token: string,
  date: string,
  latitude: number,
  longitude: number,
) =>
  apiRequest<MerchantSlotStatusResponse>(
    `${API_ROOT}/offers/merchant/slot-status?date=${encodeURIComponent(date)}&lat=${latitude}&lng=${longitude}`,
    {
      method: 'GET',
      token,
    },
  );

export const fetchUnifiedProfileRequest = (token: string) =>
  apiRequest<{
    success: boolean;
    accountType?: string;
    profile?: Record<string, any>;
    user?: Record<string, any>;
    merchant?: Merchant & Record<string, any>;
    role?: 'user' | 'merchant';
  }>(`${API_ROOT}/profile/merchant`, {
    method: 'GET',
    token,
  });

export const fetchShopHoursRequest = (token: string) =>
  apiRequest<{ success: boolean; openingHours: ShopOpeningHours }>(`${MERCHANT_API_BASE}/shop/hours`, {
    method: 'GET',
    token,
  });

export const updateShopHoursRequest = (token: string, openingHours: Partial<ShopOpeningHours>) =>
  apiRequest<{ success: boolean; openingHours?: ShopOpeningHours; message?: string }>(`${MERCHANT_API_BASE}/shop/hours`, {
    method: 'PUT',
    body: openingHours,
    token,
  });

export const patchSingleShopHourRequest = (
  token: string,
  day: keyof ShopOpeningHours,
  value: ShopHourDayValue,
) =>
  apiRequest<{ success: boolean; openingHours?: ShopOpeningHours; message?: string }>(
    `${MERCHANT_API_BASE}/shop/hours/${day}`,
    {
      method: 'PATCH',
      body: value,
      token,
    },
  );

export const updateMerchantShopRequest = async ({
  token,
  shopName,
  categoryId,
  address,
  address1,
  city,
  phone,
  description,
  latitude,
  longitude,
  logoImage,
  shopBannerImage,
  storeFrontImage,
}: {
  token: string;
  shopName: string;
  categoryId: string;
  address: string;
  address1?: string;
  city: string;
  phone: string;
  description: string;
  latitude?: number;
  longitude?: number;
  logoImage?: any;
  shopBannerImage?: any;
  storeFrontImage?: any;
}) => {
  const formData = new FormData();
  formData.append('shopName', shopName);
  formData.append('categoryId', categoryId);
  formData.append('address', address);
  formData.append('address1', address1 || address);
  formData.append('city', city);
  formData.append('phone', normalizePhoneForApi(phone));
  formData.append('description', description);
  if (typeof latitude === 'number') {
    formData.append('latitude', String(latitude));
  }
  if (typeof longitude === 'number') {
    formData.append('longitude', String(longitude));
  }

  if (logoImage?.uri && isLocalUploadableFileUri(logoImage.uri)) {
    const compressedLogo = await compressImageIfNeeded(logoImage, 'shop-logo.jpg');
    formData.append('logoImage', createFilePart(compressedLogo, 'shop-logo.jpg') as any);
  }

  if (shopBannerImage?.uri && isLocalUploadableFileUri(shopBannerImage.uri)) {
    const compressedBanner = await compressImageIfNeeded(shopBannerImage, 'shop-banner.jpg');
    formData.append('shopBannerImage', createFilePart(compressedBanner, 'shop-banner.jpg') as any);
  }

  if (storeFrontImage?.uri && isLocalUploadableFileUri(storeFrontImage.uri)) {
    const compressedStoreFront = await compressImageIfNeeded(storeFrontImage, 'store-front.jpg');
    formData.append('storeFrontImage', createFilePart(compressedStoreFront, 'store-front.jpg') as any);
  }

  return apiRequest<{ success: boolean; message: string; merchant?: Merchant }>(`${MERCHANT_API_BASE}/shop`, {
    method: 'PUT',
    body: formData,
    token,
    isFormData: true,
  });
};

export type ProductSpecification = {
  key: string;
  value: string;
};

type CreateProductPayload = {
  name: string;
  description: string;
  category_id: string;
  subcategory_id: string;
  price: number;
  discounted_price: number;
  stock: number;
  sku?: string;
  thumbnail: string;
  images: string[];
  tags: string[];
  specifications?: ProductSpecification[];
  is_active: boolean;
  is_featured: boolean;
};

export type ServicePricingType = 'fixed' | 'hourly' | 'variable' | 'per_visit';

type CreateServicePayload = {
  merchant_id?: string;
  name: string;
  description: string;
  category_id: string[];
  subcategory_id: string[];
  service_id?: string;
  price: number;
  discounted_price: number;
  pricing_type?: ServicePricingType;
  thumbnail: string;
  images: string[];
  tags: string[];
  specifications?: ProductSpecification[];
  is_active: boolean;
  is_featured: boolean;
  provider_name?: string;
  provider_designation?: string;
  provider_experience?: string;
  provider_gender?: string;
  provider_specialisation?: string;
  provider_image?: string;
};

export type ServiceCatalogSuggestion = {
  _id: string;
  name: string;
  description?: string;
  image?: string;
  thumbnail?: string;
  category_id?: Array<{ _id?: string; label?: string }> | string;
  subcategory_id?: Array<{ _id?: string; label?: string }> | string;
  suggested_price?: number;
  status?: string;
  is_active?: boolean;
};

export type CreateServiceFromSuggestionPayload = {
  service_id: string;
  price: number;
  discounted_price?: number;
  pricing_type?: ServicePricingType;
  provider_name?: string;
  provider_designation?: string;
  provider_experience?: string;
  provider_gender?: string;
  provider_specialisation?: string;
  provider_image?: string;
  tags?: string[];
  is_active?: boolean;
  is_featured?: boolean;
};

export type MerchantProduct = {
  _id: string;
  merchant_id?: string;
  name: string;
  description?: string;
  category_id?: string[] | string;
  subcategory_id?: string[] | string;
  price?: number;
  discounted_price?: number;
  stock?: number;
  sku?: string;
  thumbnail?: string;
  images?: string[];
  tags?: string[];
  specifications?: ProductSpecification[];
  is_active?: boolean;
  is_featured?: boolean;
  approval_status?: string;
  rejection_reason?: string | null;
  createdAt?: string;
  updatedAt?: string;
};

export type MerchantServiceProvider = {
  name?: string;
  profile_image?: string | null;
  provider_image?: string | null;
  designation?: string;
  experience?: number;
  gender?: string;
  specialisation?: string[];
};

export type MerchantCatalogServiceRef = {
  _id?: string;
  name?: string;
  status?: string;
};

export type MerchantService = {
  _id: string;
  merchant_id?: string;
  name?: string;
  description?: string;
  category_id?: string[] | string | Record<string, unknown>[];
  subcategory_id?: string[] | string | Record<string, unknown>[];
  service_id?: string | MerchantCatalogServiceRef;
  price?: number;
  discounted_price?: number;
  pricing_type?: ServicePricingType;
  thumbnail?: string;
  images?: string[];
  tags?: string[];
  specifications?: ProductSpecification[];
  is_featured?: boolean;
  is_active?: boolean;
  approval_status?: string;
  rejection_reason?: string | null;
  is_deleted?: boolean;
  type?: string;
  ratings?: { average?: number; count?: number };
  service_provider?: MerchantServiceProvider;
  createdAt?: string;
  updatedAt?: string;
};

type UpdateProductPayload = {
  name: string;
  description: string;
  category_id: string;
  subcategory_id: string;
  price: number;
  discounted_price: number;
  stock: number;
  sku?: string;
  thumbnail: string;
  images: string[];
  tags: string[];
  specifications?: ProductSpecification[];
  is_active: boolean;
  is_featured: boolean;
};

const PRODUCT_CLIENT_ID = Config.PRODUCT_CLIENT_ID ?? '';
const PRODUCT_CLIENT_SECRET = Config.PRODUCT_CLIENT_SECRET ?? '';
const UPLOAD_BASE_URL = 'https://bachatbazaar.tech';

const extractApiList = (response: Record<string, any> | undefined, listKey: string): any[] => {
  if (!response) return [];
  const direct = response[listKey];
  if (Array.isArray(direct)) return direct;
  if (Array.isArray(response.data)) return response.data;
  const nested = response.data?.[listKey];
  if (Array.isArray(nested)) return nested;
  const alternateKeys = [listKey, 'items', 'records', 'result', 'docs', 'list'];
  for (const key of alternateKeys) {
    if (Array.isArray(response[key])) return response[key];
    if (Array.isArray(response.data?.[key])) return response.data[key];
  }
  return [];
};

const extractApiRecord = (response: Record<string, any> | undefined, recordKey: string) => {
  if (!response) return undefined;
  if (response[recordKey]) return response[recordKey];
  if (response.data?.[recordKey]) return response.data[recordKey];
  if (response.data && !Array.isArray(response.data) && typeof response.data === 'object') {
    return response.data;
  }
  return undefined;
};

const ensureRecordId = <T extends Record<string, any>>(item: T): T => ({
  ...item,
  _id: String(item?._id || item?.id || ''),
});

const toAbsoluteMediaUrl = (value?: string) => {
  if (!value) return value;
  if (/^(https?:|file:|content:)/i.test(value)) {
    return value;
  }

  if (value.startsWith('/')) {
    return `${UPLOAD_BASE_URL}${value}`;
  }
  return `${UPLOAD_BASE_URL}/${value}`;
};

const normalizeProductMedia = (product?: MerchantProduct): MerchantProduct | undefined => {
  if (!product) return product;
  return {
    ...product,
    thumbnail: toAbsoluteMediaUrl(product.thumbnail),
    images: (product.images || []).map((img) => toAbsoluteMediaUrl(img) || ''),
  };
};

const normalizeServiceMedia = (service?: MerchantService): MerchantService | undefined => {
  if (!service) return service;
  const provider = service.service_provider;
  const rawProviderImage = provider?.profile_image || provider?.provider_image;
  const profileImage = rawProviderImage
    ? toAbsoluteMediaUrl(String(rawProviderImage)) || rawProviderImage
    : rawProviderImage;
  return {
    ...service,
    thumbnail: toAbsoluteMediaUrl(service.thumbnail),
    images: (service.images || []).map((img) => toAbsoluteMediaUrl(img) || ''),
    ...(provider
      ? {
          service_provider: {
            ...provider,
            ...(profileImage ? { profile_image: profileImage, provider_image: profileImage } : {}),
          },
        }
      : {}),
  };
};

const appendServiceTagsFormField = (formData: FormData, tags?: string[]) => {
  const normalized = (tags || []).map((tag) => tag.trim()).filter(Boolean);
  if (normalized.length) {
    formData.append('tags', normalized.join(','));
  }
};

const appendServiceProviderFormFields = async (
  formData: FormData,
  payload: {
    provider_name?: string;
    provider_designation?: string;
    provider_experience?: string;
    provider_gender?: string;
    provider_specialisation?: string;
    provider_image?: string;
  },
) => {
  if (payload.provider_name?.trim()) {
    formData.append('provider_name', payload.provider_name.trim());
  }
  if (payload.provider_designation?.trim()) {
    formData.append('provider_designation', payload.provider_designation.trim());
  }
  if (payload.provider_experience?.trim()) {
    formData.append('provider_experience', payload.provider_experience.trim());
  }
  if (payload.provider_gender?.trim()) {
    formData.append('provider_gender', payload.provider_gender.trim().toLowerCase());
  }
  if (payload.provider_specialisation?.trim()) {
    formData.append('provider_specialisation', payload.provider_specialisation.trim());
  }
  if (payload.provider_image?.trim()) {
    await appendCompressedImageField(
      formData,
      'provider_image',
      payload.provider_image,
      `provider-${Date.now()}.jpg`,
    );
  }
};

export const createMerchantProductRequest = async (token: string, payload: CreateProductPayload) => {
  const formData = new FormData();
  formData.append('name', payload.name);
  formData.append('description', payload.description);
  formData.append('category_id', payload.category_id);
  formData.append('subcategory_id', payload.subcategory_id);
  formData.append('price', String(payload.price));
  formData.append('discounted_price', String(payload.discounted_price));
  formData.append('stock', String(payload.stock));
  if (payload.sku?.trim()) {
    formData.append('sku', payload.sku.trim());
  }
  formData.append('is_active', String(payload.is_active));
  formData.append('is_featured', String(payload.is_featured));
  (payload.tags || []).forEach((tag) => formData.append('tags', tag));
  await appendCompressedImageField(formData, 'thumbnail', payload.thumbnail, `thumbnail-${Date.now()}.jpg`);
  await appendCompressedImageArrayField(formData, 'images', payload.images || []);
  if (payload.specifications?.length) {
    formData.append('specifications', JSON.stringify(payload.specifications));
  }

  const response = await apiRequest<{ success: boolean; message: string; product: MerchantProduct }>(
    'https://bachatbazaar.tech/api/merchant/products',
    {
      method: 'POST',
      body: formData,
      token,
      isFormData: true,
      extraHeaders: {
        'x-client-id': PRODUCT_CLIENT_ID,
        'x-client-secret': PRODUCT_CLIENT_SECRET,
      },
    },
  );

  return {
    ...response,
    product: normalizeProductMedia(
      ensureRecordId(extractApiRecord(response, 'product') || {}) as MerchantProduct,
    ) as MerchantProduct,
  };
};

export const fetchMerchantProductsRequest = (token: string) =>
  apiRequest<{ success: boolean; products?: MerchantProduct[]; data?: MerchantProduct[] | { products?: MerchantProduct[] }; message?: string }>(
    'https://bachatbazaar.tech/api/merchant/products',
    {
      method: 'GET',
      token,
      extraHeaders: {
        'x-client-id': PRODUCT_CLIENT_ID,
        'x-client-secret': PRODUCT_CLIENT_SECRET,
      },
    },
  ).then((response) => ({
    ...response,
    products: extractApiList(response, 'products').map(
      (item) => normalizeProductMedia(ensureRecordId(item) as MerchantProduct) as MerchantProduct,
    ),
  }));

export const fetchMerchantProductByIdRequest = (token: string, productId: string) =>
  apiRequest<{ success: boolean; product?: MerchantProduct; data?: MerchantProduct | { product?: MerchantProduct }; message?: string }>(
    `https://bachatbazaar.tech/api/merchant/products/${productId}`,
    {
      method: 'GET',
      token,
      extraHeaders: {
        'x-client-id': PRODUCT_CLIENT_ID,
        'x-client-secret': PRODUCT_CLIENT_SECRET,
      },
    },
  ).then((response) => ({
    ...response,
    product: normalizeProductMedia(
      ensureRecordId((extractApiRecord(response, 'product') || {}) as MerchantProduct),
    ),
  }));

export const fetchMerchantServicesRequest = (token: string) =>
  apiRequest<{ success: boolean; services: MerchantService[]; message?: string }>(
    'https://bachatbazaar.tech/api/merchant/services',
    {
      method: 'GET',
      token,
      extraHeaders: {
        'x-client-id': PRODUCT_CLIENT_ID,
        'x-client-secret': PRODUCT_CLIENT_SECRET,
      },
    },
  ).then((response) => ({
    ...response,
    services: extractApiList(response, 'services').map(
      (item) => normalizeServiceMedia(ensureRecordId(item) as MerchantService) as MerchantService,
    ),
  }));

export const createMerchantServiceRequest = async (token: string, payload: CreateServicePayload) => {
  const formData = new FormData();
  formData.append('name', payload.name);
  formData.append('description', payload.description);
  (payload.category_id || []).forEach((id) => formData.append('category_id', id));
  (payload.subcategory_id || []).forEach((id) => formData.append('subcategory_id', id));
  formData.append('price', String(payload.price));
  formData.append('discounted_price', String(payload.discounted_price));
  formData.append('pricing_type', payload.pricing_type || 'fixed');
  formData.append('is_active', String(payload.is_active));
  formData.append('is_featured', String(payload.is_featured));
  if (payload.service_id) {
    formData.append('service_id', payload.service_id);
  }
  if (payload.merchant_id) {
    formData.append('merchant_id', payload.merchant_id);
  }
  appendServiceTagsFormField(formData, payload.tags);
  await appendCompressedImageField(formData, 'thumbnail', payload.thumbnail, `thumbnail-${Date.now()}.jpg`);
  await appendCompressedImageArrayField(formData, 'images', payload.images || []);
  if (payload.specifications?.length) {
    formData.append('specifications', JSON.stringify(payload.specifications));
  }
  await appendServiceProviderFormFields(formData, payload);

  const response = await apiRequest<{ success: boolean; message: string; service?: MerchantService }>(
    'https://bachatbazaar.tech/api/merchant/services',
    {
      method: 'POST',
      body: formData,
      token,
      isFormData: true,
      extraHeaders: {
        'x-client-id': PRODUCT_CLIENT_ID,
        'x-client-secret': PRODUCT_CLIENT_SECRET,
      },
    },
  );

  return {
    ...response,
    service: normalizeServiceMedia(
      ensureRecordId(extractApiRecord(response, 'service') || {}) as MerchantService,
    ),
  };
};

type UpdateServicePayload = {
  merchant_id?: string;
  name: string;
  description: string;
  category_id: string[];
  subcategory_id: string[];
  service_id?: string;
  price: number;
  discounted_price: number;
  pricing_type?: ServicePricingType;
  thumbnail: string;
  images: string[];
  tags: string[];
  specifications?: ProductSpecification[];
  is_active: boolean;
  is_featured: boolean;
  provider_name?: string;
  provider_designation?: string;
  provider_experience?: string;
  provider_gender?: string;
  provider_specialisation?: string;
  provider_image?: string;
};

export const fetchMerchantServiceByIdRequest = (token: string, serviceId: string) =>
  apiRequest<{ success: boolean; service?: MerchantService; message?: string }>(
    `https://bachatbazaar.tech/api/merchant/services/${serviceId}`,
    {
      method: 'GET',
      token,
      extraHeaders: {
        'x-client-id': PRODUCT_CLIENT_ID,
        'x-client-secret': PRODUCT_CLIENT_SECRET,
      },
    },
  ).then((response) => ({
    ...response,
    service: normalizeServiceMedia(
      ensureRecordId((extractApiRecord(response, 'service') || {}) as MerchantService),
    ),
  }));

const buildServiceProviderUpdateBody = (payload: UpdateServicePayload) => {
  const name = payload.provider_name?.trim() || '';
  const designation = payload.provider_designation?.trim() || '';
  const experienceRaw = payload.provider_experience?.trim() || '';
  const gender = payload.provider_gender?.trim().toLowerCase() || '';
  const specialisationRaw = payload.provider_specialisation?.trim() || '';
  if (!name && !designation && !experienceRaw && !gender && !specialisationRaw) {
    return {};
  }
  const experience = experienceRaw ? Number(experienceRaw) : undefined;
  const specialisation = specialisationRaw
    ? specialisationRaw.split(',').map((item) => item.trim()).filter(Boolean)
    : [];
  return {
    provider_name: name || undefined,
    provider_designation: designation || undefined,
    provider_experience: experienceRaw || undefined,
    provider_gender: gender || undefined,
    provider_specialisation: specialisationRaw || undefined,
    service_provider: {
      name,
      designation,
      ...(Number.isFinite(experience) ? { experience } : {}),
      gender,
      specialisation,
    },
  };
};

const appendServiceUpdateFormFields = async (formData: FormData, payload: UpdateServicePayload) => {
  formData.append('name', payload.name);
  formData.append('description', payload.description);
  (payload.category_id || []).forEach((id) => formData.append('category_id', id));
  (payload.subcategory_id || []).forEach((id) => formData.append('subcategory_id', id));
  if (payload.service_id) {
    formData.append('service_id', payload.service_id);
  }
  formData.append('price', String(payload.price));
  formData.append('discounted_price', String(payload.discounted_price));
  formData.append('base_price', String(payload.price));
  formData.append('discountedPrice', String(payload.discounted_price));
  formData.append('discount_price', String(payload.discounted_price));
  formData.append('pricing_type', payload.pricing_type || 'fixed');
  formData.append('is_active', String(payload.is_active));
  formData.append('is_featured', String(payload.is_featured));
  appendServiceTagsFormField(formData, payload.tags);
  if (payload.specifications?.length) {
    formData.append('specifications', JSON.stringify(payload.specifications));
  }
  const providerBody = buildServiceProviderUpdateBody(payload);
  Object.entries(providerBody).forEach(([key, value]) => {
    if (value == null) return;
    if (typeof value === 'object') {
      formData.append(key, JSON.stringify(value));
      return;
    }
    formData.append(key, String(value));
  });
  if (payload.thumbnail?.trim()) {
    await appendCompressedImageField(formData, 'thumbnail', payload.thumbnail, `thumbnail-${Date.now()}.jpg`);
  }
  if (payload.images?.length) {
    await appendCompressedImageArrayField(formData, 'images', payload.images);
  }
  if (payload.provider_image?.trim()) {
    await appendCompressedImageField(
      formData,
      'provider_image',
      payload.provider_image,
      `provider-${Date.now()}.jpg`,
    );
  }
};

export const updateMerchantServiceRequest = async (token: string, serviceId: string, payload: UpdateServicePayload) => {
  const needsMultipart =
    isLocalUploadableFileUri(payload.provider_image) ||
    isLocalUploadableFileUri(payload.thumbnail) ||
    (payload.images || []).some((uri) => isLocalUploadableFileUri(uri));

  if (needsMultipart) {
    const formData = new FormData();
    await appendServiceUpdateFormFields(formData, payload);
    const response = await apiRequest<{ success: boolean; message?: string; service?: MerchantService }>(
      `https://bachatbazaar.tech/api/merchant/services/${serviceId}`,
      {
        method: 'PUT',
        body: formData,
        token,
        isFormData: true,
        extraHeaders: {
          'x-client-id': PRODUCT_CLIENT_ID,
          'x-client-secret': PRODUCT_CLIENT_SECRET,
        },
      },
    );
    return {
      ...response,
      service: normalizeServiceMedia(response.service),
    };
  }

  return apiRequest<{ success: boolean; message?: string; service?: MerchantService }>(
    `https://bachatbazaar.tech/api/merchant/services/${serviceId}`,
    {
      method: 'PUT',
      body: {
        ...payload,
        base_price: payload.price,
        discountedPrice: payload.discounted_price,
        discount_price: payload.discounted_price,
        ...buildServiceProviderUpdateBody(payload),
      },
      token,
      extraHeaders: {
        'x-client-id': PRODUCT_CLIENT_ID,
        'x-client-secret': PRODUCT_CLIENT_SECRET,
      },
    },
  ).then((response) => ({
    ...response,
    service: normalizeServiceMedia(response.service),
  }));
};

export const deleteMerchantServiceRequest = (token: string, serviceId: string) =>
  apiRequest<{ success: boolean; message?: string }>(
    `https://bachatbazaar.tech/api/merchant/services/${serviceId}`,
    {
      method: 'DELETE',
      token,
      extraHeaders: {
        'x-client-id': PRODUCT_CLIENT_ID,
        'x-client-secret': PRODUCT_CLIENT_SECRET,
      },
    },
  );

export type MerchantOfferType = {
  _id: string;
  value: string;
  label: string;
  description?: string;
  icon?: string;
  created_by_type?: string;
  owner_id?: string;
  isActive?: boolean;
  createdAt?: string;
  updatedAt?: string;
};

export type MerchantSubOfferType = {
  _id: string;
  offertype_id?: string;
  value: string;
  label: string;
  description?: string;
  icon?: string;
  isActive?: boolean;
  createdAt?: string;
  updatedAt?: string;
};

export const fetchMerchantOfferTypesRequest = (token: string) =>
  apiRequest<{ success: boolean; data: MerchantOfferType[]; message?: string }>(`${API_ROOT}/offer-types/merchant`, {
    method: 'GET',
    token,
    extraHeaders: {
      'x-client-id': PRODUCT_CLIENT_ID,
      'x-client-secret': PRODUCT_CLIENT_SECRET,
    },
  });

export const fetchMerchantSubOfferTypesRequest = (token: string, offerTypeId: string) =>
  apiRequest<{ success: boolean; data: MerchantSubOfferType[]; message?: string }>(
    `${API_ROOT}/subOfferType/${offerTypeId}`,
    {
      method: 'GET',
      token,
      extraHeaders: {
        'x-client-id': PRODUCT_CLIENT_ID,
        'x-client-secret': PRODUCT_CLIENT_SECRET,
      },
    },
  );

export const createMerchantOfferTypeRequest = (
  token: string,
  payload: { value: string; label: string; description: string },
) =>
  apiRequest<{ success: boolean; data?: MerchantOfferType; message?: string }>(`${API_ROOT}/offer-types/merchant`, {
    method: 'POST',
    body: payload,
    token,
    extraHeaders: {
      'x-client-id': PRODUCT_CLIENT_ID,
      'x-client-secret': PRODUCT_CLIENT_SECRET,
    },
  });

export const deleteMerchantOfferTypeRequest = (token: string, offerTypeId: string) =>
  apiRequest<{ success: boolean; message?: string }>(`${API_ROOT}/offer-types/merchant/${offerTypeId}`, {
    method: 'DELETE',
    token,
    extraHeaders: {
      'x-client-id': PRODUCT_CLIENT_ID,
      'x-client-secret': PRODUCT_CLIENT_SECRET,
    },
  });

export type MerchantTemplate = {
  _id: string;
  name?: string;
  url: string;
  category_id?: { _id?: string; value?: string; label?: string } | string;
  subcategory_id?: { _id?: string; value?: string; label?: string } | string;
  offertype_id?: { _id?: string; value?: string; label?: string } | string;
  theme_style?: string;
  aspect_ratio?: string;
  tags?: string[];
  isActive?: boolean;
  isDeleted?: boolean;
};

/** Square templates for standard / calendar / carousel offers. */
export const MERCHANT_TEMPLATE_ASPECT_OFFER = '1:1';
/** Wide templates for shop banner flow. */
export const MERCHANT_TEMPLATE_ASPECT_BANNER = '16:9';

const normalizeAspectRatio = (value?: string) => String(value || '').replace(/\s/g, '');

export const filterDiscoverTemplatesByAspectRatio = (
  templates: MerchantTemplate[],
  aspectRatio: string,
): MerchantTemplate[] => {
  const target = normalizeAspectRatio(aspectRatio);
  return templates.filter((template) => normalizeAspectRatio(template.aspect_ratio) === target);
};

export const fetchDiscoverTemplatesRequest = (
  token: string,
  params?: {
    category_id?: string;
    subcategory_id?: string;
    offertype_id?: string;
    theme?: string;
    ratio?: string;
  },
) => {
  const query = new URLSearchParams();
  if (params?.category_id) query.append('category_id', params.category_id);
  if (params?.subcategory_id) query.append('subcategory_id', params.subcategory_id);
  if (params?.offertype_id) query.append('offertype_id', params.offertype_id);
  if (params?.theme) query.append('theme', params.theme);
  if (params?.ratio) query.append('ratio', params.ratio);
  const suffix = query.toString() ? `?${query.toString()}` : '';

  return apiRequest<{ success: boolean; count?: number; data: MerchantTemplate[]; message?: string }>(
    `${API_ROOT}/templates/discover${suffix}`,
    {
      method: 'GET',
      token,
      extraHeaders: {
        'x-client-id': PRODUCT_CLIENT_ID,
        'x-client-secret': PRODUCT_CLIENT_SECRET,
      },
    },
  );
};

export type MerchantOfferFormInput = {
  token: string;
  thumbnail: any;
  displayType: 'all' | 'calendar' | 'carousel' | 'banner';
  offerTypeId: string;
  subOfferTypeId?: string;
  title: string;
  description: string;
  startDate: string;
  endDate: string;
  minimumPurchaseAmount: number;
  discountPercentage: number;
  discountValue?: number;
  numberOfWinners: number;
  onlyForWalkInCustomers?: boolean;
  qrRedemptionRequired?: boolean;
  showToUsersNearbyOnly?: boolean;
  termsAndConditions?: string;
  latitude: number;
  longitude: number;
  productId?: string;
  categoryId?: string;
  isCustomImage?: boolean;
  redeemTimeHours?: number;
  claimLimit?: number;
  isTextShown?: boolean;
};

const appendOfferThumbnail = async (formData: FormData, input: any) => {
  if (!input?.uri || typeof input.uri !== 'string') {
    if (input) {
      const compressed = await compressImageIfNeeded(input, 'offer-thumbnail.jpg');
      formData.append('thumbnail', createFilePart(compressed, 'offer-thumbnail.jpg') as any);
    }
    return;
  }

  if (/^https?:\/\//i.test(input.uri)) {
    try {
      const extMatch = input.uri.match(/\.([a-zA-Z0-9]+)(?:\?|$)/);
      const ext = (extMatch?.[1] || 'jpg').toLowerCase();
      const mimeType = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';

      const downloaded = await RNFetchBlob.config({
        fileCache: true,
        appendExt: ext,
      }).fetch('GET', input.uri);

      const downloadedPath = downloaded.path();
      const localFileUri = downloadedPath.startsWith('file://') ? downloadedPath : `file://${downloadedPath}`;
      const localThumb = {
        uri: localFileUri,
        name: input?.name || `offer-thumbnail.${ext}`,
        type: input?.type || mimeType,
      };
      const compressed = await compressImageIfNeeded(localThumb, `offer-thumbnail.${ext}`);
      formData.append('thumbnail', createFilePart(compressed, `offer-thumbnail.${ext}`) as any);
      return;
    } catch (error) {
      throw new Error('Could not download template image. Please try another template or retry.');
    }
  }

  const preparedThumbnail = {
    ...input,
    name: input?.name || 'offer-thumbnail.jpg',
    type: input?.type || 'image/jpeg',
  };
  const compressed = await compressImageIfNeeded(preparedThumbnail, 'offer-thumbnail.jpg');
  const part = createFilePart(compressed, 'offer-thumbnail.jpg');
  if (!part.uri) {
    throw new Error('Offer image file is missing. Please pick the image again and retry.');
  }
  formData.append('thumbnail', part as any);
};

const buildMerchantOfferFormData = async ({
  thumbnail,
  displayType,
  offerTypeId,
  subOfferTypeId,
  title,
  description,
  startDate,
  endDate,
  minimumPurchaseAmount,
  discountPercentage,
  discountValue,
  numberOfWinners,
  onlyForWalkInCustomers,
  qrRedemptionRequired,
  showToUsersNearbyOnly,
  termsAndConditions,
  latitude,
  longitude,
  productId,
  categoryId,
  isCustomImage,
  redeemTimeHours,
  claimLimit,
  isTextShown,
}: Omit<MerchantOfferFormInput, 'token'>) => {
  const formData = new FormData();
  await appendOfferThumbnail(formData, thumbnail);
  formData.append('display_type', displayType);
  formData.append('offer_type_id', offerTypeId);
  if (subOfferTypeId) {
    formData.append('sub_offer_type_id', subOfferTypeId);
  }
  formData.append('title', title);
  formData.append('description', description);
  formData.append('start_date', startDate);
  formData.append('end_date', endDate);
  formData.append('minimum_purchase_amount', String(minimumPurchaseAmount));
  if (discountValue != null && Number.isFinite(discountValue)) {
    formData.append('discount_value', String(discountValue));
  } else {
    formData.append('discount_percentage', String(discountPercentage));
  }
  formData.append('number_of_winners', String(numberOfWinners));
  if (typeof onlyForWalkInCustomers === 'boolean') {
    formData.append('only_for_walk_in_customers', String(onlyForWalkInCustomers));
  }
  if (typeof qrRedemptionRequired === 'boolean') {
    formData.append('qr_redemption_required', String(qrRedemptionRequired));
  }
  if (typeof showToUsersNearbyOnly === 'boolean') {
    formData.append('show_to_users_nearby_only', String(showToUsersNearbyOnly));
  }
  if (termsAndConditions?.trim()) {
    formData.append('terms_and_conditions', termsAndConditions.trim());
  }
  formData.append('lat', String(latitude));
  formData.append('lng', String(longitude));
  if (productId?.trim()) {
    formData.append('product_id', productId.trim());
  }
  if (categoryId?.trim()) {
    formData.append('category_id', categoryId.trim());
  }
  if (typeof isCustomImage === 'boolean') {
    formData.append('isCustomImage', String(isCustomImage));
  }
  if (redeemTimeHours != null && Number.isFinite(redeemTimeHours)) {
    formData.append('redeem_time_hours', String(redeemTimeHours));
  }
  if (claimLimit != null && Number.isFinite(claimLimit)) {
    formData.append('claim_limit', String(claimLimit));
  }
  if (typeof isTextShown === 'boolean') {
    formData.append('is_text_shown', String(isTextShown));
  }
  return formData;
};

export const createMerchantOfferRequest = ({
  token,
  thumbnail,
  displayType,
  offerTypeId,
  subOfferTypeId,
  title,
  description,
  startDate,
  endDate,
  minimumPurchaseAmount,
  discountPercentage,
  discountValue,
  numberOfWinners,
  onlyForWalkInCustomers,
  qrRedemptionRequired,
  showToUsersNearbyOnly,
  termsAndConditions,
  latitude,
  longitude,
  productId,
  categoryId,
  isCustomImage,
  redeemTimeHours,
  claimLimit,
  isTextShown,
}: MerchantOfferFormInput) =>
  buildMerchantOfferFormData({
    thumbnail,
    displayType,
    offerTypeId,
    subOfferTypeId,
    title,
    description,
    startDate,
    endDate,
    minimumPurchaseAmount,
    discountPercentage,
    discountValue,
    numberOfWinners,
    onlyForWalkInCustomers,
    qrRedemptionRequired,
    showToUsersNearbyOnly,
    termsAndConditions,
    latitude,
    longitude,
    productId,
    categoryId,
    isCustomImage,
    redeemTimeHours,
    claimLimit,
    isTextShown,
  }).then((formData) =>
    apiRequest<{ success: boolean; message: string; data?: Record<string, any>; approval_status?: string }>(
      displayType === 'all' ? `${API_ROOT}/offers/all` : `${API_ROOT}/offers`,
      {
        method: 'POST',
        body: formData,
        token,
        isFormData: true,
        extraHeaders: {
          'x-client-id': PRODUCT_CLIENT_ID,
          'x-client-secret': PRODUCT_CLIENT_SECRET,
        },
      },
    ),
  );

export const createCalendarOfferRequest = async ({
  token,
  thumbnail,
  title,
  description,
  startDate,
  endDate,
  redeemTimeHours,
  claimLimit,
  perUserLimit = 1,
  latitude,
  longitude,
  productId,
  categoryId,
}: {
  token: string;
  thumbnail: any;
  title: string;
  description: string;
  startDate: string;
  endDate: string;
  redeemTimeHours: number;
  claimLimit: number;
  perUserLimit?: number;
  latitude: number;
  longitude: number;
  productId?: string;
  categoryId?: string;
}) => {
  const formData = new FormData();
  if (thumbnail?.uri) {
    const compressed = await compressImageIfNeeded(
      {
        ...thumbnail,
        name: thumbnail?.name || 'offer-thumbnail.jpg',
        type: thumbnail?.type || 'image/jpeg',
      },
      'offer-thumbnail.jpg',
    );
    formData.append('thumbnail', createFilePart(compressed, 'offer-thumbnail.jpg') as any);
  }
  formData.append('display_type', 'calendar');
  formData.append('title', title);
  formData.append('description', description);
  formData.append('start_date', startDate);
  formData.append('end_date', endDate);
  formData.append('redeem_time_hours', String(redeemTimeHours));
  formData.append('claim_limit', String(claimLimit));
  formData.append('per_user_limit', String(perUserLimit));
  formData.append('lat', String(latitude));
  formData.append('lng', String(longitude));
  if (productId?.trim()) {
    formData.append('product_id', productId.trim());
  }
  if (categoryId?.trim()) {
    formData.append('category_id', categoryId.trim());
  }

  return apiRequest<{ success: boolean; message: string; data?: Record<string, any> }>(`${API_ROOT}/offers`, {
    method: 'POST',
    body: formData,
    token,
    isFormData: true,
    extraHeaders: {
      'x-client-id': PRODUCT_CLIENT_ID,
      'x-client-secret': PRODUCT_CLIENT_SECRET,
    },
  });
};

export type MerchantOffer = {
  _id: string;
  display_type?: string;
  offer_type_id?: string | { _id?: string; value?: string; label?: string };
  product_id?: string | { _id?: string };
  title?: string;
  description?: string;
  thumbnail?: string;
  approval_status?: string;
  isCustomImage?: boolean;
  is_text_shown?: boolean;
  minimum_purchase_amount?: number;
  discount_percentage?: number;
  discount_value?: number | null;
  start_date?: string;
  end_date?: string;
  number_of_winners?: number;
  claim_limit?: number;
  per_user_limit?: number;
  is_active?: boolean;
  is_paused?: boolean;
  paused_at?: string;
  pause_reason?: string;
  is_deleted?: boolean;
  shop_id?: string | { _id?: string };
  shopId?: string | { _id?: string };
  shop?: { _id?: string; id?: string };
  createdAt?: string;
  updatedAt?: string;
};

export type ProductCatalogSuggestion = {
  _id: string;
  name: string;
  description?: string;
  category_id?: Array<{ _id?: string; label?: string }> | string;
  subcategory_id?: Array<{ _id?: string; label?: string }> | string;
  thumbnail?: string;
  images?: string[];
  suggested_price?: number;
  tags?: string[];
  unit_size?: string | null;
};

export type OfferPauseToggleResult = {
  offerId?: string;
  is_paused?: boolean;
  paused_at?: string | null;
  pause_reason?: string;
};

export const toggleOfferPauseRequest = (token: string, offerId: string) =>
  apiRequest<{ success: boolean; message?: string; data?: OfferPauseToggleResult }>(
    `${API_ROOT}/offers/${encodeURIComponent(offerId)}/toggle-pause`,
    {
      method: 'PATCH',
      token,
      extraHeaders: {
        'x-client-id': PRODUCT_CLIENT_ID,
        'x-client-secret': PRODUCT_CLIENT_SECRET,
      },
    },
  );

export const fetchMerchantOffersRequest = (token: string) =>
  apiRequest<{ success: boolean; count?: number; data: MerchantOffer[]; message?: string }>(`${API_ROOT}/offers`, {
    method: 'GET',
    token,
    extraHeaders: {
      'x-client-id': PRODUCT_CLIENT_ID,
      'x-client-secret': PRODUCT_CLIENT_SECRET,
    },
  }).then((response) => ({
    ...response,
    data: Array.isArray(response.data)
      ? response.data.map((entry) => normalizeMerchantOfferMedia(entry))
      : [],
  }));

export type OfferDraft = MerchantOffer & {
  status?: string;
  isDraft?: boolean;
  draftId?: string;
};

export const resolveOfferDraftId = (draft?: OfferDraft | Record<string, any> | null) =>
  String(draft?._id || draft?.id || draft?.draftId || draft?.draft?._id || '');

const normalizeOfferDraft = (entry: Record<string, any>): OfferDraft =>
  normalizeMerchantOfferMedia({
    ...(entry as OfferDraft),
    _id: resolveOfferDraftId(entry),
  });

export const fetchOfferDraftsRequest = (token: string) =>
  apiRequest<{ success: boolean; count?: number; data: OfferDraft[]; message?: string }>(`${API_ROOT}/draft/offers`, {
    method: 'GET',
    token,
    extraHeaders: {
      'x-client-id': PRODUCT_CLIENT_ID,
      'x-client-secret': PRODUCT_CLIENT_SECRET,
    },
  }).then((response) => ({
    ...response,
    data: Array.isArray(response.data) ? response.data.map((entry) => normalizeOfferDraft(entry)) : [],
  }));

export const saveOfferDraftRequest = (input: MerchantOfferFormInput) =>
  buildMerchantOfferFormData({
    thumbnail: input.thumbnail,
    displayType: input.displayType,
    offerTypeId: input.offerTypeId,
    subOfferTypeId: input.subOfferTypeId,
    title: input.title,
    description: input.description,
    startDate: input.startDate,
    endDate: input.endDate,
    minimumPurchaseAmount: input.minimumPurchaseAmount,
    discountPercentage: input.discountPercentage,
    discountValue: input.discountValue,
    numberOfWinners: input.numberOfWinners,
    onlyForWalkInCustomers: input.onlyForWalkInCustomers,
    qrRedemptionRequired: input.qrRedemptionRequired,
    showToUsersNearbyOnly: input.showToUsersNearbyOnly,
    termsAndConditions: input.termsAndConditions,
    latitude: input.latitude,
    longitude: input.longitude,
    productId: input.productId,
    categoryId: input.categoryId,
    isCustomImage: input.isCustomImage,
    redeemTimeHours: input.redeemTimeHours,
    claimLimit: input.claimLimit,
    isTextShown: input.isTextShown,
  }).then((formData) =>
    apiRequest<{ success: boolean; message?: string; data?: OfferDraft }>(`${API_ROOT}/draft/offers`, {
      method: 'POST',
      body: formData,
      token: input.token,
      isFormData: true,
      extraHeaders: {
        'x-client-id': PRODUCT_CLIENT_ID,
        'x-client-secret': PRODUCT_CLIENT_SECRET,
      },
    }),
  ).then((response) => ({
    ...response,
    data: response.data ? normalizeOfferDraft(response.data as Record<string, any>) : undefined,
  }));

export const publishOfferDraftRequest = (token: string, draftId: string) =>
  apiRequest<{ success: boolean; message?: string; data?: MerchantOffer }>(
    `${API_ROOT}/draft/offers/${draftId}/publish`,
    {
      method: 'POST',
      token,
      extraHeaders: {
        'x-client-id': PRODUCT_CLIENT_ID,
        'x-client-secret': PRODUCT_CLIENT_SECRET,
      },
    },
  );

export const deleteOfferDraftRequest = (token: string, draftId: string) =>
  apiRequest<{ success: boolean; message?: string }>(`${API_ROOT}/draft/offers/${encodeURIComponent(draftId)}`, {
    method: 'DELETE',
    token,
  });

export type ExpiredOffer = MerchantOffer & {
  claim_limit?: number;
  status?: string;
};

export const fetchExpiredOffersRequest = (token: string) =>
  apiRequest<{ success: boolean; count?: number; data?: ExpiredOffer[]; message?: string }>(
    `${API_ROOT}/expired/offers`,
    {
      method: 'GET',
      token,
      extraHeaders: {
        'x-client-id': PRODUCT_CLIENT_ID,
        'x-client-secret': PRODUCT_CLIENT_SECRET,
      },
    },
  ).then((response) => ({
    ...response,
    data: Array.isArray(response.data)
      ? response.data.map((entry) => normalizeMerchantOfferMedia(entry))
      : [],
  }));

export const fetchExpiredOfferByIdRequest = (token: string, offerId: string) =>
  apiRequest<{ success: boolean; data?: ExpiredOffer; message?: string }>(
    `${API_ROOT}/expired/offers/${offerId}`,
    {
      method: 'GET',
      token,
      extraHeaders: {
        'x-client-id': PRODUCT_CLIENT_ID,
        'x-client-secret': PRODUCT_CLIENT_SECRET,
      },
    },
  );

export type ReviveBatchOfferInput = {
  id: string;
  start_date: string;
  end_date: string;
};

export const reviveOffersBatchRequest = (
  token: string,
  offers: ReviveBatchOfferInput[],
) =>
  apiRequest<{ success: boolean; message?: string; data?: Record<string, unknown> }>(
    `${API_ROOT}/offers/revive-batch`,
    {
      method: 'POST',
      token,
      body: { offers },
      extraHeaders: {
        'Content-Type': 'application/json',
        'x-client-id': PRODUCT_CLIENT_ID,
        'x-client-secret': PRODUCT_CLIENT_SECRET,
      },
    },
  );

export const republishExpiredOfferRequest = (
  token: string,
  offerId: string,
  params: {
    startDate: string;
    endDate: string;
    title: string;
    description: string;
    discountPercentage: number;
    discountValue?: number;
    claimLimit: number;
  },
) => {
  const body = new URLSearchParams();
  body.append('start_date', params.startDate);
  body.append('end_date', params.endDate);
  body.append('title', params.title);
  body.append('description', params.description);
  body.append('discount_percentage', String(params.discountPercentage));
  body.append('discount_value', String(params.discountValue ?? 0));
  body.append('claim_limit', String(params.claimLimit));

  return apiRequest<{ success: boolean; message?: string; data?: ExpiredOffer }>(
    `${API_ROOT}/expired/offers/${offerId}/republish`,
    {
      method: 'PATCH',
      token,
      isUrlEncoded: true,
      body: body.toString(),
      extraHeaders: {
        'x-client-id': PRODUCT_CLIENT_ID,
        'x-client-secret': PRODUCT_CLIENT_SECRET,
      },
    },
  );
};

export const fetchAiAutofillDescriptionRequest = async ({
  token,
  rawInput,
  type = 'product',
}: {
  token: string;
  rawInput: string;
  type?: 'product' | 'service' | 'offer';
}) => {
  const payload = new URLSearchParams();
  payload.append('rawInput', rawInput);
  payload.append('type', type);

  const localBase = Platform.OS === 'android' ? 'http://10.0.2.2:5001' : 'http://localhost:5001';
  const endpoints = [
    `${localBase}/api/ai/autofill`,
    'https://bachatbazaar.tech/api/ai/autofill',
  ];

  let lastError: Error | null = null;
  let data: any = {};

  for (const endpoint of endpoints) {
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/x-www-form-urlencoded',
          Authorization: `Bearer ${token}`,
          'x-client-id': PRODUCT_CLIENT_ID,
          'x-client-secret': PRODUCT_CLIENT_SECRET,
        },
        body: payload.toString(),
      });

      const rawText = await response.text();
      try {
        data = rawText ? JSON.parse(rawText) : {};
      } catch (_error) {
        data = { rawText };
      }

      if (!response.ok || data?.success === false) {
        throw new Error(data?.message || `Request failed with status ${response.status}`);
      }

      const suggestion =
        data?.data?.description ||
        data?.description ||
        data?.data?.result?.description ||
        data?.data?.autofill?.description ||
        data?.result?.description ||
        data?.suggestion ||
        data?.text ||
        '';

      return {
        ...data,
        suggestion,
      } as { success?: boolean; suggestion: string; [key: string]: any };
    } catch (error: any) {
      lastError = error instanceof Error ? error : new Error(error?.message || 'Request failed');
    }
  }

  throw lastError || new Error('Unable to fetch description suggestion.');
};

export const updateMerchantProductRequest = (token: string, productId: string, payload: UpdateProductPayload) =>
  apiRequest<{ success: boolean; message?: string; product?: MerchantProduct }>(
    `https://bachatbazaar.tech/api/merchant/products/${productId}`,
    {
      method: 'PUT',
      body: payload,
      token,
      extraHeaders: {
        'x-client-id': PRODUCT_CLIENT_ID,
        'x-client-secret': PRODUCT_CLIENT_SECRET,
      },
    },
  ).then((response) => ({
    ...response,
    product: normalizeProductMedia(
      ensureRecordId((extractApiRecord(response, 'product') || {}) as MerchantProduct),
    ),
  }));

export const deleteMerchantProductRequest = (token: string, productId: string) =>
  apiRequest<{ success: boolean; message?: string }>(
    `https://bachatbazaar.tech/api/merchant/products/${productId}`,
    {
      method: 'DELETE',
      token,
      extraHeaders: {
        'x-client-id': PRODUCT_CLIENT_ID,
        'x-client-secret': PRODUCT_CLIENT_SECRET,
      },
    },
  );

export const fetchTagSuggestionsRequest = (token: string, categoryId: string, subcategoryId?: string) => {
  const params = new URLSearchParams({
    category_id: categoryId.trim(),
    subcategory_id: subcategoryId?.trim() ? subcategoryId.trim() : 'null',
  });

  return apiRequest<{ success: boolean; count?: number; data?: string[]; message?: string }>(
    `${API_ROOT}/tag-suggestions?${params.toString()}`,
    { method: 'GET', token },
  ).then((response) => {
    const list = Array.isArray(response.data)
      ? response.data
      : extractApiList(response as Record<string, any>, 'data');
    const suggestions = list
      .map((item) => (typeof item === 'string' ? item.trim() : String(item || '').trim()))
      .filter(Boolean);
    return {
      ...response,
      suggestions,
    };
  });
};

export const fetchProductSuggestionsRequest = (token: string, search: string, page = 1) =>
  apiRequest<{
    success: boolean;
    data?: ProductCatalogSuggestion[];
    pagination?: { total?: number; page?: number; totalPages?: number };
    message?: string;
  }>(
    `https://bachatbazaar.tech/api/merchant/products/suggestions?search=${encodeURIComponent(search.trim())}&page=${page}`,
    {
      method: 'GET',
      token,
      extraHeaders: {
        'x-client-id': PRODUCT_CLIENT_ID,
        'x-client-secret': PRODUCT_CLIENT_SECRET,
      },
    },
  ).then((response) => ({
    ...response,
    data: extractApiList(response as Record<string, unknown>, 'data').map(
      (item) => ensureRecordId(item) as ProductCatalogSuggestion,
    ),
  }));

export const fetchServiceSuggestionsRequest = (token: string, search = '', page = 1) =>
  apiRequest<{
    success: boolean;
    suggestions?: ServiceCatalogSuggestion[];
    data?: ServiceCatalogSuggestion[];
    message?: string;
  }>(
    `https://bachatbazaar.tech/api/merchant/services/suggestions?search=${encodeURIComponent(search.trim())}&page=${page}`,
    {
      method: 'GET',
      token,
      extraHeaders: {
        'x-client-id': PRODUCT_CLIENT_ID,
        'x-client-secret': PRODUCT_CLIENT_SECRET,
      },
    },
  ).then((response) => {
    const list =
      extractApiList(response as Record<string, unknown>, 'suggestions').length > 0
        ? extractApiList(response as Record<string, unknown>, 'suggestions')
        : extractApiList(response as Record<string, unknown>, 'data');
    return {
      ...response,
      suggestions: list.map((item) => ensureRecordId(item) as ServiceCatalogSuggestion),
    };
  });

export const createMerchantServiceFromSuggestionRequest = async (
  token: string,
  payload: CreateServiceFromSuggestionPayload,
) => {
  const formData = new FormData();
  formData.append('service_id', payload.service_id.trim());
  formData.append('price', String(payload.price));
  formData.append('pricing_type', payload.pricing_type || 'fixed');
  if (payload.discounted_price != null && Number.isFinite(payload.discounted_price)) {
    formData.append('discounted_price', String(payload.discounted_price));
  }
  await appendServiceProviderFormFields(formData, payload);
  appendServiceTagsFormField(formData, payload.tags);
  if (payload.is_active != null) {
    formData.append('is_active', String(payload.is_active));
  }
  if (payload.is_featured != null) {
    formData.append('is_featured', String(payload.is_featured));
  }

  const response = await apiRequest<{
    success: boolean;
    message?: string;
    approval_status?: string;
    is_active?: boolean;
    service?: MerchantService;
  }>('https://bachatbazaar.tech/api/merchant/services', {
    method: 'POST',
    body: formData,
    token,
    isFormData: true,
    extraHeaders: {
      'x-client-id': PRODUCT_CLIENT_ID,
      'x-client-secret': PRODUCT_CLIENT_SECRET,
    },
  });

  return {
    ...response,
    service: normalizeServiceMedia(
      ensureRecordId(extractApiRecord(response, 'service') || {}) as MerchantService,
    ),
  };
};

export const createMerchantProductFromSuggestionRequest = (
  token: string,
  payload: { suggestion_id: string; price: number; stock: number; sku?: string },
) => {
  const body = new URLSearchParams();
  body.append('suggestion_id', payload.suggestion_id);
  body.append('price', String(payload.price));
  body.append('stock', String(payload.stock));
  if (payload.sku?.trim()) {
    body.append('sku', payload.sku.trim());
  }

  return apiRequest<{ success: boolean; message?: string; autoApproved?: boolean; product?: MerchantProduct }>(
    'https://bachatbazaar.tech/api/merchant/products',
    {
      method: 'POST',
      token,
      isUrlEncoded: true,
      body: body.toString(),
      extraHeaders: {
        'x-client-id': PRODUCT_CLIENT_ID,
        'x-client-secret': PRODUCT_CLIENT_SECRET,
      },
    },
  ).then((response) => ({
    ...response,
    product: normalizeProductMedia(
      ensureRecordId(extractApiRecord(response, 'product') || {}) as MerchantProduct,
    ),
  }));
};

export const deleteMerchantProductWithOfferCheckRequest = async (token: string, productId: string) => {
  const offersResponse = await fetchMerchantOffersRequest(token);
  const offers = Array.isArray(offersResponse.data) ? offersResponse.data : [];
  const activeOffers = findActiveOffersUsingProduct(offers, productId);
  if (activeOffers.length > 0) {
    throw new Error(
      `Cannot delete this product. It is used in ${activeOffers.length} active offer(s). Pause or end those offers first.`,
    );
  }
  return deleteMerchantProductRequest(token, productId);
};

export type BannerType = {
  _id: string;
  name: string;
  img?: string;
  description?: string;
  isActive?: boolean;
};

export const fetchBannerTypesRequest = (token: string) =>
  apiRequest<{ success: boolean; count?: number; data: BannerType[] }>(`${API_ROOT}/banner-types`, {
    method: 'GET',
    token,
    extraHeaders: {
      'x-client-id': PRODUCT_CLIENT_ID,
      'x-client-secret': PRODUCT_CLIENT_SECRET,
    },
  }).then((response) => ({
    ...response,
    data: extractApiList(response, 'data').map((item) => ensureRecordId(item) as BannerType),
  }));

const appendBannerThumbnail = async (formData: FormData, input: any) => {
  if (!input?.uri || typeof input.uri !== 'string') {
    if (input) {
      const compressed = await compressImageIfNeeded(input, 'banner-thumbnail.jpg');
      formData.append('thumbnail', createFilePart(compressed, 'banner-thumbnail.jpg') as any);
    }
    return;
  }

  if (/^https?:\/\//i.test(input.uri)) {
    try {
      const extMatch = input.uri.match(/\.([a-zA-Z0-9]+)(?:\?|$)/);
      const ext = (extMatch?.[1] || 'jpg').toLowerCase();
      const mimeType =
        ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';

      const downloaded = await RNFetchBlob.config({
        fileCache: true,
        appendExt: ext,
      }).fetch('GET', input.uri);

      const downloadedPath = downloaded.path();
      const localFileUri = downloadedPath.startsWith('file://') ? downloadedPath : `file://${downloadedPath}`;
      const localThumb = {
        uri: localFileUri,
        name: input?.name || `banner-thumbnail.${ext}`,
        type: input?.type || mimeType,
      };
      const compressed = await compressImageIfNeeded(localThumb, `banner-thumbnail.${ext}`);
      formData.append('thumbnail', createFilePart(compressed, `banner-thumbnail.${ext}`) as any);
      return;
    } catch (_error) {
      throw new Error('Could not download template image. Please try another template or retry.');
    }
  }

  const preparedThumbnail = {
    ...input,
    name: input?.name || 'banner-thumbnail.jpg',
    type: input?.type || 'image/jpeg',
  };
  const compressed = await compressImageIfNeeded(preparedThumbnail, 'banner-thumbnail.jpg');
  const part = createFilePart(compressed, 'banner-thumbnail.jpg');
  if (!part.uri) {
    throw new Error('Banner image file is missing. Please pick the image again and retry.');
  }
  formData.append('thumbnail', part as any);
};

export const createBannerRequest = ({
  token,
  title,
  thumbnail,
  description,
  redeemTimeHours,
  claimLimit,
  startDate,
  endDate,
  latitude,
  longitude,
  bannerTypeId,
  termsAndConditions,
  isTextShown,
}: {
  token: string;
  title: string;
  thumbnail: any;
  description: string;
  redeemTimeHours: number;
  claimLimit: number;
  startDate: string;
  endDate: string;
  latitude: number;
  longitude: number;
  bannerTypeId: string;
  termsAndConditions?: string;
  isTextShown?: boolean;
}) => {
  const createRequest = async () => {
    const formData = new FormData();
    await appendBannerThumbnail(formData, thumbnail);
    formData.append('title', title);
    formData.append('description', description);
    formData.append('redeem_time_hours', String(redeemTimeHours));
    formData.append('claim_limit', String(claimLimit));
    formData.append('start_date', startDate);
    formData.append('end_date', endDate);
    formData.append('lat', String(latitude));
    formData.append('lng', String(longitude));
    formData.append('banner_type_id', bannerTypeId);
    if (typeof isTextShown === 'boolean') {
      formData.append('is_text_shown', String(isTextShown));
    }
    if (termsAndConditions?.trim()) {
      formData.append('terms_and_conditions', termsAndConditions.trim());
    }

    return apiRequest<{ success: boolean; message: string; data?: Record<string, any> }>(
      `${API_ROOT}/banner/create-banner`,
      {
        method: 'POST',
        body: formData,
        token,
        isFormData: true,
        extraHeaders: {
          'x-client-id': PRODUCT_CLIENT_ID,
          'x-client-secret': PRODUCT_CLIENT_SECRET,
        },
      },
    );
  };

  return createRequest();
};

export type UserRequestShopDetails = {
  shopName?: string;
  categoryApplied?: string;
  city?: string;
};

export type UserRequestRecord = {
  _id: string;
  productName: string;
  description?: string;
  location?: string;
  formattedAddress?: string;
  city?: string;
  distanceKm?: number | null;
  marketPrice?: number | null;
  customerBudget?: number | null;
  currentBestOffer?: number | null;
  averageMarketPrice?: number | null;
  aiSuggestedPrice?: number | null;
  offerCount?: number;
  beatByAmount?: number | null;
  urgencyLabel?: string;
  timeframe?: string;
  categoryLabel?: string;
  customerName?: string;
  createdAt?: string;
  expiresAt?: string | null;
  status?: string;
  raw?: Record<string, any>;
};

export type QuickOfferTemplate = {
  _id: string;
  title: string;
  messageContent?: string;
  isActive?: boolean;
};

export type MerchantBidRecord = {
  _id: string;
  requestId: string;
  merchantId?: string;
  offerPrice: number;
  additionalOfferNotes?: string;
  quickTemplateIds?: string[];
  status?: string;
};

const pickNumber = (...values: any[]): number | null => {
  for (const value of values) {
    const num = Number(value);
    if (Number.isFinite(num) && num >= 0) {
      return num;
    }
  }
  return null;
};

const pickString = (...values: any[]): string => {
  for (const value of values) {
    if (typeof value === 'string' && value.trim()) {
      return value.trim();
    }
  }
  return '';
};

const resolveNestedLabel = (value: any): string => {
  if (!value) return '';
  if (typeof value === 'string') return value.trim();
  if (typeof value?.label === 'string') return value.label.trim();
  if (typeof value?.name === 'string') return value.name.trim();
  return '';
};

export const normalizeUserRequest = (item: Record<string, any>): UserRequestRecord => {
  const record = ensureRecordId(item);
  const categoryLabel = resolveNestedLabel(record.categoryId ?? record.category_id);
  const customerName = resolveNestedLabel(record.userId ?? record.user_id);
  const formattedAddress = pickString(record.formattedAddress, record.formatted_address);
  const city = pickString(record.city);
  const timeframe = pickString(record.timeframe, record.time_frame, record.timeline);
  const marketPrice = pickNumber(
    record.marketPrice,
    record.market_price,
    record.averageMarketPrice,
    record.average_market_price,
    record.avgMarketPrice,
  );
  const customerBudget = pickNumber(
    record.customerBudget,
    record.customer_budget,
    record.budget,
    record.userBudget,
    record.user_budget,
  );
  const currentBestOffer = pickNumber(
    record.currentBestOffer,
    record.current_best_offer,
    record.bestOffer,
    record.best_offer,
    record.lowestBid,
    record.lowest_bid,
  );
  const beatByAmount =
    pickNumber(record.beatByAmount, record.beat_by_amount, record.amountToBeat, record.amount_to_beat) ??
    (currentBestOffer != null && marketPrice != null && marketPrice > currentBestOffer
      ? marketPrice - currentBestOffer
      : null);

  return {
    _id: record._id,
    productName: pickString(
      record.productName,
      record.product_name,
      record.title,
      record.itemName,
      record.item_name,
      record.name,
      'Product request',
    ),
    description: pickString(record.description, record.notes, record.details),
    location: pickString(formattedAddress, record.location, record.locationName, record.location_name, record.area, city),
    formattedAddress: formattedAddress || undefined,
    city: city || undefined,
    distanceKm: pickNumber(
      record.distanceFromShopKm,
      record.distance_from_shop_km,
      record.distanceKm,
      record.distance_km,
      record.distance,
    ),
    marketPrice,
    customerBudget,
    currentBestOffer,
    averageMarketPrice: pickNumber(record.averageMarketPrice, record.average_market_price, record.avgMarketPrice) ?? marketPrice,
    aiSuggestedPrice: pickNumber(record.aiSuggestedPrice, record.ai_suggested_price, record.suggestedPrice),
    offerCount:
      pickNumber(record.bidCount, record.bid_count, record.offerCount, record.offer_count, record.bidsCount, record.bids_count, record.totalBids) ??
      0,
    beatByAmount,
    urgencyLabel: pickString(timeframe, record.urgencyLabel, record.urgency_label, record.urgency, record.timeline) || 'Flexible',
    timeframe: timeframe || undefined,
    categoryLabel: categoryLabel || undefined,
    customerName: customerName || undefined,
    createdAt: pickString(record.createdAt, record.created_at) || undefined,
    expiresAt: pickString(record.expiresAt, record.expires_at, record.deadline, record.validUntil, record.valid_until) || null,
    status: pickString(record.status, record.requestStatus, record.request_status) || 'active',
    raw: record,
  };
};

export const fetchUserRequestsRequest = (token: string) =>
  apiRequest<{ success: boolean; data?: any; requests?: any[]; total?: number; message?: string }>(
    `${API_ROOT}/merchants/user-requests`,
    { method: 'GET', token },
  ).then((response) => {
    const fromRequests = extractApiList(response, 'requests');
    const fromData = extractApiList(response, 'data');
    const items = fromRequests.length ? fromRequests : fromData;
    const envelope =
      response.data && typeof response.data === 'object' && !Array.isArray(response.data) ? response.data : response;

    return {
      ...response,
      searchRadius: typeof envelope.searchRadius === 'string' ? envelope.searchRadius : undefined,
      shopDetails: (envelope.shopDetails || envelope.shop_details) as UserRequestShopDetails | undefined,
      totalRequests: pickNumber(envelope.totalRequests, envelope.total_requests, envelope.total) ?? items.length,
      requests: items.map((item) => normalizeUserRequest(item)),
    };
  });

export const fetchQuickOfferTemplatesRequest = (token: string) =>
  apiRequest<{ success: boolean; data?: QuickOfferTemplate[]; message?: string }>(
    `${API_ROOT}/quick-offer-routes`,
    { method: 'GET', token },
  ).then((response) => ({
    ...response,
    templates: extractApiList(response, 'data')
      .map((item) => ensureRecordId(item) as QuickOfferTemplate)
      .filter((item) => item.isActive !== false),
  }));

export const submitMerchantBidRequest = ({
  token,
  requestId,
  offerPrice,
  additionalOfferNotes,
  quickTemplateIds = [],
  productId,
  serviceId,
}: {
  token: string;
  requestId: string;
  offerPrice: number;
  additionalOfferNotes?: string;
  quickTemplateIds?: string[];
  productId?: string;
  serviceId?: string;
}) => {
  const params = new URLSearchParams();
  params.append('requestId', requestId);
  params.append('offerPrice', String(offerPrice));
  if (additionalOfferNotes?.trim()) {
    params.append('additionalOfferNotes', additionalOfferNotes.trim());
  }
  if (productId?.trim()) {
    params.append('product_id', productId.trim());
  }
  if (serviceId?.trim()) {
    params.append('service_id', serviceId.trim());
  }
  quickTemplateIds.forEach((templateId) => {
    if (templateId) {
      params.append('quickTemplateIds', templateId);
    }
  });

  return apiRequest<{ success: boolean; message?: string; data?: MerchantBidRecord }>(
    `${API_ROOT}/merchant-bids/merchant/submit`,
    {
      method: 'POST',
      token,
      body: params.toString(),
      isUrlEncoded: true,
    },
  );
};

export type MerchantBidHistoryRecord = {
  _id: string;
  offerPrice: number;
  additionalOfferNotes?: string;
  quickTemplateIds?: string[];
  status: string;
  createdAt?: string;
  updatedAt?: string;
  requestId: string;
  requestTitle: string;
  requestDescription?: string;
  requestBudget?: number | null;
  requestTimeframe?: string;
  requestStatus?: string;
  requestExpiresAt?: string | null;
  categoryLabel?: string;
};

export const normalizeMerchantBidHistory = (item: Record<string, any>): MerchantBidHistoryRecord => {
  const record = ensureRecordId(item);
  const requestRef = record.requestId;
  const requestObject = requestRef && typeof requestRef === 'object' ? requestRef : null;
  const requestId = pickString(
    requestObject?._id,
    requestObject?.id,
    typeof requestRef === 'string' ? requestRef : '',
  );

  return {
    _id: record._id,
    offerPrice: pickNumber(record.offerPrice, record.offer_price) ?? 0,
    additionalOfferNotes: pickString(record.additionalOfferNotes, record.additional_offer_notes),
    quickTemplateIds: Array.isArray(record.quickTemplateIds) ? record.quickTemplateIds : [],
    status: pickString(record.status) || 'submitted',
    createdAt: pickString(record.createdAt, record.created_at) || undefined,
    updatedAt: pickString(record.updatedAt, record.updated_at) || undefined,
    requestId,
    requestTitle: pickString(requestObject?.title, requestObject?.productName, requestObject?.name, 'User request'),
    requestDescription: pickString(requestObject?.description, requestObject?.notes),
    requestBudget: pickNumber(requestObject?.budget, requestObject?.userBudget, requestObject?.customerBudget),
    requestTimeframe: pickString(requestObject?.timeframe, requestObject?.urgency, requestObject?.timeline),
    requestStatus: pickString(requestObject?.status),
    requestExpiresAt: pickString(requestObject?.expiresAt, requestObject?.expires_at) || null,
    categoryLabel: pickString(requestObject?.categoryId?.label, requestObject?.category?.label),
  };
};

export const fetchMerchantBidHistoryRequest = (token: string, page = 1) =>
  apiRequest<{
    success: boolean;
    data?: any[];
    total?: number;
    pages?: number;
    currentPage?: number;
    message?: string;
  }>(`${API_ROOT}/merchant-bids/merchant/history?page=${page}`, { method: 'GET', token }).then((response) => ({
    ...response,
    bids: extractApiList(response, 'data').map((item) => normalizeMerchantBidHistory(item)),
  }));

export const closeMerchantBidRequest = (token: string, bidId: string) =>
  apiRequest<{ success: boolean; message?: string; data?: MerchantBidRecord }>(
    `${API_ROOT}/merchant-bids/merchant/close/${bidId}`,
    { method: 'PATCH', token },
  );

export type OfferRedemptionRecord = {
  offerTitle?: string;
  claimedAt?: string;
  status?: string;
};

export const claimOfferDirectRequest = (token: string, userId: string) =>
  apiRequest<{ success: boolean; message?: string; data?: OfferRedemptionRecord }>(
    `${API_ROOT}/offer-redemption/user/${userId}/claim-direct`,
    { method: 'POST', token },
  );

export const redeemOfferMerchantRequest = (token: string, offerId: string, userId: string) => {
  const params = new URLSearchParams();
  params.append('offerId', offerId);
  params.append('userId', userId);

  return apiRequest<{ success: boolean; message?: string; data?: OfferRedemptionRecord }>(
    `${API_ROOT}/offer-redemption/merchant`,
    {
      method: 'POST',
      token,
      body: params.toString(),
      isUrlEncoded: true,
    },
  );
};

export const trackMerchantRedeemClickRequest = (
  token: string,
  payload: { offerId: string; userId: string; shopId?: string },
) => {
  const params = new URLSearchParams();
  params.append('userId', payload.userId);
  params.append('offerId', payload.offerId);
  if (payload.shopId) {
    params.append('shopId', payload.shopId);
  }

  return apiRequest<{ success: boolean; message?: string }>(`${API_ROOT}/click/merchant/redeem`, {
    method: 'POST',
    token,
    body: params.toString(),
    isUrlEncoded: true,
  });
};

export type MerchantStatsOverview = {
  BANNER_VIEWS?: number;
  CUSTOMER_VISITS?: number;
  NEW_CUSTOMERS?: number;
  REPEAT_CUSTOMERS?: number;
  HIGHEST_REDEMPTION_DAY?: {
    date?: string | null;
    count?: number;
  };
  HIGHEST_CLAIMED_OFFER?: string | { title?: string; name?: string; _id?: string } | null;
};

export type MerchantAnalyticsDailyPoint = {
  date?: string;
  totalViewers?: number;
  offerClicks?: number;
  redeems?: number;
  footfall?: number;
  [key: string]: unknown;
};

export type MerchantAnalyticsSummary = {
  totalViewers: number;
  offerClicks: number;
  redeems: number;
  footfall: number;
  conversionRates?: {
    clickToRedeem?: string;
    redeemToClaimFootfall?: string;
  };
  merchantStatsOverview?: MerchantStatsOverview;
};

export type MerchantAnalyticsResponse = {
  success: boolean;
  timeframeDays?: number;
  summary?: MerchantAnalyticsSummary;
  dailyBreakdown?: MerchantAnalyticsDailyPoint[];
  message?: string;
};

export type OfferAnalyticsMetrics = {
  claimsCount?: number;
  redemptionsCount?: number;
  conversionRate?: string;
};

export type OfferAnalyticsRankItem = {
  _id?: string;
  offerId?: string;
  title?: string;
  name?: string;
  thumbnail?: string;
  claimLimit?: number | string;
  displayType?: string;
  isActive?: boolean;
  metrics?: OfferAnalyticsMetrics;
  totalClicks?: number;
  totalRedeems?: number;
  totalClaims?: number;
  clicks?: number;
  redeems?: number;
  redemptions?: number;
  redemptionCount?: number;
  count?: number;
  conversionRate?: string;
};

export type OfferAnalyticsRankSummary = {
  highestClaimedOffer?: OfferAnalyticsRankItem;
  highestRedemptionOffer?: OfferAnalyticsRankItem;
  totalTopOffersEvaluated?: number;
};

export type OfferAnalyticsTimeframe = {
  startDate?: string;
  endDate?: string;
};

export type OfferAnalyticsRankResponse = {
  success?: boolean;
  data?: OfferAnalyticsRankItem[];
  topOffers?: OfferAnalyticsRankItem[];
  highestRedemptionOffers?: OfferAnalyticsRankItem[];
  offers?: OfferAnalyticsRankItem[];
  summary?: OfferAnalyticsRankSummary;
  timeframe?: OfferAnalyticsTimeframe;
  message?: string;
};

export type OfferAnalyticsSummary = {
  totalClicks: number;
  totalRedeems: number;
  totalClaims: number;
  totalFootfall: number;
  uniqueUsersCount?: number;
  clickToRedeemRate?: string;
  redeemToClaimRate?: string;
};

export type OfferUserProfile = {
  _id?: string;
  name?: string;
  phone?: string;
  profileImage?: Record<string, any> | string;
};

export type OfferUserActivity = {
  user?: OfferUserProfile | string;
  claimedAt?: string | null;
  clickedAt?: string | null;
  redeemedAt?: string | null;
  visitedAt?: string | null;
  hasClaimed?: boolean;
  hasClicked?: boolean;
  hasRedeemed?: boolean;
  hasVisitedFootfall?: boolean;
  redemptionCode?: string;
};

/** @deprecated Use OfferUserActivity */
export type OfferClaimedUser = {
  _id?: string;
  claimedAt?: string;
  redemptionCode?: string;
  userId?: OfferUserProfile | string;
};

export type OfferAnalyticsResponse = {
  success: boolean;
  offerDetails?: {
    _id: string;
    title?: string;
    claimLimit?: number | string;
    isActive?: boolean;
  };
  summary?: OfferAnalyticsSummary;
  userActivity?: OfferUserActivity[];
  /** @deprecated Use userActivity */
  claimedUsers?: OfferClaimedUser[];
  message?: string;
};

const normalizeOfferUserActivity = (entry: Record<string, any>): OfferUserActivity => ({
  user: entry.user || entry.userId,
  claimedAt: entry.claimedAt ?? null,
  clickedAt: entry.clickedAt ?? null,
  redeemedAt: entry.redeemedAt ?? null,
  visitedAt: entry.visitedAt ?? null,
  hasClaimed: Boolean(entry.hasClaimed),
  hasClicked: Boolean(entry.hasClicked),
  hasRedeemed: Boolean(entry.hasRedeemed),
  hasVisitedFootfall: Boolean(entry.hasVisitedFootfall),
  redemptionCode: entry.redemptionCode,
});

const normalizeOfferUserActivityList = (response: OfferAnalyticsResponse): OfferUserActivity[] => {
  if (Array.isArray(response.userActivity) && response.userActivity.length > 0) {
    return response.userActivity.map((entry) => normalizeOfferUserActivity(entry as Record<string, any>));
  }

  if (Array.isArray(response.claimedUsers) && response.claimedUsers.length > 0) {
    return response.claimedUsers.map((entry) =>
      normalizeOfferUserActivity({
        user: entry.userId,
        claimedAt: entry.claimedAt,
        hasClaimed: true,
        redemptionCode: entry.redemptionCode,
      }),
    );
  }

  return [];
};

const normalizeOfferRankItem = (entry: Record<string, unknown>): OfferAnalyticsRankItem => {
  const metrics =
    entry.metrics && typeof entry.metrics === 'object'
      ? (entry.metrics as Record<string, unknown>)
      : {};
  const claimsCount = Number(
    metrics.claimsCount ?? entry.totalClaims ?? entry.claims ?? entry.totalClicks ?? entry.clicks ?? 0,
  );
  const redemptionsCount = Number(
    metrics.redemptionsCount ??
      entry.totalRedeems ??
      entry.redeems ??
      entry.redemptions ??
      entry.redemptionCount ??
      entry.count ??
      0,
  );
  const conversionRate = String(metrics.conversionRate ?? entry.conversionRate ?? '');
  const thumbnail = entry.thumbnail ? toAbsoluteMediaUrl(String(entry.thumbnail)) : undefined;

  return {
    _id: String(entry._id || entry.offerId || ''),
    offerId: String(entry.offerId || entry._id || ''),
    title: String(entry.title || entry.name || entry.offerTitle || 'Offer'),
    name: entry.name ? String(entry.name) : undefined,
    thumbnail,
    claimLimit: entry.claimLimit as number | string | undefined,
    displayType: entry.displayType ? String(entry.displayType) : undefined,
    isActive: entry.isActive != null ? Boolean(entry.isActive) : undefined,
    metrics: {
      claimsCount,
      redemptionsCount,
      conversionRate: conversionRate || undefined,
    },
    totalClicks: Number(entry.totalClicks ?? entry.clicks ?? claimsCount),
    totalRedeems: redemptionsCount,
    totalClaims: claimsCount,
    clicks: Number(entry.clicks ?? entry.totalClicks ?? claimsCount),
    redeems: redemptionsCount,
    redemptions: redemptionsCount,
    redemptionCount: redemptionsCount,
    count: redemptionsCount,
    conversionRate: conversionRate || undefined,
  };
};

const extractOfferRankList = (response: Record<string, unknown>): OfferAnalyticsRankItem[] => {
  const raw =
    response.topOffers ??
    response.highestRedemptionOffers ??
    response.data ??
    response.offers ??
    response.results ??
    [];
  if (!Array.isArray(raw)) return [];
  return raw.map((entry) => normalizeOfferRankItem(entry as Record<string, unknown>));
};

const normalizeOfferRankSummary = (
  summary?: OfferAnalyticsRankSummary,
): OfferAnalyticsRankSummary | undefined => {
  if (!summary) return undefined;
  return {
    totalTopOffersEvaluated: Number(summary.totalTopOffersEvaluated ?? 0) || undefined,
    highestClaimedOffer: summary.highestClaimedOffer
      ? normalizeOfferRankItem(summary.highestClaimedOffer as Record<string, unknown>)
      : undefined,
    highestRedemptionOffer: summary.highestRedemptionOffer
      ? normalizeOfferRankItem(summary.highestRedemptionOffer as Record<string, unknown>)
      : undefined,
  };
};

const normalizeDailyBreakdown = (entries?: MerchantAnalyticsDailyPoint[]) => {
  if (!Array.isArray(entries)) return [];
  return entries.map((entry) => ({
    date: entry.date ? String(entry.date) : undefined,
    totalViewers: Number(entry.totalViewers ?? 0),
    offerClicks: Number(entry.offerClicks ?? 0),
    redeems: Number(entry.redeems ?? 0),
    footfall: Number(entry.footfall ?? 0),
  }));
};

export const fetchMerchantAnalyticsRequest = (token: string, days: number) =>
  apiRequest<MerchantAnalyticsResponse & { summary?: Record<string, any> }>(
    `${API_ROOT}/shop/analytics/overview?days=${days}`,
    {
      method: 'GET',
      token,
    },
  ).then((response) => {
    const raw = (response.summary || {}) as Record<string, any>;
    const shopClicks = Number(raw.totalShopClicks ?? raw.totalViewers ?? 0);
    const offerClicks = Number(raw.totalOfferClicks ?? raw.offerClicks ?? 0);
    const redeems = Number(raw.totalRedeems ?? raw.redeems ?? 0);
    return {
      ...response,
      timeframeDays: Number(response.timeframeDays ?? days),
      summary: {
        totalViewers: shopClicks,
        offerClicks,
        redeems,
        footfall: redeems,
        conversionRates: {
          clickToRedeem: raw.clickToRedeemRate || raw.conversionRates?.clickToRedeem || '0%',
          redeemToClaimFootfall: raw.conversionRates?.redeemToClaimFootfall || '100%',
        },
        merchantStatsOverview: raw.merchantStatsOverview,
      },
      dailyBreakdown: normalizeDailyBreakdown(response.dailyBreakdown),
    };
  });

export const fetchTopPerformingOffersRequest = (token: string, days?: number) => {
  const query = days != null ? `?days=${days}` : '';
  return apiRequest<OfferAnalyticsRankResponse>(
    `${MERCHANT_API_BASE}/analytics/offers/top-performing${query}`,
    { method: 'GET', token },
  ).then((response) => {
    const record = response as Record<string, unknown>;
    return {
      ...response,
      data: extractOfferRankList(record),
      summary: normalizeOfferRankSummary(response.summary),
      timeframe: response.timeframe,
    };
  });
};

export const fetchHighestRedemptionOffersRequest = (token: string, days?: number) => {
  const query = days != null ? `?days=${days}` : '';
  return apiRequest<OfferAnalyticsRankResponse>(
    `${MERCHANT_API_BASE}/analytics/offers/highest-redemption${query}`,
    { method: 'GET', token },
  ).then((response) => {
    const record = response as Record<string, unknown>;
    return {
      ...response,
      data: extractOfferRankList(record),
      summary: normalizeOfferRankSummary(response.summary),
      timeframe: response.timeframe,
    };
  });
};

export const fetchOfferAnalyticsRequest = (token: string, offerId: string) =>
  apiRequest<OfferAnalyticsResponse>(`${MERCHANT_API_BASE}/analytics/offers/${offerId}`, {
    method: 'GET',
    token,
  }).then((response) => ({
    ...response,
    summary: response.summary
      ? {
          totalClicks: Number(response.summary.totalClicks ?? 0),
          totalRedeems: Number(response.summary.totalRedeems ?? 0),
          totalClaims: Number(response.summary.totalClaims ?? 0),
          totalFootfall: Number(response.summary.totalFootfall ?? 0),
          uniqueUsersCount: Number(response.summary.uniqueUsersCount ?? 0),
          clickToRedeemRate: response.summary.clickToRedeemRate,
          redeemToClaimRate: response.summary.redeemToClaimRate,
        }
      : undefined,
    userActivity: normalizeOfferUserActivityList(response),
    claimedUsers: normalizeOfferUserActivityList(response).filter((entry) => entry.hasClaimed),
  }));

const MERCHANTS_API_BASE = `${API_ROOT}/merchants`;

export type ShopOperatingStatus = {
  shopId?: string;
  shopName?: string;
  manualOverride?: {
    status?: 'FORCE_OPEN' | 'FORCE_CLOSED' | string;
    reason?: string;
    closedUntil?: string | null;
    updatedAt?: string;
  };
  liveStatus?: {
    isOpen?: boolean;
    reason?: string;
    isManualOverride?: boolean;
  };
};

export const fetchShopOperatingStatusRequest = (token: string) =>
  apiRequest<{ success: boolean; data?: ShopOperatingStatus; message?: string }>(
    `${MERCHANT_API_BASE}/shop/operating-status`,
    { method: 'GET', token },
  );

export const updateShopOperatingStatusRequest = (
  token: string,
  action: 'FORCE_OPEN' | 'CLOSE_EARLY',
) => {
  const body = new URLSearchParams();
  body.append('action', action);
  return apiRequest<{ success: boolean; message?: string; data?: ShopOperatingStatus }>(
    `${MERCHANT_API_BASE}/shop/operating-status`,
    { method: 'PATCH', token, isUrlEncoded: true, body: body.toString() },
  );
};

export type ShopVisibilityRadius = {
  shopId?: string;
  shopName?: string;
  visibilityRadiusKm?: number;
};

export const fetchShopVisibilityRadiusRequest = (token: string) =>
  apiRequest<{ success: boolean; data?: ShopVisibilityRadius; message?: string }>(
    `${MERCHANT_API_BASE}/shop/visibility-radius`,
    { method: 'GET', token },
  );

export const updateShopVisibilityRadiusRequest = (token: string, radiusKm: number) => {
  const body = new URLSearchParams();
  body.append('radiusKm', String(radiusKm));
  return apiRequest<{ success: boolean; message?: string; data?: ShopVisibilityRadius }>(
    `${MERCHANT_API_BASE}/shop/visibility-radius`,
    { method: 'PATCH', token, isUrlEncoded: true, body: body.toString() },
  );
};

export const deleteMerchantAccountRequest = (token: string) =>
  apiRequest<{
    success: boolean;
    message?: string;
    data?: { merchantId?: string; isDeleted?: boolean; deletedAt?: string };
  }>(`${MERCHANTS_API_BASE}/account`, { method: 'DELETE', token });

export const updateOfferClaimLimitRequest = (token: string, offerId: string, claimLimit: number) => {
  const formData = new FormData();
  formData.append('claim_limit', String(claimLimit));
  return apiRequest<{ success: boolean; message?: string; data?: MerchantOffer & { claim_limit?: number } }>(
    `${API_ROOT}/offers/${offerId}`,
    {
      method: 'PUT',
      token,
      body: formData,
      isFormData: true,
      extraHeaders: {
        'x-client-id': PRODUCT_CLIENT_ID,
        'x-client-secret': PRODUCT_CLIENT_SECRET,
      },
    },
  );
};

export const extractPublishedOfferId = (response?: { data?: Record<string, any> | string | null }) => {
  const data = response?.data;
  if (!data) return '';
  if (typeof data === 'string') return data;
  return String(data._id || data.id || '');
};
