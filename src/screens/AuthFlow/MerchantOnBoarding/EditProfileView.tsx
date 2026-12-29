import React, { useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    StyleSheet,
    Text,
    View,
    TouchableOpacity,
    TextInput,
    ScrollView,
    Dimensions,
    Platform
} from 'react-native';
import ScreenSafeArea from '../../../components/ScreenSafeArea';
import DisplayableImage from '../../../components/DisplayableImage';
import { useSafeBottomPadding } from '../../../helpers/safeArea';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import Feather from 'react-native-vector-icons/Feather';
import { colors, fonts, screenWidth } from '../../../helpers/styles';
import ScreenHeader from '../../../components/ScreenHeader';
import { useNavigation, useRoute } from '@react-navigation/native';
import { pickCompressedImage } from '../../../helpers/imageCompression';
import { useAppContext } from '../../../context/AppContext';
import { submitMerchantEditRequest, updateMerchantProfileRequest } from '../../../services/merchantApi';
import { editRequestStatusMessage } from '../../../helpers/editRequest';
import { EDIT_WIZARD_PARAMS, isEditWizardRoute, setWizardPersonalDraft } from '../../../helpers/editWizard';
import EditWizardProgress from '../../../components/EditWizardProgress';
import { appAlert } from '../../../services/dialogService';
import { toAbsoluteMediaUrl } from '../../../helpers/mediaUrl';
import { resolveProfileImageUri } from '../../../helpers/profileDocumentUtils';
import {
    clearFieldError,
    FORM_VALIDATION_COLORS,
    validateFieldChecks,
} from '../../../helpers/formValidationUtils';

const { width } = Dimensions.get('window');

const resolveImageUri = (value: any): string | null => {
    if (!value) return null;
    if (typeof value === 'string') return value;
    if (typeof value?.uri === 'string') return value.uri;
    if (typeof value?.url === 'string') return value.url;
    if (typeof value?.path === 'string') return value.path;
    return null;
};

type InputCardProps = {
    label: string;
    value: string;
    onChangeText: (value: string) => void;
    icon: 'mail' | 'phone' | 'map-pin' | 'user-orange' | 'user-blue';
    isLocked?: boolean;
    isDropdown?: boolean;
    onPress?: () => void;
    hasError?: boolean;
    errorMessage?: string;
    keyboardType?: 'default' | 'email-address' | 'phone-pad';
    autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
};

const InputCard = ({
    label,
    value,
    onChangeText,
    icon,
    isLocked = false,
    isDropdown = false,
    onPress,
    hasError = false,
    errorMessage,
    keyboardType = 'default',
    autoCapitalize = 'sentences',
}: InputCardProps) => (
    <View>
    <TouchableOpacity
        style={[styles.card, hasError && styles.cardError]}
        activeOpacity={isDropdown ? 0.8 : 1}
        onPress={onPress}
        disabled={!isDropdown}
    >
        <View style={styles.iconContainer}>
            {icon === 'mail' ? (
                <Feather name="mail" size={20} color={colors.blue} />
            ) : icon === 'phone' ? (
                <Feather name="smartphone" size={20} color={colors.blue} />
            ) : icon === 'map-pin' ? (
                <Feather name="map-pin" size={20} color={colors.primary} />
            ) : (
                <Feather name="user" size={20} color={isDropdown ? colors.blue : colors.primary} />
            )}
        </View>
        <View style={styles.inputContent}>
            <Text style={styles.inputLabel}>{label}</Text>
            <TextInput
                style={styles.input}
                value={value}
                onChangeText={onChangeText}
                editable={!isLocked && !isDropdown}
                placeholder={`Enter ${label.toLowerCase()}`}
                keyboardType={keyboardType}
                autoCapitalize={autoCapitalize}
            />
        </View>
        {isLocked && (
            <Feather name="lock" size={16} color="#CBD5E1" />
        )}
        {isDropdown && (
            <Feather name="chevron-down" size={20} color="#94A3B8" />
        )}
    </TouchableOpacity>
    {errorMessage ? <Text style={styles.fieldErrorText}>{errorMessage}</Text> : null}
    </View>
);

