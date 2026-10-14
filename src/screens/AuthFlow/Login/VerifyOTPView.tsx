import {
    ActivityIndicator,
    StyleSheet,
    Text,
    View,
    Image,
    TextInput,
    TouchableOpacity,
    Pressable,
    ScrollView,
    KeyboardAvoidingView,
    Platform,
    InteractionManager,
} from 'react-native';
import ScreenSafeArea from '../../../components/ScreenSafeArea';
import { useSafeBottomPadding } from '../../../helpers/safeArea';
import React, { useRef, useState, useEffect } from 'react';
import Feather from 'react-native-vector-icons/Feather';
import { ScreenBackButton } from '../../../components/ScreenHeader';
import { colors, screenWidth } from '../../../helpers/styles';
import { useNavigation, useRoute, CommonActions } from '@react-navigation/native';
import SuccessModal from '../../../components/SuccessModal';
import { navigationRef } from '../../../navigation';
import {
    resendOtpRequest,
    verifyLoginOtpRequest,
    verifyRegisterOtpRequest,
} from '../../../services/authApi';
import { useAppContext } from '../../../context/AppContext';
import { appAlert } from '../../../services/dialogService';
import { handleMerchantLoginSession } from '../../../helpers/authLoginNavigation';

const OTP_LENGTH = 4;

/** Defer navigation until after Modal close / layout (avoids failed transitions). */
const afterModalNavigate = (go: () => void) => {
    InteractionManager.runAfterInteractions(() => {
        requestAnimationFrame(() => {
            setTimeout(go, Platform.OS === 'android' ? 80 : 0);
        });
    });
};

