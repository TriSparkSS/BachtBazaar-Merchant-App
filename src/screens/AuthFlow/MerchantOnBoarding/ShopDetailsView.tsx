import React, { useEffect, useState } from 'react';
import {
    ActivityIndicator,
    StyleSheet,
    Text,
    View,
    TouchableOpacity,
    TextInput,
    ScrollView,
    Dimensions,
    Image,
} from 'react-native';
import ScreenSafeArea from '../../../components/ScreenSafeArea';
import ScreenFooter from '../../../components/ScreenFooter';
import { useStickyFooterScrollPadding } from '../../../helpers/safeArea';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import Feather from 'react-native-vector-icons/Feather';
import { colors, fonts, screenWidth } from '../../../helpers/styles';
import ScreenHeader from '../../../components/ScreenHeader';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { useAppContext } from '../../../context/AppContext';
import { appAlert } from '../../../services/dialogService';
import {
    fetchCategoriesRequest,
    fetchSubcategoriesRequest,
    Category,
    Subcategory,
} from '../../../services/merchantApi';
import {
    clearFieldError,
    formatMissingFieldsAlert,
    FORM_VALIDATION_COLORS,
    validateFieldChecks,
} from '../../../helpers/formValidationUtils';
import { isShopBusinessAddressComplete, resolveShopAreaLabel } from '../../../helpers/addressUtils';
import { runIfCanEditMerchant } from '../../../helpers/editRequest';
import { EDIT_WIZARD_PARAMS, isEditWizardRoute } from '../../../helpers/editWizard';
import { resolveSavedShopName } from '../../../helpers/shopDraftFields';
import EditWizardProgress from '../../../components/EditWizardProgress';

const { width } = Dimensions.get('window');

