import React from 'react';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useAppContext } from '../context/AppContext';
import { isMerchantBlueTickEnabled } from '../helpers/merchantBlueTick';

const MerchantBlueTick = ({ size = 16 }: { size?: number }) => {
  const { merchant } = useAppContext();
  if (!isMerchantBlueTickEnabled(merchant)) {
    return null;
  }
  return <MaterialCommunityIcons name="check-decagram" size={size} color="#2563EB" />;
};

export default MerchantBlueTick;
