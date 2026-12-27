import React, { useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Modal,
    Platform,
    Pressable,
    StyleSheet,
    Text,
    View,
    ToastAndroid,
    TouchableOpacity,
    Image,
    TextInput,
    ScrollView,
    Dimensions,
} from 'react-native';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import ScreenSafeArea from '../../../components/ScreenSafeArea';
import DisplayableImage from '../../../components/DisplayableImage';
import BrandingMediaPreview from '../../../components/BrandingMediaPreview';
import { DEMO_PREMISE_PHOTO, DEMO_SHOP_BANNER, DEMO_SHOP_LOGO } from '../../../helpers/mediaPlaceholders';
import { toAbsoluteMediaUrl } from '../../../helpers/mediaUrl';
import ScreenFooter from '../../../components/ScreenFooter';
import { useStickyFooterScrollPadding } from '../../../helpers/safeArea';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import Feather from 'react-native-vector-icons/Feather';
import { colors, fonts } from '../../../helpers/styles';
import ScreenHeader from '../../../components/ScreenHeader';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { pick, types, isErrorWithCode, errorCodes } from '@react-native-documents/picker';
import { useAppContext } from '../../../context/AppContext';
import { asLocalUploadImageFile } from '../../../services/apiClient';
import { fetchShopHoursRequest, ShopOpeningHours, updateMerchantShopRequest, updateShopHoursRequest } from '../../../services/merchantApi';
import { appAlert } from '../../../services/dialogService';
import { preparePickedFileUnderOneMb } from '../../../helpers/imageCompression';
import {
    clearFieldError,
    formatMissingFieldsAlert,
    FORM_VALIDATION_COLORS,
    validateFieldChecks,
} from '../../../helpers/formValidationUtils';
import { isShopBusinessAddressComplete } from '../../../helpers/addressUtils';
import { mergeShopDraftWithProfile } from '../../../helpers/shopDraftFields';
import { clearEditWizard, EDIT_WIZARD_PARAMS, isEditWizardRoute, setWizardOpeningHours } from '../../../helpers/editWizard';
import { submitEditWizardUpdates } from '../../../helpers/submitEditWizard';
import { resetToMainStack } from '../../../helpers/setupNavigation';
import EditWizardProgress from '../../../components/EditWizardProgress';
import { getDocUploaded, hasAnyBusinessDocumentOnProfile } from '../../../helpers/profileDocumentUtils';
import { dateToApiTime, timeStringToDate } from '../../../helpers/deliveryTimeUtils';

const { width } = Dimensions.get('window');

type DayKey = keyof ShopOpeningHours;

const DAY_ORDER: Array<{ key: DayKey; label: string }> = [
    { key: 'monday', label: 'Monday' },
    { key: 'tuesday', label: 'Tuesday' },
    { key: 'wednesday', label: 'Wednesday' },
    { key: 'thursday', label: 'Thursday' },
    { key: 'friday', label: 'Friday' },
    { key: 'saturday', label: 'Saturday' },
    { key: 'sunday', label: 'Sunday' },
];

const FINALIZE_FIELD_LABELS: Record<string, string> = {
    shopName: 'Shop name',
    categoryId: 'Category',
    businessAddress: 'Business address',
    city: 'City',
    phone: 'Phone number',
    description: 'Store description',
    logo: 'Shop logo',
    banner: 'Shop banner',
    storeFront: 'Business premise photo',
};

const DEFAULT_OPENING_HOURS: ShopOpeningHours = {
    monday: { open: '09:00', close: '21:00', isClosed: false },
    tuesday: { open: '09:00', close: '21:00', isClosed: false },
    wednesday: { open: '09:00', close: '21:00', isClosed: false },
    thursday: { open: '09:00', close: '21:00', isClosed: false },
    friday: { open: '09:00', close: '22:00', isClosed: false },
    saturday: { open: '10:00', close: '23:00', isClosed: false },
    sunday: { isClosed: true },
};

const normalizeDay = (day: ShopOpeningHours[DayKey]) => ({
    open: day?.open || '09:00',
    close: day?.close || '21:00',
    isClosed: Boolean(day?.isClosed),
});

const isLocalMediaUri = (uri?: string) => /^(file:|content:)/i.test(String(uri || ''));

const resolveDraftMedia = (localFile: any, remoteUrl?: string) => {
    if (isLocalMediaUri(localFile?.uri)) {
        return localFile;
    }
    if (isLocalMediaUri(remoteUrl)) {
        return { uri: remoteUrl };
    }
    if (localFile?.uri) {
        return localFile;
    }
    if (remoteUrl) {
        return { uri: remoteUrl };
    }
    return null;
};

const formatDisplayTime = (time?: string) => {
    if (!time) {
        return '—';
    }
    const [hourText, minuteText] = time.split(':');
    const hour = Number(hourText);
    const minute = Number(minuteText);
    if (Number.isNaN(hour) || Number.isNaN(minute)) {
        return time;
    }
    const suffix = hour >= 12 ? 'PM' : 'AM';
    const hour12 = hour % 12 || 12;
    return `${String(hour12).padStart(2, '0')}:${String(minute).padStart(2, '0')} ${suffix}`;
};

