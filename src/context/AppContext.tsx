import AsyncStorage from '@react-native-async-storage/async-storage';
import React, {
  PropsWithChildren,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { Merchant } from '../services/authApi';
import { fetchCategoriesRequest, fetchUnifiedProfileRequest } from '../services/merchantApi';
import { syncFcmTokenWithServer } from '../services/pushNotificationService';
import { resolveShopAreaLabel } from '../helpers/addressUtils';
import { parseCoordinate } from '../helpers/deviceLocation';
import { toAbsoluteMediaUrl } from '../helpers/mediaUrl';
import { AccountAccessState, resolveAccountAccess, isInactiveMerchantStatus } from '../helpers/accountAccess';
import { setAccountSubmitGuard } from '../helpers/accountNavigationGuard';
import { parseEditRequestInfo } from '../helpers/editRequest';
import {
  getDocUploaded,
  getMissingBusinessDocOptions,
  hasAnyBusinessDocumentOnProfile,
  resolveBusinessDocTypeSelection,
  resolveProfileImageUri,
  resolveShopStoreFrontMedia,
} from '../helpers/profileDocumentUtils';
import {
  getProfileStoreProgressPercent,
  isPersonalProfileCompleteInDb,
  isStoreProfileCompleteInDb,
} from '../helpers/profileCompletion';
import { resolveCatalogRefId, resolveCatalogRefLabel } from '../helpers/shopCategoryUtils';
import {
  normalizeItemMode,
  resolveMerchantItemModeFromDraft,
} from '../screens/MainFlow/Bottombar/Home/offerFlow/merchantItemMode';

const STORAGE_KEY = 'merchant_app_state_v1';
const SESSION_KEY = 'merchant_auth_session_v1';

const compactStoredText = (value?: string | null) => {
  if (!value || value.startsWith('data:') || value.length > 2048) {
    return '';
  }
  return value;
};

const compactStoredFile = (file: { uri?: string } | null | undefined) => {
  const uri = compactStoredText(file?.uri);
  if (!uri) {
    return null;
  }
  return { uri };
};

type StoredFile = {
  uri?: string;
  type?: string | null;
  name?: string | null;
};

type PersonalDocumentDraft = {
  documentType: 'Aadhaar' | 'PAN';
  documentNumber: string;
  documentFile: StoredFile | null;
  panName?: string;
  dob?: string;
  uploaded?: boolean;
  kycStatus?: string;
  submittedInWizard?: boolean;
  registryVerified?: boolean;
};

type BusinessDocumentDraft = {
  selectedDocType: string;
  certificateId: string;
  uploadedFile: StoredFile | null;
  uploaded?: boolean;
  panFullName?: string;
  panDob?: string;
  registryVerified?: boolean;
};

type ShopDraft = {
  shopName: string;
  categoryId: string;
  category: string;
  categoryType: string;
  subCategoryId: string;
  subCategory: string;
  subCategoryIds: string[];
  subCategories: string[];
  subCategoryType: string;
  area?: string;
  pincode?: string;
  landmark?: string;
  state?: string;
  address: string;
  address1?: string;
  city: string;
  phone: string;
  latitude?: number;
  longitude?: number;
};

type StoreBrandingDraft = {
  logo: StoredFile | null;
  banner: StoredFile | null;
  storeFrontImage: StoredFile | null;
  description: string;
  logoUploaded?: boolean;
  bannerUploaded?: boolean;
  storeFrontUploaded?: boolean;
  logoUrl?: string;
  bannerUrl?: string;
  storeFrontUrl?: string;
};

export type MerchantProfileSnapshot = {
  personalDocuments?: Record<string, any>;
  businessDocuments?: Record<string, any>;
  shop?: Record<string, any>;
  documentStatus?: Record<string, any>;
  profileImage?: any;
  merchantShop?: any;
  merchant?: Record<string, any>;
  [key: string]: any;
};

type AppContextValue = {
  isHydrated: boolean;
  authToken: string | null;
  merchant: Merchant | null;
  merchantProfileSnapshot: MerchantProfileSnapshot | null;
  personalDocumentDraft: PersonalDocumentDraft;
  businessDocumentDraft: BusinessDocumentDraft;
  shopDraft: ShopDraft;
  storeBrandingDraft: StoreBrandingDraft;
  setupProgress: number;
  nextSetupRoute: string | null;
  nextBlueTickRoute: string | null;
  isSetupComplete: boolean;
  setSession: (token: string, merchant: Merchant) => Promise<{
    isComplete: boolean;
    isProfileComplete: boolean;
    nextRoute: string | null;
    isAccountActive: boolean;
    accountMessage: string;
  }>;
  clearSession: () => Promise<void>;
  updateMerchant: (merchant: Merchant) => Promise<void>;
  savePersonalDocumentDraft: (draft: Partial<PersonalDocumentDraft>) => Promise<void>;
  saveBusinessDocumentDraft: (draft: Partial<BusinessDocumentDraft>) => Promise<void>;
  saveShopDraft: (draft: Partial<ShopDraft>) => Promise<void>;
  saveStoreBrandingDraft: (draft: Partial<StoreBrandingDraft>) => Promise<void>;
  refreshMerchantProfile: (fallbackMerchant?: Merchant) => Promise<{
    response: any;
    isComplete: boolean;
    isProfileComplete: boolean;
    nextRoute: string | null;
  } | null>;
  accountAccess: AccountAccessState;
};

const normalizePhone = (phone?: string | null) => (phone || '').replace(/\D/g, '').slice(-10);

const resolveIdValue = (value: any): string => {
  if (!value) return '';
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number') return String(value);
  if (typeof value === 'object') {
    if (typeof value._id === 'string') return value._id;
    if (typeof value.id === 'string') return value.id;
  }
  return '';
};

const normalizeProfileResponse = (response: any) => {
  const root = response?.data || response || {};
  const profile = root?.profile || {};
  return {
    profile,
    merchant: profile?.merchant || root?.merchant || null,
    personalDocuments: profile?.personalDocuments || root?.personalDocuments || {},
    businessDocuments: profile?.businessDocuments || root?.businessDocuments || {},
    shop: profile?.shop || root?.shop || {},
    adminVerification: profile?.adminVerification || root?.adminVerification || null,
    editRequestStatus: profile?.editRequestStatus || root?.editRequestStatus || null,
  };
};

const getCompletionFromState = ({
  merchant,
  shop,
  personalDocumentDraft,
  businessDocumentDraft,
}: {
  merchant: Merchant | null;
  shop?: Record<string, any> | null;
  personalDocumentDraft: PersonalDocumentDraft;
  businessDocumentDraft: BusinessDocumentDraft;
}) => {
  const isProfileComplete = isPersonalProfileCompleteInDb(merchant);
  const isStoreSetupComplete = isStoreProfileCompleteInDb(shop);
  const isPersonalDocsComplete = Boolean(personalDocumentDraft.uploaded);
  const isBusinessDocsComplete = Boolean(businessDocumentDraft.uploaded);
  const setupProgress = getProfileStoreProgressPercent(merchant, shop);
  const nextSetupRoute = !isProfileComplete
    ? 'EditProfile'
    : !isStoreSetupComplete
      ? 'ShopDetails'
      : null;
  const nextBlueTickRoute = !isPersonalDocsComplete
    ? 'MerchantOnBoarding'
    : !isBusinessDocsComplete
      ? 'BusinessDocumentation'
      : null;

  return {
    setupProgress,
    nextSetupRoute,
    nextBlueTickRoute,
    isProfileComplete,
    isStoreSetupComplete,
    isComplete: Boolean(isProfileComplete && isStoreSetupComplete),
  };
};

const defaultPersonalDocumentDraft: PersonalDocumentDraft = {
  documentType: 'Aadhaar',
  documentNumber: '',
  documentFile: null,
  panName: '',
  dob: '',
  uploaded: false,
  kycStatus: '',
};

const defaultBusinessDocumentDraft: BusinessDocumentDraft = {
  selectedDocType: '',
  certificateId: '',
  uploadedFile: null,
  uploaded: false,
};

const defaultShopDraft: ShopDraft = {
  shopName: '',
  categoryId: '',
  category: '',
  categoryType: '',
  subCategoryId: '',
  subCategory: '',
  subCategoryIds: [],
  subCategories: [],
  subCategoryType: '',
  address: '',
  address1: '',
  city: '',
  phone: '',
};

const defaultStoreBrandingDraft: StoreBrandingDraft = {
  logo: null,
  banner: null,
  storeFrontImage: null,
  description: '',
  logoUploaded: false,
  bannerUploaded: false,
  storeFrontUploaded: false,
  logoUrl: '',
  bannerUrl: '',
  storeFrontUrl: '',
};

export const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider = ({ children }: PropsWithChildren) => {
  const [isHydrated, setIsHydrated] = useState(false);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [merchant, setMerchant] = useState<Merchant | null>(null);
  const [personalDocumentDraft, setPersonalDocumentDraft] = useState(defaultPersonalDocumentDraft);
  const [businessDocumentDraft, setBusinessDocumentDraft] = useState(defaultBusinessDocumentDraft);
  const [shopDraft, setShopDraft] = useState(defaultShopDraft);
  const [storeBrandingDraft, setStoreBrandingDraft] = useState(defaultStoreBrandingDraft);
  const [hasProfileSynced, setHasProfileSynced] = useState(false);
  const [adminVerified, setAdminVerified] = useState<boolean | null>(null);
  const [merchantProfileSnapshot, setMerchantProfileSnapshot] = useState<MerchantProfileSnapshot | null>(null);
  const profileSyncInFlightRef = React.useRef<Promise<any> | null>(null);
  const hydrationFinishedRef = React.useRef(false);
  const sessionClearedRef = React.useRef(false);

  useEffect(() => {
    let cancelled = false;

    const loadState = async () => {
      try {
        const [sessionRaw, storedState] = await Promise.all([
          AsyncStorage.getItem(SESSION_KEY),
          AsyncStorage.getItem(STORAGE_KEY),
        ]);

        let sessionToken: string | null = null;
        let sessionMerchant: Merchant | null = null;
        if (sessionRaw) {
          const session = JSON.parse(sessionRaw);
          sessionToken = session?.authToken || null;
          sessionMerchant = session?.merchant || null;
        }

        if (storedState) {
          const parsed = JSON.parse(storedState);
          if (!cancelled) {
            setAuthToken(sessionToken || parsed.authToken || null);
            setMerchant(sessionMerchant || parsed.merchant || null);
            setPersonalDocumentDraft({ ...defaultPersonalDocumentDraft, ...(parsed.personalDocumentDraft || {}) });
            setBusinessDocumentDraft({ ...defaultBusinessDocumentDraft, ...(parsed.businessDocumentDraft || {}) });
            setShopDraft({ ...defaultShopDraft, ...(parsed.shopDraft || {}) });
            setStoreBrandingDraft({ ...defaultStoreBrandingDraft, ...(parsed.storeBrandingDraft || {}) });
          }
        } else if (!cancelled && (sessionToken || sessionMerchant)) {
          setAuthToken(sessionToken);
          setMerchant(sessionMerchant);
        }
      } catch (error) {
        console.log('Failed to hydrate app state', error);
        try {
          const [sessionRaw, storedState] = await Promise.all([
            AsyncStorage.getItem(SESSION_KEY),
            AsyncStorage.getItem(STORAGE_KEY),
          ]);
          const session = sessionRaw ? JSON.parse(sessionRaw) : null;
          const tokenFromBlob = storedState?.match(/"authToken"\s*:\s*"([^"]+)"/)?.[1] || null;
          const restoredToken = session?.authToken || tokenFromBlob;
          if (!cancelled && restoredToken) {
            setAuthToken(restoredToken);
            setMerchant(session?.merchant || null);
          }
        } catch (sessionError) {
          console.log('Failed to restore login session', sessionError);
        }
      } finally {
        hydrationFinishedRef.current = true;
        if (!cancelled) {
          setIsHydrated(true);
        }
      }
    };

    loadState();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!isHydrated || !hydrationFinishedRef.current) {
      return;
    }

    if (!authToken && !sessionClearedRef.current) {
      return;
    }

    const timer = setTimeout(() => {
      const persist = async () => {
        if (!authToken) {
          await AsyncStorage.multiRemove([SESSION_KEY, STORAGE_KEY]);
          return;
        }

        const personalDocumentDraftToStore = {
          ...personalDocumentDraft,
          documentFile: compactStoredFile(personalDocumentDraft.documentFile),
        };
        const businessDocumentDraftToStore = {
          ...businessDocumentDraft,
          uploadedFile: compactStoredFile(businessDocumentDraft.uploadedFile),
        };
        const storeBrandingDraftToStore = {
          ...storeBrandingDraft,
          logo: compactStoredFile(storeBrandingDraft.logo),
          banner: compactStoredFile(storeBrandingDraft.banner),
          storeFrontImage: compactStoredFile(storeBrandingDraft.storeFrontImage),
          logoUrl: compactStoredText(storeBrandingDraft.logoUrl),
          bannerUrl: compactStoredText(storeBrandingDraft.bannerUrl),
          storeFrontUrl: compactStoredText(storeBrandingDraft.storeFrontUrl),
        };

        await AsyncStorage.multiSet([
          [SESSION_KEY, JSON.stringify({ authToken, merchant })],
          [
            STORAGE_KEY,
            JSON.stringify({
              authToken,
              merchant,
              personalDocumentDraft: personalDocumentDraftToStore,
              businessDocumentDraft: businessDocumentDraftToStore,
              shopDraft,
              storeBrandingDraft: storeBrandingDraftToStore,
            }),
          ],
        ]);
      };

      persist().catch((error) => console.log('Failed to persist app state', error));
    }, 700);

    return () => clearTimeout(timer);
  }, [isHydrated, authToken, merchant, personalDocumentDraft, businessDocumentDraft, shopDraft, storeBrandingDraft]);

  const applyProfileData = useCallback((response: any, fallbackMerchant?: Merchant) => {
    const normalized = normalizeProfileResponse(response);
    const {
      merchant: merchantFromProfileRaw,
      personalDocuments: personal,
      businessDocuments: business,
      shop,
      adminVerification,
      editRequestStatus,
    } = normalized;

    const merchantFromProfile = merchantFromProfileRaw || fallbackMerchant || null;

    const hasAadhaar = getDocUploaded(personal?.aadharImage || personal?.aadhaarImage);
    const hasPanPersonal = getDocUploaded(personal?.panImage);
    const hasAnyPersonalDoc = hasAadhaar || hasPanPersonal;

    const hasGst = getDocUploaded(business?.gstImage);
    const hasTrade = getDocUploaded(business?.tradeLicenseImage);
    const hasShopRegistration = getDocUploaded(business?.shopRegistrationImage);
    const hasFssai = getDocUploaded(business?.fssaiImage);
    const hasPanBusiness = getDocUploaded(business?.panImage);
    const hasUdhyam =
      getDocUploaded(business?.udhyamImage) ||
      getDocUploaded(business?.udyamImage) ||
      getDocUploaded(business?.udyamAadhaarImage);
    const hasAnyBusinessDoc =
      hasGst ||
      hasTrade ||
      hasShopRegistration ||
      hasFssai ||
      hasPanBusiness ||
      hasUdhyam ||
      hasAnyBusinessDocumentOnProfile(business);

    const editInfo = parseEditRequestInfo(
      editRequestStatus || merchantFromProfile?.editRequestStatus || fallbackMerchant?.editRequest,
    );

    const syncedMerchant: Merchant | null = merchantFromProfile
      ? {
          ...(fallbackMerchant || {}),
          ...merchantFromProfile,
          phone: normalizePhone(merchantFromProfile?.phone) || normalizePhone(fallbackMerchant?.phone),
          status: merchantFromProfile?.status ?? fallbackMerchant?.status,
          isVerified: merchantFromProfile?.isVerified ?? fallbackMerchant?.isVerified ?? false,
          isBlueTickEnabled: merchantFromProfile?.isBlueTickEnabled === true,
          isBlocked: merchantFromProfile?.isBlocked === true,
          rejectedReason: merchantFromProfile?.rejectedReason ?? fallbackMerchant?.rejectedReason ?? null,
          blueTickStatus:
            merchantFromProfile?.blueTickStatus ||
            adminVerification?.blueTickStatus ||
            fallbackMerchant?.blueTickStatus,
          blueTickReason:
            merchantFromProfile?.blueTickReason ??
            adminVerification?.blueTickReason ??
            fallbackMerchant?.blueTickReason ??
            null,
          adminVerification: adminVerification || merchantFromProfile?.adminVerification,
          editRequestStatus: editInfo.status,
          editRequest: {
            ...editInfo,
            status: editInfo.status,
          },
        }
      : fallbackMerchant || null;

    const adminVerifiedFlag =
      !isInactiveMerchantStatus(syncedMerchant?.status) &&
      (adminVerification?.isVerified ??
        syncedMerchant?.adminVerification?.isVerified ??
        null);
    setAdminVerified(typeof adminVerifiedFlag === 'boolean' ? adminVerifiedFlag : null);

    const nextPersonalDraft: PersonalDocumentDraft = {
      documentType: hasPanPersonal ? 'PAN' : 'Aadhaar',
      documentNumber: hasPanPersonal
        ? (personal?.panNumber || '')
        : (personal?.aadharNumber || personal?.aadhaarNumber || ''),
      documentFile: null,
      panName: syncedMerchant?.name || '',
      dob: '',
      uploaded: hasAnyPersonalDoc,
      kycStatus: hasAnyPersonalDoc ? 'uploaded' : '',
    };

    const missingBusinessDocOptions = getMissingBusinessDocOptions(business);
    const syncedBusinessDocTitle = hasGst
      ? 'GST Certificate'
      : hasTrade
        ? 'Trade License'
        : hasShopRegistration
          ? 'Shop Registration'
          : hasFssai
            ? 'FSSAI License'
            : hasUdhyam
              ? 'Udyam'
              : hasPanBusiness
                ? 'PAN'
                : '';

    const nextBusinessDraft: BusinessDocumentDraft = {
      selectedDocType: resolveBusinessDocTypeSelection(missingBusinessDocOptions, syncedBusinessDocTitle),
      certificateId:
        business?.gstNumber ||
        business?.tradeLicenseNumber ||
        business?.shopRegistrationNumber ||
        business?.fssaiNumber ||
        business?.udhyamNumber ||
        business?.uamNumber ||
        business?.panNumber ||
        '',
      uploadedFile: null,
      uploaded: hasAnyBusinessDoc,
    };

    const resolvedCategoryId = resolveIdValue(shop?.categoryId || shop?.category_id);
    const resolvedSubCategoryId = resolveIdValue(shop?.subCategoryId || shop?.subcategoryId || shop?.subcategory_id);

    setShopDraft((prev) => {
      const nextShopDraft: ShopDraft = {
        ...prev,
        shopName: shop?.shopName || shop?.name || shop?.storeName || shop?.businessName || prev.shopName || '',
        categoryId: resolvedCategoryId || resolveCatalogRefId(shop?.category) || prev.categoryId || '',
        category:
          resolveCatalogRefLabel(shop?.category) ||
          resolveCatalogRefLabel(shop?.categoryName) ||
          (prev.category && prev.category !== 'Restaurant' ? prev.category : '') ||
          '',
        categoryType: shop?.categoryType || shop?.category_type || prev.categoryType || '',
        subCategoryId: resolvedSubCategoryId || prev.subCategoryId || '',
        subCategory: shop?.subCategory || shop?.subcategory || prev.subCategory || defaultShopDraft.subCategory,
        subCategoryIds: Array.isArray(shop?.subCategoryIds)
          ? shop.subCategoryIds.filter(Boolean)
          : Array.isArray(shop?.subcategoryIds)
            ? shop.subcategoryIds.filter(Boolean)
            : resolvedSubCategoryId
              ? [resolvedSubCategoryId]
              : prev.subCategoryIds,
        subCategories: Array.isArray(shop?.subCategories)
          ? shop.subCategories.filter(Boolean)
          : Array.isArray(shop?.subcategories)
            ? shop.subcategories.filter(Boolean)
            : shop?.subCategory || shop?.subcategory
              ? [shop?.subCategory || shop?.subcategory].filter(Boolean)
              : prev.subCategories,
        subCategoryType: shop?.subCategoryType || shop?.subcategoryType || prev.subCategoryType || '',
        pincode: shop?.pincode || shop?.pinCode || prev.pincode || '',
        landmark: shop?.landmark || prev.landmark || '',
        state: shop?.state || prev.state || '',
        address: shop?.address || prev.address || '',
        address1: shop?.address1 || prev.address1 || '',
        city: shop?.city || prev.city || '',
        area:
          shop?.area ||
          prev.area ||
          resolveShopAreaLabel({
            address: shop?.address || prev.address,
            address1: shop?.address1 || prev.address1,
            city: shop?.city || prev.city,
          }),
        phone: normalizePhone(shop?.phone) || normalizePhone(syncedMerchant?.phone) || prev.phone || '',
        latitude: parseCoordinate(shop?.latitude) ?? prev.latitude,
        longitude: parseCoordinate(shop?.longitude) ?? prev.longitude,
      };
      return nextShopDraft;
    });

    const logoRaw =
      typeof shop?.logo === 'string'
        ? shop.logo
        : shop?.logo || shop?.logoImage || shop?.logoUrl || shop?.logo_image;
    const bannerRaw =
      typeof shop?.banner === 'string'
        ? shop.banner
        : shop?.banner || shop?.shopBannerImage || shop?.shopBanner || shop?.bannerImage;
    const logoUrl = resolveProfileImageUri(logoRaw) || toAbsoluteMediaUrl(typeof logoRaw === 'string' ? logoRaw : '');
    const bannerUrl =
      resolveProfileImageUri(bannerRaw) || toAbsoluteMediaUrl(typeof bannerRaw === 'string' ? bannerRaw : '');
    const storeFrontMedia = resolveShopStoreFrontMedia(shop);
    const storeFrontUrl = storeFrontMedia.uri || toAbsoluteMediaUrl(
      typeof shop?.storeFrontImage === 'string'
        ? shop.storeFrontImage
        : shop?.store_front_image || '',
    );

    const nextStoreBrandingDraft: StoreBrandingDraft = {
      logo: logoUrl ? { uri: logoUrl } : null,
      banner: bannerUrl ? { uri: bannerUrl } : null,
      storeFrontImage: storeFrontMedia.uri ? { uri: storeFrontMedia.uri } : null,
      description: shop?.description || '',
      logoUploaded: getDocUploaded(shop?.logo || shop?.logoImage || logoUrl),
      bannerUploaded: getDocUploaded(shop?.banner || shop?.shopBannerImage || bannerUrl),
      storeFrontUploaded: storeFrontMedia.uploaded,
      logoUrl,
      bannerUrl,
      storeFrontUrl: storeFrontMedia.uri || storeFrontUrl,
    };

    setMerchant(syncedMerchant);
    setPersonalDocumentDraft(nextPersonalDraft);
    setBusinessDocumentDraft({
      ...nextBusinessDraft,
      ...(hasAnyBusinessDoc ? {} : { certificateId: '' }),
    });
    setStoreBrandingDraft(nextStoreBrandingDraft);
    setMerchantProfileSnapshot({
      ...(normalized.profile || {}),
      personalDocuments: personal,
      businessDocuments: business,
      shop,
      documentStatus: normalized.profile?.documentStatus,
      merchant: merchantFromProfile,
      adminVerification,
      editRequestStatus: editInfo,
    });

    const completion = getCompletionFromState({
      merchant: syncedMerchant,
      shop,
      personalDocumentDraft: nextPersonalDraft,
      businessDocumentDraft: {
        ...nextBusinessDraft,
        ...(hasAnyBusinessDoc ? {} : { certificateId: '' }),
      },
    });

    const access = resolveAccountAccess({
      merchant: syncedMerchant,
      adminVerified: typeof adminVerifiedFlag === 'boolean' ? adminVerifiedFlag : null,
      isSetupComplete: completion.isComplete,
    });

    return {
      ...completion,
      isAccountActive: access.isActive,
      accountMessage: access.message,
    };
  }, []);

  const syncProfileFromApi = useCallback(
    async (token: string, fallbackMerchant?: Merchant) => {
      if (profileSyncInFlightRef.current) {
        return profileSyncInFlightRef.current;
      }

      const syncPromise = (async () => {
        try {
          const response = await fetchUnifiedProfileRequest(token);
          const result = applyProfileData(response, fallbackMerchant);
          return { response, ...result };
        } catch (error) {
          const fallback: Merchant | null = fallbackMerchant || merchant;
          const result = getCompletionFromState({
            merchant: fallback,
            shop: merchantProfileSnapshot?.shop || merchantProfileSnapshot?.merchantShop || null,
            personalDocumentDraft,
            businessDocumentDraft,
          });
          return {
            response: null,
            ...result,
            isAccountActive: false,
            accountMessage: '',
          };
        }
      })();

      profileSyncInFlightRef.current = syncPromise;
      try {
        return await syncPromise;
      } finally {
        if (profileSyncInFlightRef.current === syncPromise) {
          profileSyncInFlightRef.current = null;
        }
      }
    },
    [
      applyProfileData,
      merchant,
      merchantProfileSnapshot,
      personalDocumentDraft,
      businessDocumentDraft,
    ],
  );

  const refreshMerchantProfile = useCallback(
    async (fallbackMerchant?: Merchant) => {
      if (!authToken) return null;
      return syncProfileFromApi(authToken, fallbackMerchant || merchant || undefined);
    },
    [authToken, merchant, syncProfileFromApi],
  );

  const setSession = useCallback(async (token: string, nextMerchant: Merchant) => {
    setAuthToken(token);
    setMerchant(nextMerchant);
    const result = await syncProfileFromApi(token, nextMerchant);
    setHasProfileSynced(true);
    syncFcmTokenWithServer(token).catch(() => {
      // Notification registration should not block auth.
    });
    return {
      isComplete: result?.isComplete ?? false,
      isProfileComplete: result?.isProfileComplete ?? false,
      nextRoute: result?.nextSetupRoute ?? null,
      isAccountActive: result?.isAccountActive ?? false,
      accountMessage: result?.accountMessage ?? '',
    };
  }, [syncProfileFromApi]);

  const clearSession = useCallback(async () => {
    sessionClearedRef.current = true;
    setAuthToken(null);
    setMerchant(null);
    setAdminVerified(null);
    setPersonalDocumentDraft(defaultPersonalDocumentDraft);
    setBusinessDocumentDraft(defaultBusinessDocumentDraft);
    setShopDraft(defaultShopDraft);
    setStoreBrandingDraft(defaultStoreBrandingDraft);
    setHasProfileSynced(false);
    setMerchantProfileSnapshot(null);
    await AsyncStorage.multiRemove([SESSION_KEY, STORAGE_KEY]);
  }, []);

  const updateMerchant = useCallback(async (nextMerchant: Merchant) => {
    setMerchant(nextMerchant);
  }, []);

  const savePersonalDocumentDraft = useCallback(async (draft: Partial<PersonalDocumentDraft>) => {
    setPersonalDocumentDraft((prev) => ({ ...prev, ...draft }));
  }, []);

  const saveBusinessDocumentDraft = useCallback(async (draft: Partial<BusinessDocumentDraft>) => {
    setBusinessDocumentDraft((prev) => ({ ...prev, ...draft }));
  }, []);

  const saveShopDraft = useCallback(async (draft: Partial<ShopDraft>) => {
    setShopDraft((prev) => ({ ...prev, ...draft }));
  }, []);

  const saveStoreBrandingDraft = useCallback(async (draft: Partial<StoreBrandingDraft>) => {
    setStoreBrandingDraft((prev) => ({ ...prev, ...draft }));
  }, []);
  useEffect(() => {
    if (!isHydrated || !authToken || hasProfileSynced) {
      return;
    }
    syncProfileFromApi(authToken).finally(() => setHasProfileSynced(true));
  }, [isHydrated, authToken, hasProfileSynced, syncProfileFromApi]);

  // The profile API may omit the category type. Resolve it once so every screen knows
  // whether this shop sells products or services.
  const { categoryId: shopCategoryId } = shopDraft;
  const isItemModeUnknown = resolveMerchantItemModeFromDraft(shopDraft) === 'unknown';
  useEffect(() => {
    if (!isHydrated || !authToken || !shopCategoryId || !isItemModeUnknown) {
      return;
    }
    let cancelled = false;
    fetchCategoriesRequest(authToken)
      .then((response) => {
        const match = (response?.categories || []).find((cat) => cat._id === shopCategoryId);
        const mode = normalizeItemMode(match?.type);
        if (cancelled || mode === 'unknown') return;
        setShopDraft((prev) => (prev.categoryId === shopCategoryId ? { ...prev, categoryType: mode } : prev));
      })
      .catch((error) => console.log('Failed to resolve shop category type', error));
    return () => {
      cancelled = true;
    };
  }, [isHydrated, authToken, shopCategoryId, isItemModeUnknown]);

  const {
    setupProgress,
    nextSetupRoute,
    nextBlueTickRoute,
    isComplete: isSetupComplete,
  } = getCompletionFromState({
    merchant,
    shop: merchantProfileSnapshot?.shop || merchantProfileSnapshot?.merchantShop || null,
    personalDocumentDraft,
    businessDocumentDraft,
  });

  const accountAccess = useMemo(
    () =>
      resolveAccountAccess({
        merchant,
        adminVerified,
        isSetupComplete,
      }),
    [merchant, adminVerified, isSetupComplete],
  );

  useEffect(() => {
    if (
      !isHydrated ||
      !authToken ||
      accountAccess.isActive ||
      accountAccess.gate === 'complete_profile'
    ) {
      setAccountSubmitGuard(null);
      return;
    }
    setAccountSubmitGuard({
      title: accountAccess.statusLabel || 'Account not active',
      message: accountAccess.message || 'Your account is not active yet.',
      gate: accountAccess.gate,
    });
  }, [accountAccess, authToken, isHydrated]);

  const value = useMemo<AppContextValue>(
    () => ({
      isHydrated,
      authToken,
      merchant,
      merchantProfileSnapshot,
      personalDocumentDraft,
      businessDocumentDraft,
      shopDraft,
      storeBrandingDraft,
      setupProgress,
      nextSetupRoute,
      nextBlueTickRoute,
      isSetupComplete,
      accountAccess,
      setSession,
      clearSession,
      updateMerchant,
      savePersonalDocumentDraft,
      saveBusinessDocumentDraft,
      saveShopDraft,
      saveStoreBrandingDraft,
      refreshMerchantProfile,
    }),
    [
      isHydrated,
      authToken,
      merchant,
      merchantProfileSnapshot,
      personalDocumentDraft,
      businessDocumentDraft,
      shopDraft,
      storeBrandingDraft,
      setupProgress,
      nextSetupRoute,
      nextBlueTickRoute,
      isSetupComplete,
      accountAccess,
      setSession,
      clearSession,
      updateMerchant,
      savePersonalDocumentDraft,
      saveBusinessDocumentDraft,
      saveShopDraft,
      saveStoreBrandingDraft,
      refreshMerchantProfile,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export const useAppContext = () => {
  const context = useContext(AppContext);

  if (!context) {
    throw new Error('useAppContext must be used within AppProvider');
  }

  return context;
};
