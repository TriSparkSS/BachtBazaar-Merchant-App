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
import { useNavigation } from '@react-navigation/native';
import { launchImageLibrary } from 'react-native-image-picker';
import { useAppContext } from '../../../context/AppContext';
import { updateMerchantProfileRequest } from '../../../services/merchantApi';
import { appAlert } from '../../../services/dialogService';
import { validateImageUnderOneMb } from '../../../helpers/fileValidation';
import { toAbsoluteMediaUrl } from '../../../helpers/mediaUrl';
import { resolveProfileImageUri } from '../../../helpers/profileDocumentUtils';
import {
    clearFieldError,
    formatMissingFieldsAlert,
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
    const { authToken, merchant, merchantProfileSnapshot, updateMerchant } = useAppContext();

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
            const result = await launchImageLibrary({
                mediaType: 'photo',
                selectionLimit: 1,
                quality: 0.6,
                maxWidth: 1280,
                maxHeight: 1280,
                includeBase64: false,
            });

            const asset = result.assets?.[0];
            if (!asset?.uri) {
                return;
            }

            const normalizedImage = {
                uri: asset.uri,
                type: asset.type || 'image/jpeg',
                name: asset.fileName || `profile-${Date.now()}.jpg`,
                fileSize: asset.fileSize,
            };

            const imageValidation = validateImageUnderOneMb(normalizedImage);
            if (!imageValidation.valid) {
                appAlert('Image too large', imageValidation.message);
                return;
            }

            setNewProfileImage(normalizedImage);
        } catch (err) {
            appAlert('Image failed', 'Unable to select profile image right now.');
        }
    };

    const handleSaveChanges = async () => {
        if (!authToken) {
            appAlert('Session expired', 'Please log in again.');
            return;
        }

        const normalizedPhone = mobileNumber.replace(/\D/g, '').slice(-10);
        const validation = validateFieldChecks([
            { key: 'fullName', label: 'Full name', valid: Boolean(fullName.trim()) },
            { key: 'city', label: 'City', valid: Boolean(city.trim()) },
            { key: 'gender', label: 'Gender', valid: Boolean(gender.trim()) },
            {
                key: 'phone',
                label: 'Mobile number',
                valid: normalizedPhone.length === 10,
                message: 'Mobile number must be 10 digits',
            },
        ]);
        if (!validation.isValid) {
            setFieldErrors(validation.errors);
            appAlert('Incomplete profile', formatMissingFieldsAlert(validation.missingLabels));
            return;
        }
        setFieldErrors({});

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
            navigation.navigate('BusinessDocumentation');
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
            {/* Header */}
            <ScreenHeader title="Edit Profile" />

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={[styles.scrollContent, { paddingBottom: scrollBottomPadding }]}>
                {/* Profile Image Section */}
                <View style={styles.avatarSection}>
                    <View style={styles.avatarWrapper}>
                        {profileImageUri ? (
                            <DisplayableImage uri={profileImageUri} style={styles.avatar} containerStyle={styles.avatar} resizeMode="cover" />
                        ) : (
                            <View style={[styles.avatar, styles.avatarPlaceholder]}>
                                <MaterialCommunityIcons name="account-circle-outline" size={72} color="#CBD5E1" />
                            </View>
                        )}
                        <TouchableOpacity style={styles.editBadge} onPress={pickProfileImage}>
                            <MaterialCommunityIcons name="pencil" size={16} color={colors.white} />
                        </TouchableOpacity>
                    </View>
                    <Text style={styles.memberSince}>BachatBazaar Member since 2023</Text>
                </View>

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
                        hasError={Boolean(fieldErrors.phone)}
                        errorMessage={fieldErrors.phone}
                    />
                    <InputCard
                        label="EMAIL ADDRESS"
                        value={email}
                        onChangeText={setEmail}
                        icon="mail"
                    />
                    <InputCard
                        label="CITY"
                        value={city}
                        onChangeText={(value) => {
                            setCity(value);
                            if (value.trim()) setFieldErrors((prev) => clearFieldError(prev, 'city'));
                        }}
                        icon="map-pin"
                        hasError={Boolean(fieldErrors.city)}
                        errorMessage={fieldErrors.city}
                    />
                    <InputCard
                        label="GENDER"
                        value={gender}
                        onChangeText={setGender}
                        icon="user-blue"
                        isDropdown={true}
                        onPress={() => {
                            handleGenderPress();
                            setFieldErrors((prev) => clearFieldError(prev, 'gender'));
                        }}
                        hasError={Boolean(fieldErrors.gender)}
                        errorMessage={fieldErrors.gender}
                    />
                </View>

                {/* Save Button */}
                <TouchableOpacity style={styles.saveButton} onPress={handleSaveChanges} disabled={isSaving}>
                    {isSaving ? (
                        <ActivityIndicator color={colors.white} />
                    ) : (
                        <>
                            <View style={styles.checkCircle}>
                                <MaterialCommunityIcons name="check" size={16} color={colors.primary} />
                            </View>
                            <Text style={styles.saveButtonText}>Save Changes</Text>
                        </>
                    )}
                </TouchableOpacity>
            </ScrollView>
        </ScreenSafeArea>
    );
};

export default EditProfileView;

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#FBFBFB', // Subtle off-white background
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
