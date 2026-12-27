import React, { useEffect, useRef } from 'react';
import { Animated, Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import LottieView from 'lottie-react-native';
import { colors } from '../helpers/styles';

type Props = {
  visible: boolean;
  pending: boolean;
  offerTitle?: string;
  onViewOffers: () => void;
  onCreateAnother: () => void;
  onClose?: () => void;
};

const OfferPublishResultModal = ({ visible, pending, offerTitle, onViewOffers, onCreateAnother, onClose }: Props) => {
  const dismiss = onClose || onViewOffers;
  const enter = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(0)).current;
  const lottieRef = useRef<LottieView>(null);

  useEffect(() => {
    if (!visible) {
      enter.setValue(0);
      pulse.stopAnimation();
      pulse.setValue(0);
      return;
    }
    Animated.spring(enter, { toValue: 1, friction: 6, tension: 64, useNativeDriver: true }).start();
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 1100, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 1100, useNativeDriver: true }),
      ]),
    ).start();
    const t = setTimeout(() => lottieRef.current?.play(), 80);
    return () => clearTimeout(t);
  }, [visible, pending, enter, pulse]);

  const scale = enter.interpolate({ inputRange: [0, 1], outputRange: [0.78, 1] });
  const translateY = enter.interpolate({ inputRange: [0, 1], outputRange: [28, 0] });
  const glowScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1.12] });
  const glowOpacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.28, 0.55] });

  const headerColors = pending ? ['#FFF7ED', '#FFEDD5', '#FFFFFF'] : ['#ECFDF5', '#D1FAE5', '#FFFFFF'];
  const kicker = pending ? 'SENT FOR ADMIN REVIEW' : 'CONGRATULATIONS';
  const title = pending ? 'Your offer is published — now waiting for admin' : 'Your offer is live!';
  const quoted = offerTitle?.trim() ? `"${offerTitle.trim()}"` : 'Your offer';
  const body = pending
    ? `${quoted} was submitted successfully. An admin will check it shortly. Once approved, customers will see it in your shop.`
    : `${quoted} is now visible to customers. They can find it in your shop and claim it right away.`;

  const steps = pending
    ? [
        { icon: 'check-circle', label: 'Submitted', active: true, done: true },
        { icon: 'account-clock', label: 'Admin review', active: true, done: false },
        { icon: 'storefront', label: 'Goes live', active: false, done: false },
      ]
    : [
        { icon: 'check-circle', label: 'Submitted', active: true, done: true },
        { icon: 'shield-check', label: 'Verified', active: true, done: true },
        { icon: 'storefront', label: 'Live now', active: true, done: true },
      ];

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={dismiss}>
      <View style={styles.backdrop}>
        <Animated.View style={[styles.cardWrap, { opacity: enter, transform: [{ scale }, { translateY }] }]}>
          <View style={styles.card}>
            <TouchableOpacity style={styles.closeBtn} onPress={dismiss} activeOpacity={0.85}>
              <MaterialCommunityIcons name="close" size={18} color="#475569" />
            </TouchableOpacity>
            <LinearGradient colors={headerColors} style={styles.header}>
              {!pending ? (
                <LottieView
                  source={require('../assets/lottie/offer-confetti.json')}
                  autoPlay
                  loop={false}
                  style={styles.confetti}
                  pointerEvents="none"
                />
              ) : null}

              <Animated.View
                style={[
                  styles.glow,
                  {
                    backgroundColor: pending ? '#FDBA74' : '#6EE7B7',
                    opacity: glowOpacity,
                    transform: [{ scale: glowScale }],
                  },
                ]}
              />

              <LottieView
                ref={lottieRef}
                source={pending ? require('../assets/lottie/offer-pending.json') : require('../assets/lottie/offer-live.json')}
                autoPlay
                loop={pending}
                style={pending ? styles.lottiePending : styles.lottieLive}
              />
            </LinearGradient>

            <View style={styles.bodyWrap}>
              <View style={[styles.badge, pending ? styles.badgePending : styles.badgeLive]}>
                <MaterialCommunityIcons
                  name={pending ? 'clock-check-outline' : 'party-popper'}
                  size={14}
                  color={pending ? '#C2410C' : '#047857'}
                />
                <Text style={[styles.badgeText, { color: pending ? '#C2410C' : '#047857' }]}>{kicker}</Text>
              </View>

              <Text style={styles.title}>{title}</Text>
              <Text style={styles.body}>{body}</Text>

              <View style={styles.timeline}>
                {steps.map((step, index) => (
                  <View key={step.label} style={styles.stepCol}>
                    <View style={styles.stepRow}>
                      {index > 0 ? <View style={[styles.stepLine, step.done || step.active ? styles.stepLineOn : null]} /> : <View style={styles.stepLineSpacer} />}
                      <View style={[styles.stepDot, step.done ? styles.stepDotDone : step.active ? styles.stepDotActive : styles.stepDotIdle]}>
                        <MaterialCommunityIcons name={step.icon} size={14} color={step.done || step.active ? '#fff' : '#94A3B8'} />
                      </View>
                      {index < steps.length - 1 ? <View style={[styles.stepLine, steps[index + 1].done || steps[index + 1].active ? styles.stepLineOn : null]} /> : <View style={styles.stepLineSpacer} />}
                    </View>
                    <Text style={[styles.stepLabel, step.done || step.active ? styles.stepLabelOn : null]}>{step.label}</Text>
                  </View>
                ))}
              </View>

              <View style={[styles.note, pending ? styles.pendingNote : styles.liveNote]}>
                <MaterialCommunityIcons
                  name={pending ? 'information-outline' : 'check-decagram'}
                  size={20}
                  color={pending ? '#B45309' : '#15803D'}
                />
                <Text style={[styles.noteText, { color: pending ? '#92400E' : '#166534' }]}>
                  {pending
                    ? 'You do not need to wait on this screen. We will go live automatically after admin approval.'
                    : 'Share your shop QR so nearby customers can claim this offer faster.'}
                </Text>
              </View>

              <TouchableOpacity style={styles.primaryBtn} onPress={onViewOffers} activeOpacity={0.9}>
                <LinearGradient colors={[colors.primary, '#1D4ED8']} style={styles.primaryFill}>
                  <Text style={styles.primaryBtnText}>View my offers</Text>
                  <MaterialCommunityIcons name="arrow-right" size={18} color="#fff" />
                </LinearGradient>
              </TouchableOpacity>
              <TouchableOpacity style={styles.secondaryBtn} onPress={onCreateAnother} activeOpacity={0.9}>
                <Text style={styles.secondaryBtnText}>Create another offer</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.62)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 18,
  },
  cardWrap: { width: '100%' },
  closeBtn: {
    position: 'absolute',
    top: 10,
    right: 10,
    zIndex: 4,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    width: '100%',
    backgroundColor: '#fff',
    borderRadius: 28,
    overflow: 'hidden',
    shadowColor: '#0F172A',
    shadowOpacity: 0.2,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
    elevation: 12,
  },
  header: {
    height: 210,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  confetti: {
    ...StyleSheet.absoluteFillObject,
    width: '100%',
    height: 280,
    top: -20,
  },
  glow: {
    position: 'absolute',
    width: 150,
    height: 150,
    borderRadius: 75,
  },
  lottieLive: { width: 176, height: 176 },
  lottiePending: { width: 200, height: 200 },
  bodyWrap: { paddingHorizontal: 20, paddingTop: 6, paddingBottom: 18, alignItems: 'center' },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  badgePending: { backgroundColor: '#FFEDD5' },
  badgeLive: { backgroundColor: '#D1FAE5' },
  badgeText: { fontSize: 11, fontWeight: '800', letterSpacing: 0.6 },
  title: { fontSize: 22, fontWeight: '800', color: '#0F172A', textAlign: 'center', marginTop: 10, lineHeight: 28 },
  body: { fontSize: 14, color: '#64748B', textAlign: 'center', lineHeight: 21, marginTop: 8 },
  timeline: {
    flexDirection: 'row',
    width: '100%',
    marginTop: 16,
    marginBottom: 4,
  },
  stepCol: { flex: 1, alignItems: 'center' },
  stepRow: { flexDirection: 'row', alignItems: 'center', width: '100%' },
  stepLine: { flex: 1, height: 2, backgroundColor: '#E2E8F0' },
  stepLineOn: { backgroundColor: '#34D399' },
  stepLineSpacer: { flex: 1 },
  stepDot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepDotDone: { backgroundColor: '#10B981' },
  stepDotActive: { backgroundColor: '#F59E0B' },
  stepDotIdle: { backgroundColor: '#E2E8F0' },
  stepLabel: { marginTop: 6, fontSize: 11, fontWeight: '700', color: '#94A3B8' },
  stepLabelOn: { color: '#0F172A' },
  note: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    borderRadius: 16,
    padding: 12,
    marginTop: 14,
    width: '100%',
  },
  pendingNote: { backgroundColor: '#FFFBEB', borderWidth: 1, borderColor: '#FDE68A' },
  liveNote: { backgroundColor: '#F0FDF4', borderWidth: 1, borderColor: '#BBF7D0' },
  noteText: { flex: 1, fontSize: 13, lineHeight: 18, fontWeight: '600' },
  primaryBtn: { marginTop: 16, width: '100%', borderRadius: 16, overflow: 'hidden' },
  primaryFill: {
    minHeight: 52,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryBtnText: { color: '#fff', fontSize: 15, fontWeight: '800' },
  secondaryBtn: {
    marginTop: 10,
    width: '100%',
    minHeight: 48,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: { color: '#1D4ED8', fontSize: 14, fontWeight: '800' },
});

export default OfferPublishResultModal;
