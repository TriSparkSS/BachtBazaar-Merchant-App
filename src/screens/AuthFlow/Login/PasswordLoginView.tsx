import { ActivityIndicator, StyleSheet, Text, View, TextInput, TouchableOpacity } from 'react-native'
import React, { useState } from 'react'
import Feather from 'react-native-vector-icons/Feather';
import { colors } from '../../../helpers/styles';
import { useNavigation, useRoute } from '@react-navigation/native';
import { ScreenBackButton } from '../../../components/ScreenHeader';
import { formatPhoneForDisplay, loginWithPasswordRequest, requestLoginOtp } from '../../../services/authApi';
import { useAppContext } from '../../../context/AppContext';
import { appAlert } from '../../../services/dialogService';
import { handleMerchantLoginSession } from '../../../helpers/authLoginNavigation';
import { useSafeBottomPadding } from '../../../helpers/safeArea';
import AuthScreenShell from './AuthScreenShell';
import { AuthWelcome } from './AuthWelcome';

const PasswordLoginView = () => {
    const navigation = useNavigation<any>();
    const route = useRoute<any>();
    const { phoneNumber: routePhone } = route.params || {};
    const { setSession } = useAppContext();

    const [phoneNumber, setPhoneNumber] = useState(String(routePhone || ''));
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [isLoggingIn, setIsLoggingIn] = useState(false);
    const [isSendingForgotOtp, setIsSendingForgotOtp] = useState(false);
    const scrollBottomPadding = useSafeBottomPadding(28);

    const normalizedPhone = phoneNumber.replace(/\D/g, '').slice(-10);

    const handleLogin = async () => {
        try {
            if (normalizedPhone.length !== 10) {
                appAlert('Invalid phone number', 'Please enter a valid 10-digit mobile number.');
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
            if (normalizedPhone.length !== 10) {
                appAlert('Invalid phone number', 'Please enter a valid 10-digit mobile number.');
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

    return (
        <AuthScreenShell bottomPadding={scrollBottomPadding}>
            <ScreenBackButton style={styles.backButton} />
            <AuthWelcome />

            <Text style={styles.formTitle}>Login with password</Text>
            <Text style={styles.formSubtitle}>Enter your registered credentials</Text>

            <Text style={styles.label}>Mobile number</Text>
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
                    value={phoneNumber}
                    onChangeText={setPhoneNumber}
                    maxLength={14}
                />
            </View>

            <View style={styles.passwordLabelRow}>
                <Text style={styles.label}>Password</Text>
                <TouchableOpacity onPress={handleForgotPassword} disabled={isSendingForgotOtp}>
                    <Text style={styles.forgotText}>{isSendingForgotOtp ? 'Sending...' : 'Forgot password?'}</Text>
                </TouchableOpacity>
            </View>
            <View style={styles.inputWrapper}>
                <TextInput
                    placeholder="Enter password"
                    placeholderTextColor="#94A3B8"
                    style={styles.input}
                    secureTextEntry={!showPassword}
                    value={password}
                    onChangeText={setPassword}
                />
                <TouchableOpacity onPress={() => setShowPassword((value) => !value)}>
                    <Text style={styles.showText}>{showPassword ? 'Hide' : 'Show'}</Text>
                </TouchableOpacity>
            </View>

            <TouchableOpacity style={styles.primaryButton} onPress={handleLogin} disabled={isLoggingIn}>
                {isLoggingIn ? (
                    <ActivityIndicator color={colors.white} />
                ) : (
                    <View style={styles.buttonRow}>
                        <Text style={styles.primaryButtonText}>Continue to login</Text>
                        <Feather name="arrow-right" size={18} color="#FFFFFF" />
                    </View>
                )}
            </TouchableOpacity>

            <Text style={styles.switchLine}>
                <Text style={styles.switchLink} onPress={() => navigation.goBack()}>Or login with OTP</Text>
            </Text>

            <View style={styles.dividerRow}>
                <View style={styles.divider} />
                <Text style={styles.dividerText}>or continue with</Text>
                <View style={styles.divider} />
            </View>

            <TouchableOpacity
                style={styles.googleButton}
                onPress={() => appAlert('Google sign-in', 'Google sign-in is not available yet. Continue with your mobile number.')}
            >
                <Text style={styles.googleMark}>G</Text>
                <Text style={styles.googleText}>Google</Text>
            </TouchableOpacity>
        </AuthScreenShell>
    )
}

export default PasswordLoginView

const styles = StyleSheet.create({
    backButton: {
        alignSelf: 'flex-start',
        marginTop: 4,
        marginBottom: 4,
    },
    formTitle: {
        marginTop: 18,
        fontSize: 18,
        fontWeight: '700',
        color: '#0F172A',
    },
    formSubtitle: {
        marginTop: 4,
        marginBottom: 14,
        fontSize: 13,
        color: '#64748B',
    },
    label: {
        fontSize: 13,
        fontWeight: '600',
        color: '#334155',
        marginBottom: 8,
    },
    passwordLabelRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    forgotText: {
        fontSize: 13,
        fontWeight: '600',
        color: colors.primary,
        marginBottom: 8,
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
        color: '#0F172A',
        padding: 0,
    },
    showText: {
        fontSize: 13,
        fontWeight: '700',
        color: colors.primary,
    },
    primaryButton: {
        backgroundColor: colors.primary,
        borderRadius: 14,
        height: 52,
        justifyContent: 'center',
        alignItems: 'center',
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
    dividerRow: {
        marginTop: 16,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    divider: {
        flex: 1,
        height: 1,
        backgroundColor: '#E2E8F0',
    },
    dividerText: {
        fontSize: 12,
        color: '#94A3B8',
    },
    googleButton: {
        marginTop: 14,
        height: 48,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        backgroundColor: '#FFFFFF',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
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
});
