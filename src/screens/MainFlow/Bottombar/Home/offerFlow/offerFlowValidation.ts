import { formatRupee, getMinimumUptoDiscountCap, getRewardCategory, isUptoPercentageMode } from './rewardTypeUtils';
import { isWithinScratchOfferValidity } from './offerDateRules';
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
  catalogOfferImageUri?: string;
  isCustomImage?: boolean;
  enforceScratchOfferDateRules?: boolean;
  /** Calendar offers say "Number of Winners"; every other offer says "Stock". */
  isCalendarOffer?: boolean;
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

export const getMaximumDiscountCapError = ({
  rewardCategory,
  subOfferTypes,
  selectedSubOfferTypeId,
  rewardSetup,
}: {
  rewardCategory: ReturnType<typeof getRewardCategory>;
  subOfferTypes: MerchantSubOfferType[];
  selectedSubOfferTypeId: string;
  rewardSetup: Pick<
    RewardSetupState,
    'discountPercent' | 'minimumPurchase' | 'maximumDiscountCap' | 'percentageMode'
  >;
}): string | undefined => {
  if (rewardCategory !== 'percentage' || !rewardSetup.maximumDiscountCap.trim()) {
    return undefined;
  }

  const selectedSubOfferType =
    subOfferTypes.find((item) => item._id === selectedSubOfferTypeId) || null;
  const isUptoPercentage = isUptoPercentageMode(
    rewardSetup.percentageMode,
    selectedSubOfferType,
  );

  if (!isUptoPercentage) return undefined;

  const minRequiredCap = getMinimumUptoDiscountCap(
    rewardSetup.discountPercent,
    rewardSetup.minimumPurchase,
  );
  const capValue = Number(rewardSetup.maximumDiscountCap);

  if (!Number.isFinite(capValue) || capValue <= 0) {
    return 'Enter a valid maximum discount cap';
  }
  if (minRequiredCap !== null && capValue < minRequiredCap) {
    return `Maximum discount cap must be at least ${formatRupee(minRequiredCap)} (${rewardSetup.discountPercent}% of ${formatRupee(Number(rewardSetup.minimumPurchase))} minimum purchase)`;
  }
  if (minRequiredCap === null) {
    return 'Enter minimum purchase amount to validate the maximum discount cap';
  }

  return undefined;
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
    catalogOfferImageUri,
    isCustomImage,
    enforceScratchOfferDateRules,
    isCalendarOffer = false,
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
      errors.flatDiscountProduct = merchantItemMode === 'service' ? 'Select a service for this discount' : 'Select a product for this discount';
    }

    const maximumDiscountCapError = getMaximumDiscountCapError({
      rewardCategory,
      subOfferTypes,
      selectedSubOfferTypeId,
      rewardSetup,
    });
    if (maximumDiscountCapError) {
      errors.maximumDiscountCap = maximumDiscountCapError;
    }

    return errors;
  }

  if (step === 3) {
    if (!title.trim()) errors.title = 'Offer title is required';
    if (!description.trim()) errors.description = 'Offer description is required';
    if (!startDateValue) errors.startDate = 'Start date is required';
    if (!endDateValue) errors.endDate = 'End date is required';
    if (
      enforceScratchOfferDateRules &&
      startDateValue &&
      endDateValue &&
      !isWithinScratchOfferValidity(startDateValue, endDateValue)
    ) {
      errors.endDate = 'Offer validity cannot exceed 7 days from start date';
    }
    const winnersNo = Number(winnerLimit);
    if (!winnerLimit.trim()) errors.winnerLimit = isCalendarOffer ? 'Number of winners is required' : 'Stock is required';
    else if (!Number.isFinite(winnersNo) || winnersNo <= 0) {
      errors.winnerLimit = isCalendarOffer ? 'Enter a valid number of winners' : 'Enter a valid stock';
    }
    const thumbnailUri =
      editedBannerUri ||
      customImageUri ||
      selectedTemplateUri ||
      (isCustomImage ? '' : catalogOfferImageUri);
    if (!thumbnailUri) {
      errors.bannerImage = catalogOfferImageUri
        ? `Select a ${merchantItemMode === 'service' ? 'service' : 'product'} image or add a camera/gallery photo`
        : 'Add a camera or gallery photo';
    }
    return errors;
  }

  return errors;
};

export const getMissingFieldLabels = (errors: OfferFieldErrors, isCalendarOffer = false): string[] => {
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
    flatDiscountProduct: 'Selected Item',
    maximumDiscountCap: 'Maximum Discount Cap',
    title: 'Offer Title',
    description: 'Description',
    startDate: 'Start Date',
    endDate: 'End Date',
    winnerLimit: isCalendarOffer ? 'Number of Winners' : 'Stock',
    bannerImage: 'Offer Image',
  };

  return Object.keys(errors).map((key) => labels[key] || key);
};

export const buildValidationMessage = (errors: OfferFieldErrors, isCalendarOffer = false) => {
  const missing = getMissingFieldLabels(errors, isCalendarOffer);
  if (!missing.length) return '';
  return `You have missed these fields:\n${missing.map((name) => `• ${name}`).join('\n')}`;
};
