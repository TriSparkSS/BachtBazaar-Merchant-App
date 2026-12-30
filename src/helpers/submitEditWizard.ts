import { isLocalUploadableFileUri } from '../services/apiClient';
import {
  updateMerchantProfileRequest,
  updateMerchantShopRequest,
  updateShopHoursRequest,
  uploadBusinessDocumentsRequest,
  uploadMerchantDocumentsRequest,
} from '../services/merchantApi';
import {
  extractBusinessDocTaskId,
  pollUdhyamVerificationTask,
  verifyBusinessDocumentWithRegistry,
} from '../services/businessDocVerificationApi';
import {
  getBusinessDocVerificationKind,
  resolveBusinessUploadDocumentType,
} from './businessDocVerificationUtils';
import {
  beginPaidVerificationAttempt,
  lockedAttemptMessage,
  PaidVerificationAttemptState,
} from './documentVerificationAttempts';
import { getWizardOpeningHours, getWizardPersonalDraft } from './editWizard';

type ShopDraftLike = {
  shopName: string;
  categoryId: string;
  address: string;
  address1?: string;
  city: string;
  phone: string;
  latitude?: number;
  longitude?: number;
};

type BrandingDraftLike = {
  logo: any;
  banner: any;
  storeFrontImage: any;
  description: string;
};

type PersonalDocDraftLike = {
  documentType: 'Aadhaar' | 'PAN';
  documentNumber: string;
  documentFile: any;
  panName?: string;
  dob?: string;
  submittedInWizard?: boolean;
};

export type EditWizardSubmitResult = {
  personalRegistryVerified: boolean;
  businessRegistryVerified: boolean;
  paidAttemptState: PaidVerificationAttemptState | null;
};

type BusinessDocDraftLike = {
  selectedDocType: string;
  certificateId: string;
  uploadedFile: any;
  panFullName?: string;
  panDob?: string;
};

const asLocalFile = (file: any) => {
  if (!file?.uri || !isLocalUploadableFileUri(file.uri)) {
    return null;
  }
  return file;
};

