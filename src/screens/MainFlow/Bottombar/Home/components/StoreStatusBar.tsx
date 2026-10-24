import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useFocusEffect } from '@react-navigation/native';
import { colors } from '../../../../../helpers/styles';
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

  const handleToggle = async (nextOpen: boolean) => {
    if (!authToken || isSaving) return;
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
    <View style={[styles.wrap, isOpen ? styles.wrapOpen : styles.wrapClosed]}>
      <View style={styles.left}>
        <View style={[styles.iconWrap, isOpen ? styles.iconWrapOpen : styles.iconWrapClosed]}>
          {isLoading ? (
            <ActivityIndicator size="small" color={isOpen ? '#16A34A' : '#DC2626'} />
          ) : (
            <MaterialCommunityIcons
              name={isOpen ? 'store-check-outline' : 'store-off-outline'}
              size={20}
              color={isOpen ? '#16A34A' : '#DC2626'}
            />
          )}
        </View>
        <View style={styles.textWrap}>
          <Text style={styles.title}>{isOpen ? 'Store Open' : 'Store Closed'}</Text>
          <Text style={styles.subtitle} numberOfLines={1}>
            {status?.liveStatus?.reason || status?.shopName || 'Manage your live store status'}
          </Text>
        </View>
      </View>
      <Switch
        value={isOpen}
        onValueChange={handleToggle}
        disabled={isLoading || isSaving || !authToken}
        trackColor={{ false: '#FECACA', true: '#BBF7D0' }}
        thumbColor={isOpen ? '#16A34A' : '#DC2626'}
        ios_backgroundColor="#FECACA"
      />
    </View>
  );
};

export default StoreStatusBar;

const styles = StyleSheet.create({
  wrap: {
    marginHorizontal: 16,
    marginBottom: 12,
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  wrapOpen: {
    backgroundColor: '#F0FDF4',
    borderColor: '#BBF7D0',
  },
  wrapClosed: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
  },
  left: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconWrapOpen: {
    backgroundColor: '#DCFCE7',
  },
  iconWrapClosed: {
    backgroundColor: '#FEE2E2',
  },
  textWrap: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
  },
  subtitle: {
    fontSize: 12,
    color: '#64748B',
  },
});
