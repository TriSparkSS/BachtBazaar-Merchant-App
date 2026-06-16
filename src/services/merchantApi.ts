import { apiRequest, createFilePart } from './apiClient';
import { Merchant } from './authApi';
import { validateImageUnderOneMb } from '../helpers/fileValidation';
import ImageResizer from 'react-native-image-resizer';
import { Platform } from 'react-native';
import RNFetchBlob from 'react-native-blob-util';
import Config from 'react-native-config';

const API_ROOT = 'https://bachatbazaar.tech/api';
const MERCHANT_API_BASE = 'https://bachatbazaar.tech/api/merchant';
const CATEGORY_API_URL = 'https://bachatbazaar.tech/api/categories';
const normalizePhoneForApi = (phone: string) => phone.replace(/\D/g, '').slice(-10);

const compressImageIfNeeded = async (file: any, fallbackName: string) => {
  if (!file?.uri) {
    return file;
  }

  const imageValidation = validateImageUnderOneMb(file);
  if (!imageValidation.valid) {
    throw new Error(imageValidation.message || 'Please select an image smaller than 1 MB.');
  }

  const fileType = (file?.type || '').toLowerCase();
  const isImage = fileType.startsWith('image/') || /\.(jpe?g|png|webp)$/i.test(file.uri);
  const isRemoteFile = /^https?:\/\//i.test(file.uri);

  if (!isImage || isRemoteFile) {
    return file;
  }

  try {
    // Compress before upload to reduce payload and improve API reliability.
    const resized = await ImageResizer.createResizedImage(
      file.uri,
      1280,
      1280,
      'JPEG',
      75,
      0,
    );

    return {
      ...file,
      uri: resized.uri,
      path: resized.path,
      size: resized.size,
      fileSize: resized.size,
      name: resized.name || file?.name || fallbackName,
      type: 'image/jpeg',
    };
  } catch (error) {
    // Fallback to original file if compression fails for any edge case.
    return {
      ...file,
      name: file?.name || fallbackName,
      type: file?.type || 'image/jpeg',
    };
  }
};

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

  if (profileImage?.uri) {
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
    formData.append('panNumber', documentNumber);
    formData.append('name', panName || '');
    formData.append('dob', dob || '');
    formData.append('panImage', createFilePart(compressedDocumentFile, 'pan-image.jpg') as any);
  }

  return apiRequest<{
    success: boolean;
    message: string;
    personalDocs: Record<string, unknown>;
    kycStatus: string;
  }>(`${MERCHANT_API_BASE}/personal-docs`, {
    method: 'POST',
    body: formData,
    token,
    isFormData: true,
  });
};