const ShopDetailsView = () => {
    const navigation = useNavigation<any>();
    const route = useRoute<any>();
    const { authToken, shopDraft, saveShopDraft, merchant, storeBrandingDraft, accountAccess, merchantProfileSnapshot } = useAppContext();
    const isWizard = isEditWizardRoute(route);
    const scrollBottomPadding = useStickyFooterScrollPadding();

    // State for categories
    const [selectedCategory, setSelectedCategory] = useState(shopDraft.category);
    const [selectedCategoryId, setSelectedCategoryId] = useState(shopDraft.categoryId);
    const [selectedSubCategories, setSelectedSubCategories] = useState<string[]>(
        Array.isArray(shopDraft.subCategories) && shopDraft.subCategories.length
            ? shopDraft.subCategories
            : (shopDraft.subCategory ? [shopDraft.subCategory] : []),
    );
    const [selectedSubCategoryIds, setSelectedSubCategoryIds] = useState<string[]>(
        Array.isArray(shopDraft.subCategoryIds) && shopDraft.subCategoryIds.length
            ? shopDraft.subCategoryIds
            : (shopDraft.subCategoryId ? [shopDraft.subCategoryId] : []),
    );
    const [shopName, setShopName] = useState(
        resolveSavedShopName(shopDraft, merchantProfileSnapshot?.shop, merchantProfileSnapshot?.merchantShop),
    );
    const [shopAddress, setShopAddress] = useState(shopDraft.address);
    const [shopAddress1, setShopAddress1] = useState(shopDraft.address1 || '');
    const [city, setCity] = useState(shopDraft.city);
    const [phone, setPhone] = useState(shopDraft.phone || merchant?.phone || '');
    const [selectedCoordinates, setSelectedCoordinates] = useState<{
        latitude: number;
        longitude: number;
    } | null>(
        typeof shopDraft.latitude === 'number' && typeof shopDraft.longitude === 'number'
            ? { latitude: shopDraft.latitude, longitude: shopDraft.longitude }
            : null,
    );
    const [categories, setCategories] = useState<Category[]>([]);
    const [subcategories, setSubcategories] = useState<Subcategory[]>([]);
    const [loadingCategories, setLoadingCategories] = useState(false);
    const [loadingSubcategories, setLoadingSubcategories] = useState(false);
    const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

    // Save typed fields as the merchant types. Map and premise photo buttons leave this screen
    // without pressing Continue, and the last step reads these values from shopDraft.
    const editedFieldsRef = React.useRef({ shopName: false, phone: false });
    const pendingDraftRef = React.useRef<{ shopName?: string; phone?: string }>({});
    const draftTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

    const flushTypedDraft = React.useCallback(() => {
        if (draftTimerRef.current) {
            clearTimeout(draftTimerRef.current);
            draftTimerRef.current = null;
        }
        const pending = pendingDraftRef.current;
        if (Object.keys(pending).length) {
            pendingDraftRef.current = {};
            void saveShopDraft(pending);
        }
    }, [saveShopDraft]);

    const queueTypedDraft = (patch: { shopName?: string; phone?: string }) => {
        pendingDraftRef.current = { ...pendingDraftRef.current, ...patch };
        if (draftTimerRef.current) {
            clearTimeout(draftTimerRef.current);
        }
        draftTimerRef.current = setTimeout(flushTypedDraft, 300);
    };

    useEffect(() => flushTypedDraft, [flushTypedDraft]);

    useEffect(() => {
        const loadCategories = async () => {
            if (!authToken) {
                return;
            }

            try {
                setLoadingCategories(true);
                const response = await fetchCategoriesRequest(authToken);
                setCategories(response.categories || []);

                if (!selectedCategoryId && !shopDraft.categoryId && response.categories?.length) {
                    const first = response.categories[0];
                    setSelectedCategory(first.label);
                    setSelectedCategoryId(first._id);
                    await saveShopDraft({
                        category: first.label,
                        categoryId: first._id,
                        categoryType: first.type || '',
                    });
                }
            } catch (error: any) {
                appAlert('Category error', error?.message || 'Unable to load categories right now.');
            } finally {
                setLoadingCategories(false);
            }
        };

        loadCategories();
    }, [authToken]);

    useEffect(() => {
        const loadSubcategories = async () => {
            if (!authToken || !selectedCategoryId) {
                setSubcategories([]);
                return;
            }

            try {
                setLoadingSubcategories(true);
                const response = await fetchSubcategoriesRequest(authToken, selectedCategoryId);
                const list = response?.subcategories || [];
                setSubcategories(list);

                if (!list.length) {
                    setSelectedSubCategories([]);
                    setSelectedSubCategoryIds([]);
                    await saveShopDraft({
                        subCategory: '',
                        subCategoryId: '',
                        subCategories: [],
                        subCategoryIds: [],
                        subCategoryType: '',
                    });
                    return;
                }

                const availableIds = new Set(list.map((item) => item._id).filter(Boolean));
                const normalizedIds = selectedSubCategoryIds.filter((id) => availableIds.has(id));
                const normalizedLabels = list
                    .filter((item) => normalizedIds.includes(item._id || ''))
                    .map((item) => item.label || item.name || item.value || '')
                    .filter(Boolean);

                if (normalizedIds.length !== selectedSubCategoryIds.length) {
                    setSelectedSubCategoryIds(normalizedIds);
                    setSelectedSubCategories(normalizedLabels);
                    await saveShopDraft({
                        subCategoryId: normalizedIds[0] || '',
                        subCategory: normalizedLabels[0] || '',
                        subCategoryIds: normalizedIds,
                        subCategories: normalizedLabels,
                        subCategoryType: (
                            list.find((item) => (item._id || '') === (normalizedIds[0] || ''))?.type || ''
                        ),
                    });
                }
            } catch (error: any) {
                setSubcategories([]);
                appAlert('Subcategory error', error?.message || 'Unable to load subcategories right now.');
            } finally {
                setLoadingSubcategories(false);
            }
        };

        loadSubcategories();
    }, [authToken, selectedCategoryId, selectedSubCategoryIds]);

    const syncLocalStateFromShopDraft = React.useCallback(() => {
        const nextShopName = resolveSavedShopName(
            shopDraft,
            merchantProfileSnapshot?.shop,
            merchantProfileSnapshot?.merchantShop,
        );
        // Never replace text the merchant has typed on this screen.
        if (nextShopName && !editedFieldsRef.current.shopName) {
            setShopName(nextShopName);
        }
        if (shopDraft.categoryId) {
            setSelectedCategoryId(shopDraft.categoryId);
        }
        if (shopDraft.category) {
            setSelectedCategory(shopDraft.category);
        }
        if (shopDraft.address) {
            setShopAddress(shopDraft.address);
        }
        if (shopDraft.address1) {
            setShopAddress1(shopDraft.address1);
        }
        if (shopDraft.city) {
            setCity(shopDraft.city);
        }
        if (shopDraft.phone && !editedFieldsRef.current.phone) {
            setPhone(shopDraft.phone);
        }
        if (typeof shopDraft.latitude === 'number' && typeof shopDraft.longitude === 'number') {
            setSelectedCoordinates({ latitude: shopDraft.latitude, longitude: shopDraft.longitude });
        }
        if (shopDraft.subCategoryIds?.length) {
            setSelectedSubCategoryIds(shopDraft.subCategoryIds);
        }
        if (shopDraft.subCategories?.length) {
            setSelectedSubCategories(shopDraft.subCategories);
        }
    }, [
        shopDraft.shopName,
        shopDraft.categoryId,
        shopDraft.category,
        shopDraft.address,
        shopDraft.address1,
        shopDraft.city,
        shopDraft.phone,
        shopDraft.latitude,
        shopDraft.longitude,
        shopDraft.subCategoryIds,
        shopDraft.subCategories,
        merchantProfileSnapshot,
    ]);

    useEffect(() => {
        syncLocalStateFromShopDraft();
    }, [syncLocalStateFromShopDraft]);

    useFocusEffect(
        React.useCallback(() => {
            syncLocalStateFromShopDraft();
        }, [syncLocalStateFromShopDraft]),
    );

    useEffect(() => {
        const params = route?.params || {};
        const selectedAddress = params.selectedAddress;
        const selectedCity = params.selectedCity;
        const selectedLatitude = params.selectedLatitude;
        const selectedLongitude = params.selectedLongitude;

        if (!selectedAddress && !selectedCity) {
            return;
        }

        if (selectedAddress) {
            setShopAddress(selectedAddress);
        }
        if (selectedCity) {
            setCity(selectedCity);
        }
        if (typeof selectedLatitude === 'number' && typeof selectedLongitude === 'number') {
            setSelectedCoordinates({
                latitude: selectedLatitude,
                longitude: selectedLongitude,
            });
        }

        saveShopDraft({
            ...(selectedAddress ? { address: selectedAddress } : {}),
            ...(selectedCity ? { city: selectedCity } : {}),
            ...(typeof selectedLatitude === 'number' ? { latitude: selectedLatitude } : {}),
            ...(typeof selectedLongitude === 'number' ? { longitude: selectedLongitude } : {}),
        });
    }, [route?.params?.selectedAddress, route?.params?.selectedCity, route?.params?.selectedLatitude, route?.params?.selectedLongitude]);

    const getCategoryFallbackIcon = (value: string) => {
        const key = (value || '').toLowerCase();
        if (key.includes('restaurant') || key.includes('food')) return 'silverware-fork-knife';
        if (key.includes('grocery') || key.includes('daily')) return 'cart-outline';
        if (key.includes('fashion') || key.includes('clothing')) return 'tshirt-crew-outline';
        if (key.includes('beauty') || key.includes('salon')) return 'face-woman-outline';
        if (key.includes('home') || key.includes('living')) return 'home-outline';
        if (key.includes('electronic') || key.includes('mobile')) return 'cellphone';
        if (key.includes('health') || key.includes('medical')) return 'heart-pulse';
        if (key.includes('fitness') || key.includes('wellness')) return 'dumbbell';
        if (key.includes('education') || key.includes('learning')) return 'school-outline';
        if (key.includes('automobile')) return 'car-outline';
        if (key.includes('pet')) return 'paw-outline';
        if (key.includes('gift')) return 'gift-outline';
        return 'shape-outline';
    };

    const Tag = ({ name, value, image, color, textColor, borderColor, isSelected, onPress }: any) => (
        <TouchableOpacity 
            onPress={onPress}
            style={[
                styles.tag, 
                { backgroundColor: color, borderColor: isSelected ? borderColor : 'transparent' },
                isSelected && { borderWidth: 1 }
            ]}
        >
            {image ? (
                <Image source={{ uri: image }} style={styles.categoryImage} resizeMode="contain" />
            ) : (
                <View style={styles.categoryIconFallback}>
                    <MaterialCommunityIcons name={getCategoryFallbackIcon(value)} size={18} color={textColor} />
                </View>
            )}
            <Text numberOfLines={2} style={[styles.tagText, { color: textColor }]}>{name}</Text>
        </TouchableOpacity>
    );

    const SubTag = ({ name, isSelected, onPress }: any) => (
        <TouchableOpacity 
            onPress={onPress}
            style={[
                styles.subTag, 
                isSelected ? styles.subTagSelected : styles.subTagUnselected
            ]}
        >
            <Text style={[styles.subTagText, isSelected ? styles.subTagTextSelected : styles.subTagTextUnselected]}>
                {name}
            </Text>
        </TouchableOpacity>
    );

    return (
        <ScreenSafeArea style={styles.container} edges={['top']}>
            {/* Header */}
            <ScreenHeader title={isWizard ? 'Store details' : 'Merchant Profile'} />

            <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={[styles.scrollContent, { paddingBottom: scrollBottomPadding }]}
            >
                {isWizard ? (
                    <EditWizardProgress step={2} />
                ) : (
                    <View style={styles.progressContainer}>
                        <View style={styles.progressTextRow}>
                            <Text style={styles.progressLabel}>Shop Details</Text>
                            <Text style={styles.stepLabel}>Step 2 of 3</Text>
                        </View>
                        <View style={styles.progressBarBg}>
                            <View style={[styles.progressBarFill, { width: '66%' }]} />
                        </View>
                    </View>
                )}

                {/* Content */}
                <View style={styles.content}>
                    <Text style={styles.title}>{isWizard ? 'Store details' : 'Tell us about your shop'}</Text>
                    <Text style={styles.subtitle}>
                        {isWizard
                            ? 'Update shop name, category and address. These stay on this phone until you submit at the last step.'
                            : 'Help customers find you by providing accurate information about your business.'}
                    </Text>

                    {/* Shop Name Card */}
                    <View style={styles.card}>
                        <Text style={styles.cardLabel}>Shop Name</Text>
                        <View style={[styles.inputContainer, fieldErrors.shopName && styles.inputError]}>
                            <MaterialCommunityIcons name="storefront-outline" size={20} color={colors.lightGray} />
                                <TextInput 
                                    style={styles.input} 
                                    placeholder="e.g. BachtBazaar Express"
                                    placeholderTextColor="#94A3B8"
                                    value={shopName}
                                    onChangeText={(value) => {
                                        editedFieldsRef.current.shopName = true;
                                        setShopName(value);
                                        queueTypedDraft({ shopName: value.trim() });
                                        if (value.trim()) {
                                            setFieldErrors((prev) => clearFieldError(prev, 'shopName'));
                                        }
                                    }}
                                />
                        </View>
                        {fieldErrors.shopName ? <Text style={styles.fieldErrorText}>{fieldErrors.shopName}</Text> : null}
                    </View>

                    {/* Category Selection Card */}
                    <View style={[styles.card, fieldErrors.categoryId && styles.cardError]}>
                        <Text style={styles.cardLabel}>Category</Text>
                        {loadingCategories ? (
                            <View style={styles.categoryLoader}>
                                <ActivityIndicator color={colors.primary} />
                                <Text style={styles.categoryLoaderText}>Loading categories...</Text>
                            </View>
                        ) : (
                            <View style={styles.tagsGrid}>
                                {categories.map((cat) => (
                                    <Tag 
                                        key={cat._id}
                                        name={cat.label}
                                        value={cat.value}
                                        image={cat.image}
                                        color={selectedCategoryId === cat._id ? '#EFF6FF' : '#F8FAFC'}
                                        textColor={selectedCategoryId === cat._id ? '#2563EB' : '#475569'}
                                        borderColor={selectedCategoryId === cat._id ? '#2563EB' : '#E2E8F0'}
                                        isSelected={selectedCategoryId === cat._id}
                                        onPress={() => {
                                            setSelectedCategory(cat.label);
                                            setSelectedCategoryId(cat._id);
                                            setSelectedSubCategoryIds([]);
                                            setSelectedSubCategories([]);
                                            setFieldErrors((prev) => clearFieldError(prev, 'categoryId'));
                                            requestAnimationFrame(() => {
                                                void saveShopDraft({
                                                    category: cat.label,
                                                    categoryId: cat._id,
                                                    categoryType: cat.type || '',
                                                    subCategoryId: '',
                                                    subCategory: '',
                                                    subCategoryIds: [],
                                                    subCategories: [],
                                                    subCategoryType: '',
                                                });
                                            });
                                        }}
                                    />
                                ))}
                            </View>
                        )}
                        {fieldErrors.categoryId ? <Text style={styles.fieldErrorText}>{fieldErrors.categoryId}</Text> : null}
                    </View>

                    {/* Sub Category Selection Card */}
                    <View style={styles.card}>
                        <Text style={styles.cardLabel}>Sub Category</Text>
                        {loadingSubcategories ? (
                            <View style={styles.categoryLoader}>
                                <ActivityIndicator color={colors.primary} />
                                <Text style={styles.categoryLoaderText}>Loading subcategories...</Text>
                            </View>
                        ) : (
                            <View style={styles.subTagsGrid}>
                                {subcategories.length ? (
                                    subcategories.map((sub) => {
                                        const subLabel = sub.label || sub.name || sub.value || 'Subcategory';
                                        return (
                                            <SubTag 
                                                key={sub._id}
                                                name={subLabel}
                                                isSelected={selectedSubCategoryIds.includes(sub._id || '')}
                                                onPress={() => {
                                                    const subId = sub._id || '';
                                                    const exists = selectedSubCategoryIds.includes(subId);
                                                    const nextIds = exists
                                                        ? selectedSubCategoryIds.filter((id) => id !== subId)
                                                        : [...selectedSubCategoryIds, subId];
                                                    const nextLabels = exists
                                                        ? selectedSubCategories.filter((name) => name !== subLabel)
                                                        : [...selectedSubCategories, subLabel];

                                                    setSelectedSubCategoryIds(nextIds);
                                                    setSelectedSubCategories(nextLabels);
                                                    requestAnimationFrame(() => {
                                                        void saveShopDraft({
                                                            subCategory: nextLabels[0] || '',
                                                            subCategoryId: nextIds[0] || '',
                                                            subCategories: nextLabels,
                                                            subCategoryIds: nextIds,
                                                            subCategoryType: sub.type || '',
                                                        });
                                                    });
                                                }}
                                            />
                                        );
                                    })
                                ) : (
                                    <Text style={styles.categoryLoaderText}>
                                        Select a category to view subcategories.
                                    </Text>
                                )}
                            </View>
                        )}
                    </View>

                    {/* Shop Address Card */}
                    <View style={[styles.card, fieldErrors.businessAddress && styles.cardError]}>
                        <Text style={styles.cardLabel}>Business Address</Text>
                        <Text style={styles.addressHint}>
                            Open the map, we will pin your current location. Search or drag the map to place the pin on your shop, then capture a premise photo from that spot.
                        </Text>
                        <TouchableOpacity
                            style={styles.mapSelectBtn}
                            onPress={() => navigation.navigate('MapPicker')}
                        >
                            <Feather name="map-pin" size={16} color={colors.primary} />
                            <Text style={styles.mapSelectText}>
                                {isShopBusinessAddressComplete({
                                    address: shopAddress || shopDraft.address,
                                    address1: shopAddress1 || shopDraft.address1,
                                    area: shopDraft.area,
                                    city: city || shopDraft.city,
                                    latitude: selectedCoordinates?.latitude ?? shopDraft.latitude,
                                    longitude: selectedCoordinates?.longitude ?? shopDraft.longitude,
                                })
                                    ? 'Change location on map'
                                    : 'Set Business Address'}
                            </Text>
                        </TouchableOpacity>

                        {isShopBusinessAddressComplete({
                            address: shopAddress || shopDraft.address,
                            address1: shopAddress1 || shopDraft.address1,
                            area: shopDraft.area,
                            city: city || shopDraft.city,
                            latitude: selectedCoordinates?.latitude ?? shopDraft.latitude,
                            longitude: selectedCoordinates?.longitude ?? shopDraft.longitude,
                        }) ? (
                            <View style={styles.addressSummary}>
                                <Text style={styles.addressSummaryTitle}>
                                    {resolveShopAreaLabel({
                                        area: shopDraft.area,
                                        address: shopAddress || shopDraft.address,
                                        address1: shopAddress1 || shopDraft.address1,
                                        city: city || shopDraft.city,
                                    }) || 'Business address'}
                                </Text>
                                <Text style={styles.addressSummaryLine}>{shopAddress}</Text>
                                {shopAddress1 ? <Text style={styles.addressSummaryLine}>{shopAddress1}</Text> : null}
                                <Text style={styles.addressSummaryMeta}>
                                    {[city, shopDraft.state, shopDraft.pincode].filter(Boolean).join(' · ')}
                                </Text>
                                <TouchableOpacity
                                    style={styles.photoCta}
                                    onPress={() => {
                                        try {
                                            navigation.navigate('StoreFrontPhoto');
                                        } catch {
                                            appAlert('Could not open photo', 'Please try again from Continue at the bottom.');
                                        }
                                    }}
                                    activeOpacity={0.85}
                                >
                                    <MaterialCommunityIcons name="camera-outline" size={16} color={colors.primaryDark} />
                                    <Text style={styles.photoCtaText}>Upload business premise photo</Text>
                                </TouchableOpacity>
                            </View>
                        ) : (
                            <Text style={[styles.addressEmpty, fieldErrors.businessAddress && styles.fieldErrorText]}>
                                No business address added yet.
                            </Text>
                        )}
                        {fieldErrors.businessAddress ? <Text style={styles.fieldErrorText}>{fieldErrors.businessAddress}</Text> : null}

                        {selectedCoordinates ? (
                            <Text style={styles.coordinatesText}>
                                Location: {selectedCoordinates.latitude.toFixed(5)}, {selectedCoordinates.longitude.toFixed(5)}
                            </Text>
                        ) : null}
                    </View>

                    {/* Phone Number Card */}
                    <View style={styles.card}>
                        <Text style={styles.cardLabel}>Phone Number</Text>
                        <View style={styles.phoneRow}>
                            <View style={styles.countryCodeBox}>
                                <Text style={styles.countryCodeText}>+91</Text>
                            </View>
                            <View style={[styles.inputContainer, { flex: 1, marginBottom: 0 }, fieldErrors.phone && styles.inputError]}>
                                <Feather name="phone" size={18} color={colors.lightGray} />
                                <TextInput 
                                    style={styles.input} 
                                    placeholder="98765 43210"
                                    placeholderTextColor="#94A3B8"
                                    keyboardType="numeric"
                                    value={phone}
                                    onChangeText={(value) => {
                                        editedFieldsRef.current.phone = true;
                                        setPhone(value);
                                        const digits = value.replace(/\D/g, '').slice(-10);
                                        if (digits.length === 10) {
                                            queueTypedDraft({ phone: digits });
                                            setFieldErrors((prev) => clearFieldError(prev, 'phone'));
                                        }
                                    }}
                                />
                            </View>
                        </View>
                        {fieldErrors.phone ? <Text style={styles.fieldErrorText}>{fieldErrors.phone}</Text> : null}
                    </View>

                </View>
            </ScrollView>

            <ScreenFooter absolute={false}>
                <TouchableOpacity 
                    style={styles.continueButton}
                    onPress={async () => {
                        if (!isWizard && !runIfCanEditMerchant(accountAccess, () => undefined)) {
                            return;
                        }
                        const normalizedPhone = phone.replace(/\D/g, '').slice(-10);
                        const addressSnapshot = {
                            address: shopAddress.trim() || shopDraft.address?.trim() || '',
                            address1: shopAddress1.trim() || shopDraft.address1?.trim() || '',
                            area: shopDraft.area?.trim() || '',
                            city: city.trim() || shopDraft.city?.trim() || '',
                            latitude: selectedCoordinates?.latitude ?? shopDraft.latitude,
                            longitude: selectedCoordinates?.longitude ?? shopDraft.longitude,
                        };
                        const validation = validateFieldChecks([
                            { key: 'shopName', label: 'Shop name', valid: Boolean(shopName.trim()) },
                            { key: 'categoryId', label: 'Category', valid: Boolean(selectedCategoryId) },
                            {
                                key: 'businessAddress',
                                label: 'Business address',
                                valid: isShopBusinessAddressComplete(addressSnapshot),
                            },
                            { key: 'city', label: 'City', valid: Boolean(city.trim()) },
                            {
                                key: 'phone',
                                label: 'Phone number',
                                valid: normalizedPhone.length === 10,
                                message: 'Phone number must be 10 digits',
                            },
                        ]);
                        if (!validation.isValid) {
                            setFieldErrors(validation.errors);
                            appAlert('Incomplete details', formatMissingFieldsAlert(validation.missingLabels));
                            return;
                        }
                        setFieldErrors({});
                        flushTypedDraft();

                        const nextShopDraft = {
                            shopName: shopName.trim(),
                            categoryId: selectedCategoryId,
                            category: selectedCategory,
                            categoryType: (categories.find((cat) => cat._id === selectedCategoryId)?.type || shopDraft.categoryType || ''),
                            subCategoryId: selectedSubCategoryIds[0] || '',
                            subCategory: selectedSubCategories[0] || '',
                            subCategoryIds: selectedSubCategoryIds,
                            subCategories: selectedSubCategories,
                            subCategoryType: (
                                subcategories.find((sub) => (sub._id || '') === (selectedSubCategoryIds[0] || ''))?.type ||
                                shopDraft.subCategoryType ||
                                ''
                            ),
                            address: addressSnapshot.address,
                            address1: addressSnapshot.address1 || addressSnapshot.address,
                            area: addressSnapshot.area || resolveShopAreaLabel(addressSnapshot),
                            city: addressSnapshot.city,
                            phone: normalizedPhone,
                            ...(selectedCoordinates
                                ? { latitude: selectedCoordinates.latitude, longitude: selectedCoordinates.longitude }
                                : typeof shopDraft.latitude === 'number' && typeof shopDraft.longitude === 'number'
                                  ? { latitude: shopDraft.latitude, longitude: shopDraft.longitude }
                                  : {}),
                        };
                        await saveShopDraft(nextShopDraft);
                        if (isWizard) {
                            navigation.navigate('FinalizingDetails', { ...EDIT_WIZARD_PARAMS, shopSnapshot: nextShopDraft });
                            return;
                        }
                        navigation.navigate(
                            storeBrandingDraft.storeFrontUploaded ? 'FinalizingDetails' : 'StoreFrontPhoto',
                            { shopSnapshot: nextShopDraft },
                        );
                    }}
                >
                    <Text style={styles.continueButtonText}>
                        {isWizard
                            ? 'Next: Store look'
                            : storeBrandingDraft.storeFrontUploaded
                              ? 'Continue to branding'
                              : 'Continue to Premise Photo'}
                    </Text>
                    <Feather name="arrow-right" size={20} color={colors.white} />
                </TouchableOpacity>
            </ScreenFooter>
        </ScreenSafeArea>
    );
};

