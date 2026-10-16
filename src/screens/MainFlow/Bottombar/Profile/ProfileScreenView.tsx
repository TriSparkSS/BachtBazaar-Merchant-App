import React, { useEffect, useMemo, useRef } from 'react';
import {
    StyleSheet,
    Text,
    View,
    TouchableOpacity,
    Image,
    ScrollView,
    Modal,
    TextInput,
    ActivityIndicator,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import Feather from 'react-native-vector-icons/Feather';
import Svg, { Circle } from 'react-native-svg';
import { colors } from '../../../../helpers/styles';
import { useBottomTabScrollPadding } from '../../../../helpers/safeArea';
import { useNavigation } from '@react-navigation/native';
import { useAppContext } from '../../../../context/AppContext';
import { updatePasswordRequest } from '../../../../services/authApi';
import { appAlert } from '../../../../services/dialogService';
import { performMerchantLogout } from '../../../../helpers/merchantLogout';
import { fetchMerchantLeagueDashboardRequest } from '../../../../services/leagueApi';
import {
    calcTaskProgressPercent,
    resolveLeagueBadgeUri,
    resolveLeagueCrownStyle,
} from '../../../../helpers/leagueUtils';
import { useBottomTabActive } from '../../../../navigation/MainStack/BottomStack/BottomTabContext';
import { toAbsoluteMediaUrl } from '../../../../helpers/mediaUrl';
import DisplayableImage from '../../../../components/DisplayableImage';
import MerchantBlueTick from '../../../../components/MerchantBlueTick';

const resolveImageUri = (value: any): string | null => {
    if (!value) return null;
    if (typeof value === 'string') return value;
    if (typeof value?.img?.data === 'string' && value.img.data.length > 0) {
        const mime = value?.contentType || 'image/jpeg';
        return `data:${mime};base64,${value.img.data}`;
    }
    if (typeof value?.data === 'string' && value.data.length > 0) {
        const mime = value?.contentType || 'image/jpeg';
        return `data:${mime};base64,${value.data}`;
    }
    if (typeof value?.uri === 'string') return value.uri;
    if (typeof value?.url === 'string') return value.url;
    if (typeof value?.path === 'string') return value.path;
    return null;
};

const resolveProfileValue = (profile: Record<string, any> | null, key: string) => {
    if (!profile) {
        return '';
    }
    const direct = profile?.[key];
    if (direct) {
        return direct;
    }
    const merchant = profile?.merchant?.[key];
    if (merchant) {
        return merchant;
    }
    const user = profile?.user?.[key];
    if (user) {
        return user;
    }
    return '';
};

const ProfileScreenView = () => {
    const navigation = useNavigation<any>();
    const {
        merchant,
        setupProgress,
        nextSetupRoute,
        clearSession,
        authToken,
        accountAccess,
        merchantProfileSnapshot,
        personalDocumentDraft,
        businessDocumentDraft,
        shopDraft,
        refreshMerchantProfile,
    } = useAppContext();
    const bottomScrollPadding = useBottomTabScrollPadding();
    const isTabActive = useBottomTabActive('ProfileScreen');
    const refreshProfileRef = useRef(refreshMerchantProfile);
    const refreshRequestId = useRef(0);
    const wasTabActiveRef = useRef(false);
    const [isRefreshing, setIsRefreshing] = React.useState(false);
    const [showPasswordModal, setShowPasswordModal] = React.useState(false);
    const [oldPassword, setOldPassword] = React.useState('');
    const [newPassword, setNewPassword] = React.useState('');
    const [confirmNewPassword, setConfirmNewPassword] = React.useState('');
    const [showOldPassword, setShowOldPassword] = React.useState(false);
    const [showNewPassword, setShowNewPassword] = React.useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = React.useState(false);
    const [isUpdatingPassword, setIsUpdatingPassword] = React.useState(false);
    const [leagueName, setLeagueName] = React.useState('');
    const [leagueBadgeUri, setLeagueBadgeUri] = React.useState<string | null>(null);
    const [leagueThemeColor, setLeagueThemeColor] = React.useState(colors.primary);
    const [leagueProgress, setLeagueProgress] = React.useState(0);
    const [leaguePoints, setLeaguePoints] = React.useState(0);

    const profileData = useMemo(() => {
        if (!merchantProfileSnapshot && !merchant) {
            return null;
        }
        return {
            ...(merchantProfileSnapshot || {}),
            merchant,
            shop: merchantProfileSnapshot?.shop || shopDraft,
            personalDocuments: merchantProfileSnapshot?.personalDocuments,
            businessDocuments: merchantProfileSnapshot?.businessDocuments,
            documentStatus: merchantProfileSnapshot?.documentStatus,
        };
    }, [merchantProfileSnapshot, merchant, shopDraft]);

    refreshProfileRef.current = refreshMerchantProfile;

    useEffect(() => {
        const justBecameActive = isTabActive && !wasTabActiveRef.current;
        wasTabActiveRef.current = isTabActive;

        if (!justBecameActive || !authToken) {
            return;
        }

        const requestId = ++refreshRequestId.current;
        setIsRefreshing(true);

        refreshProfileRef
            .current()
            .catch(() => {
                // Keep showing cached profile data when refresh fails.
            })
            .finally(() => {
                if (requestId === refreshRequestId.current) {
                    setIsRefreshing(false);
                }
            });

        fetchMerchantLeagueDashboardRequest(authToken)
            .then((response) => {
                const dashboard = response.data;
                if (!dashboard?.currentLeague) {
                    setLeagueName('');
                    setLeagueBadgeUri(null);
                    return;
                }
                setLeagueName(dashboard.currentLeague.name || 'League Member');
                setLeagueBadgeUri(resolveLeagueBadgeUri(dashboard.currentLeague.badgeIcon));
                setLeagueThemeColor(dashboard.currentLeague.themeColor || colors.primary);
                setLeagueProgress(calcTaskProgressPercent(dashboard.tasks || []));
                setLeaguePoints(Number(dashboard.totalPoints ?? 0));
            })
            .catch(() => {
                setLeagueName('');
                setLeagueBadgeUri(null);
            });
    }, [isTabActive, authToken]);

    const handleLogout = () => {
        appAlert('Logout', 'Are you sure you want to logout from your account?', [
            { text: 'Cancel', style: 'cancel' },
            {
                text: 'Logout',
                style: 'destructive',
                onPress: () => {
                    void performMerchantLogout(clearSession);
                },
            },
        ]);
    };

    const menuItems = [
        { icon: 'file-document-outline', label: 'Edit Documents', onPress: () => navigation.navigate('MerchantOnBoarding') },
        { icon: 'qrcode', label: 'Store QR Code', onPress: () => navigation.navigate('StoreQrCodeScreen') },
        { icon: 'account-question-outline', label: 'User Requests', onPress: () => navigation.navigate('UserRequestsListScreen') },
        { icon: 'account-star-outline', label: 'User Goals', onPress: () => navigation.navigate('UserMilestonesScreen') },
        { icon: 'credit-card-outline', label: 'Manage Payment Methods' },
        { icon: 'help-circle-outline', label: 'Merchant Help Center', onPress: () => navigation.navigate('HelpCenterScreen') },
        { icon: 'file-document-outline', label: 'Terms & Conditions', onPress: () => navigation.navigate('LegalDocumentScreen', { slug: 'terms-and-condition', title: 'Terms & Conditions' }) },
        { icon: 'shield-lock-outline', label: 'Privacy Policy', onPress: () => navigation.navigate('LegalDocumentScreen', { slug: 'privacy-policy', title: 'Privacy Policy' }) },
        { icon: 'cog-outline', label: 'Settings', onPress: () => navigation.navigate('SettingsScreen') },
        { icon: 'logout', label: 'Logout', onPress: handleLogout, isDanger: true },
    ];

    const hasMinLength = newPassword.length >= 8;
    const hasUpperCase = /[A-Z]/.test(newPassword);
    const hasSymbol = /[!@#$%^&*(),.?":{}|<>]/.test(newPassword);
    const isPasswordStrong = hasMinLength && hasUpperCase && hasSymbol;
    const isConfirmMatch = confirmNewPassword.length > 0 && newPassword === confirmNewPassword;
    const isDifferentFromOld = Boolean(oldPassword && newPassword && oldPassword !== newPassword);
    const canUpdatePassword = Boolean(
        authToken &&
        oldPassword &&
        newPassword &&
        confirmNewPassword &&
        isPasswordStrong &&
        isConfirmMatch &&
        isDifferentFromOld
    );

    const resetPasswordFields = () => {
        setOldPassword('');
        setNewPassword('');
        setConfirmNewPassword('');
        setShowOldPassword(false);
        setShowNewPassword(false);
        setShowConfirmPassword(false);
    };

    const handleUpdatePassword = async () => {
        if (!authToken) {
            appAlert('Session expired', 'Please login again.');
            return;
        }
        if (!oldPassword || !newPassword || !confirmNewPassword) {
            appAlert('Incomplete details', 'Please fill old password, new password, and confirm password.');
            return;
        }
        if (newPassword !== confirmNewPassword) {
            appAlert('Password mismatch', 'New password and confirm password must match.');
            return;
        }
        if (!isPasswordStrong) {
            appAlert('Weak password', 'New password must have 8+ characters, 1 uppercase letter, and 1 symbol.');
            return;
        }
        if (!isDifferentFromOld) {
            appAlert('Invalid password', 'New password must be different from old password.');
            return;
        }

        try {
            setIsUpdatingPassword(true);
            await updatePasswordRequest(authToken, oldPassword, newPassword);
            setShowPasswordModal(false);
            resetPasswordFields();
            appAlert('Success', 'Password updated successfully.');
        } catch (error: any) {
            appAlert('Password update failed', error?.message || 'Unable to update password right now.');
        } finally {
            setIsUpdatingPassword(false);
        }
    };

    const hasAadhaarDoc = Boolean(
        profileData?.personalDocuments?.aadharImage?.uploaded ||
        profileData?.personalDocuments?.aadhaarImage?.uploaded ||
        profileData?.personalDocuments?.aadharNumber ||
        profileData?.personalDocuments?.aadhaarNumber ||
        profileData?.documentStatus?.aadhar === 'uploaded' ||
        (personalDocumentDraft.uploaded && personalDocumentDraft.documentType === 'Aadhaar'),
    );
    const hasPanDoc = Boolean(
        profileData?.personalDocuments?.panImage?.uploaded ||
        profileData?.personalDocuments?.panNumber ||
        profileData?.documentStatus?.pan === 'uploaded' ||
        (personalDocumentDraft.uploaded && personalDocumentDraft.documentType === 'PAN'),
    );
    const hasAnyBusinessDoc = Boolean(
        profileData?.businessDocuments?.gstImage?.uploaded ||
        profileData?.businessDocuments?.tradeLicenseImage?.uploaded ||
        profileData?.businessDocuments?.shopRegistrationImage?.uploaded ||
        profileData?.businessDocuments?.fssaiImage?.uploaded ||
        profileData?.businessDocuments?.panImage?.uploaded ||
        profileData?.documentStatus?.gst === 'uploaded' ||
        profileData?.documentStatus?.tradeLicense === 'uploaded' ||
        profileData?.documentStatus?.shopRegistration === 'uploaded' ||
        profileData?.documentStatus?.fssai === 'uploaded' ||
        businessDocumentDraft.uploaded,
    );

    const basicCompletionChecks = [
        { key: 'name', label: 'Name', value: resolveProfileValue(profileData, 'name') || merchant?.name },
        { key: 'email', label: 'Email', value: resolveProfileValue(profileData, 'email') || merchant?.email },
        { key: 'phone', label: 'Phone', value: resolveProfileValue(profileData, 'phone') || merchant?.phone },
        { key: 'city', label: 'City', value: resolveProfileValue(profileData, 'city') || merchant?.city },
        { key: 'gender', label: 'Gender', value: resolveProfileValue(profileData, 'gender') || merchant?.gender },
        { key: 'identityDoc', label: 'Identity Document (Aadhaar or PAN)', value: hasAadhaarDoc || hasPanDoc },
        { key: 'businessDoc', label: 'Business Document (any one)', value: hasAnyBusinessDoc },
        { key: 'shop', label: 'Shop Details', value: profileData?.shop || profileData?.merchantShop },
    ];
    const completedProfileItems = basicCompletionChecks.filter((item) => Boolean(item.value)).length;
    const profilePercent = Math.round((completedProfileItems / basicCompletionChecks.length) * 100);
    const missingProfileItems = basicCompletionChecks.filter((item) => !item.value).map((item) => item.label);
    const visibleProgress = profileData || merchant ? profilePercent : setupProgress;
    const showRejectionReason = !accountAccess.isActive && Boolean(accountAccess.message);
    const profileName = String(resolveProfileValue(profileData, 'name') || merchant?.name || 'Merchant');
    const profilePhone = String(resolveProfileValue(profileData, 'phone') || merchant?.phone || '');
    const profileImageUri = toAbsoluteMediaUrl(
        resolveImageUri(profileData?.profileImage) ||
            resolveImageUri(profileData?.merchant?.profileImage) ||
            resolveImageUri(resolveProfileValue(profileData, 'profileImage')) ||
            resolveImageUri(merchant?.profileImage) ||
            '',
    );
    const normalizedProgress = Math.max(0, Math.min(100, visibleProgress));
    const progressRingColor = normalizedProgress >= 100 ? '#16A34A' : normalizedProgress >= 40 ? '#F59E0B' : '#DC2626';
    const leagueCrown = useMemo(
        () => resolveLeagueCrownStyle(leagueName, leagueThemeColor),
        [leagueName, leagueThemeColor],
    );

    const progressSize = 48;
    const progressStrokeWidth = 5;
    const progressRadius = (progressSize - progressStrokeWidth) / 2;
    const progressCircumference = 2 * Math.PI * progressRadius;
    const progressOffset = progressCircumference * (1 - normalizedProgress / 100);

    const MenuItem = ({ icon, label, rightText, onPress, isDanger }: any) => (
        <TouchableOpacity style={styles.menuItem} onPress={onPress}>
            <View style={styles.menuLeft}>
                <View style={[styles.menuIconBox, isDanger && styles.dangerIconBox]}>
                    <MaterialCommunityIcons name={icon} size={20} color={isDanger ? '#DC2626' : colors.darkGray} />
                </View>
                <Text style={[styles.menuLabel, isDanger && styles.dangerLabel]}>{label}</Text>
            </View>
            <View style={styles.menuRight}>
                {rightText && <Text style={styles.rightText}>{rightText}</Text>}
                <Feather name="chevron-right" size={20} color={colors.lightGray} />
            </View>
        </TouchableOpacity>
    );

    return (
        <View style={styles.container}>
            <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={[styles.scrollContent, { paddingBottom: bottomScrollPadding }]}
            >
                {/* Header */}
                <View style={styles.header}>
                    <View style={{ flex: 1 }}>
                        <Text style={styles.headerTitle}>My Account</Text>
                        <Text style={styles.headerSub}>Manage your profile and store settings</Text>
                    </View>
                    {isRefreshing ? (
                        <View style={styles.refreshBadge}>
                            <ActivityIndicator size="small" color={colors.primary} />
                        </View>
                    ) : null}
                    {leagueName ? (
                        <View style={[styles.leagueHeaderBadge, { backgroundColor: leagueCrown.bg, borderColor: leagueCrown.border }]}>
                            <MaterialCommunityIcons name={leagueCrown.icon as any} size={13} color={leagueCrown.color} />
                            <Text style={[styles.leagueHeaderBadgeText, { color: leagueCrown.color }]} numberOfLines={1}>
                                {leagueName}
                            </Text>
                        </View>
                    ) : (
                        <View style={styles.proBadge}>
                            <MaterialCommunityIcons name="store" size={14} color="#1D4ED8" />
                            <Text style={styles.proText}>Merchant</Text>
                        </View>
                    )}
                </View>

                <View style={styles.identitySection}>
                    <View style={styles.identityTopRow}>
                        <View style={styles.avatarWrap}>
                            <View style={[styles.avatarRing, { borderColor: leagueName ? leagueCrown.ring : '#E2E8F0' }]}>
                                {profileImageUri ? (
                                    <DisplayableImage uri={profileImageUri} style={styles.avatar} resizeMode="cover" />
                                ) : (
                                    <View style={[styles.avatar, styles.avatarPlaceholder]}>
                                        <MaterialCommunityIcons name="account-circle-outline" size={56} color="#CBD5E1" />
                                    </View>
                                )}
                            </View>
                            {leagueName ? (
                                <View style={[styles.avatarCrownBadge, { backgroundColor: leagueCrown.bg, borderColor: leagueCrown.border }]}>
                                    <MaterialCommunityIcons name={leagueCrown.icon as any} size={12} color={leagueCrown.color} />
                                </View>
                            ) : null}
                            <TouchableOpacity
                                style={styles.editBtn}
                                onPress={() => navigation.navigate('MerchantOnBoarding')}
                            >
                                <MaterialCommunityIcons name="pencil" size={13} color="#FFFFFF" />
                            </TouchableOpacity>
                        </View>

                        <View style={styles.identityInfo}>
                            <View style={styles.nameRow}>
                                <Text style={styles.profileName} numberOfLines={1}>
                                    {profileName}
                                </Text>
                                <MerchantBlueTick size={16} />
                            </View>
                            <Text style={styles.phone} numberOfLines={1}>
                                {profilePhone || '+91 98765 43210'}
                            </Text>

                            {leagueName ? (
                                <TouchableOpacity
                                    style={[styles.leaguePill, { backgroundColor: leagueCrown.bg, borderColor: leagueCrown.border }]}
                                    activeOpacity={0.85}
                                    onPress={() => navigation.navigate('LeagueLevelsScreen')}
                                >
                                    <MaterialCommunityIcons name={leagueCrown.icon as any} size={12} color={leagueCrown.color} />
                                    <Text style={[styles.leaguePillText, { color: leagueCrown.color }]} numberOfLines={1}>
                                        {leagueName} League
                                    </Text>
                                    <Text style={styles.leaguePillCoins}>{leaguePoints} coins</Text>
                                </TouchableOpacity>
                            ) : null}

                            <View
                                style={[
                                    styles.verificationBadge,
                                    accountAccess.isActive
                                        ? styles.verifiedBadge
                                        : accountAccess.isBlocked
                                            ? styles.rejectedBadge
                                            : styles.pendingBadge,
                                ]}
                            >
                                <Text
                                    style={[
                                        styles.verificationText,
                                        accountAccess.isActive
                                            ? styles.verifiedText
                                            : accountAccess.isBlocked
                                                ? styles.rejectedText
                                                : styles.pendingText,
                                    ]}
                                >
                                    {accountAccess.isActive
                                        ? 'Account active'
                                        : accountAccess.statusLabel === 'Rejected'
                                            ? 'Account rejected'
                                            : accountAccess.isBlocked
                                                ? 'Account blocked'
                                                : 'Awaiting admin approval'}
                                </Text>
                            </View>
                        </View>
                    </View>
                </View>

                {showRejectionReason ? (
                    <View style={styles.rejectionCard}>
                        <View style={styles.rejectionHeader}>
                            <MaterialCommunityIcons name="alert-circle-outline" size={18} color="#B91C1C" />
                            <Text style={styles.rejectionTitle}>
                                {accountAccess.statusLabel === 'Rejected'
                                    ? 'Rejection reason'
                                    : accountAccess.statusLabel === 'Blocked'
                                      ? 'Account blocked'
                                      : 'Account status'}
                            </Text>
                        </View>
                        <Text style={styles.rejectionText}>{accountAccess.message}</Text>
                        <Text style={styles.rejectionHint}>
                            Update your documents or store profile below and resubmit for review.
                        </Text>
                    </View>
                ) : null}

                {leagueName ? (
                    <TouchableOpacity
                        style={[styles.leagueCard, { borderColor: leagueCrown.border }]}
                        activeOpacity={0.9}
                        onPress={() => navigation.navigate('LeagueLevelsScreen')}
                    >
                        <View style={styles.leagueCardTop}>
                            {leagueBadgeUri ? (
                                <Image source={{ uri: leagueBadgeUri }} style={styles.leagueCardBadge} resizeMode="contain" />
                            ) : (
                                <View style={[styles.leagueCardBadgeFallback, { backgroundColor: leagueCrown.bg }]}>
                                    <MaterialCommunityIcons name={leagueCrown.icon as any} size={16} color={leagueCrown.color} />
                                </View>
                            )}
                            <View style={styles.leagueCardBody}>
                                <View style={styles.leagueCardLabelRow}>
                                    <MaterialCommunityIcons name={leagueCrown.icon as any} size={11} color={leagueCrown.color} />
                                    <Text style={[styles.leagueCardLabel, { color: leagueCrown.color }]}>Current League</Text>
                                </View>
                                <Text style={[styles.leagueCardName, { color: leagueCrown.color }]} numberOfLines={1}>
                                    {leagueName}
                                </Text>
                            </View>
                            <View style={styles.leagueCardRight}>
                                <Text style={styles.leagueProgressMini}>{leagueProgress}%</Text>
                                <MaterialCommunityIcons name="chevron-right" size={16} color="#94A3B8" />
                            </View>
                        </View>
                        <View style={styles.leagueProgressTrack}>
                            <View
                                style={[
                                    styles.leagueProgressFill,
                                    { width: `${leagueProgress}%`, backgroundColor: leagueCrown.color },
                                ]}
                            />
                        </View>
                    </TouchableOpacity>
                ) : null}

                {/* Progress Card */}
                <TouchableOpacity style={styles.progressCard} onPress={() => nextSetupRoute && navigation.navigate(nextSetupRoute)}>
                    <View style={styles.circularProgress}>
                        <Svg width={progressSize} height={progressSize} style={styles.progressSvg}>
                            <Circle
                                cx={progressSize / 2}
                                cy={progressSize / 2}
                                r={progressRadius}
                                stroke="#E2E8F0"
                                strokeWidth={progressStrokeWidth}
                                fill="none"
                            />
                            <Circle
                                cx={progressSize / 2}
                                cy={progressSize / 2}
                                r={progressRadius}
                                stroke={progressRingColor}
                                strokeWidth={progressStrokeWidth}
                                fill="none"
                                strokeDasharray={`${progressCircumference} ${progressCircumference}`}
                                strokeDashoffset={progressOffset}
                                strokeLinecap="round"
                                transform={`rotate(-90 ${progressSize / 2} ${progressSize / 2})`}
                            />
                        </Svg>
                        <View style={styles.progressInner}>
                            <Text style={[styles.percentText, { color: progressRingColor }]}>{normalizedProgress}%</Text>
                        </View>
                    </View>
                    <View style={styles.progressInfo}>
                        <Text style={styles.progressTitle}>Complete your Profile</Text>
                        <Text style={styles.progressSub} numberOfLines={2}>
                            {missingProfileItems.length
                                ? `Missing: ${missingProfileItems.slice(0, 2).join(', ')}${missingProfileItems.length > 2 ? '...' : ''}`
                                : 'Your merchant profile setup is complete.'}
                        </Text>
                    </View>
                    <Feather name="chevron-right" size={24} color={colors.lightGray} />
                </TouchableOpacity>

                {!!missingProfileItems.length && (
                    <View style={styles.missingCard}>
                        <Text style={styles.missingTitle}>Complete These Details</Text>
                        <Text style={styles.missingText}>{missingProfileItems.join(', ')}</Text>
                    </View>
                )}

                {/* Menu List */}
                <View style={styles.menuList}>
                    {menuItems.map((item, idx) => (
                        <MenuItem key={idx} {...item} />
                    ))}
                </View>

            </ScrollView>

            <Modal
                visible={showPasswordModal}
                transparent
                animationType="fade"
                onRequestClose={() => {
                    setShowPasswordModal(false);
                    resetPasswordFields();
                }}
            >
                <View style={styles.modalBackdrop}>
                    <View style={styles.modalCard}>
                        <Text style={styles.modalTitle}>Update Password</Text>
                        <Text style={styles.modalSub}>Use your old password and set a strong new password.</Text>

                        <View style={styles.passwordInputWithIcon}>
                            <TextInput
                                value={oldPassword}
                                onChangeText={setOldPassword}
                                placeholder="Old Password"
                                secureTextEntry={!showOldPassword}
                                style={styles.passwordInput}
                                placeholderTextColor={colors.lightGray}
                            />
                            <TouchableOpacity onPress={() => setShowOldPassword((prev) => !prev)}>
                                <Feather name={showOldPassword ? 'eye' : 'eye-off'} size={18} color={colors.lightGray} />
                            </TouchableOpacity>
                        </View>
                        <View style={styles.passwordInputWithIcon}>
                            <TextInput
                                value={newPassword}
                                onChangeText={setNewPassword}
                                placeholder="New Password"
                                secureTextEntry={!showNewPassword}
                                style={styles.passwordInput}
                                placeholderTextColor={colors.lightGray}
                            />
                            <TouchableOpacity onPress={() => setShowNewPassword((prev) => !prev)}>
                                <Feather name={showNewPassword ? 'eye' : 'eye-off'} size={18} color={colors.lightGray} />
                            </TouchableOpacity>
                        </View>
                        <View style={styles.passwordInputWithIcon}>
                            <TextInput
                                value={confirmNewPassword}
                                onChangeText={setConfirmNewPassword}
                                placeholder="Confirm New Password"
                                secureTextEntry={!showConfirmPassword}
                                style={styles.passwordInput}
                                placeholderTextColor={colors.lightGray}
                            />
                            <TouchableOpacity onPress={() => setShowConfirmPassword((prev) => !prev)}>
                                <Feather name={showConfirmPassword ? 'eye' : 'eye-off'} size={18} color={colors.lightGray} />
                            </TouchableOpacity>
                        </View>

                        {confirmNewPassword.length > 0 && !isConfirmMatch ? (
                            <Text style={styles.modalValidationError}>Confirm password does not match</Text>
                        ) : null}

                        <View style={styles.modalRequirements}>
                            <View style={styles.modalRequirementRow}>
                                <MaterialCommunityIcons
                                    name={hasMinLength ? 'check-circle' : 'checkbox-blank-circle-outline'}
                                    size={16}
                                    color={hasMinLength ? '#166534' : colors.lighterGray}
                                />
                                <Text style={[styles.modalRequirementText, hasMinLength && styles.modalRequirementValid]}>8+ characters</Text>
                            </View>
                            <View style={styles.modalRequirementRow}>
                                <MaterialCommunityIcons
                                    name={hasUpperCase ? 'check-circle' : 'checkbox-blank-circle-outline'}
                                    size={16}
                                    color={hasUpperCase ? '#166534' : colors.lighterGray}
                                />
                                <Text style={[styles.modalRequirementText, hasUpperCase && styles.modalRequirementValid]}>1 uppercase letter</Text>
                            </View>
                            <View style={styles.modalRequirementRow}>
                                <MaterialCommunityIcons
                                    name={hasSymbol ? 'check-circle' : 'checkbox-blank-circle-outline'}
                                    size={16}
                                    color={hasSymbol ? '#166534' : colors.lighterGray}
                                />
                                <Text style={[styles.modalRequirementText, hasSymbol && styles.modalRequirementValid]}>1 symbol (!@#$%)</Text>
                            </View>
                            <View style={styles.modalRequirementRow}>
                                <MaterialCommunityIcons
                                    name={isConfirmMatch ? 'check-circle' : 'checkbox-blank-circle-outline'}
                                    size={16}
                                    color={isConfirmMatch ? '#166534' : colors.lighterGray}
                                />
                                <Text style={[styles.modalRequirementText, isConfirmMatch && styles.modalRequirementValid]}>Passwords match</Text>
                            </View>
                            <View style={styles.modalRequirementRow}>
                                <MaterialCommunityIcons
                                    name={isDifferentFromOld ? 'check-circle' : 'checkbox-blank-circle-outline'}
                                    size={16}
                                    color={isDifferentFromOld ? '#166534' : colors.lighterGray}
                                />
                                <Text style={[styles.modalRequirementText, isDifferentFromOld && styles.modalRequirementValid]}>
                                    New password differs from old
                                </Text>
                            </View>
                        </View>

                        <View style={styles.modalActions}>
                            <TouchableOpacity
                                style={styles.cancelBtn}
                                onPress={() => {
                                    setShowPasswordModal(false);
                                    resetPasswordFields();
                                }}
                                disabled={isUpdatingPassword}
                            >
                                <Text style={styles.cancelBtnText}>Cancel</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[styles.updateBtn, !canUpdatePassword && styles.updateBtnDisabled]}
                                onPress={handleUpdatePassword}
                                disabled={isUpdatingPassword || !canUpdatePassword}
                            >
                                {isUpdatingPassword ? (
                                    <ActivityIndicator color={colors.white} />
                                ) : (
                                    <Text style={styles.updateBtnText}>Update</Text>
                                )}
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>

        </View>
    );
};

export default ProfileScreenView;

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#F4F6FA',
    },
    scrollContent: {
        paddingHorizontal: 20,
        paddingBottom: 40,
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginTop: 20,
        marginBottom: 18,
    },
    headerTitle: {
        fontSize: 22,
        fontWeight: 'bold',
        color: '#1B202D',
    },
    headerSub: {
        fontSize: 12,
        color: '#64748B',
        marginTop: 4,
    },
    refreshBadge: {
        width: 34,
        height: 34,
        borderRadius: 17,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#EFF6FF',
        marginRight: 8,
    },
    rejectionCard: {
        backgroundColor: '#FEF2F2',
        borderColor: '#FECACA',
        borderWidth: 1,
        borderRadius: 14,
        padding: 14,
        marginBottom: 16,
    },
    rejectionHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginBottom: 6,
    },
    rejectionTitle: {
        fontSize: 14,
        fontWeight: '800',
        color: '#991B1B',
    },
    rejectionText: {
        fontSize: 13,
        color: '#7F1D1D',
        lineHeight: 19,
    },
    rejectionHint: {
        marginTop: 8,
        fontSize: 12,
        color: '#B45309',
        lineHeight: 17,
        fontWeight: '600',
    },
    proBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#EFF6FF',
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: '#BFDBFE',
        gap: 5,
    },
    proText: {
        fontSize: 11,
        fontWeight: '800',
        color: '#1D4ED8',
    },
    leagueHeaderBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 999,
        borderWidth: 1,
        gap: 5,
        maxWidth: 120,
    },
    leagueHeaderBadgeText: {
        fontSize: 11,
        fontWeight: '800',
    },
    identitySection: {
        backgroundColor: colors.white,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#E8EDF4',
        padding: 12,
        marginBottom: 12,
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.05,
        shadowRadius: 8,
        elevation: 2,
    },
    identityTopRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    avatarWrap: {
        width: 72,
        height: 72,
        position: 'relative',
    },
    avatarRing: {
        width: 72,
        height: 72,
        borderRadius: 36,
        borderWidth: 2.5,
        padding: 2,
        backgroundColor: '#FFFFFF',
    },
    avatarPlaceholder: {
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#E2E8F0',
    },
    avatar: {
        width: '100%',
        height: '100%',
        borderRadius: 32,
        backgroundColor: '#E2E8F0',
    },
    avatarCrownBadge: {
        position: 'absolute',
        top: -5,
        left: 24,
        marginLeft: -12,
        width: 24,
        height: 24,
        borderRadius: 12,
        borderWidth: 1.5,
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 3,
    },
    editBtn: {
        position: 'absolute',
        bottom: -2,
        right: -2,
        backgroundColor: colors.primary,
        width: 26,
        height: 26,
        borderRadius: 13,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 2,
        borderColor: '#FFFFFF',
    },
    identityInfo: {
        flex: 1,
        gap: 4,
    },
    nameRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    profileName: {
        flexShrink: 1,
        fontSize: 16,
        fontWeight: '800',
        color: '#1B202D',
    },
    phone: {
        fontSize: 12,
        color: '#64748B',
        fontWeight: '500',
    },
    leaguePill: {
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'flex-start',
        gap: 5,
        borderRadius: 999,
        borderWidth: 1,
        paddingHorizontal: 8,
        paddingVertical: 4,
        marginTop: 2,
        maxWidth: '100%',
    },
    leaguePillText: {
        fontSize: 11,
        fontWeight: '800',
        flexShrink: 1,
    },
    leaguePillCoins: {
        fontSize: 10,
        fontWeight: '700',
        color: '#64748B',
    },
    verificationBadge: {
        marginTop: 4,
        alignSelf: 'flex-start',
        borderRadius: 999,
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderWidth: 1,
    },
    pendingBadge: {
        backgroundColor: '#EFF6FF',
        borderColor: '#93C5FD',
    },
    verifiedBadge: {
        backgroundColor: '#ECFDF3',
        borderColor: '#86EFAC',
    },
    rejectedBadge: {
        backgroundColor: '#FEF2F2',
        borderColor: '#FCA5A5',
    },
    verificationText: {
        fontSize: 10,
        fontWeight: '700',
    },
    pendingText: {
        color: '#1D4ED8',
    },
    verifiedText: {
        color: '#166534',
    },
    rejectedText: {
        color: '#B91C1C',
    },
    leagueCard: {
        backgroundColor: '#fff',
        borderRadius: 12,
        borderWidth: 1,
        paddingHorizontal: 10,
        paddingVertical: 9,
        gap: 7,
        marginBottom: 12,
    },
    leagueCardTop: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    leagueCardBadge: {
        width: 34,
        height: 34,
        borderRadius: 10,
        backgroundColor: '#F8FAFC',
    },
    leagueCardBadgeFallback: {
        width: 34,
        height: 34,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
    },
    leagueCardBody: {
        flex: 1,
        gap: 1,
    },
    leagueCardLabelRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
    },
    leagueCardLabel: {
        fontSize: 9,
        fontWeight: '800',
        textTransform: 'uppercase',
        letterSpacing: 0.3,
    },
    leagueCardName: {
        fontSize: 13,
        fontWeight: '800',
    },
    leagueCardRight: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 2,
    },
    leagueProgressMini: {
        fontSize: 11,
        fontWeight: '800',
        color: '#64748B',
    },
    leagueProgressTrack: {
        height: 4,
        borderRadius: 999,
        backgroundColor: '#E2E8F0',
        overflow: 'hidden',
    },
    leagueProgressFill: { height: '100%', borderRadius: 999 },
    progressCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        borderWidth: 1,
        borderColor: '#E8EDF4',
        padding: 12,
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 12,
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.04,
        shadowRadius: 8,
        elevation: 1,
    },
    circularProgress: {
        width: 48,
        height: 48,
        borderRadius: 24,
        backgroundColor: '#fff',
        alignItems: 'center',
        justifyContent: 'center',
        position: 'relative',
    },
    progressSvg: {
        position: 'absolute',
        top: 0,
        left: 0,
    },
    progressInner: {
        width: 38,
        height: 38,
        borderRadius: 19,
        backgroundColor: '#fff',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 2,
    },
    percentText: {
        fontSize: 11,
        fontWeight: '800',
        color: colors.primary,
    },
    progressInfo: {
        flex: 1,
        marginLeft: 12,
    },
    progressTitle: {
        fontSize: 14,
        fontWeight: '800',
        color: '#1B202D',
        marginBottom: 2,
    },
    progressSub: {
        fontSize: 11,
        color: '#64748B',
        lineHeight: 15,
    },
    missingCard: {
        backgroundColor: '#FFFBEB',
        borderColor: '#FDE68A',
        borderWidth: 1,
        borderRadius: 14,
        padding: 12,
        marginBottom: 20,
    },
    missingTitle: {
        fontSize: 13,
        fontWeight: '700',
        color: '#92400E',
        marginBottom: 4,
    },
    missingText: {
        fontSize: 12,
        color: '#1D4ED8',
        lineHeight: 17,
    },
    menuList: {
        gap: 12,
    },
    menuItem: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: colors.white,
        padding: 16,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#E8EDF4',
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 5 },
        shadowOpacity: 0.04,
        shadowRadius: 10,
        elevation: 2,
    },
    menuLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 15,
    },
    menuIconBox: {
        width: 32,
        height: 32,
        backgroundColor: '#F8FAFC',
        borderRadius: 8,
        alignItems: 'center',
        justifyContent: 'center',
    },
    dangerIconBox: {
        backgroundColor: '#FEF2F2',
    },
    menuLabel: {
        fontSize: 14,
        fontWeight: '700',
        color: '#1B202D',
    },
    dangerLabel: {
        color: '#DC2626',
    },
    menuRight: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    rightText: {
        fontSize: 13,
        fontWeight: 'bold',
        color: '#941B1B',
    },
    modalBackdrop: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.45)',
        justifyContent: 'center',
        paddingHorizontal: 20,
    },
    modalCard: {
        backgroundColor: colors.white,
        borderRadius: 18,
        padding: 18,
    },
    modalTitle: {
        fontSize: 18,
        fontWeight: '800',
        color: '#1B202D',
    },
    modalSub: {
        marginTop: 4,
        marginBottom: 14,
        fontSize: 12,
        color: colors.lightGray,
    },
    passwordInputWithIcon: {
        height: 48,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: 10,
        paddingHorizontal: 12,
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 10,
        backgroundColor: '#FAFAFA',
    },
    passwordInput: {
        flex: 1,
        color: colors.black,
    },
    modalValidationError: {
        marginBottom: 8,
        fontSize: 12,
        color: '#DC2626',
        fontWeight: '600',
    },
    modalRequirements: {
        marginBottom: 8,
    },
    modalRequirementRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 6,
    },
    modalRequirementText: {
        marginLeft: 8,
        fontSize: 12,
        color: colors.darkGray,
        fontWeight: '500',
    },
    modalRequirementValid: {
        color: colors.black,
        fontWeight: '700',
    },
    modalActions: {
        marginTop: 6,
        flexDirection: 'row',
        justifyContent: 'flex-end',
        gap: 10,
    },
    cancelBtn: {
        height: 40,
        paddingHorizontal: 14,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        alignItems: 'center',
        justifyContent: 'center',
    },
    cancelBtnText: {
        color: colors.darkGray,
        fontSize: 13,
        fontWeight: '700',
    },
    updateBtn: {
        height: 40,
        paddingHorizontal: 16,
        borderRadius: 10,
        backgroundColor: colors.primary,
        alignItems: 'center',
        justifyContent: 'center',
    },
    updateBtnDisabled: {
        opacity: 0.6,
    },
    updateBtnText: {
        color: colors.white,
        fontSize: 13,
        fontWeight: '700',
    },
});
