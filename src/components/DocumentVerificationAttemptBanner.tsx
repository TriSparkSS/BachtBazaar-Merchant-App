import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import {
  attemptBannerMessage,
  PaidVerificationAttemptState,
} from '../helpers/documentVerificationAttempts';

export default function DocumentVerificationAttemptBanner({
  state,
}: {
  state: PaidVerificationAttemptState | null;
}) {
  if (!state) {
    return null;
  }

  return (
    <View style={styles.banner}>
      <MaterialCommunityIcons name="alert-circle-outline" size={16} color="#B91C1C" />
      <Text style={styles.text}>{attemptBannerMessage(state)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 12,
  },
  text: {
    flex: 1,
    color: '#B91C1C',
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
  },
});