/** Submit every edited section once, at the end of the edit wizard. */
export const submitEditWizardUpdates = async ({
  token,
  merchantFallback,
  merchantId,
  shopDraft,
  storeBrandingDraft,
  personalDocumentDraft,
  businessDocumentDraft,
  onPhaseChange,
}: {
  token: string;
  merchantId?: string;
  merchantFallback?: {
    name?: string;
    gender?: string;
    city?: string;
    phone?: string;
    email?: string;
    _id?: string;
  } | null;
  shopDraft: ShopDraftLike;
  storeBrandingDraft: BrandingDraftLike;
  personalDocumentDraft: PersonalDocDraftLike;
  businessDocumentDraft: BusinessDocDraftLike;
  onPhaseChange?: (message: string) => void;
}): Promise<EditWizardSubmitResult> => {
  const result: EditWizardSubmitResult = {
    personalRegistryVerified: false,
    businessRegistryVerified: false,
    paidAttemptState: null,
  };
  const attemptMerchantId = String(merchantId || merchantFallback?._id || merchantFallback?.phone || '').trim();
  const personal = getWizardPersonalDraft();
  const name = personal?.name || merchantFallback?.name || '';
  const gender = (personal?.gender || merchantFallback?.gender || 'male').toLowerCase();
  const city = personal?.city || merchantFallback?.city || '';
  const phone = personal?.phone || merchantFallback?.phone || '';
  const email = personal?.email || merchantFallback?.email || '';

  onPhaseChange?.('Updating personal details…');
  await updateMerchantProfileRequest({
    token,
    name,
    gender,
    city,
    phone,
    email,
    profileImage: personal?.profileImage || undefined,
  });

  onPhaseChange?.('Updating store details…');
  await updateMerchantShopRequest({
    token,
    shopName: shopDraft.shopName,
    categoryId: shopDraft.categoryId,
    address: shopDraft.address,
    address1: shopDraft.address1 || shopDraft.address,
    city: shopDraft.city,
    phone: shopDraft.phone,
    description: storeBrandingDraft.description || '',
    latitude: shopDraft.latitude,
    longitude: shopDraft.longitude,
    logoImage: asLocalFile(storeBrandingDraft.logo),
    shopBannerImage: asLocalFile(storeBrandingDraft.banner),
    storeFrontImage: asLocalFile(storeBrandingDraft.storeFrontImage),
  });

  const openingHours = getWizardOpeningHours();
  if (openingHours) {
    onPhaseChange?.('Updating store hours…');
    await updateShopHoursRequest(token, openingHours);
  }

  const personalFile = asLocalFile(personalDocumentDraft.documentFile);
  if (personalFile && personalDocumentDraft.documentNumber.trim() && !personalDocumentDraft.submittedInWizard) {
    if (personalDocumentDraft.documentType === 'PAN') {
      const panAttempt = await beginPaidVerificationAttempt(attemptMerchantId, 'pan');
      result.paidAttemptState = panAttempt.state;
      if (!panAttempt.allowed) {
        throw new Error(lockedAttemptMessage(panAttempt.state));
      }
      onPhaseChange?.('Verifying PAN…');
      await verifyBusinessDocumentWithRegistry({
        token,
        kind: 'pan',
        documentNumber: personalDocumentDraft.documentNumber,
        panFullName: personalDocumentDraft.panName,
        panDob: personalDocumentDraft.dob,
        onPhaseChange,
      });
      result.personalRegistryVerified = true;
    }
    onPhaseChange?.('Updating personal documents…');
    await uploadMerchantDocumentsRequest({
      token,
      documentType: personalDocumentDraft.documentType,
      documentNumber: personalDocumentDraft.documentNumber,
      documentFile: personalFile,
      ...(personalDocumentDraft.documentType === 'PAN'
        ? { panName: personalDocumentDraft.panName, dob: personalDocumentDraft.dob }
        : {}),
    });
  }

  const businessFile = asLocalFile(businessDocumentDraft.uploadedFile);
  if (businessFile && businessDocumentDraft.selectedDocType && businessDocumentDraft.certificateId.trim()) {
    const verificationKind = getBusinessDocVerificationKind(businessDocumentDraft.selectedDocType);
    if (verificationKind && verificationKind !== 'udhyam') {
      const businessAttempt = await beginPaidVerificationAttempt(attemptMerchantId, verificationKind);
      result.paidAttemptState = businessAttempt.state;
      if (!businessAttempt.allowed) {
        throw new Error(lockedAttemptMessage(businessAttempt.state));
      }
      onPhaseChange?.('Verifying business document…');
      await verifyBusinessDocumentWithRegistry({
        token,
        kind: verificationKind,
        documentNumber: businessDocumentDraft.certificateId,
        panFullName: businessDocumentDraft.panFullName,
        panDob: businessDocumentDraft.panDob,
        onPhaseChange,
      });
      result.businessRegistryVerified = true;
    }
    onPhaseChange?.('Updating business documents…');
    const uploadResponse = await uploadBusinessDocumentsRequest({
      token,
      documentType: resolveBusinessUploadDocumentType(businessDocumentDraft.selectedDocType),
      documentNumber: businessDocumentDraft.certificateId,
      documentFile: businessFile,
    });
    if (verificationKind === 'udhyam') {
      const taskId = extractBusinessDocTaskId(uploadResponse);
      if (taskId) {
        const udyamAttempt = await beginPaidVerificationAttempt(attemptMerchantId, 'udhyam');
        result.paidAttemptState = udyamAttempt.state;
        if (!udyamAttempt.allowed) {
          throw new Error(lockedAttemptMessage(udyamAttempt.state));
        }
        onPhaseChange?.('Checking Udyam with official registry…');
        await pollUdhyamVerificationTask(token, taskId);
        result.businessRegistryVerified = true;
      }
    }
  }

  return result;
};