const EditProfileView = () => {
    const navigation = useNavigation<any>();
    const route = useRoute<any>();
    const {
        authToken,
        merchant,
        merchantProfileSnapshot,
        updateMerchant,
        accountAccess,
        isSetupComplete,
        refreshMerchantProfile,
    } = useAppContext();
    const isEditMode = route.params?.mode === 'edit';
    const isWizard = isEditWizardRoute(route);
    const needsEditRequest = isSetupComplete && !accountAccess.canEditProfile;
    const [isRequestingEdit, setIsRequestingEdit] = useState(false);

    // State for fields
    const [fullName, setFullName] = useState(merchant?.name || '');
    const [mobileNumber, setMobileNumber] = useState(merchant?.phone || '');
    const [email, setEmail] = useState(merchant?.email || '');
    const [city, setCity] = useState(merchant?.city || '');
    const [gender, setGender] = useState(merchant?.gender || 'Male');
    const [existingProfileImageUri, setExistingProfileImageUri] = useState('');
    const [newProfileImage, setNewProfileImage] = useState<any>(null);
    const [isSaving, setIsSaving] = useState(false);
    const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
    const scrollBottomPadding = useSafeBottomPadding(40);

    useEffect(() => {
        if (merchant?.name) {
            setFullName(merchant.name.trim());
        }
        if (merchant?.phone) {
            setMobileNumber(merchant.phone.replace(/\D/g, '').slice(-10) || merchant.phone);
        }
        if (merchant?.email) {
            setEmail(merchant.email);
        }
        if (merchant?.city) {
            setCity(merchant.city);
        }
        if (merchant?.gender) {
            const normalized = merchant.gender.charAt(0).toUpperCase() + merchant.gender.slice(1).toLowerCase();
            setGender(normalized);
        }
    }, [merchant?.name, merchant?.phone, merchant?.email, merchant?.city, merchant?.gender]);

    useEffect(() => {
        const remoteUri =
            resolveProfileImageUri(merchant?.profileImage) ||
            resolveProfileImageUri(merchantProfileSnapshot?.merchant?.profileImage) ||
            resolveProfileImageUri(merchantProfileSnapshot?.profileImage) ||
            toAbsoluteMediaUrl(resolveImageUri(merchant?.profileImage) || '');
        if (remoteUri) {
            setExistingProfileImageUri(remoteUri);
        }
    }, [merchant?.profileImage, merchantProfileSnapshot?.profileImage, merchantProfileSnapshot?.merchant?.profileImage]);

    const profileImageUri = useMemo(() => {
        if (newProfileImage?.uri) {
            return toAbsoluteMediaUrl(resolveImageUri(newProfileImage) || '');
        }
        return existingProfileImageUri;
    }, [existingProfileImageUri, newProfileImage]);

    const pickProfileImage = async () => {
        try {
            const picked = await pickCompressedImage('gallery', `profile-${Date.now()}.jpg`);
            if (!picked?.uri) {
                return;
            }
            setNewProfileImage(picked);
            setFieldErrors((prev) => clearFieldError(prev, 'profileImage'));
        } catch (err) {
            appAlert('Image failed', 'Unable to select profile image right now.');
        }
    };

    const handleRequestEdit = async () => {
        if (!authToken) {
            appAlert('Session expired', 'Please log in again.');
            return;
        }
        try {
            setIsRequestingEdit(true);
            await submitMerchantEditRequest(authToken);
            if (merchant) {
                await updateMerchant({
                    ...merchant,
                    editRequestStatus: 'pending',
                    editRequest: { ...(merchant.editRequest || {}), status: 'pending' },
                });
            }
            await refreshMerchantProfile();
            appAlert(
                'Edit request sent',
                'Your request is waiting for admin review. After it is allowed, you can edit personal details, store details, and documents.',
            );
        } catch (error: any) {
            appAlert('Request failed', error?.message || 'Unable to send edit request right now.');
        } finally {
            setIsRequestingEdit(false);
        }
    };

    const handleSaveChanges = async () => {
        if (!authToken) {
            appAlert('Session expired', 'Please log in again.');
            return;
        }
        if (needsEditRequest) {
            appAlert(
                'Editing locked',
                editRequestStatusMessage({ status: accountAccess.editRequestStatus }),
            );
            return;
        }

        const normalizedPhone = mobileNumber.replace(/\D/g, '').slice(-10);
        const trimmedEmail = email.trim();
        const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        const validation = validateFieldChecks([
            {
                key: 'profileImage',
                label: 'Profile image',
                valid: Boolean(profileImageUri),
                message: 'Profile image is missing',
            },
            { key: 'fullName', label: 'Full name', valid: Boolean(fullName.trim()) },
            {
                key: 'phone',
                label: 'Mobile number',
                valid: normalizedPhone.length === 10,
                message: 'Mobile number must be 10 digits',
            },
            {
                key: 'email',
                label: 'Email',
                valid: Boolean(trimmedEmail) && emailPattern.test(trimmedEmail),
                message: !trimmedEmail ? 'Email is missing' : 'Please enter a valid email address',
            },
            { key: 'city', label: 'City', valid: Boolean(city.trim()) },
            { key: 'gender', label: 'Gender', valid: Boolean(gender.trim()) },
        ]);
        if (!validation.isValid) {
            setFieldErrors(validation.errors);
            appAlert('Incomplete details', Object.values(validation.errors).join('\n'));
            return;
        }
        setFieldErrors({});

        if (isWizard) {
            setWizardPersonalDraft({
                name: fullName.trim(),
                gender,
                city: city.trim(),
                phone: normalizedPhone,
                email: email.trim(),
                profileImage: newProfileImage,
            });
            if (merchant) {
                await updateMerchant({
                    ...merchant,
                    name: fullName.trim(),
                    gender: gender.toLowerCase(),
                    city: city.trim(),
                    phone: normalizedPhone,
                    email: email.trim(),
                });
            }
            navigation.navigate('ShopDetails', EDIT_WIZARD_PARAMS);
            return;
        }

        try {
            setIsSaving(true);
            const response = await updateMerchantProfileRequest({
                token: authToken,
                name: fullName,
                gender: gender.toLowerCase(),
                city,
                phone: normalizedPhone,
                email,
                profileImage: newProfileImage,
            });
            await updateMerchant(response.merchant);
            if (isSetupComplete || isEditMode) {
                appAlert(
                    'Profile updated',
                    accountAccess.canEditProfile
                        ? 'Your profile is inactive while you edit. Features work again after admin verifies your changes.'
                        : 'Profile saved.',
                );
                if (navigation.canGoBack()) {
                    navigation.goBack();
                }
                return;
            }
            navigation.navigate('ShopDetails');
        } catch (error: any) {
            appAlert('Profile update failed', error?.message || 'Unable to update profile right now.');
        } finally {
            setIsSaving(false);
        }
    };

    const handleGenderPress = () => {
        const options = ['Male', 'Female', 'Other'];
        const currentIndex = options.indexOf(gender);
        const nextIndex = currentIndex === -1 ? 0 : (currentIndex + 1) % options.length;
        setGender(options[nextIndex]);
    };

    return (
        <ScreenSafeArea style={styles.container} edges={['top']}>
            <ScreenHeader title={isWizard ? 'Your details' : 'Edit Profile'} />

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={[styles.scrollContent, { paddingBottom: scrollBottomPadding }]}>
                {isWizard ? <EditWizardProgress step={1} /> : null}
                {/* Profile Image Section */}
                <View style={styles.avatarSection}>
                    <View style={styles.avatarWrapper}>
                        {profileImageUri ? (
                            <DisplayableImage
                                uri={profileImageUri}
                                style={[styles.avatar, fieldErrors.profileImage ? styles.avatarError : null]}
                                containerStyle={styles.avatar}
                                resizeMode="cover"
                            />
                        ) : (
                            <View style={[styles.avatar, styles.avatarPlaceholder, fieldErrors.profileImage ? styles.avatarError : null]}>
                                <MaterialCommunityIcons name="account-circle-outline" size={72} color="#CBD5E1" />
                            </View>
                        )}
                        <TouchableOpacity
                            style={styles.editBadge}
                            onPress={pickProfileImage}
                            disabled={needsEditRequest}
                        >
                            <MaterialCommunityIcons name="pencil" size={16} color={colors.white} />
                        </TouchableOpacity>
                    </View>
                    {fieldErrors.profileImage ? (
                        <Text style={styles.avatarErrorText}>{fieldErrors.profileImage}</Text>
                    ) : null}
                    <Text style={styles.memberSince}>NearEt Merchant member</Text>
                </View>

                {!isSetupComplete && !isWizard ? (
                    <View style={styles.lockBanner}>
                        <MaterialCommunityIcons name="storefront-outline" size={18} color="#9A3412" />
                        <Text style={styles.lockBannerText}>
                            New account: save your personal details, then you go straight to store information. Shop is not created until you finish that page.
                        </Text>
                    </View>
                ) : null}

                {isSetupComplete ? (
                    <View style={styles.lockBanner}>
                        <MaterialCommunityIcons
                            name={accountAccess.canEditProfile ? 'pencil-lock-open' : 'lock-outline'}
                            size={18}
                            color="#9A3412"
                        />
                        <Text style={styles.lockBannerText}>
                            {isWizard
                                ? 'Go page by page. Nothing is sent until you submit on the last Business documents page.'
                                : accountAccess.canEditProfile
                                ? 'Admin has allowed editing. You can update personal details, store details, and documents.'
                                : editRequestStatusMessage({ status: accountAccess.editRequestStatus })}
                        </Text>
                    </View>
                ) : null}

                {/* Form Fields */}
                <View style={styles.formContainer}>
                    <InputCard
                        label="FULL NAME"
                        value={fullName}
                        onChangeText={(value) => {
                            setFullName(value);
                            if (value.trim()) setFieldErrors((prev) => clearFieldError(prev, 'fullName'));
                        }}
                        icon="user-orange"
                        isLocked={needsEditRequest}
                        hasError={Boolean(fieldErrors.fullName)}
                        errorMessage={fieldErrors.fullName}
                    />
                    <InputCard
                        label="MOBILE NUMBER"
                        value={mobileNumber}
                        onChangeText={(value) => {
                            setMobileNumber(value);
                            if (value.replace(/\D/g, '').slice(-10).length === 10) {
                                setFieldErrors((prev) => clearFieldError(prev, 'phone'));
                            }
                        }}
                        icon="phone"
                        isLocked={needsEditRequest}
                        hasError={Boolean(fieldErrors.phone)}
                        errorMessage={fieldErrors.phone}
                    />
                    <InputCard
                        label="EMAIL ADDRESS"
                        value={email}
                        onChangeText={(value) => {
                            setEmail(value);
                            if (value.trim()) setFieldErrors((prev) => clearFieldError(prev, 'email'));
                        }}
                        icon="mail"
                        isLocked={needsEditRequest}
                        keyboardType="email-address"
                        autoCapitalize="none"
                        hasError={Boolean(fieldErrors.email)}
                        errorMessage={fieldErrors.email}
                    />
                    <InputCard
                        label="CITY"
                        value={city}
                        onChangeText={(value) => {
                            setCity(value);
                            if (value.trim()) setFieldErrors((prev) => clearFieldError(prev, 'city'));
                        }}
                        icon="map-pin"
                        isLocked={needsEditRequest}
                        hasError={Boolean(fieldErrors.city)}
                        errorMessage={fieldErrors.city}
                    />
                    <InputCard
                        label="GENDER"
                        value={gender}
                        onChangeText={setGender}
                        icon="user-blue"
                        isDropdown={!needsEditRequest}
                        isLocked={needsEditRequest}
                        onPress={() => {
                            if (needsEditRequest) return;
                            handleGenderPress();
                            setFieldErrors((prev) => clearFieldError(prev, 'gender'));
                        }}
                        hasError={Boolean(fieldErrors.gender)}
                        errorMessage={fieldErrors.gender}
                    />
                </View>

                {needsEditRequest ? (
                    <TouchableOpacity
                        style={styles.saveButton}
                        onPress={handleRequestEdit}
                        disabled={isRequestingEdit || accountAccess.editRequestPending}
                    >
                        {isRequestingEdit ? (
                            <ActivityIndicator color={colors.white} />
                        ) : (
                            <Text style={styles.saveButtonText}>
                                {accountAccess.editRequestPending ? 'Edit request sent' : 'Send edit request'}
                            </Text>
                        )}
                    </TouchableOpacity>
                ) : (
                <TouchableOpacity style={styles.saveButton} onPress={handleSaveChanges} disabled={isSaving}>
                    {isSaving ? (
                        <ActivityIndicator color={colors.white} />
                    ) : (
                        <>
                            <View style={styles.checkCircle}>
                                <MaterialCommunityIcons name="check" size={16} color={colors.primary} />
                            </View>
                            <Text style={styles.saveButtonText}>
                                {isWizard
                                    ? 'Next: Store details'
                                    : isSetupComplete
                                      ? 'Save Changes'
                                      : 'Save and go to store'}
                            </Text>
                        </>
                    )}
                </TouchableOpacity>
                )}
            </ScrollView>
        </ScreenSafeArea>
    );
};

