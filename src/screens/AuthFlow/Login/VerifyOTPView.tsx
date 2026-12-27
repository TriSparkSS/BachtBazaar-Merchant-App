import {
    ActivityIndicator,
    StyleSheet,
    Text,
    View,
    Image,
    TextInput,
    TouchableOpacity,
    ScrollView,
    KeyboardAvoidingView,
    Keyboard,
    Platform,
} from 'react-native';
import ScreenSafeArea from '../../../components/ScreenSafeArea';
import { useSafeBottomPadding } from '../../../helpers/safeArea';
import React, { useCallback, useRef, useState, useEffect } from 'react';
import Feather from 'react-native-vector-icons/Feather';
import { ScreenBackButton } from '../../../components/ScreenHeader';
import { colors, screenWidth } from '../../../helpers/styles';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import {
    resendOtpRequest,
    verifyLoginOtpRequest,
    verifyRegisterOtpRequest,
} from '../../../services/authApi';
import { useAppContext } from '../../../context/AppContext';
import { appAlert } from '../../../services/dialogService';
import { handleMerchantLoginSession } from '../../../helpers/authLoginNavigation';

const OTP_LENGTH = 4;

const ResendTimer = ({ onResend }: { onResend: () => Promise<void> }) => {
    const [secondsLeft, setSecondsLeft] = useState(45);
    const [isResending, setIsResending] = useState(false);

    useEffect(() => {
        const interval = setInterval(() => {
            setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
        }, 1000);
        return () => clearInterval(interval);
    }, []);

    const formatTime = (seconds: number) => {
        const mins = Math.floor(seconds / 60);
        const secs = seconds % 60;
        return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
    };

    const handlePress = async () => {
        if (secondsLeft > 0 || isResending) return;
        try {
            setIsResending(true);
            await onResend();
            setSecondsLeft(45);
        } catch (error: any) {
            appAlert('Resend failed', error?.message || 'Unable to resend OTP right now.');
        } finally {
            setIsResending(false);
        }
    };

    return (
        <View style={styles.resendContainer}>
            <Text style={styles.resendLabel}>Didn't receive the code?</Text>
            <TouchableOpacity disabled={secondsLeft > 0 || isResending} onPress={handlePress}>
                <Text style={[styles.resendText, secondsLeft > 0 && styles.timerActive]}>
                    {secondsLeft > 0
                        ? `Resend in ${formatTime(secondsLeft)}`
                        : isResending
                          ? 'Resending...'
                          : 'Resend code'}
                </Text>
            </TouchableOpacity>
        </View>
    );
};

