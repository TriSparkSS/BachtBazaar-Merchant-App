import { apiRequest, createFilePart } from './apiClient';
import { MERCHANT_API_BASE } from '../config/env';
import { ensureUploadableImageFile } from '../helpers/imageCompression';
import { withTermBullets } from '../helpers/termsBullets';
import type { MerchantOffer } from './merchantApi';

const COMBO_OFFERS_API_BASE = `${MERCHANT_API_BASE}/combo-offers`;

export type ComboOfferProduct = {
  _id?: string;
  productId?: string | null;
  name: string;
  image?: string | null;
  original_price: number;
  combo_price: number;
  quantity: number;
  weight_size?: string;
  description?: string;
};

export type ComboOfferService = Omit<ComboOfferProduct, 'productId' | 'quantity' | 'weight_size'> & {
  serviceId?: string | null;
  quantity?: number;
  duration?: string;
};

export type ComboOffer = {
  _id: string;
  merchantId?: string;
  shopId?: string | { _id?: string; shopName?: string };
  name: string;
  description?: string;
  tags?: string[];
  products: ComboOfferProduct[];
  services?: ComboOfferService[];
  start_date?: string;
  end_date?: string;
  offer_quantity?: number;
  sold_count?: number;
  terms_and_conditions?: string;
  approval_status?: string;
  rejection_reason?: string | null;
  is_active?: boolean;
  is_deleted?: boolean;
  banner?: string | null;
  createdAt?: string;
  updatedAt?: string;
};

export type ComboOfferProductInput = {
  productId?: string;
  serviceId?: string;
  masterServiceId?: string;
  name: string;
  original_price: number;
  combo_price: number;
  quantity: number;
  weight_size?: string;
  description?: string;
  imageFile?: { uri: string; name?: string; type?: string } | null;
  imageUri?: string;
  catalogImageUrl?: string;
};

export type CreateComboOfferInput = {
  token: string;
  shopId: string;
  name: string;
  description: string;
  tags: string[];
  startDate: string;
  endDate: string;
  offerDays?: string[];
  offerQuantity: number;
  termsAndConditions?: string;
  products: ComboOfferProductInput[];
  banner?: { uri: string; name?: string; type?: string } | null;
  isCustomImage?: boolean;
};

export type ComboOfferListResponse = {
  success: boolean;
  total?: number;
  page?: number;
  totalPages?: number;
  data?: ComboOffer[];
  message?: string;
};

const appendLocalImage = async (formData: FormData, key: string, file?: { uri: string; name?: string; type?: string } | null) => {
  if (!file?.uri) return;
  const compressed = await ensureUploadableImageFile(
    {
      ...file,
      name: file.name || `${key}.jpg`,
      type: file.type || 'image/jpeg',
    },
    `${key}.jpg`,
  );
  formData.append(key, createFilePart(compressed, `${key}.jpg`) as any);
};

export const createComboOfferRequest = async (input: CreateComboOfferInput) => {
  const formData = new FormData();
  formData.append('name', input.name.trim());
  formData.append('description', input.description.trim());
  formData.append('tags', input.tags.join(', '));
  formData.append('start_date', input.startDate);
  formData.append('end_date', input.endDate);
  if (input.offerDays?.length) {
    formData.append('offer_days', input.offerDays.join(','));
  }
  formData.append('offer_quantity', String(input.offerQuantity));
  formData.append('shopId', input.shopId);
  if (input.termsAndConditions?.trim()) {
    formData.append('terms_and_conditions', withTermBullets(input.termsAndConditions));
  }

  // Catalog items are identified by id only (productId / serviceId); the backend uses their saved image.
  // Manually added items have no id and go in `products`, which is where their `product_N` image is matched.
  const serviceItems = input.products.filter((item) => Boolean(item.serviceId));
  const productItems = input.products.filter((item) => !item.serviceId);

  const productsPayload = productItems.map((product) => ({
    productId: product.productId || undefined,
    name: product.name,
    original_price: product.original_price,
    combo_price: product.combo_price,
    quantity: product.quantity,
    weight_size: product.weight_size || '',
    description: product.description || '',
  }));
  const servicesPayload = serviceItems.map((service) => ({
    serviceId: service.serviceId,
    name: service.name,
    original_price: service.original_price,
    combo_price: service.combo_price,
    quantity: service.quantity,
    description: service.description || '',
  }));
  formData.append('products', JSON.stringify(productsPayload));
  formData.append('services', JSON.stringify(servicesPayload));

  const isCustomImage =
    typeof input.isCustomImage === 'boolean'
      ? input.isCustomImage
      : Boolean(input.banner?.uri) || input.products.some((product) => Boolean(product.imageFile?.uri));
  formData.append('isCustomImage', String(isCustomImage));

  await appendLocalImage(formData, 'banner', input.banner);

  await Promise.all(
    productItems.map((product, index) => appendLocalImage(formData, `product_${index + 1}`, product.imageFile || null)),
  );

  return apiRequest<{ success: boolean; message?: string; data?: ComboOffer }>(`${COMBO_OFFERS_API_BASE}/create`, {
    method: 'POST',
    token: input.token,
    body: formData,
    isFormData: true,
  });
};