export default ShopDetailsView;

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
    card: {
        backgroundColor: colors.white,
        borderRadius: 16,
        padding: 16,
        marginBottom: 16,
        borderWidth: 1,
        borderColor: '#F1F5F9',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 10,
        elevation: 2,
    },
    cardLabel: {
        fontSize: 13,
        fontWeight: '700',
        color: '#1B202D',
        marginBottom: 12,
    },
    cardError: {
        borderColor: FORM_VALIDATION_COLORS.errorBorder,
        borderWidth: 1,
    },
    inputError: {
        borderColor: FORM_VALIDATION_COLORS.errorBorder,
        borderWidth: 1,
    },
    fieldErrorText: {
        color: FORM_VALIDATION_COLORS.errorText,
        fontSize: 12,
        marginTop: 8,
        fontWeight: '600',
    },
    inputContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.white,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#F1F5F9',
        paddingHorizontal: 12,
        height: 48,
    },
    input: {
        flex: 1,
        marginLeft: 10,
        fontSize: 14,
        color: colors.black,
    },
    dropdownText: {
        flex: 1,
        marginLeft: 10,
        fontSize: 14,
        color: '#94A3B8',
    },
    tagsGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
    },
    categoryLoader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        paddingVertical: 8,
    },
    categoryLoaderText: {
        fontSize: 13,
        color: colors.lightGray,
    },
    tag: {
        flexDirection: 'row',
        alignItems: 'center',
        width: '48%',
        minHeight: 64,
        paddingVertical: 10,
        paddingHorizontal: 10,
        borderRadius: 12,
        gap: 8,
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    tagText: {
        fontSize: 12,
        fontWeight: '600',
        flex: 1,
        lineHeight: 16,
    },
    categoryImage: {
        width: 28,
        height: 28,
        borderRadius: 6,
        backgroundColor: '#E2E8F0',
    },
    categoryIconFallback: {
        width: 28,
        height: 28,
        borderRadius: 6,
        backgroundColor: '#EEF2F7',
        alignItems: 'center',
        justifyContent: 'center',
    },
    subTagsGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
    },
    subTag: {
        paddingVertical: 8,
        paddingHorizontal: 16,
        borderRadius: 20,
        borderWidth: 1,
    },
    subTagSelected: {
        backgroundColor: colors.primary,
        borderColor: colors.primary,
    },
    subTagUnselected: {
        backgroundColor: colors.white,
        borderColor: '#F1F5F9',
    },
    subTagText: {
        fontSize: 12,
        fontWeight: '600',
    },
    subTagTextSelected: {
        color: colors.white,
    },
    subTagTextUnselected: {
        color: '#334155',
    },
    phoneRow: {
        flexDirection: 'row',
        gap: 10,
    },
    countryCodeBox: {
        width: 60,
        height: 48,
        backgroundColor: colors.white,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#F1F5F9',
        alignItems: 'center',
        justifyContent: 'center',
    },
    countryCodeText: {
        fontSize: 14,
        fontWeight: '700',
        color: '#1B202D',
    },
    mapSelectBtn: {
        height: 40,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#93C5FD',
        backgroundColor: '#EFF6FF',
        alignItems: 'center',
        justifyContent: 'center',
        flexDirection: 'row',
        gap: 8,
        marginBottom: 12,
    },
    mapSelectText: {
        color: '#1D4ED8',
        fontSize: 13,
        fontWeight: '700',
    },
    addressHint: {
        fontSize: 12,
        color: colors.lightGray,
        lineHeight: 18,
        marginBottom: 10,
    },
    addressSummary: {
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: 12,
        padding: 12,
        backgroundColor: '#F8FAFC',
        gap: 4,
    },
    addressSummaryTitle: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
    addressSummaryLine: { fontSize: 13, color: '#475569', lineHeight: 18 },
    addressSummaryMeta: { fontSize: 12, color: '#64748B', marginTop: 4, fontWeight: '600' },
    photoCta: {
        marginTop: 10,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#EFF6FF',
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#BFDBFE',
        paddingVertical: 10,
        paddingHorizontal: 10,
    },
    photoCtaText: { fontSize: 13, fontWeight: '800', color: '#1D4ED8' },
    addressEmpty: { fontSize: 13, color: '#94A3B8', fontStyle: 'italic' },
    coordinatesText: {
        marginTop: 10,
        fontSize: 11,
        color: colors.lightGray,
    },
    continueButton: {
        backgroundColor: colors.primary,
        height: 56,
        borderRadius: 28,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 12,
        shadowColor: colors.primary,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
        elevation: 5,
    },
    continueButtonText: {
        color: colors.white,
        fontSize: 16,
        fontWeight: 'bold',
    },
});