const VerifyOTPView = () => {
    const navigation = useNavigation<any>();
    const route = useRoute<any>();
    const { phoneNumber, rawPhoneNumber, flow } = route.params || {};
    const phoneForApi = String(rawPhoneNumber || phoneNumber || '').replace(/\D/g, '').slice(-10);
    const { setSession } = useAppContext();

    const [otp, setOtp] = useState('');
    const [isFocused, setIsFocused] = useState(false);
    const [isVerifying, setIsVerifying] = useState(false);
    const scrollBottomPadding = useSafeBottomPadding(32);

    const otpInputRef = useRef<TextInput | null>(null);
    const keyboardVisibleRef = useRef(false);
    const reopenKeyboardTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

    const filledCount = otp.length;
    const activeIndex = isFocused ? Math.min(otp.length, OTP_LENGTH - 1) : -1;

    useEffect(() => {
        const showSub = Keyboard.addListener('keyboardDidShow', () => {
            keyboardVisibleRef.current = true;
        });
        const hideSub = Keyboard.addListener('keyboardDidHide', () => {
            keyboardVisibleRef.current = false;
        });
        return () => {
            showSub.remove();
            hideSub.remove();
            if (reopenKeyboardTimer.current) {
                clearTimeout(reopenKeyboardTimer.current);
            }
        };
    }, []);

    const focusOtpInput = useCallback((forceKeyboard = false) => {
        const input = otpInputRef.current;
        if (!input) return;
        const keyboardHidden = !keyboardVisibleRef.current;
        if (forceKeyboard && input.isFocused() && keyboardHidden) {
            input.blur();
            if (reopenKeyboardTimer.current) clearTimeout(reopenKeyboardTimer.current);
            reopenKeyboardTimer.current = setTimeout(() => {
                otpInputRef.current?.focus();
            }, 40);
            return;
        }
        input.focus();
    }, []);

    useFocusEffect(
        useCallback(() => {
            let didFocus = false;
            let focusDelay: ReturnType<typeof setTimeout> | undefined;
            const focusAfterTransition = () => {
                if (didFocus) return;
                didFocus = true;
                focusDelay = setTimeout(() => {
                    otpInputRef.current?.focus();
                }, 80);
            };
            const unsubscribe = navigation.addListener('transitionEnd', (event: { data?: { closing?: boolean } }) => {
                if (event?.data?.closing) return;
                focusAfterTransition();
            });
            const fallback = setTimeout(focusAfterTransition, 600);
            return () => {
                unsubscribe();
                clearTimeout(fallback);
                if (focusDelay) clearTimeout(focusDelay);
            };
        }, [navigation]),
    );

    const sanitizeOtp = (value: string) => value.replace(/\D/g, '').slice(0, OTP_LENGTH);

    const handleOtpChange = (value: string) => {
        setOtp(sanitizeOtp(value));
    };

    const handleVerify = async () => {
        if (otp.length !== OTP_LENGTH) {
            appAlert('Invalid OTP', `Please enter the ${OTP_LENGTH}-digit code sent to your phone.`);
            focusOtpInput(true);
            return;
        }

        try {
            setIsVerifying(true);
            if (phoneForApi.length !== 10) {
                throw new Error('Invalid phone number. Please go back and enter your number again.');
            }

            if (flow === 'signup') {
                const response = await verifyRegisterOtpRequest(phoneForApi, otp);
                await setSession(response.token, response.merchant);
                navigation.navigate('SecureAccount', {
                    phoneNumber,
                    merchantId: response.merchant._id,
                });
                return;
            }

            const response = await verifyLoginOtpRequest(phoneForApi, otp);

            if (flow === 'forgot') {
                navigation.navigate('ForgotPasswordReset', {
                    otpToken: response.token,
                    phoneNumber,
                });
                return;
            }
            const sessionStatus = await setSession(response.token, response.merchant);
            await handleMerchantLoginSession({
                sessionStatus,
            });
        } catch (error: any) {
            appAlert('Verification failed', error?.message || 'The OTP is incorrect or expired. Please try again.');
            setOtp('');
            focusOtpInput(true);
        } finally {
            setIsVerifying(false);
        }
    };

    const resendOtp = useCallback(async () => {
        if (phoneForApi.length !== 10) {
            throw new Error('Invalid phone number. Please go back and enter your number again.');
        }
        await resendOtpRequest(phoneForApi);
        setOtp('');
        otpInputRef.current?.focus();
    }, [phoneForApi]);

    const getBoxStyle = (index: number) => {
        const isActive = activeIndex === index;
        const isFilled = Boolean(otp[index]);

        if (isActive) return [styles.otpBox, styles.otpBoxFocused];
        if (isFilled) return [styles.otpBox, styles.otpBoxFilled];
        return styles.otpBox;
    };

    return (
        <ScreenSafeArea style={styles.container} edges={['top']}>
            <KeyboardAvoidingView
                style={styles.flex}
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                keyboardVerticalOffset={Platform.OS === 'ios' ? 8 : 0}
            >
                <ScrollView
                    showsVerticalScrollIndicator={false}
                    keyboardShouldPersistTaps="handled"
                    contentContainerStyle={[styles.scrollContent, { paddingBottom: scrollBottomPadding }]}
                >
                    <ScreenBackButton style={styles.backButton} />

                    <View style={styles.brandContainer}>
                        <Image
                            source={require('../../../assets/logo.png')}
                            style={styles.logo}
                            resizeMode="contain"
                        />
                        <Text style={styles.brandName}>NearEt Merchant</Text>
                    </View>

                    <View style={styles.card}>
                        <Text style={styles.title}>Verify your phone</Text>
                        <Text style={styles.subtitle}>
                            Enter the {OTP_LENGTH}-digit code sent to{' '}
                            <Text style={styles.boldText}>{phoneNumber || '+1 (555) 000-1234'}</Text>
                        </Text>

                        <Text style={styles.otpLabel}>One-time password</Text>

                        <View style={styles.otpWrapper} collapsable={false}>
                            <View style={styles.otpRow} pointerEvents="none">
                                {Array.from({ length: OTP_LENGTH }).map((_, index) => (
                                    <View key={index} style={getBoxStyle(index)}>
                                        <Text style={styles.otpDigit}>{otp[index] || ''}</Text>
                                        {activeIndex === index ? <View style={styles.focusCursor} /> : null}
                                    </View>
                                ))}
                            </View>
                            <TextInput
                                ref={otpInputRef}
                                style={styles.hiddenOtpInput}
                                value={otp}
                                onChangeText={handleOtpChange}
                                onFocus={() => setIsFocused(true)}
                                onBlur={() => setIsFocused(false)}
                                onPressIn={() => focusOtpInput(true)}
                                keyboardType="number-pad"
                                inputMode="numeric"
                                maxLength={OTP_LENGTH}
                                caretHidden
                                showSoftInputOnFocus
                                editable={!isVerifying}
                                textContentType="oneTimeCode"
                                autoComplete={Platform.OS === 'android' ? 'sms-otp' : 'one-time-code'}
                                importantForAutofill="yes"
                                autoCorrect={false}
                                autoCapitalize="none"
                                spellCheck={false}
                                underlineColorAndroid="transparent"
                                contextMenuHidden={false}
                            />
                        </View>

                        <View style={styles.progressRow}>
                            <Text style={styles.progressText}>
                                {filledCount} of {OTP_LENGTH} digits entered
                            </Text>
                            <Text style={styles.progressText}>
                                {isFocused ? `Typing digit ${activeIndex + 1}` : 'Tap a box to edit'}
                            </Text>
                        </View>

                        <TouchableOpacity
                            style={[styles.primaryButton, otp.length !== OTP_LENGTH && styles.primaryButtonDisabled]}
                            onPress={handleVerify}
                            disabled={isVerifying || otp.length !== OTP_LENGTH}
                        >
                            {isVerifying ? (
                                <ActivityIndicator color={colors.white} />
                            ) : (
                                <Text style={styles.primaryButtonText}>Verify & Continue</Text>
                            )}
                        </TouchableOpacity>

                        <ResendTimer onResend={resendOtp} />
                    </View>

                    <View style={styles.helpSection}>
                        <Text style={styles.footerLabel}>Need help with your account?</Text>
                        <TouchableOpacity style={styles.contactRow} activeOpacity={0.85}>
                            <View style={styles.helpIcon}>
                                <Feather name="headphones" size={14} color={colors.white} />
                            </View>
                            <Text style={styles.contactText}>Contact support</Text>
                        </TouchableOpacity>
                    </View>
                </ScrollView>
            </KeyboardAvoidingView>
        </ScreenSafeArea>
    );
};

