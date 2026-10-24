export const isMerchantBlueTickEnabled = (merchant?: { isBlueTickEnabled?: boolean } | null) =>
  merchant?.isBlueTickEnabled === true;
