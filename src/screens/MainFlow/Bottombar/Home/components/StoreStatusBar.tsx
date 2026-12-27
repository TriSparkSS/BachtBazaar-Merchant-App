import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useFocusEffect } from '@react-navigation/native';
import { useAppContext } from '../../../../../context/AppContext';
import {
  fetchShopOperatingStatusRequest,
  ShopOperatingStatus,
  updateShopOperatingStatusRequest,
} from '../../../../../services/merchantApi';
import { appAlert } from '../../../../../services/dialogService';

const StoreStatusBar = () => {
  const { authToken } = useAppContext();
  const [status, setStatus] = useState<ShopOperatingStatus | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  const isOpen = Boolean(status?.liveStatus?.isOpen);

  const loadStatus = useCallback(async () => {
    if (!authToken) {
      setIsLoading(false);
      return;
    }
    try {
      setIsLoading(true);
      const response = await fetchShopOperatingStatusRequest(authToken);
      setStatus(response.data || null);
    } catch {
      setStatus(null);
    } finally {
      setIsLoading(false);
    }
  }, [authToken]);

  useFocusEffect(
    useCallback(() => {
      loadStatus();
    }, [loadStatus]),
  );

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  const handleToggle = async () => {
    if (!authToken || isSaving || isLoading) return;
    const nextOpen = !isOpen;
    try {
      setIsSaving(true);
      const response = await updateShopOperatingStatusRequest(
        authToken,
        nextOpen ? 'FORCE_OPEN' : 'CLOSE_EARLY',
      );
      setStatus(response.data || status);
      appAlert(
        nextOpen ? 'Store opened' : 'Store closed',
        nextOpen
          ? 'Customers can now see your store as open.'
          : 'Your store is marked closed until you open it again.',
      );
    } catch (error: any) {
      appAlert('Update failed', error?.message || 'Could not update store status.');
      await loadStatus();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <TouchableOpacity
      activeOpacity={0.88}
      onPress={handleToggle}
      disabled={isLoading || isSaving || !authToken}
      style={[styles.pill, isOpen ? styles.pillOpen : styles.pillClosed]}
    >
      {isOpen ? <Text style={styles.label}>OPEN</Text> : null}
      <View style={styles.knob}>
        {isLoading || isSaving ? (
          <ActivityIndicator size="small" color={isOpen ? '#16A34A' : '#DC2626'} />
        ) : (
          <MaterialCommunityIcons name="storefront-outline" size={13} color={isOpen ? '#16A34A' : '#DC2626'} />
        )}
      </View>
      {isOpen ? null : <Text style={styles.label}>CLOSED</Text>}
      <View style={[styles.spark, isOpen ? styles.sparkOpen : styles.sparkClosed]} pointerEvents="none">
        <View style={styles.sparkLine} />
        <View style={[styles.sparkLine, styles.sparkLineShort]} />
      </View>
    </TouchableOpacity>
  );
};

export default StoreStatusBar;

const styles = StyleSheet.create({
  pill: {
    minHeight: 28,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 4,
    paddingVertical: 3,
  },
  pillOpen: {
    backgroundColor: '#22A34A',
    paddingLeft: 10,
    shadowColor: '#16A34A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.28,
    shadowRadius: 8,
    elevation: 4,
  },
  pillClosed: {
    backgroundColor: '#E11D48',
    paddingRight: 10,
    shadowColor: '#E11D48',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.24,
    shadowRadius: 8,
    elevation: 4,
  },
  label: {
    color: '#fff',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  knob: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  spark: {
    position: 'absolute',
    top: -6,
    width: 14,
    height: 14,
  },
  sparkOpen: {
    right: 4,
  },
  sparkClosed: {
    left: 4,
  },
  sparkLine: {
    position: 'absolute',
    width: 8,
    height: 2,
    borderRadius: 2,
    backgroundColor: '#FDE68A',
    transform: [{ rotate: '-35deg' }],
    top: 4,
    right: 0,
  },
  sparkLineShort: {
    width: 5,
    top: 0,
    right: 6,
    transform: [{ rotate: '40deg' }],
  },
});