const FinalizingDetailsView = () => {
    const navigation = useNavigation<any>();
    const route = useRoute<any>();
    const isWizard = isEditWizardRoute(route);
    const {
        authToken,
        merchant,
        shopDraft,
        storeBrandingDraft,
        saveStoreBrandingDraft,
        updateMerchant,
        personalDocumentDraft,
        businessDocumentDraft,
        merchantProfileSnapshot,
        refreshMerchantProfile,
    } = useAppContext();
    const resolvedShopDraft = mergeShopDraftWithProfile(
        shopDraft,
        merchantProfileSnapshot?.shop || merchantProfileSnapshot?.merchantShop || route.params?.shopSnapshot,
    );
    const personalFromProfile = merchantProfileSnapshot?.personalDocuments || {};
    const hasDocumentsAdded = Boolean(
        personalDocumentDraft.uploaded ||
            businessDocumentDraft.uploaded ||
            getDocUploaded(personalFromProfile.aadhaarImage) ||
            getDocUploaded(personalFromProfile.aadharImage) ||
            getDocUploaded(personalFromProfile.panImage) ||
            String(personalFromProfile.aadhaarNumber || personalFromProfile.aadharNumber || '').trim() ||
            String(personalFromProfile.panNumber || '').trim() ||
            hasAnyBusinessDocumentOnProfile(merchantProfileSnapshot?.businessDocuments),
    );

    const [logo, setLogo] = useState<any>(
        storeBrandingDraft.logo?.uri ? storeBrandingDraft.logo : storeBrandingDraft.logoUrl ? { uri: storeBrandingDraft.logoUrl } : null,
    );
    const [banner, setBanner] = useState<any>(
        storeBrandingDraft.banner?.uri ? storeBrandingDraft.banner : storeBrandingDraft.bannerUrl ? { uri: storeBrandingDraft.bannerUrl } : null,
    );
    const [storeFront, setStoreFront] = useState<any>(
        storeBrandingDraft.storeFrontImage?.uri
            ? storeBrandingDraft.storeFrontImage
            : storeBrandingDraft.storeFrontUrl
              ? { uri: storeBrandingDraft.storeFrontUrl }
              : null,
    );
    const [description, setDescription] = useState(storeBrandingDraft.description);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const scrollBottomPadding = useStickyFooterScrollPadding(isWizard ? 100 : 20);
    const [openingHours, setOpeningHours] = useState<ShopOpeningHours>(DEFAULT_OPENING_HOURS);
    const [loadingHours, setLoadingHours] = useState(false);
    const [isEditingHours, setIsEditingHours] = useState(false);
    const [isSavingHours, setIsSavingHours] = useState(false);
    const [hoursTimePicker, setHoursTimePicker] = useState<{ day: DayKey; field: 'open' | 'close' } | null>(null);
    const [hoursPickerDraft, setHoursPickerDraft] = useState(() => timeStringToDate('09:00'));
    const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
    const [showValidationBanner, setShowValidationBanner] = useState(false);
    const hasExistingLogo = Boolean(storeBrandingDraft.logoUploaded);
    const hasExistingBanner = Boolean(storeBrandingDraft.bannerUploaded);
    const hasExistingStoreFront = Boolean(storeBrandingDraft.storeFrontUploaded);

    useFocusEffect(
        React.useCallback(() => {
            const nextLogo = resolveDraftMedia(storeBrandingDraft.logo, storeBrandingDraft.logoUrl);
            if (nextLogo?.uri) {
                setLogo(nextLogo);
            }
            const nextBanner = resolveDraftMedia(storeBrandingDraft.banner, storeBrandingDraft.bannerUrl);
            if (nextBanner?.uri) {
                setBanner(nextBanner);
            }
            const nextStoreFront = resolveDraftMedia(
                storeBrandingDraft.storeFrontImage,
                storeBrandingDraft.storeFrontUrl,
            );
            if (nextStoreFront?.uri) {
                setStoreFront(nextStoreFront);
            }
            if (storeBrandingDraft.description) {
                setDescription(storeBrandingDraft.description);
            }
        }, [
            storeBrandingDraft.logo,
            storeBrandingDraft.logoUrl,
            storeBrandingDraft.banner,
            storeBrandingDraft.bannerUrl,
            storeBrandingDraft.storeFrontImage,
            storeBrandingDraft.storeFrontUrl,
            storeBrandingDraft.description,
        ]),
    );

    useEffect(() => {
        const loadHours = async () => {
            if (!authToken) {
                return;
            }
            try {
                setLoadingHours(true);
                const response = await fetchShopHoursRequest(authToken);
                const apiHours = response?.openingHours;
                if (!apiHours) {
                    return;
                }
                setOpeningHours({
                    monday: normalizeDay(apiHours.monday || DEFAULT_OPENING_HOURS.monday),
                    tuesday: normalizeDay(apiHours.tuesday || DEFAULT_OPENING_HOURS.tuesday),
                    wednesday: normalizeDay(apiHours.wednesday || DEFAULT_OPENING_HOURS.wednesday),
                    thursday: normalizeDay(apiHours.thursday || DEFAULT_OPENING_HOURS.thursday),
                    friday: normalizeDay(apiHours.friday || DEFAULT_OPENING_HOURS.friday),
                    saturday: normalizeDay(apiHours.saturday || DEFAULT_OPENING_HOURS.saturday),
                    sunday: normalizeDay(apiHours.sunday || DEFAULT_OPENING_HOURS.sunday),
                });
            } catch (error) {
                // keep defaults if API fails
            } finally {
                setLoadingHours(false);
            }
        };

        loadHours();
    }, [authToken]);

    const isValidTime = (value?: string) => /^([01]\d|2[0-3]):([0-5]\d)$/.test(value || '');

    const validateOpeningHours = () => {
        for (const dayInfo of DAY_ORDER) {
            const value = openingHours[dayInfo.key];
            if (value.isClosed) {
                continue;
            }
            if (!isValidTime(value.open) || !isValidTime(value.close)) {
                appAlert('Invalid time', `${dayInfo.label} must be in HH:MM format (24-hour), like 09:00 or 21:30.`);
                return false;
            }
        }
        return true;
    };

    const saveOpeningHours = async () => {
        if (!authToken) {
            appAlert('Session expired', 'Please log in again.');
            return false;
        }
        if (!validateOpeningHours()) {
            return false;
        }
        try {
            setIsSavingHours(true);
            await updateShopHoursRequest(authToken, openingHours);
            return true;
        } catch (error: any) {
            appAlert('Hours update failed', error?.message || 'Unable to update opening hours right now.');
            return false;
        } finally {
            setIsSavingHours(false);
        }
    };

    const pickLogo = async () => {
        try {
            const [file] = await pick({ type: [types.images], copyTo: 'cachesDirectory' });
            const pickedFile: any = file;
            const normalizedFile = { ...pickedFile, uri: pickedFile.fileCopyUri || pickedFile.uri };
            const preparedFile = await preparePickedFileUnderOneMb(
                normalizedFile,
                normalizedFile.name || `shop-logo-${Date.now()}.jpg`,
            );
            const nextLogo = { ...preparedFile, previewKey: Date.now() };
            setLogo(nextLogo);
            void saveStoreBrandingDraft({ logo: nextLogo, logoUrl: '' });
            setFieldErrors((prev) => clearFieldError(prev, 'logo'));
        } catch (err) {
            if (isErrorWithCode(err) && err.code === errorCodes.OPERATION_CANCELED) {
                // Cancelled
            } else {
                throw err;
            }
        }
    };

    const pickBanner = async () => {
        try {
            const [file] = await pick({ type: [types.images], copyTo: 'cachesDirectory' });
            const pickedFile: any = file;
            const normalizedFile = { ...pickedFile, uri: pickedFile.fileCopyUri || pickedFile.uri };
            const preparedFile = await preparePickedFileUnderOneMb(
                normalizedFile,
                normalizedFile.name || `shop-banner-${Date.now()}.jpg`,
            );
            const nextBanner = { ...preparedFile, previewKey: Date.now() };
            setBanner(nextBanner);
            void saveStoreBrandingDraft({ banner: nextBanner, bannerUrl: '' });
            setFieldErrors((prev) => clearFieldError(prev, 'banner'));
        } catch (err) {
            if (isErrorWithCode(err) && err.code === errorCodes.OPERATION_CANCELED) {
                // Cancelled
            } else {
                throw err;
            }
        }
    };

    const persistWizardFinalize = async () => {
        if (!authToken) {
            appAlert('Session expired', 'Please log in again.');
            return false;
        }

        const normalizedDescription = description.trim();
        const logoUri = (logo as any)?.uri;
        const bannerUri = (banner as any)?.uri;
        const storeFrontUri = (storeFront as any)?.uri;
        const fallbackPhone = resolvedShopDraft.phone || shopDraft.phone || merchant?.phone || '';
        const hasLogo = Boolean(logoUri) || hasExistingLogo;
        const hasBanner = Boolean(bannerUri) || hasExistingBanner;
        const hasStoreFront = Boolean(storeFrontUri) || hasExistingStoreFront;
        const normalizedPhone = String(fallbackPhone).replace(/\D/g, '').slice(-10);
        const validation = validateFieldChecks([
            { key: 'shopName', label: 'Shop name', valid: Boolean(resolvedShopDraft.shopName?.trim()) },
            { key: 'categoryId', label: 'Category', valid: Boolean(resolvedShopDraft.categoryId) },
            {
                key: 'businessAddress',
                label: 'Business address',
                valid: isShopBusinessAddressComplete(resolvedShopDraft),
            },
            { key: 'city', label: 'City', valid: Boolean(resolvedShopDraft.city?.trim()) },
            {
                key: 'phone',
                label: 'Phone number',
                valid: normalizedPhone.length === 10,
                message: 'Phone number must be 10 digits',
            },
            { key: 'description', label: 'Store description', valid: Boolean(normalizedDescription) },
            { key: 'logo', label: 'Shop logo', valid: hasLogo },
            { key: 'banner', label: 'Shop banner', valid: hasBanner },
            { key: 'storeFront', label: 'Business premise photo', valid: hasStoreFront },
        ]);

        if (!validation.isValid) {
            setFieldErrors(validation.errors);
            setShowValidationBanner(true);
            appAlert('Incomplete details', formatMissingFieldsAlert(validation.missingLabels));
            return false;
        }
        if (!validateOpeningHours()) {
            return false;
        }

        setFieldErrors({});
        setShowValidationBanner(false);
        await saveStoreBrandingDraft({
            logo,
            banner,
            storeFrontImage: storeFront,
            description: normalizedDescription,
        });
        setWizardOpeningHours(openingHours);
        return true;
    };

    const handleGoToDocuments = async () => {
        const saved = await persistWizardFinalize();
        if (!saved) {
            return;
        }
        navigation.navigate('MerchantOnBoarding', EDIT_WIZARD_PARAMS);
    };

    const handleSubmitWizardNow = async () => {
        const saved = await persistWizardFinalize();
        if (!saved || !authToken) {
            return;
        }
        try {
            setIsSubmitting(true);
            await submitEditWizardUpdates({
                token: authToken,
                merchantFallback: merchant,
                shopDraft: resolvedShopDraft,
                storeBrandingDraft: {
                    ...storeBrandingDraft,
                    logo,
                    banner,
                    storeFrontImage: storeFront,
                    description: description.trim(),
                },
                personalDocumentDraft,
                businessDocumentDraft,
            });
            clearEditWizard();
            await refreshMerchantProfile();
            appAlert('Details submitted', 'Your edited details were submitted together and are under review.');
            resetToMainStack();
        } catch (error: any) {
            appAlert('Save failed', error?.message || 'Unable to submit edited details right now.');
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleFinishSetup = async () => {
        if (isWizard) {
            await handleGoToDocuments();
            return;
        }
        if (!authToken) {
            appAlert('Session expired', 'Please log in again.');
            return;
        }

        const normalizedDescription = description.trim();
        const logoUri = (logo as any)?.uri;
        const bannerUri = (banner as any)?.uri;
        const storeFrontUri = (storeFront as any)?.uri;
        const fallbackPhone = resolvedShopDraft.phone || shopDraft.phone || merchant?.phone || '';
        const hasLogo = Boolean(logoUri) || hasExistingLogo;
        const hasBanner = Boolean(bannerUri) || hasExistingBanner;
        const hasStoreFront = Boolean(storeFrontUri) || hasExistingStoreFront;

        const normalizedPhone = String(fallbackPhone).replace(/\D/g, '').slice(-10);
        const validation = validateFieldChecks([
            { key: 'shopName', label: 'Shop name', valid: Boolean(resolvedShopDraft.shopName?.trim()) },
            { key: 'categoryId', label: 'Category', valid: Boolean(resolvedShopDraft.categoryId) },
            {
                key: 'businessAddress',
                label: 'Business address',
                valid: isShopBusinessAddressComplete(resolvedShopDraft),
            },
            { key: 'city', label: 'City', valid: Boolean(resolvedShopDraft.city?.trim()) },
            {
                key: 'phone',
                label: 'Phone number',
                valid: normalizedPhone.length === 10,
                message: 'Phone number must be 10 digits',
            },
            { key: 'description', label: 'Store description', valid: Boolean(normalizedDescription) },
            { key: 'logo', label: 'Shop logo', valid: hasLogo },
            { key: 'banner', label: 'Shop banner', valid: hasBanner },
            { key: 'storeFront', label: 'Business premise photo', valid: hasStoreFront },
        ]);

        if (!validation.isValid) {
            setFieldErrors(validation.errors);
            setShowValidationBanner(true);
            appAlert('Incomplete details', formatMissingFieldsAlert(validation.missingLabels));
            return;
        }

        setFieldErrors({});
        setShowValidationBanner(false);

        try {
            setIsSubmitting(true);
            await saveStoreBrandingDraft({ logo, banner, storeFrontImage: storeFront, description: normalizedDescription });

            const response = await updateMerchantShopRequest({
                token: authToken,
                shopName: resolvedShopDraft.shopName,
                categoryId: resolvedShopDraft.categoryId,
                address: resolvedShopDraft.address,
                address1: resolvedShopDraft.address1 || resolvedShopDraft.address,
                city: resolvedShopDraft.city,
                phone: fallbackPhone,
                description: normalizedDescription,
                latitude: shopDraft.latitude,
                longitude: shopDraft.longitude,
                logoImage: asLocalUploadImageFile(logo),
                shopBannerImage: asLocalUploadImageFile(banner),
                storeFrontImage: asLocalUploadImageFile(storeFront),
            });

            const isHoursSaved = await saveOpeningHours();
            if (!isHoursSaved) {
                return;
            }

            if (response?.merchant) {
                await updateMerchant(response.merchant);
            }

            if (Platform.OS === 'android') {
                ToastAndroid.show('Shop setup completed successfully', ToastAndroid.SHORT);
            } else {
                appAlert('Success', 'Shop setup completed successfully');
            }

            navigation.navigate('MainStack', {
                screen: 'BottomStack',
                params: {
                    screen: 'ProfileScreen',
                },
            });
        } catch (error: any) {
            appAlert('Shop update failed', error?.message || 'Unable to save shop details right now.');
        } finally {
            setIsSubmitting(false);
        }
    };

    const closeHoursTimePicker = () => {
        setHoursTimePicker(null);
    };

    const openHoursTimePicker = (dayKey: DayKey, field: 'open' | 'close') => {
        const current =
            openingHours[dayKey][field] || (field === 'close' ? '21:00' : '09:00');
        setHoursPickerDraft(timeStringToDate(current));
        setHoursTimePicker({ day: dayKey, field });
    };

    const applyHoursPickedTime = (date: Date) => {
        if (!hoursTimePicker) {
            return;
        }
        const nextValue = dateToApiTime(date);
        setOpeningHours((prev) => ({
            ...prev,
            [hoursTimePicker.day]: {
                ...prev[hoursTimePicker.day],
                [hoursTimePicker.field]: nextValue,
            },
        }));
        closeHoursTimePicker();
    };

    const handleHoursAndroidPickerChange = (event: DateTimePickerEvent, date?: Date) => {
        if (event.type === 'dismissed') {
            closeHoursTimePicker();
            return;
        }
        if (event.type === 'set' && date) {
            applyHoursPickedTime(date);
            return;
        }
        closeHoursTimePicker();
    };

    const hoursPickerTitle =
        hoursTimePicker?.field === 'close' ? 'Select closing time' : 'Select opening time';

    const OpeningHoursRow = ({ dayKey, day }: { dayKey: DayKey; day: string }) => (
        <View style={styles.hoursRow}>
            <Text style={styles.hoursDay}>{day}</Text>
            <TouchableOpacity
                disabled={!isEditingHours}
                style={[
                    styles.statusBadge,
                    { backgroundColor: openingHours[dayKey].isClosed ? '#F1F5F9' : '#EFF6FF' },
                ]}
                onPress={() => {
                    setOpeningHours((prev) => ({
                        ...prev,
                        [dayKey]: {
                            ...prev[dayKey],
                            isClosed: !prev[dayKey].isClosed,
                        },
                    }));
                }}
            >
                <Text style={[styles.statusText, { color: openingHours[dayKey].isClosed ? colors.lightGray : colors.primary }]}>
                    {openingHours[dayKey].isClosed ? 'Closed' : 'Open'}
                </Text>
            </TouchableOpacity>

            {isEditingHours && !openingHours[dayKey].isClosed ? (
                <TouchableOpacity
                    style={styles.hoursTimeInput}
                    activeOpacity={0.85}
                    onPress={() => openHoursTimePicker(dayKey, 'open')}
                >
                    <Text style={styles.hoursTimeInputText} numberOfLines={1}>
                        {formatDisplayTime(openingHours[dayKey].open)}
                    </Text>
                </TouchableOpacity>
            ) : (
                <Text style={styles.hoursTime}>
                    {openingHours[dayKey].isClosed ? '—' : formatDisplayTime(openingHours[dayKey].open)}
                </Text>
            )}

            {isEditingHours && !openingHours[dayKey].isClosed ? (
                <TouchableOpacity
                    style={styles.hoursTimeInput}
                    activeOpacity={0.85}
                    onPress={() => openHoursTimePicker(dayKey, 'close')}
                >
                    <Text style={styles.hoursTimeInputText} numberOfLines={1}>
                        {formatDisplayTime(openingHours[dayKey].close)}
                    </Text>
                </TouchableOpacity>
            ) : (
                <Text style={styles.hoursTime}>
                    {openingHours[dayKey].isClosed ? '—' : formatDisplayTime(openingHours[dayKey].close)}
                </Text>
            )}
        </View>
    );

    return (
        <ScreenSafeArea style={styles.container} edges={['top']}>
            {/* Header */}
            <ScreenHeader title={isWizard ? 'Store look' : 'Store Setup'} />

            <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={[styles.scrollContent, { paddingBottom: scrollBottomPadding }]}
            >
                {isWizard ? (
                    <EditWizardProgress step={3} />
                ) : (
                    <View style={styles.progressContainer}>
                        <View style={styles.progressTextRow}>
                            <Text style={styles.progressLabel}>Finalizing Details</Text>
                            <Text style={styles.stepLabel}>Step 3 of 3</Text>
                        </View>
                        <View style={styles.progressBarBg}>
                            <View style={[styles.progressBarFill, { width: '100%' }]} />
                        </View>
                    </View>
                )}

                {/* Content */}
                <View style={styles.content}>
                    <Text style={styles.title}>{isWizard ? 'Store look and hours' : 'Finalizing Details'}</Text>
                    <Text style={styles.subtitle}>
                        {isWizard
                            ? 'Update logo, banner, storefront photo and opening hours. Next you can add or edit documents, or submit these store changes now.'
                            : 'Help customers recognize your brand by uploading your visual identity and setting your availability.'}
                    </Text>

                    {showValidationBanner && Object.keys(fieldErrors).length > 0 ? (
                        <View style={styles.validationBanner}>
                            <MaterialCommunityIcons name="alert-circle-outline" size={20} color={FORM_VALIDATION_COLORS.errorText} />
                            <Text style={styles.validationBannerText}>
                                {formatMissingFieldsAlert(
                                    Object.keys(fieldErrors).map((key) => FINALIZE_FIELD_LABELS[key] || key),
                                )}
                            </Text>
                        </View>
                    ) : null}

                    {(fieldErrors.shopName ||
                        fieldErrors.categoryId ||
                        fieldErrors.businessAddress ||
                        fieldErrors.city ||
                        fieldErrors.phone) ? (
                        <View style={[styles.sectionCard, styles.shopDraftErrorCard]}>
                            <Text style={styles.shopDraftErrorTitle}>Shop details incomplete</Text>
                            <Text style={styles.shopDraftErrorSub}>
                                Go back to Shop Details and fill in the highlighted items.
                            </Text>
                            {fieldErrors.shopName ? <Text style={styles.fieldErrorText}>• Shop name</Text> : null}
                            {fieldErrors.categoryId ? <Text style={styles.fieldErrorText}>• Category</Text> : null}
                            {fieldErrors.businessAddress ? <Text style={styles.fieldErrorText}>• Business address</Text> : null}
                            {fieldErrors.city ? <Text style={styles.fieldErrorText}>• City</Text> : null}
                            {fieldErrors.phone ? <Text style={styles.fieldErrorText}>• Phone number</Text> : null}
                            <TouchableOpacity
                                style={styles.fixShopBtn}
                                onPress={() => navigation.navigate('ShopDetails')}
                            >
                                <Text style={styles.fixShopBtnText}>Edit shop details</Text>
                            </TouchableOpacity>
                        </View>
                    ) : null}

                    {/* Logo Upload Section */}
                    <View style={[styles.sectionCard, fieldErrors.logo && styles.sectionCardError]}>
                        <Text style={styles.sectionLabel}>Upload Shop Logo</Text>
                        <View style={styles.logoContainer}>
                            <View style={styles.logoCircle}>
                                {logo?.uri ? (
                                    <DisplayableImage
                                        key={String(logo.previewKey || logo.uri)}
                                        uri={toAbsoluteMediaUrl(logo.uri)}
                                        style={styles.logoImage}
                                        resizeMode="contain"
                                    />
                                ) : (
                                    <Image 
                                        source={{ uri: 'https://cdn-icons-png.flaticon.com/512/3135/3135715.png' }} 
                                        style={styles.logoImage} 
                                        resizeMode="contain"
                                    />
                                )}
                            </View>
                            {!logo && hasExistingLogo ? (
                                <Text style={[styles.uploadHint, { color: '#15803d', marginTop: 8 }]}>Logo already uploaded</Text>
                            ) : null}
                            <Text style={styles.uploadHint}>Recommended: 500×500px PNG or JPG</Text>
                            <TouchableOpacity style={styles.uploadButton} onPress={pickLogo}>
                                <Feather name="info" size={16} color="#3B82F6" />
                                <Text style={styles.uploadButtonText}>{hasExistingLogo ? 'Change logo' : 'Upload logo here'}</Text>
                            </TouchableOpacity>
                        </View>
                        {fieldErrors.logo ? <Text style={styles.fieldErrorText}>{fieldErrors.logo}</Text> : null}
                    </View>

                    {!hasExistingStoreFront ? (
                        <View style={[styles.sectionCard, { marginTop: 20 }, fieldErrors.storeFront && styles.sectionCardError]}>
                            <Text style={styles.sectionLabel}>Business Premise Photo</Text>
                            <TouchableOpacity
                                style={[styles.bannerUploadBox, fieldErrors.storeFront && styles.uploadBoxError]}
                                onPress={() => navigation.navigate('StoreFrontPhoto')}
                            >
                                {storeFront?.uri ? (
                                    <BrandingMediaPreview
                                        uri={storeFront.uri}
                                        demoSource={DEMO_PREMISE_PHOTO}
                                        imageStyle={styles.bannerImage}
                                        containerStyle={styles.bannerImage}
                                        demoCaption="Sample shop front"
                                    />
                                ) : (
                                    <BrandingMediaPreview
                                        demoSource={DEMO_PREMISE_PHOTO}
                                        imageStyle={styles.bannerImage}
                                        containerStyle={styles.bannerImage}
                                        demoCaption="Tap to capture your shop front"
                                    />
                                )}
                            </TouchableOpacity>
                            <Text style={[styles.uploadHint, { textAlign: 'center', marginTop: 10 }]}>
                                Captured with GPS location from your shop front
                            </Text>
                            {fieldErrors.storeFront ? <Text style={styles.fieldErrorText}>{fieldErrors.storeFront}</Text> : null}
                        </View>
                    ) : hasExistingStoreFront ? (
                        <View style={[styles.sectionCard, { marginTop: 20 }]}>
                            <Text style={styles.sectionLabel}>Business Premise Photo</Text>
                            <View style={styles.bannerUploadBox}>
                                <BrandingMediaPreview
                                    uri={storeFront?.uri}
                                    demoSource={DEMO_PREMISE_PHOTO}
                                    imageStyle={styles.bannerImage}
                                    containerStyle={styles.bannerImage}
                                    demoCaption={
                                        storeFront?.uri ? 'Premise photo on profile' : 'Sample preview — photo saved on server'
                                    }
                                />
                            </View>
                            <Text style={[styles.uploadHint, { textAlign: 'center', marginTop: 10, color: '#15803d' }]}>
                                Premise photo already on your profile
                            </Text>
                        </View>
                    ) : null}

                    {/* Banner Upload Section */}
                    <View style={[styles.sectionCard, { marginTop: 20 }, fieldErrors.banner && styles.sectionCardError]}>
                        <Text style={styles.sectionLabel}>Upload Shop Banner</Text>
                        <TouchableOpacity style={[styles.bannerUploadBox, fieldErrors.banner && styles.uploadBoxError]} onPress={pickBanner}>
                            {banner?.uri ? (
                                <BrandingMediaPreview
                                    key={String(banner.previewKey || banner.uri)}
                                    uri={banner.uri}
                                    demoSource={DEMO_SHOP_BANNER}
                                    imageStyle={styles.bannerImage}
                                    containerStyle={styles.bannerImage}
                                    demoCaption="Sample banner"
                                />
                            ) : (
                                <BrandingMediaPreview
                                    demoSource={DEMO_SHOP_BANNER}
                                    imageStyle={styles.bannerImage}
                                    containerStyle={styles.bannerImage}
                                    demoCaption={hasExistingBanner ? 'Banner on profile' : 'Tap to add banner'}
                                />
                            )}
                        </TouchableOpacity>
                        <Text style={[styles.uploadHint, { textAlign: 'center', marginTop: 10 }]}>Recommended: 1200×400px</Text>
                        {fieldErrors.banner ? <Text style={styles.fieldErrorText}>{fieldErrors.banner}</Text> : null}

                        <View style={styles.divider} />

                        <Text style={styles.guidelineLabel}>BANNER GUIDELINES</Text>
                        <View style={styles.guidelineCard}>
                            <Image 
                                source={{ uri: 'https://images.unsplash.com/photo-1441986300917-64674bd600d8?w=100' }} 
                                style={styles.guidelineImg} 
                                resizeMode="contain"
                            />
                            <MaterialCommunityIcons name="checkbox-marked" size={20} color="#10B981" />
                            <View>
                                <Text style={styles.guidelineTitle}>Use full shop view</Text>
                                <Text style={styles.guidelineSub}>(1200px xx-wide)</Text>
                            </View>
                        </View>
                        <View style={styles.guidelineCard}>
                            <Image 
                                source={{ uri: 'https://images.unsplash.com/photo-1472851294608-062f824d29cc?w=100' }} 
                                style={styles.guidelineImg} 
                                resizeMode="contain"
                            />
                            <MaterialCommunityIcons name="checkbox-marked" size={20} color="#10B981" />
                            <View>
                                <Text style={styles.guidelineTitle}>Use landscape photo</Text>
                                <Text style={styles.guidelineSub}>(1200px xx-wide)</Text>
                            </View>
                        </View>

                        <Text style={styles.comparisonLabel}>BEFORE <Text style={{ color: colors.lightGray }}>vs</Text> AFTER</Text>
                        <View style={styles.comparisonRow}>
                            <View style={styles.compareItem}>
                                <View style={styles.compareImgBox}>
                                    <Image 
                                        source={{ uri: 'https://images.unsplash.com/photo-1567401893414-76b7b1e5a7a5?w=200' }} 
                                        style={styles.compareImg} 
                                        resizeMode="contain"
                                    />
                                    <View style={[styles.compareBadge, { backgroundColor: '#EF4444' }]}>
                                        <Feather name="x" size={12} color="white" />
                                    </View>
                                </View>
                                <View style={styles.compareLabelRow}>
                                    <MaterialCommunityIcons name="cancel" size={14} color="#EF4444" />
                                    <Text style={styles.compareLabelText}>Blurry / Zoomed image</Text>
                                </View>
                            </View>
                            <View style={styles.compareItem}>
                                <View style={styles.compareImgBox}>
                                    <Image 
                                        source={{ uri: 'https://images.unsplash.com/photo-1441986300917-64674bd600d8?w=200' }} 
                                        style={styles.compareImg} 
                                        resizeMode="contain"
                                    />
                                    <View style={[styles.compareBadge, { backgroundColor: '#10B981' }]}>
                                        <Feather name="check" size={12} color="white" />
                                    </View>
                                </View>
                                <View style={styles.compareLabelRow}>
                                    <MaterialCommunityIcons name="check-circle-outline" size={14} color="#10B981" />
                                    <Text style={styles.compareLabelText}>Clear full shop image</Text>
                                </View>
                            </View>
                        </View>

                        <TouchableOpacity style={styles.viewExampleBtn}>
                            <Text style={styles.viewExampleText}>View Example</Text>
                        </TouchableOpacity>
                    </View>

                    {/* Store Description Section */}
                    <View style={[styles.descriptionCard, fieldErrors.description && styles.sectionCardError]}>
                        <Text style={styles.sectionLabel}>Store Description</Text>
                        <View style={[styles.descInputBox, fieldErrors.description && styles.descInputBoxError]}>
                            <TextInput 
                                style={styles.descInput} 
                                placeholder="Tell your customers about your shop, the products you sell, and your brand story..."
                                multiline
                                value={description}
                                onChangeText={(value) => {
                                    setDescription(value);
                                    if (value.trim()) {
                                        setFieldErrors((prev) => clearFieldError(prev, 'description'));
                                    }
                                }}
                            />
                        </View>
                        {fieldErrors.description ? <Text style={styles.fieldErrorText}>{fieldErrors.description}</Text> : null}
                    </View>

                    {/* Opening Hours Section */}
                    <View style={styles.hoursHeader}>
                        <Feather name="clock" size={18} color={colors.primary} />
                        <Text style={styles.hoursHeaderText}>Opening Hours</Text>
                    </View>
                    <View style={styles.hoursTable}>
                        <View style={styles.tableHeader}>
                            <Text style={[styles.tableHeaderText, { width: '25%' }]}>Day</Text>
                            <Text style={[styles.tableHeaderText, { width: '25%' }]}>Status</Text>
                            <Text style={[styles.tableHeaderText, { width: '25%' }]}>Opening{"\n"}Time</Text>
                            <Text style={[styles.tableHeaderText, { width: '25%' }]}>Closing{"\n"}Time</Text>
                        </View>
                        {loadingHours ? (
                            <View style={styles.hoursLoading}>
                                <ActivityIndicator color={colors.primary} />
                            </View>
                        ) : (
                            DAY_ORDER.map((item) => <OpeningHoursRow key={item.key} dayKey={item.key} day={item.label} />)
                        )}

                        <TouchableOpacity
                            style={styles.editHoursBtn}
                            onPress={async () => {
                                if (!isEditingHours) {
                                    setIsEditingHours(true);
                                    return;
                                }
                                if (isWizard) {
                                    if (validateOpeningHours()) {
                                        setWizardOpeningHours(openingHours);
                                        setIsEditingHours(false);
                                    }
                                    return;
                                }
                                const isSaved = await saveOpeningHours();
                                if (isSaved) {
                                    setIsEditingHours(false);
                                }
                            }}
                            disabled={isSavingHours || loadingHours}
                        >
                            <MaterialCommunityIcons name="calendar-edit" size={16} color={colors.primary} />
                            <Text style={styles.editHoursText}>
                                {isSavingHours ? 'Saving...' : isEditingHours ? 'Save Opening Hours' : 'Edit Opening Hours'}
                            </Text>
                        </TouchableOpacity>
                    </View>

                    {/* Final Support Banner */}
                    <View style={styles.supportBanner}>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.supportTitle}>Need help with documents?</Text>
                            <Text style={styles.supportSub}>Connect with our merchant support team to understand the verification process better.</Text>
                            <TouchableOpacity style={styles.contactBtn} onPress={() => navigation.navigate('HelpCenterScreen')}>
                                <Text style={styles.contactBtnText}>Contact Support</Text>
                                <Feather name="external-link" size={14} color={colors.primary} />
                            </TouchableOpacity>
                        </View>
                        <View style={styles.supportMascot}>
                             <MaterialCommunityIcons name="headset" size={40} color={colors.primary} style={{ opacity: 0.2 }} />
                        </View>
                    </View>
                </View>
            </ScrollView>

            <ScreenFooter>
                <TouchableOpacity 
                    style={styles.finishBtn}
                    onPress={handleFinishSetup}
                    disabled={isSubmitting}
                >
                    {isSubmitting ? (
                        <ActivityIndicator color={colors.white} />
                    ) : (
                        <Text style={styles.finishBtnText}>
                            {isWizard
                                ? hasDocumentsAdded
                                    ? 'Edit documents'
                                    : 'Add documents'
                                : 'Finish Setup'}
                        </Text>
                    )}
                </TouchableOpacity>
                {isWizard ? (
                    <TouchableOpacity
                        style={styles.secondaryFinishBtn}
                        onPress={handleSubmitWizardNow}
                        disabled={isSubmitting}
                    >
                        <Text style={styles.secondaryFinishBtnText}>
                            {hasDocumentsAdded ? 'Submit all changes now' : 'Submit without documents'}
                        </Text>
                    </TouchableOpacity>
                ) : null}
                <Text style={styles.termsText}>
                    {isWizard
                        ? hasDocumentsAdded
                            ? 'Documents are already on your profile. Edit them, or submit store changes now.'
                            : 'Documents are optional. Add them next, or submit store changes without them.'
                        : 'By finishing, you agree to our Merchant Terms of Service'}
                </Text>
            </ScreenFooter>

            {Platform.OS === 'android' && hoursTimePicker ? (
                <DateTimePicker
                    value={hoursPickerDraft}
                    mode="time"
                    is24Hour
                    display="default"
                    onChange={handleHoursAndroidPickerChange}
                />
            ) : null}

            {Platform.OS === 'ios' ? (
                <Modal
                    visible={Boolean(hoursTimePicker)}
                    transparent
                    animationType="slide"
                    onRequestClose={closeHoursTimePicker}
                >
                    <Pressable style={styles.hoursPickerBackdrop} onPress={closeHoursTimePicker} />
                    <View style={styles.hoursPickerSheet}>
                        <View style={styles.hoursPickerHeader}>
                            <TouchableOpacity onPress={closeHoursTimePicker} hitSlop={12}>
                                <Text style={styles.hoursPickerActionMuted}>Cancel</Text>
                            </TouchableOpacity>
                            <Text style={styles.hoursPickerTitle}>{hoursPickerTitle}</Text>
                            <TouchableOpacity onPress={() => applyHoursPickedTime(hoursPickerDraft)} hitSlop={12}>
                                <Text style={styles.hoursPickerAction}>Done</Text>
                            </TouchableOpacity>
                        </View>
                        <DateTimePicker
                            value={hoursPickerDraft}
                            mode="time"
                            is24Hour
                            display="spinner"
                            themeVariant="light"
                            onChange={(_event, date) => {
                                if (date) {
                                    setHoursPickerDraft(date);
                                }
                            }}
                        />
                    </View>
                </Modal>
            ) : null}
        </ScreenSafeArea>
    );
};

export default FinalizingDetailsView;

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#fff',
    },
    scrollContent: {
        paddingBottom: 40,
    },
    progressContainer: {
        paddingHorizontal: 20,
        paddingVertical: 15,
    },
    progressTextRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginBottom: 8,
    },
    progressLabel: {
        fontSize: 14,
        color: colors.primary,
        fontWeight: '600',
    },
    stepLabel: {
        fontSize: 12,
        color: colors.lightGray,
    },
    progressBarBg: {
        height: 6,
        backgroundColor: '#DBEAFE',
        borderRadius: 3,
    },
    progressBarFill: {
        height: 6,
        backgroundColor: colors.primary,
        borderRadius: 3,
    },
    content: {
        paddingHorizontal: 20,
    },
    title: {
        fontSize: 22,
        fontWeight: '700',
        color: colors.black,
        marginTop: 10,
        marginBottom: 8,
    },
    subtitle: {
        fontSize: 13,
        color: colors.lightGray,
        lineHeight: 18,
        marginBottom: 25,
    },
    sectionCard: {
        backgroundColor: '#F3F4F640',
        borderRadius: 20,
        padding: 20,
        borderWidth: 1,
        borderColor: '#F1F5F9',
    },
    sectionLabel: {
        fontSize: 13,
        fontWeight: '700',
        color: '#1B202D',
        marginBottom: 15,
    },
    logoContainer: {
        alignItems: 'center',
    },
    logoCircle: {
        width: 120,
        height: 120,
        borderRadius: 60,
        backgroundColor: '#F1F5F9',
        overflow: 'hidden',
        borderWidth: 2,
        borderColor: '#E2E8F0',
        marginBottom: 12,
    },
    logoImage: {
        width: '100%',
        height: '100%',
    },
    uploadHint: {
        fontSize: 10,
        color: colors.lightGray,
        marginBottom: 15,
    },
    uploadButton: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#F0F7FF',
        paddingVertical: 10,
        paddingHorizontal: 25,
        borderRadius: 12,
        gap: 8,
    },
    uploadButtonText: {
        fontSize: 13,
        fontWeight: '600',
        color: '#3B82F6',
    },
    bannerUploadBox: {
        height: 120,
        borderRadius: 12,
        backgroundColor: '#F1F5F9',
        borderWidth: 1,
        borderColor: '#CBD5E1',
        borderStyle: 'dashed',
        overflow: 'hidden',
    },
    bannerPlaceholder: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
    },
    bannerPlaceholderText: {
        fontSize: 10,
        fontWeight: 'bold',
        color: colors.darkGray,
    },
    bannerImage: {
        width: '100%',
        height: '100%',
    },
    divider: {
        height: 1,
        backgroundColor: '#F1F5F9',
        marginVertical: 20,
    },
    guidelineLabel: {
        fontSize: 10,
        fontWeight: 'bold',
        color: colors.darkGray,
        marginBottom: 12,
    },
    guidelineCard: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.white,
        borderRadius: 12,
        padding: 10,
        marginBottom: 12,
        borderWidth: 1,
        borderColor: '#F1F5F9',
        gap: 12,
    },
    guidelineImg: {
        width: 60,
        height: 40,
        borderRadius: 6,
    },
    guidelineTitle: {
        fontSize: 12,
        fontWeight: '700',
        color: '#1B202D',
    },
    guidelineSub: {
        fontSize: 10,
        color: colors.lightGray,
    },
    comparisonLabel: {
        fontSize: 10,
        fontWeight: 'bold',
        color: '#1B202D',
        marginTop: 15,
        marginBottom: 12,
    },
    comparisonRow: {
        flexDirection: 'row',
        gap: 12,
    },
    compareItem: {
        flex: 1,
    },
    compareImgBox: {
        height: 100,
        borderRadius: 12,
        overflow: 'hidden',
        marginBottom: 8,
    },
    compareImg: {
        width: '100%',
        height: '100%',
    },
    compareBadge: {
        position: 'absolute',
        top: 8,
        left: 8,
        width: 22,
        height: 22,
        borderRadius: 11,
        alignItems: 'center',
        justifyContent: 'center',
    },
    compareLabelRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    compareLabelText: {
        fontSize: 9,
        color: colors.lightGray,
        fontWeight: '500',
    },
    viewExampleBtn: {
        backgroundColor: '#F1F5F9',
        paddingVertical: 12,
        borderRadius: 10,
        alignItems: 'center',
        marginTop: 20,
    },
    viewExampleText: {
        fontSize: 13,
        fontWeight: '700',
        color: colors.darkGray,
    },
    descriptionCard: {
        backgroundColor: '#F3F4F640',
        borderRadius: 20,
        padding: 16,
        marginTop: 25,
        marginBottom: 25,
    },
    validationBanner: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 8,
        backgroundColor: FORM_VALIDATION_COLORS.errorBannerBg,
        borderWidth: 1,
        borderColor: FORM_VALIDATION_COLORS.errorBannerBorder,
        borderRadius: 12,
        padding: 12,
        marginBottom: 16,
    },
    validationBannerText: {
        flex: 1,
        fontSize: 13,
        color: FORM_VALIDATION_COLORS.errorText,
        lineHeight: 18,
        fontWeight: '600',
    },
    shopDraftErrorCard: {
        borderColor: FORM_VALIDATION_COLORS.errorBorder,
        borderWidth: 1,
        backgroundColor: '#FFF7F7',
        marginBottom: 16,
    },
    shopDraftErrorTitle: {
        fontSize: 15,
        fontWeight: '700',
        color: FORM_VALIDATION_COLORS.errorText,
        marginBottom: 4,
    },
    shopDraftErrorSub: {
        fontSize: 13,
        color: '#64748B',
        marginBottom: 8,
    },
    fixShopBtn: {
        alignSelf: 'flex-start',
        marginTop: 8,
        paddingVertical: 8,
        paddingHorizontal: 12,
        borderRadius: 8,
        backgroundColor: '#EFF6FF',
    },
    fixShopBtnText: {
        color: colors.primary,
        fontWeight: '700',
        fontSize: 13,
    },
    sectionCardError: {
        borderWidth: 1,
        borderColor: FORM_VALIDATION_COLORS.errorBorder,
    },
    uploadBoxError: {
        borderWidth: 2,
        borderColor: FORM_VALIDATION_COLORS.errorBorder,
    },
    descInputBoxError: {
        borderWidth: 1,
        borderColor: FORM_VALIDATION_COLORS.errorBorder,
    },
    fieldErrorText: {
        color: FORM_VALIDATION_COLORS.errorText,
        fontSize: 12,
        marginTop: 6,
        fontWeight: '600',
    },
    descInputBox: {
        backgroundColor: '#E5E7EB60',
        borderRadius: 12,
        padding: 12,
        minHeight: 120,
    },
    descInput: {
        fontSize: 13,
        color: colors.black,
        textAlignVertical: 'top',
        lineHeight: 18,
    },
    hoursHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 15,
    },
    hoursHeaderText: {
        fontSize: 16,
        fontWeight: 'bold',
        color: '#1B202D',
        marginLeft: 8,
    },
    hoursTable: {
        backgroundColor: '#F3F4F640',
        borderRadius: 16,
        padding: 12,
    },
    tableHeader: {
        flexDirection: 'row',
        paddingBottom: 12,
        borderBottomWidth: 1,
        borderBottomColor: '#F1F5F9',
        marginBottom: 8,
    },
    tableHeaderText: {
        fontSize: 11,
        fontWeight: 'bold',
        color: colors.lightGray,
        textAlign: 'center',
    },
    hoursRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 10,
    },
    hoursDay: {
        width: '25%',
        fontSize: 12,
        fontWeight: '700',
        color: '#1B202D',
    },
    statusBadge: {
        width: '20%',
        paddingVertical: 4,
        borderRadius: 10,
        alignItems: 'center',
        marginHorizontal: '2.5%',
    },
    statusText: {
        fontSize: 10,
        fontWeight: 'bold',
    },
    hoursTime: {
        width: '25%',
        fontSize: 11,
        color: colors.lightGray,
        textAlign: 'center',
    },
    hoursTimeInput: {
        width: '25%',
        backgroundColor: colors.white,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: 8,
        paddingVertical: 8,
        paddingHorizontal: 6,
        alignItems: 'center',
        justifyContent: 'center',
    },
    hoursTimeInputText: {
        fontSize: 11,
        fontWeight: '700',
        color: colors.darkGray,
        textAlign: 'center',
    },
    hoursPickerBackdrop: {
        flex: 1,
        backgroundColor: 'rgba(15, 23, 42, 0.35)',
    },
    hoursPickerSheet: {
        backgroundColor: colors.white,
        paddingBottom: 24,
        borderTopLeftRadius: 18,
        borderTopRightRadius: 18,
    },
    hoursPickerHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 14,
        borderBottomWidth: 1,
        borderBottomColor: '#E2E8F0',
    },
    hoursPickerTitle: {
        fontSize: 14,
        fontWeight: '800',
        color: '#1B202D',
    },
    hoursPickerAction: {
        fontSize: 14,
        fontWeight: '800',
        color: colors.primary,
    },
    hoursPickerActionMuted: {
        fontSize: 14,
        fontWeight: '700',
        color: '#64748B',
    },
    hoursLoading: {
        paddingVertical: 16,
        alignItems: 'center',
        justifyContent: 'center',
    },
    editHoursBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#F9FAFB',
        paddingVertical: 12,
        borderRadius: 10,
        marginTop: 10,
        gap: 8,
    },
    editHoursText: {
        fontSize: 13,
        fontWeight: '700',
        color: colors.primary,
    },
    docsSummaryHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 30,
        marginBottom: 15,
    },
    recommendedBadge: {
        backgroundColor: '#E2E8F0',
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 6,
    },
    recommendedText: {
        fontSize: 9,
        fontWeight: 'bold',
        color: '#64748B',
    },
    docList: {
        gap: 12,
    },
    docMiniCard: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.white,
        borderRadius: 12,
        padding: 12,
        borderWidth: 1,
        borderColor: '#F1F5F9',
        gap: 12,
    },
    docIconBox: {
        width: 36,
        height: 36,
        backgroundColor: '#F8FAFC',
        borderRadius: 8,
        alignItems: 'center',
        justifyContent: 'center',
    },
    docTitle: {
        fontSize: 13,
        fontWeight: '700',
        color: '#1B202D',
    },
    docSub: {
        fontSize: 10,
        color: colors.lightGray,
    },
    supportBanner: {
        backgroundColor: '#F0FDF430',
        borderRadius: 20,
        padding: 20,
        flexDirection: 'row',
        marginTop: 30,
        borderWidth: 1,
        borderColor: '#DCFCE730',
    },
    supportTitle: {
        fontSize: 15,
        fontWeight: 'bold',
        color: colors.primary,
        marginBottom: 6,
    },
    supportSub: {
        fontSize: 12,
        color: '#4B5563',
        lineHeight: 18,
        marginBottom: 15,
    },
    contactBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    contactBtnText: {
        fontSize: 13,
        fontWeight: 'bold',
        color: colors.primary,
    },
    supportMascot: {
        justifyContent: 'center',
        marginLeft: 10,
    },
    finishBtn: {
        backgroundColor: colors.primary,
        height: 56,
        borderRadius: 28,
        alignItems: 'center',
        justifyContent: 'center',
        shadowColor: colors.primary,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
        elevation: 5,
        marginBottom: 15,
    },
    finishBtnText: {
        color: colors.white,
        fontSize: 16,
        fontWeight: 'bold',
    },
    secondaryFinishBtn: {
        height: 48,
        borderRadius: 24,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1.5,
        borderColor: colors.primary,
        marginBottom: 12,
        backgroundColor: '#fff',
    },
    secondaryFinishBtnText: {
        color: colors.primary,
        fontSize: 14,
        fontWeight: '800',
    },
    termsText: {
        fontSize: 10,
        color: colors.lightGray,
        textAlign: 'center',
    },
});
