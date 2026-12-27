import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppContext } from '../context/AppContext';
import { performMerchantLogout } from '../helpers/merchantLogout';

const AccountAccessGuard = ({ children }: { children: React.ReactNode }) => {
  const insets = useSafeAreaInsets();
  const { accountAccess, clearSession, authToken } = useAppContext();

  const handleLogout = async () => {
    await performMerchantLogout(clearSession);
  };

  const blocked =
    Boolean(authToken) &&
    !accountAccess.isActive &&
    accountAccess.gate !== 'complete_profile';
  const bannerTitle = accountAccess.statusLabel || 'Account not active';
  const bannerColor =
    accountAccess.gate === 'complete_profile'
      ? '#D97706'
      : accountAccess.gate === 'waiting_approval'
        ? '#2563EB'
        : accountAccess.gate === 'edit_locked'
          ? '#C2410C'
          : '#DC2626';

  return (
    <View style={styles.root}>
      {children}

      {blocked ? (
        <View
          style={[styles.bannerWrap, { top: insets.top + 6 }]}
          pointerEvents="box-none"
        >
          <View style={[styles.banner, { backgroundColor: bannerColor }]} pointerEvents="auto">
            <MaterialCommunityIcons name="alert-circle" size={16} color="#FFFFFF" />
            <View style={styles.bannerTextWrap}>
              <Text style={styles.bannerTitle} numberOfLines={2}>
                {bannerTitle} · {accountAccess.message}
              </Text>
            </View>
            <Pressable
              style={styles.logoutBtn}
              onPress={handleLogout}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel="Log out"
            >
              <MaterialCommunityIcons name="logout" size={14} color="#FFFFFF" />
              <Text style={styles.logoutBtnText}>Log out</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
    </View>
  );
};

export default AccountAccessGuard;

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  bannerWrap: {
    position: 'absolute',
    left: 10,
    right: 10,
    zIndex: 1000,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
                backgroundColor: '#DC2626',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 4,
    elevation: 6,
  },
  bannerTextWrap: {
    flex: 1,
  },
  bannerTitle: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
    lineHeight: 15,
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.28)',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  logoutBtnText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
});