export const fetchComboOffersRequest = (token: string, page = 1) =>
  apiRequest<ComboOfferListResponse>(`${COMBO_OFFERS_API_BASE}?page=${page}`, {
    method: 'GET',
    token,
  });

export const unwrapComboOffers = (response: ComboOfferListResponse | null | undefined): ComboOffer[] => {
  const data = response?.data as ComboOffer[] | { offers?: ComboOffer[]; comboOffers?: ComboOffer[]; data?: ComboOffer[] } | undefined;
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.offers)) return data.offers;
  if (Array.isArray(data?.comboOffers)) return data.comboOffers;
  if (Array.isArray(data?.data)) return data.data;
  return [];
};

/** Products and services of a combo as one list, for display and totals. */
export const getComboOfferItems = (combo: ComboOffer): Array<ComboOfferProduct | ComboOfferService> => [
  ...(combo.products || []),
  ...(combo.services || []),
];

export const toggleComboOfferStatusRequest = (token: string, comboOfferId: string) =>
  apiRequest<{ success: boolean; message?: string; data?: ComboOffer }>(
    `${COMBO_OFFERS_API_BASE}/${comboOfferId}/toggle-status`,
    {
      method: 'PATCH',
      token,
    },
  );

export const deleteComboOfferRequest = (token: string, comboOfferId: string) =>
  apiRequest<{ success: boolean; message?: string }>(`${COMBO_OFFERS_API_BASE}/${comboOfferId}`, {
    method: 'DELETE',
    token,
  });

export const isComboListOffer = (offer: { display_type?: string } | null | undefined) =>
  String(offer?.display_type || '').toLowerCase() === 'combo';

const readProductImage = (product: ComboOfferProduct & Record<string, any>) => {
  const value =
    product.image ||
    product.imageUrl ||
    product.image_url ||
    product.thumbnail ||
    product.thumbnail_url ||
    product.photo ||
    product.product_image ||
    product.productImage ||
    '';
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object') {
    return String(value.url || value.uri || value.path || value.src || '');
  }
  return '';
};

export const mapComboOfferToMerchantOffer = (combo: ComboOffer): MerchantOffer => {
  const products = getComboOfferItems(combo).map((product) => ({
    ...product,
    image: readProductImage(product as ComboOfferProduct & Record<string, any>) || product.image || null,
  }));
  const originalTotal = products.reduce((sum, product) => sum + (Number(product.original_price) || 0), 0);
  const comboTotal = products.reduce((sum, product) => sum + (Number(product.combo_price) || 0), 0);
  const extraImages = Array.isArray((combo as ComboOffer & { images?: string[] }).images)
    ? ((combo as ComboOffer & { images?: string[] }).images as string[])
    : [];
  const gallery = [
    combo.banner || '',
    ...extraImages,
    ...products.map((product) => product.image || ''),
  ].filter((value): value is string => typeof value === 'string' && Boolean(value));

  return {
    _id: combo._id,
    title: combo.name,
    description: combo.description,
    thumbnail: gallery[0] || undefined,
    gallery_images: gallery,
    combo_products: products,
    combo_tags: combo.tags || [],
    terms_and_conditions: combo.terms_and_conditions,
    display_type: 'combo',
    offer_type_id: { value: 'combo_offer', label: 'Combo Offer' },
    start_date: combo.start_date,
    end_date: combo.end_date,
    approval_status: combo.approval_status,
    is_active: combo.is_active !== false,
    is_deleted: Boolean(combo.is_deleted),
    discount_value: Math.max(0, originalTotal - comboTotal) || comboTotal || undefined,
    claim_limit: combo.offer_quantity,
    number_of_winners: combo.offer_quantity,
    createdAt: combo.createdAt,
    updatedAt: combo.updatedAt,
  };
};