const VerifyOTPView = () => {
    const navigation = useNavigation<any>();
    const route = useRoute<any>();
    const { phoneNumber, rawPhoneNumber, flow } = route.params || {};
    const phoneForApi = String(rawPhoneNumber || phoneNumber || '').replace(/\D/g, '').slice(-10);
    const { setSession, clearSession } = useAppContext();

    const [otp, setOtp] = useState('');
    const [isFocused, setIsFocused] = useState(false);
    const [caretIndex, setCaretIndex] = useState(0);
    const [selection, setSelection] = useState<{ start: number; end: number } | undefined>();
    const [timer, setTimer] = useState(45);
    const [showSuccess, setShowSuccess] = useState(false);
    const [isVerifying, setIsVerifying] = useState(false);
    const [isResending, setIsResending] = useState(false);
    const scrollBottomPadding = useSafeBottomPadding(32);

    const otpInputRef = useRef<TextInput | null>(null);

    const filledCount = otp.length;
    const activeIndex = isFocused
        ? Math.min(caretIndex, otp.length >= OTP_LENGTH ? OTP_LENGTH - 1 : otp.length)
        : -1;

    useEffect(() => {
        const interval = setInterval(() => {
            setTimer((prev) => (prev > 0 ? prev - 1 : 0));
        }, 1000);
        return () => clearInterval(interval);
    }, []);

    useEffect(() => {
        const timerId = setTimeout(() => otpInputRef.current?.focus(), 350);
        return () => clearTimeout(timerId);
    }, []);

    const formatTime = (seconds: number) => {
        const mins = Math.floor(seconds / 60);
        const secs = seconds % 60;
        return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
    };

    const sanitizeOtp = (value: string) => value.replace(/\D/g, '').slice(0, OTP_LENGTH);

    const handleOtpChange = (value: string) => {
        setOtp(sanitizeOtp(value));
    };

    const focusOtpAt = (index: number) => {
        const position = Math.min(index, otp.length);
        setCaretIndex(position);
        setSelection({ start: position, end: position });
        otpInputRef.current?.focus();
    };

    useEffect(() => {
        if (!selection) return undefined;
        const timer = setTimeout(() => setSelection(undefined), 60);
        return () => clearTimeout(timer);
    }, [selection]);

    const handleVerify = async () => {
        if (otp.length !== OTP_LENGTH) {
            appAlert('Invalid OTP', `Please enter the ${OTP_LENGTH}-digit code sent to your phone.`);
            focusOtpAt(otp.length);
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
                clearSession,
                onIncompleteSetup: () => setShowSuccess(true),
            });
        } catch (error: any) {
            appAlert('Verification failed', error?.message || 'The OTP is incorrect or expired. Please try again.');
            setOtp('');
            focusOtpAt(0);
        } finally {
            setIsVerifying(false);
        }
    };

    const handleResend = async () => {
        try {
            setIsResending(true);
            if (phoneForApi.length !== 10) {
                throw new Error('Invalid phone number. Please go back and enter your number again.');
            }
            await resendOtpRequest(phoneForApi);
            setOtp('');
            setTimer(45);
            focusOtpAt(0);
        } catch (error: any) {
            appAlert('Resend failed', error?.message || 'Unable to resend OTP right now.');
        } finally {
            setIsResending(false);
        }
    };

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
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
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
                        <Text style={styles.brandName}>Bacht Bazaar</Text>
                    </View>

                    <View style={styles.card}>
                        <Text style={styles.title}>Verify your phone</Text>
                        <Text style={styles.subtitle}>
                            Enter the {OTP_LENGTH}-digit code sent to{' '}
                            <Text style={styles.boldText}>{phoneNumber || '+1 (555) 000-1234'}</Text>
                        </Text>

                        <Text style={styles.otpLabel}>One-time password</Text>

                        <Pressable style={styles.otpWrapper} onPress={() => focusOtpAt(otp.length)}>
                            <TextInput
                                ref={otpInputRef}
                                style={styles.hiddenOtpInput}
                                value={otp}
                                onChangeText={handleOtpChange}
                                onFocus={() => setIsFocused(true)}
                                onBlur={() => setIsFocused(false)}
                                onSelectionChange={(event) => {
                                    setCaretIndex(event.nativeEvent.selection.start);
                                }}
                                selection={selection}
                                keyboardType="number-pad"
                                maxLength={OTP_LENGTH}
                                textContentType="oneTimeCode"
                                autoComplete={Platform.OS === 'android' ? 'sms-otp' : 'one-time-code'}
                                importantForAutofill="yes"
                                autoCorrect={false}
                                spellCheck={false}
                            />

                            <View style={styles.otpRow} pointerEvents="box-none">
                                {Array.from({ length: OTP_LENGTH }).map((_, index) => (
                                    <Pressable
                                        key={index}
                                        style={getBoxStyle(index)}
                                        onPress={() => focusOtpAt(index)}
                                    >
                                        <Text style={styles.otpDigit}>{otp[index] || ''}</Text>
                                        {activeIndex === index ? <View style={styles.focusCursor} /> : null}
                                    </Pressable>
                                ))}
                            </View>
                        </Pressable>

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

                        <View style={styles.resendContainer}>
                            <Text style={styles.resendLabel}>Didn't receive the code?</Text>
                            <TouchableOpacity disabled={timer > 0 || isResending} onPress={handleResend}>
                                <Text style={[styles.resendText, timer > 0 && styles.timerActive]}>
                                    {timer > 0
                                        ? `Resend in ${formatTime(timer)}`
                                        : isResending
                                          ? 'Resending...'
                                          : 'Resend code'}
                                </Text>
                            </TouchableOpacity>
                        </View>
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

            <SuccessModal
                visible={showSuccess}
                onClose={() => setShowSuccess(false)}
                onCompleteProfile={() => {
                    setShowSuccess(false);
                    afterModalNavigate(() => {
                        navigation.dispatch(
                            CommonActions.reset({
                                index: 0,
                                routes: [{ name: 'MerchantOnBoarding' }],
                            }),
                        );
                    });
                }}
                onGoToDashboard={() => {
                    setShowSuccess(false);
                    afterModalNavigate(() => {
                        if (!navigationRef.isReady()) return;
                        navigationRef.dispatch(
                            CommonActions.reset({
                                index: 0,
                                routes: [{ name: 'MainStack' }],
                            }),
                        );
                    });
                }}
            />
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
        position: 'absolute',
        opacity: 0,
        width: 1,
        height: 1,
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
