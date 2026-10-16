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
import { fetchUnifiedProfileRequest } from '../services/merchantApi';
import { syncFcmTokenWithServer } from '../services/pushNotificationService';
import { resolveShopAreaLabel } from '../helpers/addressUtils';
import { parseCoordinate } from '../helpers/deviceLocation';
import { toAbsoluteMediaUrl } from '../helpers/mediaUrl';
import { AccountAccessState, resolveAccountAccess, isInactiveMerchantStatus } from '../helpers/accountAccess';
import {
  getDocUploaded,
  getMissingBusinessDocOptions,
  hasAnyBusinessDocumentOnProfile,
  resolveBusinessDocTypeSelection,
  resolveProfileImageUri,
  resolveShopStoreFrontMedia,
} from '../helpers/profileDocumentUtils';

const STORAGE_KEY = 'merchant_app_state_v1';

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
  setSession: (token: string, merchant: Merchant) => Promise<{
    isComplete: boolean;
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
  };
};

const getCompletionFromState = ({
  merchant,
  personalDocumentDraft,
  businessDocumentDraft,
  shopDraft,
  storeBrandingDraft,
}: {
  merchant: Merchant | null;
  personalDocumentDraft: PersonalDocumentDraft;
  businessDocumentDraft: BusinessDocumentDraft;
  shopDraft: ShopDraft;
  storeBrandingDraft: StoreBrandingDraft;
}) => {
  const isProfileComplete = Boolean(merchant?.name && merchant?.gender && merchant?.city && merchant?.phone);
  const isPersonalDocsComplete = Boolean(personalDocumentDraft.uploaded);
  const isBusinessDocsComplete = Boolean(businessDocumentDraft.uploaded);
  const isStoreSetupComplete = Boolean(
    shopDraft.shopName &&
      shopDraft.categoryId &&
      shopDraft.address &&
      shopDraft.city &&
      shopDraft.phone &&
      storeBrandingDraft.description,
  );

  const completedSections = [
    isProfileComplete,
    isPersonalDocsComplete,
    isBusinessDocsComplete,
    isStoreSetupComplete,
  ].filter(Boolean).length;

  const setupProgress = Math.round((completedSections / 4) * 100);
  const nextSetupRoute = !isPersonalDocsComplete
    ? 'MerchantOnBoarding'
    : !isProfileComplete
      ? 'EditProfile'
      : !isBusinessDocsComplete
        ? 'BusinessDocumentation'
        : !isStoreSetupComplete
          ? 'ShopDetails'
          : null;

  return {
    setupProgress,
    nextSetupRoute,
    isComplete: Boolean(
      isProfileComplete &&
        isPersonalDocsComplete &&
        isBusinessDocsComplete &&
        isStoreSetupComplete,
    ),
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
  category: 'Restaurant',
  categoryType: '',
  subCategoryId: '',
  subCategory: 'Fast Food',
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

  useEffect(() => {
    let didHydrate = false;
    const hydrationFallback = setTimeout(() => {
      if (!didHydrate) {
        setIsHydrated(true);
      }
    }, 2500);

    const loadState = async () => {
      try {
        const storedState = await AsyncStorage.getItem(STORAGE_KEY);

        if (storedState) {
          const parsed = JSON.parse(storedState);
          setAuthToken(parsed.authToken || null);
          setMerchant(parsed.merchant || null);
          setPersonalDocumentDraft({ ...defaultPersonalDocumentDraft, ...(parsed.personalDocumentDraft || {}) });
          setBusinessDocumentDraft({ ...defaultBusinessDocumentDraft, ...(parsed.businessDocumentDraft || {}) });
          setShopDraft({ ...defaultShopDraft, ...(parsed.shopDraft || {}) });
          setStoreBrandingDraft({ ...defaultStoreBrandingDraft, ...(parsed.storeBrandingDraft || {}) });
        }
      } catch (error) {
        console.log('Failed to hydrate app state', error);
      } finally {
        didHydrate = true;
        clearTimeout(hydrationFallback);
        setIsHydrated(true);
      }
    };

    loadState();

    return () => {
      clearTimeout(hydrationFallback);
    };
  }, []);

  useEffect(() => {
    if (!isHydrated) {
      return;
    }

    const timer = setTimeout(() => {
      AsyncStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          authToken,
          merchant,
          personalDocumentDraft,
          businessDocumentDraft,
          shopDraft,
          storeBrandingDraft,
        }),
      ).catch((error) => console.log('Failed to persist app state', error));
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
    const hasAnyBusinessDoc =
      hasGst || hasTrade || hasShopRegistration || hasFssai || hasPanBusiness || hasAnyBusinessDocumentOnProfile(business);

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
        business?.panNumber ||
        '',
      uploadedFile: null,
      uploaded: hasAnyBusinessDoc,
    };

    const resolvedCategoryId = resolveIdValue(shop?.categoryId || shop?.category_id);
    const resolvedSubCategoryId = resolveIdValue(shop?.subCategoryId || shop?.subcategoryId || shop?.subcategory_id);

    let nextShopDraftSnapshot = defaultShopDraft;

    setShopDraft((prev) => {
      const nextShopDraft: ShopDraft = {
        ...prev,
        shopName: shop?.shopName || prev.shopName || '',
        categoryId: resolvedCategoryId || prev.categoryId || '',
        category: shop?.category || prev.category || defaultShopDraft.category,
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
      nextShopDraftSnapshot = nextShopDraft;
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
    });

    const completion = getCompletionFromState({
      merchant: syncedMerchant,
      personalDocumentDraft: nextPersonalDraft,
      businessDocumentDraft: {
        ...nextBusinessDraft,
        ...(hasAnyBusinessDoc ? {} : { certificateId: '' }),
      },
      shopDraft: nextShopDraftSnapshot,
      storeBrandingDraft: nextStoreBrandingDraft,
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
            personalDocumentDraft,
            businessDocumentDraft,
            shopDraft,
            storeBrandingDraft,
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
      personalDocumentDraft,
      businessDocumentDraft,
      shopDraft,
      storeBrandingDraft,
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
      nextRoute: result?.nextSetupRoute ?? null,
      isAccountActive: result?.isAccountActive ?? false,
      accountMessage: result?.accountMessage ?? '',
    };
  }, [syncProfileFromApi]);

  const clearSession = useCallback(async () => {
    setAuthToken(null);
    setMerchant(null);
    setAdminVerified(null);
    setPersonalDocumentDraft(defaultPersonalDocumentDraft);
    setBusinessDocumentDraft(defaultBusinessDocumentDraft);
    setShopDraft(defaultShopDraft);
    setStoreBrandingDraft(defaultStoreBrandingDraft);
    setHasProfileSynced(false);
    setMerchantProfileSnapshot(null);
    await AsyncStorage.removeItem(STORAGE_KEY);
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

  const { setupProgress, nextSetupRoute, isComplete: isSetupComplete } = getCompletionFromState({
    merchant,
    personalDocumentDraft,
    businessDocumentDraft,
    shopDraft,
    storeBrandingDraft,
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
