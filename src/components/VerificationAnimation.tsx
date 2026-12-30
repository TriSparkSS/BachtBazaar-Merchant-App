import React, { useEffect, useState } from 'react';
import { AccessibilityInfo, StyleSheet, View, ViewStyle } from 'react-native';
import LottieView from 'lottie-react-native';
import {
  DOCUMENT_KIND_LABELS,
  VerificationDocumentKind,
  VerificationUiStatus,
} from '../helpers/documentVerificationUi';

const SCANS = {
  aadhaar: require('../assets/lottie/verification/aadhaar_verification.json'),
  pan: require('../assets/lottie/verification/pan_verification.json'),
  gst: require('../assets/lottie/verification/gst_verification.json'),
  trade_license: require('../assets/lottie/verification/trade_license_verification.json'),
  udyam: require('../assets/lottie/verification/udyam_verification.json'),
  fssai: require('../assets/lottie/verification/fssai_verification.json'),
  shop_registration: require('../assets/lottie/verification/shop_registration_verification.json'),
};

const SUCCESS = require('../assets/lottie/verification/verification_success.json');
const FAILURE = require('../assets/lottie/verification/verification_failed.json');

type Props = {
  document: VerificationDocumentKind;
  status: VerificationUiStatus | 'preview';
  style?: ViewStyle;
};

export default function VerificationAnimation({ document, status, style }: Props) {
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (mounted) {
          setReduceMotion(Boolean(enabled));
        }
      })
      .catch(() => undefined);
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);

  const source =
    status === 'success' ? SUCCESS : status === 'failure' ? FAILURE : SCANS[document];
  const looping = status === 'verifying' && !reduceMotion;
  const label =
    status === 'preview'
      ? DOCUMENT_KIND_LABELS[document]
      : status === 'verifying'
        ? `Verifying ${DOCUMENT_KIND_LABELS[document]}`
        : status === 'success'
          ? `${DOCUMENT_KIND_LABELS[document]} verified`
          : `${DOCUMENT_KIND_LABELS[document]} verification failed`;

  return (
    <View accessible accessibilityLabel={label} pointerEvents="none" style={[styles.container, style]}>
      <LottieView
        key={`${document}:${status}:${reduceMotion ? 'static' : 'motion'}`}
        source={source}
        autoPlay={!reduceMotion && status !== 'preview'}
        loop={looping}
        progress={status === 'preview' || reduceMotion ? (status === 'preview' ? 0 : 1) : undefined}
        resizeMode="contain"
        style={styles.animation}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    maxWidth: 360,
    aspectRatio: 360 / 260,
    alignSelf: 'center',
  },
  animation: {
    width: '100%',
    height: '100%',
  },
});
