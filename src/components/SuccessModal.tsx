import React, { useEffect, useRef, useState } from 'react';
import {
    Animated,
    Dimensions,
    Easing,
    Modal,
    Platform,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import LottieView from 'lottie-react-native';
import LinearGradient from 'react-native-linear-gradient';
import { colors } from '../helpers/styles';

const { width } = Dimensions.get('window');
const CELEBRATION_MS = 2200;

interface SuccessModalProps {
    visible: boolean;
    onClose: () => void;
    onCompleteProfile: () => void;
    onGoToDashboard: () => void;
}

const SuccessModal: React.FC<SuccessModalProps> = ({
    visible,
    onClose,
    onCompleteProfile,
    onGoToDashboard,
}) => {
    const [showChoices, setShowChoices] = useState(false);
    const celebrateEnter = useRef(new Animated.Value(0)).current;
    const celebratePulse = useRef(new Animated.Value(0)).current;
    const choiceEnter = useRef(new Animated.Value(0)).current;
    const titleEnter = useRef(new Animated.Value(0)).current;
    const buttonsEnter = useRef(new Animated.Value(0)).current;
    const iconPop = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        if (!visible) {
            setShowChoices(false);
            celebrateEnter.setValue(0);
            celebratePulse.setValue(0);
            choiceEnter.setValue(0);
            titleEnter.setValue(0);
            buttonsEnter.setValue(0);
            iconPop.setValue(0);
            return undefined;
        }

        setShowChoices(false);
        celebrateEnter.setValue(0);
        Animated.spring(celebrateEnter, {
            toValue: 1,
            friction: 6,
            tension: 72,
            useNativeDriver: true,
        }).start();

        const pulseLoop = Animated.loop(
            Animated.sequence([
                Animated.timing(celebratePulse, {
                    toValue: 1,
                    duration: 900,
                    easing: Easing.inOut(Easing.ease),
                    useNativeDriver: true,
                }),
                Animated.timing(celebratePulse, {
                    toValue: 0,
                    duration: 900,
                    easing: Easing.inOut(Easing.ease),
                    useNativeDriver: true,
                }),
            ]),
        );
        pulseLoop.start();

        const timer = setTimeout(() => setShowChoices(true), CELEBRATION_MS);
        return () => {
            clearTimeout(timer);
            pulseLoop.stop();
        };
    }, [visible, celebrateEnter, celebratePulse]);

    useEffect(() => {
        if (!visible || !showChoices) {
            return;
        }

        choiceEnter.setValue(0);
        titleEnter.setValue(0);
        buttonsEnter.setValue(0);
        iconPop.setValue(0);

        Animated.sequence([
            Animated.spring(choiceEnter, {
                toValue: 1,
                friction: 7,
                tension: 68,
                useNativeDriver: true,
            }),
            Animated.parallel([
                Animated.timing(titleEnter, {
                    toValue: 1,
                    duration: 280,
                    easing: Easing.out(Easing.cubic),
                    useNativeDriver: true,
                }),
                Animated.spring(iconPop, {
                    toValue: 1,
                    friction: 5,
                    tension: 90,
                    useNativeDriver: true,
                }),
            ]),
            Animated.timing(buttonsEnter, {
                toValue: 1,
                duration: 320,
                easing: Easing.out(Easing.cubic),
                useNativeDriver: true,
            }),
        ]).start();
    }, [visible, showChoices, choiceEnter, titleEnter, buttonsEnter, iconPop]);

    const celebrateScale = celebrateEnter.interpolate({
        inputRange: [0, 1],
        outputRange: [0.72, 1],
    });
    const celebrateGlowScale = celebratePulse.interpolate({
        inputRange: [0, 1],
        outputRange: [0.88, 1.16],
    });
    const celebrateGlowOpacity = celebratePulse.interpolate({
        inputRange: [0, 1],
        outputRange: [0.22, 0.5],
    });
    const choiceScale = choiceEnter.interpolate({
        inputRange: [0, 1],
        outputRange: [0.84, 1],
    });
    const choiceTranslateY = choiceEnter.interpolate({
        inputRange: [0, 1],
        outputRange: [36, 0],
    });
    const titleTranslateY = titleEnter.interpolate({
        inputRange: [0, 1],
        outputRange: [12, 0],
    });
    const buttonsTranslateY = buttonsEnter.interpolate({
        inputRange: [0, 1],
        outputRange: [18, 0],
    });
    const iconScale = iconPop.interpolate({
        inputRange: [0, 1],
        outputRange: [0.4, 1],
    });

    return (
        <Modal
            transparent
            visible={visible}
            animationType="fade"
            onRequestClose={onClose}
            presentationStyle={Platform.OS === 'ios' ? 'overFullScreen' : undefined}
            statusBarTranslucent={Platform.OS === 'android'}
        >
            <View style={styles.overlay}>
                {!showChoices ? (
                    <TouchableOpacity
                        activeOpacity={1}
                        onPress={() => setShowChoices(true)}
                        style={styles.celebrationHit}
                    >
                        <Animated.View
                            style={[
                                styles.celebrationCard,
                                {
                                    opacity: celebrateEnter,
                                    transform: [{ scale: celebrateScale }],
                                },
                            ]}
                        >
                            <LinearGradient
                                colors={['#ECFDF5', '#D1FAE5', '#FFFFFF']}
                                style={styles.celebrationInner}
                            >
                                <LottieView
                                    source={require('../assets/lottie/offer-confetti.json')}
                                    autoPlay
                                    loop={false}
                                    style={styles.confetti}
                                    pointerEvents="none"
                                />
                                <Animated.View
                                    style={[
                                        styles.glow,
                                        {
                                            opacity: celebrateGlowOpacity,
                                            transform: [{ scale: celebrateGlowScale }],
                                        },
                                    ]}
                                />
                                <LottieView
                                    source={require('../assets/lottie/offer-live.json')}
                                    autoPlay
                                    loop={false}
                                    style={styles.celebrationLottie}
                                />
                                <Text style={styles.celebrationTitle}>Account created</Text>
                                <Text style={styles.celebrationSubtitle}>Welcome to NearEt Merchant</Text>
                            </LinearGradient>
                        </Animated.View>
                    </TouchableOpacity>
                ) : (
                    <Animated.View
                        style={[
                            styles.modalCard,
                            {
                                opacity: choiceEnter,
                                transform: [{ scale: choiceScale }, { translateY: choiceTranslateY }],
                            },
                        ]}
                    >
                        <Animated.View
                            style={[
                                styles.iconContainer,
                                { transform: [{ scale: iconScale }] },
                            ]}
                        >
                            <LottieView
                                source={require('../assets/lottie/offer-live.json')}
                                autoPlay
                                loop={false}
                                style={styles.successLottie}
                            />
                        </Animated.View>

                        <Animated.View
                            style={{
                                opacity: titleEnter,
                                transform: [{ translateY: titleTranslateY }],
                            }}
                        >
                            <Text style={styles.title}>Account created successfully</Text>
                            <Text style={styles.subtitle}>
                                Your merchant account is ready. Go to the dashboard now, or set up your profile and store.
                            </Text>
                        </Animated.View>

                        <Animated.View
                            style={[
                                styles.actions,
                                {
                                    opacity: buttonsEnter,
                                    transform: [{ translateY: buttonsTranslateY }],
                                },
                            ]}
                        >
                            <TouchableOpacity style={styles.primaryButton} onPress={onCompleteProfile}>
                                <Text style={styles.primaryButtonText}>Setup Account</Text>
                            </TouchableOpacity>

                            <TouchableOpacity style={styles.secondaryButton} onPress={onGoToDashboard}>
                                <Text style={styles.secondaryButtonText}>Go to Dashboard</Text>
                            </TouchableOpacity>
                        </Animated.View>
                    </Animated.View>
                )}
            </View>
        </Modal>
    );
};

