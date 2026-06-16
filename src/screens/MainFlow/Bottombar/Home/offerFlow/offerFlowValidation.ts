import { getRewardCategory } from './rewardTypeUtils';
import type { RewardSetupState } from './OfferRewardSetupStep';
import type { MerchantItemMode } from './merchantItemMode';
import type { MerchantOfferType, MerchantSubOfferType } from '../../../../../services/merchantApi';

export type OfferFieldErrors = Record<string, string>;

export type StepValidationContext = {
  step: number;
  rewardType: string;
  rewardCategory: ReturnType<typeof getRewardCategory>;
  subOfferTypes: MerchantSubOfferType[];
  selectedSubOfferTypeId: string;
  rewardSetup: RewardSetupState;
  merchantItemMode: MerchantItemMode;
  title: string;
  description: string;
  startDateValue: Date | null;
  endDateValue: Date | null;
  winnerLimit: string;
  editedBannerUri: string;
  customImageUri: string;
  selectedTemplateUri: string;
};

const hasCatalogSelection = (
  mode: MerchantItemMode,
  productId: string,
  serviceId: string,
) => {
  if (mode === 'product') return !!productId;
  if (mode === 'service') return !!serviceId;
  return !!productId || !!serviceId;
};

export const validateOfferStep = (ctx: StepValidationContext): OfferFieldErrors => {
  const errors: OfferFieldErrors = {};
  const {
    step,
    rewardType,
    rewardCategory,
    subOfferTypes,
    selectedSubOfferTypeId,
    rewardSetup,
    merchantItemMode,
    title,
    description,
    startDateValue,
    endDateValue,
    winnerLimit,
    editedBannerUri,
    customImageUri,
    selectedTemplateUri,
  } = ctx;

  if (step === 1) {
    if (!rewardType) errors.rewardType = 'Discount type is required';
    return errors;
  }

  if (step === 2) {
    if (subOfferTypes.length > 0 && !selectedSubOfferTypeId) {
      errors.subOfferType = 'Offer subtype is required';
    }

    const needsValue =
      rewardCategory === 'percentage' ||
      rewardCategory === 'flat_discount' ||
      rewardCategory === 'flat_amount';
    if (needsValue && !rewardSetup.discountPercent.trim()) {
      errors.discountPercent =
        rewardCategory === 'percentage' ? 'Discount percentage is required' : 'Discount amount is required';
    } else if (needsValue) {
      const discountNo = Number(rewardSetup.discountPercent);
      if (!Number.isFinite(discountNo) || discountNo <= 0) {
        errors.discountPercent = 'Enter a valid discount value';
      }
    }

    if (rewardCategory === 'custom' && !rewardSetup.customRewardName.trim()) {
      errors.customRewardName = 'Custom reward name is required';
    }

    if (
      merchantItemMode === 'unknown' &&
      (rewardCategory === 'bogo' || rewardCategory === 'free_item' || rewardCategory === 'custom')
    ) {
      errors.shopCategory = 'Shop category must be set in your profile';
    }

    if (rewardCategory === 'bogo') {
      if (!hasCatalogSelection(merchantItemMode, rewardSetup.selectedProductId, rewardSetup.selectedServiceId)) {
        errors.paidItem = 'Select the item the customer buys';
      }
      if (
        rewardSetup.bogoMode === 'different' &&
        !hasCatalogSelection(merchantItemMode, rewardSetup.freeProductId, rewardSetup.freeServiceId)
      ) {
        errors.freeItem = 'Select the free item the customer gets';
      }
    }

    if (rewardCategory === 'free_item' || rewardCategory === 'custom') {
      if (!hasCatalogSelection(merchantItemMode, rewardSetup.selectedProductId, rewardSetup.selectedServiceId)) {
        errors.rewardItem =
          rewardCategory === 'free_item' ? 'Select the free item' : 'Select the reward item';
      }
      if (
        rewardCategory === 'free_item' &&
        rewardSetup.freeItemConditionMode === 'with_purchase' &&
        !rewardSetup.minimumPurchase.trim()
      ) {
        errors.minimumPurchase = 'Minimum purchase amount is required';
      }
      if (
        rewardCategory === 'custom' &&
        rewardSetup.freeItemConditionMode === 'with_purchase' &&
        !rewardSetup.minimumPurchase.trim()
      ) {
        errors.minimumPurchase = 'Minimum purchase amount is required';
      }
    }

    if (
      rewardCategory === 'flat_discount' &&
      rewardSetup.flatDiscountScope === 'product' &&
      !hasCatalogSelection(merchantItemMode, rewardSetup.selectedProductId, rewardSetup.selectedServiceId)
    ) {
      errors.flatDiscountProduct = 'Select a product for this discount';
    }

    return errors;
  }

  if (step === 3) {
    if (!title.trim()) errors.title = 'Offer title is required';
    if (!description.trim()) errors.description = 'Offer description is required';
    if (!startDateValue) errors.startDate = 'Start date is required';
    if (!endDateValue) errors.endDate = 'End date is required';
    const winnersNo = Number(winnerLimit);
    if (!winnerLimit.trim()) errors.winnerLimit = 'Number of winners is required';
    else if (!Number.isFinite(winnersNo) || winnersNo <= 0) {
      errors.winnerLimit = 'Enter a valid number of winners';
    }
    return errors;
  }

  if (step === 4) {
    const thumbnailUri = editedBannerUri || customImageUri || selectedTemplateUri;
    if (!thumbnailUri) errors.bannerImage = 'Select a template or upload a banner image';
    return errors;
  }

  return errors;
};

export const getMissingFieldLabels = (errors: OfferFieldErrors): string[] => {
  const labels: Record<string, string> = {
    rewardType: 'Discount Type',
    subOfferType: 'Offer Subtype',
    discountPercent: 'Discount Value',
    customRewardName: 'Custom Reward Name',
    shopCategory: 'Shop Category',
    paidItem: 'Paid Item',
    freeItem: 'Free Item',
    rewardItem: 'Reward Item',
    minimumPurchase: 'Minimum Purchase',
    flatDiscountProduct: 'Selected Product',
    title: 'Offer Title',
    description: 'Description',
    startDate: 'Start Date',
    endDate: 'End Date',
    winnerLimit: 'Number of Winners',
    bannerImage: 'Banner Image / Template',
  };

  return Object.keys(errors).map((key) => labels[key] || key);
};

export const buildValidationMessage = (errors: OfferFieldErrors) => {
  const missing = getMissingFieldLabels(errors);
  if (!missing.length) return '';
  return `You have missed these fields:\n${missing.map((name) => `• ${name}`).join('\n')}`;
};