export default VerifyOTPView;

const BOX_SIZE = Math.min(52, (screenWidth - 80) / OTP_LENGTH);

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#F4F7FB',
    },
    flex: {
        flex: 1,
    },
    scrollContent: {
        flexGrow: 1,
        paddingHorizontal: 20,
    },
    backButton: {
        alignSelf: 'flex-start',
        marginTop: 8,
    },
    brandContainer: {
        alignItems: 'center',
        marginTop: 12,
        marginBottom: 20,
    },
    logo: {
        width: 64,
        height: 64,
        marginBottom: 8,
    },
    brandName: {
        fontSize: 22,
        fontWeight: '800',
        color: colors.primary,
    },
    card: {
        backgroundColor: colors.white,
        borderRadius: 20,
        padding: 20,
        borderWidth: 1,
        borderColor: '#E8EDF4',
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.06,
        shadowRadius: 12,
        elevation: 3,
    },
    title: {
        fontSize: 24,
        fontWeight: '800',
        color: '#0F172A',
        textAlign: 'center',
        marginBottom: 8,
    },
    subtitle: {
        fontSize: 15,
        color: '#64748B',
        textAlign: 'center',
        lineHeight: 22,
        marginBottom: 22,
    },
    boldText: {
        fontWeight: '700',
        color: '#0F172A',
    },
    otpLabel: {
        fontSize: 13,
        fontWeight: '700',
        color: '#475569',
        marginBottom: 12,
        textAlign: 'center',
        textTransform: 'uppercase',
        letterSpacing: 0.6,
    },
    otpWrapper: {
        position: 'relative',
        marginBottom: 10,
    },
    hiddenOtpInput: {
        ...StyleSheet.absoluteFillObject,
        zIndex: 2,
        opacity: 0.01,
        color: 'transparent',
        backgroundColor: 'transparent',
        fontSize: 16,
        padding: 0,
    },
    otpRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        gap: 4,
    },
    otpBox: {
        width: BOX_SIZE,
        height: BOX_SIZE + 8,
        borderWidth: 1.5,
        borderColor: '#E2E8F0',
        borderRadius: 14,
        backgroundColor: '#F8FAFC',
        alignItems: 'center',
        justifyContent: 'center',
    },
    otpBoxFocused: {
        borderColor: colors.primary,
        backgroundColor: '#EFF6FF',
        borderWidth: 2,
        shadowColor: colors.primary,
        shadowOffset: { width: 0, height: 0 },
        shadowOpacity: 0.25,
        shadowRadius: 6,
        elevation: 2,
    },
    otpBoxFilled: {
        borderColor: '#BFDBFE',
        backgroundColor: colors.white,
    },
    otpDigit: {
        fontSize: 24,
        fontWeight: '800',
        color: '#0F172A',
    },
    focusCursor: {
        position: 'absolute',
        bottom: 10,
        width: 16,
        height: 2,
        borderRadius: 2,
        backgroundColor: colors.primary,
    },
    progressRow: {
        marginBottom: 20,
        gap: 4,
    },
    progressText: {
        textAlign: 'center',
        fontSize: 12,
        fontWeight: '600',
        color: '#64748B',
    },
    primaryButton: {
        backgroundColor: colors.primary,
        borderRadius: 14,
        height: 54,
        minHeight: 54,
        flexShrink: 0,
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 16,
    },
    primaryButtonDisabled: {
        backgroundColor: '#93C5FD',
    },
    primaryButtonText: {
        fontSize: 16,
        fontWeight: '800',
        color: colors.white,
    },
    resendContainer: {
        alignItems: 'center',
        gap: 6,
    },
    resendLabel: {
        fontSize: 14,
        color: '#64748B',
    },
    resendText: {
        fontSize: 14,
        color: colors.primary,
        fontWeight: '700',
    },
    timerActive: {
        color: '#64748B',
    },
    helpSection: {
        marginTop: 24,
        paddingTop: 18,
        borderTopWidth: 1,
        borderTopColor: '#E8EDF4',
        alignItems: 'center',
        gap: 10,
    },
    footerLabel: {
        fontSize: 14,
        color: '#64748B',
    },
    contactRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderRadius: 999,
        backgroundColor: '#EFF6FF',
        borderWidth: 1,
        borderColor: '#BFDBFE',
    },
    helpIcon: {
        width: 24,
        height: 24,
        borderRadius: 12,
        backgroundColor: colors.primary,
        justifyContent: 'center',
        alignItems: 'center',
    },
    contactText: {
        fontSize: 14,
        color: colors.primary,
        fontWeight: '700',
    },
});