export default SuccessModal;

const styles = StyleSheet.create({
    overlay: {
        flex: 1,
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    celebrationHit: {
        width: '100%',
        alignItems: 'center',
        justifyContent: 'center',
    },
    celebrationCard: {
        width: width * 0.82,
        borderRadius: 28,
        overflow: 'hidden',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 12 },
        shadowOpacity: 0.22,
        shadowRadius: 18,
        elevation: 16,
    },
    celebrationInner: {
        alignItems: 'center',
        paddingTop: 18,
        paddingBottom: 28,
        paddingHorizontal: 20,
        minHeight: 280,
        justifyContent: 'center',
    },
    confetti: {
        position: 'absolute',
        width: '120%',
        height: 260,
        top: -20,
    },
    glow: {
        position: 'absolute',
        width: 150,
        height: 150,
        borderRadius: 75,
        backgroundColor: '#6EE7B7',
        top: 48,
    },
    celebrationLottie: {
        width: 168,
        height: 168,
    },
    celebrationTitle: {
        marginTop: 4,
        fontSize: 22,
        fontWeight: '800',
        color: '#065F46',
        textAlign: 'center',
    },
    celebrationSubtitle: {
        marginTop: 6,
        fontSize: 14,
        fontWeight: '600',
        color: '#047857',
        textAlign: 'center',
    },
    modalCard: {
        width: width * 0.85,
        backgroundColor: colors.white,
        borderRadius: 24,
        padding: 24,
        alignItems: 'center',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.25,
        shadowRadius: 20,
        elevation: 15,
    },
    iconContainer: {
        marginBottom: 8,
    },
    successLottie: {
        width: 120,
        height: 120,
    },
    title: {
        fontSize: 22,
        fontWeight: 'bold',
        color: colors.black,
        marginBottom: 12,
        textAlign: 'center',
    },
    subtitle: {
        fontSize: 15,
        color: colors.lightGray,
        textAlign: 'center',
        lineHeight: 22,
        marginBottom: 30,
    },
    actions: {
        width: '100%',
    },
    primaryButton: {
        backgroundColor: colors.primary,
        borderRadius: 30,
        height: 56,
        width: '100%',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 12,
        shadowColor: '#2563EB',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
        elevation: 6,
    },
    primaryButtonText: {
        fontSize: 16,
        fontWeight: 'bold',
        color: colors.white,
    },
    secondaryButton: {
        backgroundColor: '#F3F4F6',
        borderRadius: 30,
        height: 56,
        width: '100%',
        justifyContent: 'center',
        alignItems: 'center',
    },
    secondaryButtonText: {
        fontSize: 16,
        fontWeight: '600',
        color: colors.lightGray,
    },
});