export const uploadBusinessDocumentsRequest = async ({
  token,
  documentType,
  documentNumber,
  documentFile,
}: {
  token: string;
  documentType: 'GST' | 'PAN' | 'Aadhaar';
  documentNumber: string;
  documentFile: any;
}) => {
  const formData = new FormData();
  const fallbackName =
    documentType === 'PAN' ? 'pan-image.jpg' : documentType === 'Aadhaar' ? 'aadhar-image.jpg' : 'gst-image.jpg';
  const compressedBusinessDoc = await compressImageIfNeeded(documentFile, fallbackName);

  if (documentType === 'PAN') {
    formData.append('panNumber', documentNumber);
    formData.append('panImage', createFilePart(compressedBusinessDoc, 'pan-image.jpg') as any);
  } else if (documentType === 'Aadhaar') {
    formData.append('aadharNumber', documentNumber);
    formData.append('aadhaarNumber', documentNumber);
    formData.append('aadharImage', createFilePart(compressedBusinessDoc, 'aadhar-image.jpg') as any);
    formData.append('aadhaarImage', createFilePart(compressedBusinessDoc, 'aadhar-image.jpg') as any);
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
  notes?: string;
  is_locked?: boolean;
};

export const fetchCalendarAvailableDatesRequest = (
  token: string,
  start: string,
  end: string,
) =>
  apiRequest<{ success: boolean; data: CalendarAvailableDate[] }>(
    `${API_ROOT}/calendar-config/available-dates?start=${start}&end=${end}`,
    {
      method: 'GET',
      token,
      extraHeaders: {
        'x-client-id': PRODUCT_CLIENT_ID,
        'x-client-secret': PRODUCT_CLIENT_SECRET,
      },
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

  if (logoImage?.uri) {
    const compressedLogo = await compressImageIfNeeded(logoImage, 'shop-logo.jpg');
    formData.append('logoImage', createFilePart(compressedLogo, 'shop-logo.jpg') as any);
  }

  if (shopBannerImage?.uri) {
    const compressedBanner = await compressImageIfNeeded(shopBannerImage, 'shop-banner.jpg');
    formData.append('shopBannerImage', createFilePart(compressedBanner, 'shop-banner.jpg') as any);
  }

  return apiRequest<{ success: boolean; message: string; merchant?: Merchant }>(`${MERCHANT_API_BASE}/shop`, {
    method: 'PUT',
    body: formData,
    token,
    isFormData: true,
  });
};

type CreateProductPayload = {
  name: string;
  description: string;
  category_id: string;
  subcategory_id: string;
  price: number;
  discounted_price: number;
  stock: number;
  sku: string;
  thumbnail: string;
  images: string[];
  tags: string[];
  is_active: boolean;
  is_featured: boolean;
};

type CreateServicePayload = {
  merchant_id?: string;
  name: string;
  description: string;
  category_id: string[];
  subcategory_id: string[];
  service_id?: string;
  price: number;
  discounted_price: number;
  pricing_type?: 'fixed' | 'hourly' | 'variable';
  thumbnail: string;
  images: string[];
  tags: string[];
  is_active: boolean;
  is_featured: boolean;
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
  is_active?: boolean;
  is_featured?: boolean;
  createdAt?: string;
  updatedAt?: string;
};

export type MerchantService = {
  _id: string;
  merchant_id?: string;
  name?: string;
  description?: string;
  category_id?: string[] | string;
  subcategory_id?: string[] | string;
  service_id?: string;
  price?: number;
  discounted_price?: number;
  pricing_type?: 'fixed' | 'hourly' | 'variable';
  thumbnail?: string;
  images?: string[];
  tags?: string[];
  is_featured?: boolean;
  is_active?: boolean;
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
  sku: string;
  thumbnail: string;
  images: string[];
  tags: string[];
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
  return {
    ...service,
    thumbnail: toAbsoluteMediaUrl(service.thumbnail),
    images: (service.images || []).map((img) => toAbsoluteMediaUrl(img) || ''),
  };
};

const appendImageField = (formData: FormData, key: string, uri: string, fallbackName: string) => {
  if (!uri) return;
  if (/^https?:\/\//i.test(uri)) {
    formData.append(key, uri);
    return;
  }
  formData.append(
    key,
    createFilePart(
      {
        uri,
        type: 'image/jpeg',
        name: fallbackName,
      },
      fallbackName,
    ) as any,
  );
};

const appendImageArrayField = (formData: FormData, key: string, images: string[]) => {
  images.forEach((uri, index) => {
    if (!uri) return;
    appendImageField(formData, key, uri, `${key}-${Date.now()}-${index}.jpg`);
  });
};

export const createMerchantProductRequest = (token: string, payload: CreateProductPayload) =>
  (() => {
    const formData = new FormData();
    formData.append('name', payload.name);
    formData.append('description', payload.description);
    formData.append('category_id', payload.category_id);
    formData.append('subcategory_id', payload.subcategory_id);
    formData.append('price', String(payload.price));
    formData.append('discounted_price', String(payload.discounted_price));
    formData.append('stock', String(payload.stock));
    formData.append('sku', payload.sku);
    formData.append('is_active', String(payload.is_active));
    formData.append('is_featured', String(payload.is_featured));
    (payload.tags || []).forEach((tag) => formData.append('tags', tag));
    appendImageField(formData, 'thumbnail', payload.thumbnail, `thumbnail-${Date.now()}.jpg`);
    appendImageArrayField(formData, 'images', payload.images || []);

    return apiRequest<{ success: boolean; message: string; product: MerchantProduct }>(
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
    ).then((response) => ({
      ...response,
      product: normalizeProductMedia(
        ensureRecordId(extractApiRecord(response, 'product') || {}) as MerchantProduct,
      ) as MerchantProduct,
    }));
  })();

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

export const createMerchantServiceRequest = (token: string, payload: CreateServicePayload) =>
  (() => {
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
    (payload.tags || []).forEach((tag) => formData.append('tags', tag));
    appendImageField(formData, 'thumbnail', payload.thumbnail, `thumbnail-${Date.now()}.jpg`);
    appendImageArrayField(formData, 'images', payload.images || []);

    return apiRequest<{ success: boolean; message: string; service?: MerchantService }>(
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
    ).then((response) => ({
      ...response,
      service: normalizeServiceMedia(
        ensureRecordId(extractApiRecord(response, 'service') || {}) as MerchantService,
      ),
    }));
  })();

type UpdateServicePayload = {
  merchant_id?: string;
  name: string;
  description: string;
  category_id: string[];
  subcategory_id: string[];
  service_id?: string;
  price: number;
  discounted_price: number;
  pricing_type?: 'fixed' | 'hourly' | 'variable';
  thumbnail: string;
  images: string[];
  tags: string[];
  is_active: boolean;
  is_featured: boolean;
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

export const updateMerchantServiceRequest = (token: string, serviceId: string, payload: UpdateServicePayload) =>
  apiRequest<{ success: boolean; message?: string; service?: MerchantService }>(
    `https://bachatbazaar.tech/api/merchant/services/${serviceId}`,
    {
      method: 'PUT',
      body: {
        ...payload,
        // Some backend validators use base_price style keys in update flow.
        base_price: payload.price,
        discountedPrice: payload.discounted_price,
        discount_price: payload.discounted_price,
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
  numberOfWinners,
  onlyForWalkInCustomers,
  qrRedemptionRequired,
  showToUsersNearbyOnly,
}: {
  token: string;
  thumbnail: any;
  displayType: 'all' | 'calendar' | 'carousel' | 'banner';
  offerTypeId: string;
  subOfferTypeId?: string;
  title: string;
  description: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  minimumPurchaseAmount: number;
  discountPercentage: number;
  numberOfWinners: number;
  onlyForWalkInCustomers?: boolean;
  qrRedemptionRequired?: boolean;
  showToUsersNearbyOnly?: boolean;
}) => {
  const appendOfferThumbnail = async (formData: FormData, input: any) => {
    if (!input?.uri || typeof input.uri !== 'string') {
      formData.append('thumbnail', createFilePart(input, 'offer-thumbnail.jpg') as any);
      return;
    }

    // Always send thumbnail as file-part object { uri, type, name }.
    // For remote template URLs, first convert into local cached file.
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
          name: input?.name || `offer-thumbnail.${ext}`,
          type: input?.type || mimeType,
        };
        formData.append('thumbnail', createFilePart(localThumb, `offer-thumbnail.${ext}`) as any);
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
    formData.append('thumbnail', createFilePart(preparedThumbnail, 'offer-thumbnail.jpg') as any);
  };

  const createRequest = async () => {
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
  formData.append('discount_percentage', String(discountPercentage));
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

  return createRequest();
};

export type MerchantOffer = {
  _id: string;
  display_type?: string;
  offer_type_id?: string | { _id?: string; value?: string; label?: string };
  title?: string;
  description?: string;
  thumbnail?: string;
  minimum_purchase_amount?: number;
  discount_percentage?: number;
  discount_value?: number | null;
  start_date?: string;
  end_date?: string;
  number_of_winners?: number;
  is_active?: boolean;
  is_deleted?: boolean;
  createdAt?: string;
  updatedAt?: string;
};

export const fetchMerchantOffersRequest = (token: string) =>
  apiRequest<{ success: boolean; count?: number; data: MerchantOffer[]; message?: string }>(`${API_ROOT}/offers`, {
    method: 'GET',
    token,
    extraHeaders: {
      'x-client-id': PRODUCT_CLIENT_ID,
      'x-client-secret': PRODUCT_CLIENT_SECRET,
    },
  });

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
