import { ActivityIndicator, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native'
import React, { useState } from 'react'
import Feather from 'react-native-vector-icons/Feather';
import { colors } from '../../../helpers/styles';
import { useNavigation } from '@react-navigation/native';
import { StackNavigationProp } from '@react-navigation/stack';
import { formatPhoneForDisplay, loginWithPasswordRequest, requestLoginOtp, sendOtpRequest } from '../../../services/authApi';
import { appAlert } from '../../../services/dialogService';
import { useSafeBottomPadding } from '../../../helpers/safeArea';
import { useAppContext } from '../../../context/AppContext';
import { handleMerchantLoginSession } from '../../../helpers/authLoginNavigation';
import AuthScreenShell from './AuthScreenShell';
import { AuthWelcome } from './AuthWelcome';

type AuthTab = 'Login' | 'Sign-up';
type LoginMode = 'otp' | 'password';

const PhoneField = ({
    value,
    onChangeText,
}: {
    value: string;
    onChangeText: (value: string) => void;
}) => (
    <View style={styles.inputWrapper}>
        <View style={styles.countryPicker}>
            <Text style={styles.flag}>🇮🇳</Text>
            <Text style={styles.countryCode}>+91</Text>
            <Feather name="chevron-down" size={14} color="#64748B" />
        </View>
        <View style={styles.verticalDivider} />
        <TextInput
            placeholder="Enter mobile number"
            placeholderTextColor="#94A3B8"
            style={styles.input}
            keyboardType="phone-pad"
            value={value}
            onChangeText={onChangeText}
            maxLength={14}
        />
    </View>
);

const LoginView = () => {
    const navigation = useNavigation<StackNavigationProp<any>>();
    const { setSession } = useAppContext();
    const [activeTab, setActiveTab] = useState<AuthTab>('Login');
    const [loginMode, setLoginMode] = useState<LoginMode>('otp');
    const [phoneNumber, setPhoneNumber] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [isSendingOtp, setIsSendingOtp] = useState(false);
    const [isLoggingIn, setIsLoggingIn] = useState(false);
    const [isSendingForgotOtp, setIsSendingForgotOtp] = useState(false);
    const scrollBottomPadding = useSafeBottomPadding(28);

    const normalizedPhone = phoneNumber.replace(/\D/g, '').slice(-10);

    const requirePhone = () => {
        if (normalizedPhone.length === 10) {
            return true;
        }
        appAlert('Invalid phone number', 'Please enter a valid 10-digit mobile number.');
        return false;
    };

    const handleSendOTP = async () => {
        try {
            if (!requirePhone()) {
                return;
            }

            setIsSendingOtp(true);
            const otpCheck =
                activeTab === 'Login'
                    ? await requestLoginOtp(normalizedPhone)
                    : await sendOtpRequest(normalizedPhone);

            if (activeTab === 'Login' && !otpCheck.exists) {
                appAlert('Account not found', 'This mobile number is not registered yet. Please sign up first.');
                return;
            }

            if (activeTab === 'Sign-up' && otpCheck.exists) {
                appAlert('Account already exists', 'This mobile number is already registered. Please log in instead.');
                return;
            }

            navigation.navigate('VerifyOTP', {
                phoneNumber: formatPhoneForDisplay(normalizedPhone),
                rawPhoneNumber: normalizedPhone,
                flow: activeTab === 'Sign-up' ? 'signup' : 'login',
            });
        } catch (error: any) {
            appAlert('OTP failed', error?.message || 'Unable to send OTP right now. Please try again.');
        } finally {
            setIsSendingOtp(false);
        }
    };

    const handlePasswordLogin = async () => {
        try {
            if (!requirePhone()) {
                return;
            }
            if (!password) {
                appAlert('Missing password', 'Please enter your password.');
                return;
            }

            setIsLoggingIn(true);
            const response = await loginWithPasswordRequest(normalizedPhone, password);
            const sessionStatus = await setSession(response.token, response.merchant);
            await handleMerchantLoginSession({
                sessionStatus,
            });
        } catch (error: any) {
            appAlert('Login failed', error?.message || 'Unable to log in with password.');
        } finally {
            setIsLoggingIn(false);
        }
    };

    const handleForgotPassword = async () => {
        try {
            if (!requirePhone()) {
                return;
            }

            setIsSendingForgotOtp(true);
            const otpCheck = await requestLoginOtp(normalizedPhone);
            if (!otpCheck.exists) {
                appAlert('Account not found', 'This mobile number is not registered.');
                return;
            }

            navigation.navigate('VerifyOTP', {
                phoneNumber: formatPhoneForDisplay(normalizedPhone),
                rawPhoneNumber: normalizedPhone,
                flow: 'forgot',
            });
        } catch (error: any) {
            appAlert('OTP failed', error?.message || 'Unable to send OTP right now. Please try again.');
        } finally {
            setIsSendingForgotOtp(false);
        }
    };

    const openLegal = (slug: string, title: string) => {
        navigation.navigate('LegalDocumentScreen', { slug, title });
    };

    const showGoogle = () => {
        appAlert('Google sign-in', 'Google sign-in is not available yet. Continue with your mobile number.');
    };

    return (
        <AuthScreenShell bottomPadding={scrollBottomPadding}>
            <AuthWelcome />

            <View style={styles.tabContainer}>
                <TouchableOpacity
                    style={[styles.tab, activeTab === 'Login' && styles.activeTab]}
                    onPress={() => setActiveTab('Login')}
                >
                    <Text style={[styles.tabText, activeTab === 'Login' && styles.activeTabText]}>Log in</Text>
                </TouchableOpacity>
                <TouchableOpacity
                    style={[styles.tab, activeTab === 'Sign-up' && styles.activeTab]}
                    onPress={() => setActiveTab('Sign-up')}
                >
                    <Text style={[styles.tabText, activeTab === 'Sign-up' && styles.activeTabText]}>Sign up</Text>
                </TouchableOpacity>
            </View>

            {activeTab === 'Sign-up' ? (
                <>
                    <Text style={styles.formTitle}>Create your Account</Text>
                    <View style={styles.floatField}>
                        <View style={styles.floatLabelChip}>
                            <Text style={styles.floatLabel}>Mobile number</Text>
                        </View>
                        <PhoneField value={phoneNumber} onChangeText={setPhoneNumber} />
                    </View>
                    <TouchableOpacity
                        style={[styles.primaryButton, isSendingOtp && styles.disabledButton]}
                        onPress={handleSendOTP}
                        disabled={isSendingOtp}
                    >
                        {isSendingOtp ? (
                            <ActivityIndicator color={colors.white} />
                        ) : (
                            <View style={styles.buttonRow}>
                                <Text style={styles.primaryButtonText}>Send OTP</Text>
                                <Feather name="arrow-right" size={18} color="#FFFFFF" />
                            </View>
                        )}
                    </TouchableOpacity>
                    <Text style={styles.switchLine}>
                        Already have an account?{' '}
                        <Text style={styles.switchLink} onPress={() => setActiveTab('Login')}>Log in</Text>
                    </Text>
                </>
            ) : loginMode === 'password' ? (
                <>
                    <Text style={styles.formTitle}>Login with password</Text>
                    <Text style={styles.formSubtitle}>Enter your registered credentials</Text>
                    <Text style={styles.label}>Enter your mobile number</Text>
                    <PhoneField value={phoneNumber} onChangeText={setPhoneNumber} />
                    <Text style={styles.label}>Password</Text>
                    <View style={styles.inputWrapper}>
                        <TextInput
                            placeholder="Enter password"
                            placeholderTextColor="#94A3B8"
                            style={styles.input}
                            secureTextEntry={!showPassword}
                            value={password}
                            onChangeText={setPassword}
                        />
                        <TouchableOpacity style={styles.showBtn} onPress={() => setShowPassword((value) => !value)}>
                            <Text style={styles.showText}>{showPassword ? 'Hide' : 'Show'}</Text>
                            <Feather name={showPassword ? 'eye-off' : 'eye'} size={16} color="#64748B" />
                        </TouchableOpacity>
                    </View>
                    <TouchableOpacity style={styles.forgotBtn} onPress={handleForgotPassword} disabled={isSendingForgotOtp}>
                        <Text style={styles.forgotText}>{isSendingForgotOtp ? 'Sending...' : 'Forgot password?'}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={[styles.primaryButton, isLoggingIn && styles.disabledButton]}
                        onPress={handlePasswordLogin}
                        disabled={isLoggingIn}
                    >
                        {isLoggingIn ? (
                            <ActivityIndicator color={colors.white} />
                        ) : (
                            <View style={styles.buttonRow}>
                                <Text style={styles.primaryButtonText}>Continue to login</Text>
                                <Feather name="arrow-right" size={18} color="#FFFFFF" />
                            </View>
                        )}
                    </TouchableOpacity>
                    <Text style={styles.otpSwitch} onPress={() => setLoginMode('otp')}>Or login with OTP</Text>
                </>
            ) : (
                <>
                    <Text style={styles.formTitle}>Enter your mobile number</Text>
                    <Text style={styles.formSubtitle}>We'll send you a verification code</Text>
                    <PhoneField value={phoneNumber} onChangeText={setPhoneNumber} />
                    <TouchableOpacity
                        style={[styles.primaryButton, isSendingOtp && styles.disabledButton]}
                        onPress={handleSendOTP}
                        disabled={isSendingOtp}
                    >
                        {isSendingOtp ? (
                            <ActivityIndicator color={colors.white} />
                        ) : (
                            <View style={styles.buttonRow}>
                                <Text style={styles.primaryButtonText}>Continue with OTP</Text>
                                <Feather name="arrow-right" size={18} color="#FFFFFF" />
                            </View>
                        )}
                    </TouchableOpacity>
                    <View style={styles.safeRow}>
                        <Feather name="shield" size={13} color="#64748B" />
                        <Text style={styles.safeText}>Your number is safe with us. We don't share it.</Text>
                    </View>
                    <Text style={styles.switchLine}>
                        Prefer your password?{' '}
                        <Text style={styles.switchLink} onPress={() => setLoginMode('password')}>Use password</Text>
                    </Text>
                </>
            )}

         

            <Text style={styles.footerText}>
                By continuing, you agree to our{' '}
                <Text style={styles.linkText} onPress={() => openLegal('terms-and-condition', 'Terms & Conditions')}>
                    Terms of Service
                </Text>
                {' '}and{' '}
                <Text style={styles.linkText} onPress={() => openLegal('privacy-policy', 'Privacy Policy')}>
                    Privacy Policy
                </Text>
            </Text>
        </AuthScreenShell>
    )
}

export default LoginView

const styles = StyleSheet.create({
    tabContainer: {
        marginTop: 18,
        flexDirection: 'row',
        backgroundColor: '#E7EEF8',
        borderRadius: 28,
        padding: 4,
    },
    tab: {
        flex: 1,
        paddingVertical: 11,
        alignItems: 'center',
        borderRadius: 24,
    },
    activeTab: {
        backgroundColor: colors.primary,
    },
    tabText: {
        fontSize: 15,
        fontWeight: '600',
        color: '#64748B',
    },
    activeTabText: {
        color: '#FFFFFF',
    },
    formTitle: {
        marginTop: 20,
        fontSize: 18,
        fontWeight: '700',
        color: '#0F172A',
    },
    formSubtitle: {
        marginTop: 4,
        marginBottom: 14,
        fontSize: 13,
        fontWeight: '400',
        color: '#64748B',
    },
    label: {
        fontSize: 13,
        fontWeight: '500',
        color: '#334155',
        marginBottom: 8,
    },
    floatField: {
        marginTop: 18,
    },
    floatLabelChip: {
        position: 'absolute',
        top: -8,
        left: 14,
        zIndex: 2,
        backgroundColor: '#F7F5FB',
        paddingHorizontal: 6,
    },
    floatLabel: {
        fontSize: 12,
        fontWeight: '500',
        color: '#64748B',
    },
    inputWrapper: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: 14,
        height: 52,
        marginBottom: 14,
        paddingHorizontal: 12,
    },
    countryPicker: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
    },
    flag: {
        fontSize: 16,
    },
    countryCode: {
        fontSize: 14,
        fontWeight: '600',
        color: '#0F172A',
    },
    verticalDivider: {
        width: 1,
        height: 22,
        backgroundColor: '#E2E8F0',
        marginHorizontal: 10,
    },
    input: {
        flex: 1,
        fontSize: 15,
        fontWeight: '500',
        color: '#0F172A',
        padding: 0,
    },
    showBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        marginLeft: 8,
    },
    showText: {
        fontSize: 13,
        fontWeight: '600',
        color: '#64748B',
    },
    forgotBtn: {
        alignSelf: 'flex-end',
        marginTop: -6,
        marginBottom: 14,
    },
    forgotText: {
        fontSize: 13,
        fontWeight: '600',
        color: colors.primary,
    },
    primaryButton: {
        backgroundColor: colors.primary,
        borderRadius: 14,
        height: 52,
        justifyContent: 'center',
        alignItems: 'center',
    },
    disabledButton: {
        opacity: 0.7,
    },
    buttonRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    primaryButtonText: {
        fontSize: 16,
        fontWeight: '700',
        color: colors.white,
    },
    safeRow: {
        marginTop: 12,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
    },
    safeText: {
        fontSize: 12,
        color: '#64748B',
    },
    switchLine: {
        marginTop: 16,
        textAlign: 'center',
        fontSize: 14,
        color: '#475569',
    },
    switchLink: {
        color: colors.primary,
        fontWeight: '700',
    },
    otpSwitch: {
        marginTop: 16,
        textAlign: 'center',
        fontSize: 15,
        fontWeight: '700',
        color: '#1E293B',
    },
    continueWith: {
        marginTop: 8,
        textAlign: 'center',
        fontSize: 13,
        color: '#94A3B8',
    },
    googleButton: {
        marginTop: 12,
        height: 50,
        borderRadius: 14,
        backgroundColor: '#FFFFFF',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        shadowColor: '#94A3B8',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.16,
        shadowRadius: 10,
        elevation: 2,
    },
    googleMark: {
        fontSize: 18,
        fontWeight: '700',
        color: '#4285F4',
    },
    googleText: {
        fontSize: 15,
        fontWeight: '600',
        color: '#334155',
    },
    footerText: {
        marginTop: 16,
        fontSize: 12,
        lineHeight: 18,
        color: '#94A3B8',
        textAlign: 'center',
    },
    linkText: {
        color: colors.primary,
        fontWeight: '600',
    },
});
