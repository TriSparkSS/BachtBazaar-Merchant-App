import React from 'react';
import { Image, StyleSheet } from 'react-native';
import { useAppContext } from '../context/AppContext';
import { isMerchantBlueTickEnabled } from '../helpers/merchantBlueTick';

const VERIFICATION_TICK = require('../assets/icons/verification-tick.png');

const MerchantBlueTick = ({ size = 16 }: { size?: number }) => {
  const { merchant } = useAppContext();
  if (!isMerchantBlueTickEnabled(merchant)) {
    return null;
  }
  return (
    <Image
      source={VERIFICATION_TICK}
      style={[styles.badge, { width: size, height: size }]}
      resizeMode="contain"
    />
  );
};

export default MerchantBlueTick;

const styles = StyleSheet.create({
  badge: {
    marginTop: 1,
  },
});