export default EditProfileView;

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#FBFBFB',
    },
    scrollContent: {},
    avatarSection: {
        alignItems: 'center',
        marginTop: 20,
        marginBottom: 30,
    },
    avatarWrapper: {
        position: 'relative',
    },
    avatar: {
        width: 110,
        height: 110,
        borderRadius: 55,
        backgroundColor: '#E2E8F0',
        overflow: 'hidden',
    },
    avatarPlaceholder: {
        alignItems: 'center',
        justifyContent: 'center',
    },
    avatarError: {
        borderWidth: 2,
        borderColor: FORM_VALIDATION_COLORS.errorBorder,
    },
    avatarErrorText: {
        color: FORM_VALIDATION_COLORS.errorText,
        fontSize: 12,
        marginTop: 8,
        fontWeight: '600',
        textAlign: 'center',
    },
    editBadge: {
        position: 'absolute',
        bottom: 5,
        right: 0,
        backgroundColor: colors.primary,
        width: 28,
        height: 28,
        borderRadius: 14,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 2,
        borderColor: colors.white,
    },
    memberSince: {
        marginTop: 15,
        fontSize: 14,
        color: '#94A3B8',
        fontWeight: '500',
    },
    formContainer: {
        paddingHorizontal: 25,
        gap: 16,
    },
    cardError: {
        borderColor: FORM_VALIDATION_COLORS.errorBorder,
        borderWidth: 1,
    },
    fieldErrorText: {
        color: FORM_VALIDATION_COLORS.errorText,
        fontSize: 12,
        marginTop: 4,
        marginBottom: 8,
        marginLeft: 4,
        fontWeight: '600',
    },
    card: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.white,
        borderRadius: 20,
        padding: 16,
        paddingHorizontal: 20,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.05,
        shadowRadius: 12,
        elevation: 3,
        borderWidth: 1,
        borderColor: '#F1F5F9',
    },
    iconContainer: {
        marginRight: 16,
    },
    inputContent: {
        flex: 1,
    },
    inputLabel: {
        fontSize: 10,
        color: '#94A3B8',
        fontWeight: '700',
        marginBottom: 2,
        letterSpacing: 0.5,
    },
    input: {
        fontSize: 16,
        color: '#1B202D',
        fontWeight: '700',
        padding: 0,
    },
    lockBanner: {
        marginHorizontal: 20,
        marginBottom: 16,
        backgroundColor: '#FFF7ED',
        borderRadius: 12,
        padding: 12,
        flexDirection: 'row',
        gap: 8,
        alignItems: 'flex-start',
        borderWidth: 1,
        borderColor: '#FDBA74',
    },
    lockBannerText: {
        flex: 1,
        color: '#9A3412',
        fontSize: 12,
        fontWeight: '600',
        lineHeight: 17,
    },
    saveButton: {
        backgroundColor: colors.primary,
        marginHorizontal: 25,
        marginTop: 40,
        height: 60,
        borderRadius: 30,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        shadowColor: colors.primary,
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.3,
        shadowRadius: 15,
        elevation: 8,
    },
    checkCircle: {
        backgroundColor: colors.white,
        width: 22,
        height: 22,
        borderRadius: 11,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 12,
    },
    saveButtonText: {
        color: colors.white,
        fontSize: 18,
        fontWeight: 'bold',
    },
});
