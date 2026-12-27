import React, { useEffect, useRef } from 'react';
import { Animated, Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import LottieView from 'lottie-react-native';
import { colors } from '../helpers/styles';

type Props = {
  visible: boolean;
  bannerTitle?: string;
  onFinished: () => void;
};

const SHOW_MS = 1700;

const BannerPublishCelebration = ({ visible, bannerTitle, onFinished }: Props) => {
  const enter = useRef(new Animated.Value(0)).current;
  const onFinishedRef = useRef(onFinished);
  const finishedRef = useRef(false);
  onFinishedRef.current = onFinished;

  const finish = () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    onFinishedRef.current();
  };

  useEffect(() => {
    if (!visible) {
      enter.setValue(0);
      finishedRef.current = false;
      return undefined;
    }
    Animated.spring(enter, {
      toValue: 1,
      friction: 7,
      tension: 80,
      useNativeDriver: true,
    }).start();
    const timer = setTimeout(finish, SHOW_MS);
    return () => clearTimeout(timer);
  }, [visible, enter]);

  const scale = enter.interpolate({ inputRange: [0, 1], outputRange: [0.86, 1] });
  const quoted = bannerTitle?.trim() ? `"${bannerTitle.trim()}"` : 'Your banner';

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={finish} statusBarTranslucent>
      <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={finish}>
        <Animated.View style={[styles.card, { opacity: enter, transform: [{ scale }] }]}>
          <LinearGradient colors={[colors.primary, colors.primaryDark, '#1E3A8A']} style={styles.header}>
            <LottieView
              source={require('../assets/lottie/offer-confetti.json')}
              autoPlay
              loop={false}
              style={styles.confetti}
              pointerEvents="none"
            />
            <View style={styles.glow} />
            <LottieView
              source={require('../assets/lottie/offer-live.json')}
              autoPlay
              loop={false}
              style={styles.success}
            />
          </LinearGradient>
          <View style={styles.body}>
            <View style={styles.badge}>
              <Text style={styles.badgeText}>BANNER PUBLISHED</Text>
            </View>
            <Text style={styles.title}>Your banner is live</Text>
            <Text style={styles.subtitle}>{quoted} is ready for customers.</Text>
          </View>
          <View style={styles.accent} />
        </Animated.View>
      </TouchableOpacity>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
  },
  card: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: '#fff',
    borderRadius: 28,
    overflow: 'hidden',
  },
  header: {
    height: 220,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  confetti: {
    ...StyleSheet.absoluteFillObject,
    width: '100%',
    height: 260,
  },
  glow: {
    position: 'absolute',
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: 'rgba(255, 107, 0, 0.35)',
  },
  success: {
    width: 180,
    height: 180,
  },
  body: {
    alignItems: 'center',
    paddingHorizontal: 22,
    paddingTop: 16,
    paddingBottom: 22,
  },
  badge: {
    backgroundColor: '#FFF1E6',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  badgeText: {
    color: colors.orangeDark,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  title: {
    marginTop: 10,
    fontSize: 22,
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'center',
  },
  subtitle: {
    marginTop: 6,
    fontSize: 14,
    lineHeight: 20,
    color: '#64748B',
    textAlign: 'center',
    fontWeight: '600',
  },
  accent: {
    height: 5,
    backgroundColor: colors.orange,
  },
});

export default BannerPublishCelebration;
