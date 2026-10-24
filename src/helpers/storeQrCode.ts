export const STORE_QR_TYPE = 'bachatbazaar_store';

export type StoreQrPayload = {
  type: typeof STORE_QR_TYPE;
  version: 1;
  merchantId: string;
  shopName?: string;
  city?: string;
};

export {
  QR_COLOR_PRESETS as STORE_QR_COLOR_PRESETS,
  QR_BACKGROUND_PRESETS as STORE_QR_BACKGROUND_PRESETS,
  QR_DESIGN_STYLES as STORE_QR_DESIGN_STYLES,
  type QrDesignStyle as StoreQrDesignStyle,
} from './qrDesign';

export const buildStoreQrPayload = (input: {
  merchantId: string;
  shopName?: string;
  city?: string;
}): StoreQrPayload => ({
  type: STORE_QR_TYPE,
  version: 1,
  merchantId: input.merchantId,
  shopName: input.shopName?.trim() || undefined,
  city: input.city?.trim() || undefined,
});

export const encodeStoreQrValue = (input: {
  merchantId: string;
  shopName?: string;
  city?: string;
}) => JSON.stringify(buildStoreQrPayload(input));
