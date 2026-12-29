import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Easing,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { colors } from '../helpers/styles';
import {
  DOCUMENT_KIND_LABELS,
  VerificationDetailRow,
  VerificationDocumentKind,
  VerificationUiStatus,
  verifyingLabel,
} from '../helpers/documentVerificationUi';
import VerificationAnimation from './VerificationAnimation';

type Props = {
  visible: boolean;
  document: VerificationDocumentKind;
  status: VerificationUiStatus;
  verified?: boolean;
  message?: string;
  details?: VerificationDetailRow[];
  onRetry?: () => void;
  onContinue?: () => void;
  onCloseFailure?: () => void;
};

export default function DocumentVerificationOverlay({
  visible,
  document,
  status,
  verified = false,
  message,
  details = [],
  onRetry,
  onContinue,
  onCloseFailure,
}: Props) {
  const enter = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!visible) {
      enter.setValue(0);
      return;
    }
    Animated.timing(enter, {
      toValue: 1,
      duration: 280,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [enter, status, visible]);

  const title =
    status === 'verifying'
      ? verifyingLabel(document)
      : status === 'success'
        ? verified
          ? 'Document Verified'
          : `${DOCUMENT_KIND_LABELS[document]} saved`
        : 'Verification Failed';

  const subtitle =
    status === 'verifying'
      ? 'Please keep this screen open while we check the official registry.'
      : status === 'success'
        ? verified
          ? 'The official registry confirmed this document. Admin review still applies for the blue tick.'
          : 'Your document was saved. This document is not marked Verified until the registry check succeeds.'
        : message || 'We could not verify this document. Check the details and try again.';

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={status === 'failure' ? onCloseFailure : undefined}>
      <View style={styles.backdrop}>
        <Animated.View
          style={[
            styles.card,
            {
              opacity: enter,
              transform: [
                {
                  translateY: enter.interpolate({
                    inputRange: [0, 1],
                    outputRange: [18, 0],
                  }),
                },
              ],
            },
          ]}
        >
          <Text style={styles.brand}>NearEt</Text>
          <Text style={styles.kicker}>Document verification</Text>
          <VerificationAnimation document={document} status={status} />
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.subtitle}>{subtitle}</Text>

          {status === 'success' && details.length ? (
            <View style={styles.detailsCard}>
              {details.map((row) => (
                <View key={row.label} style={styles.detailRow}>
                  <Text style={styles.detailLabel}>{row.label}</Text>
                  <Text style={styles.detailValue}>{row.value}</Text>
                </View>
              ))}
              {verified ? (
                <View style={styles.verifiedRow}>
                  <MaterialCommunityIcons name="check-decagram" size={18} color="#15803D" />
                  <Text style={styles.verifiedText}>Verified</Text>
                </View>
              ) : null}
            </View>
          ) : null}

          {status === 'failure' ? (
            <View style={styles.errorCard}>
              <MaterialCommunityIcons name="alert-circle-outline" size={18} color="#B91C1C" />
              <Text style={styles.errorText}>{message || 'Verification failed. Please try again.'}</Text>
            </View>
          ) : null}

          {status === 'success' ? (
            <TouchableOpacity style={styles.primaryBtn} onPress={onContinue} activeOpacity={0.88}>
              <Text style={styles.primaryBtnText}>Continue</Text>
            </TouchableOpacity>
          ) : null}

          {status === 'failure' ? (
            <View style={styles.failActions}>
              <TouchableOpacity style={styles.secondaryBtn} onPress={onCloseFailure} activeOpacity={0.88}>
                <Text style={styles.secondaryBtnText}>Close</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.primaryBtnFlex} onPress={onRetry} activeOpacity={0.88}>
                <Text style={styles.primaryBtnText}>Retry</Text>
              </TouchableOpacity>
            </View>
          ) : null}
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  card: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: colors.white,
    borderRadius: 24,
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 20,
    alignItems: 'center',
  },
  brand: {
    fontSize: 20,
    fontWeight: '800',
    color: colors.primary,
  },
  kicker: {
    marginTop: 2,
    marginBottom: 8,
    fontSize: 13,
    fontWeight: '600',
    color: '#64748B',
  },
  title: {
    marginTop: 4,
    fontSize: 20,
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'center',
  },
  subtitle: {
    marginTop: 8,
    fontSize: 13,
    lineHeight: 19,
    color: '#64748B',
    textAlign: 'center',
  },
  detailsCard: {
    width: '100%',
    marginTop: 14,
    backgroundColor: '#F0FDF4',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#BBF7D0',
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 8,
  },
  detailLabel: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '600',
  },
  detailValue: {
    flex: 1,
    textAlign: 'right',
    fontSize: 13,
    color: '#0F172A',
    fontWeight: '700',
  },
  verifiedRow: {
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  verifiedText: {
    color: '#15803D',
    fontWeight: '800',
    fontSize: 13,
  },
  errorCard: {
    width: '100%',
    marginTop: 14,
    backgroundColor: '#FEF2F2',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#FECACA',
    flexDirection: 'row',
    gap: 8,
    alignItems: 'flex-start',
  },
  errorText: {
    flex: 1,
    color: '#B91C1C',
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
  },
  primaryBtn: {
    marginTop: 16,
    width: '100%',
    height: 50,
    borderRadius: 25,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnFlex: {
    flex: 1,
    height: 50,
    borderRadius: 25,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    color: colors.white,
    fontSize: 16,
    fontWeight: '800',
  },
  failActions: {
    marginTop: 16,
    width: '100%',
    flexDirection: 'row',
    gap: 10,
  },
  secondaryBtn: {
    flex: 1,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: {
    color: '#334155',
    fontSize: 16,
    fontWeight: '800',
  },
});
