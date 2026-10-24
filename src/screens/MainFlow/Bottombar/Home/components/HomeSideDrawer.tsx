import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  BackHandler,
  Dimensions,
  Easing,
  LayoutAnimation,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  UIManager,
  View,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import QRCode from 'react-native-qrcode-svg';
import ViewShot from 'react-native-view-shot';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import DisplayableImage from '../../../../../components/DisplayableImage';
import MerchantBlueTick from '../../../../../components/MerchantBlueTick';
import { useAppContext } from '../../../../../context/AppContext';
import { toAbsoluteMediaUrl } from '../../../../../helpers/mediaUrl';
import { encodeStoreQrValue } from '../../../../../helpers/storeQrCode';
import { APP_LOGO } from '../../../../../helpers/qrDesign';
import { saveImageToGallery } from '../../../../../helpers/saveImageToGallery';
import { shareImageFile } from '../../../../../helpers/shareImage';
import { appAlert } from '../../../../../services/dialogService';
import { performMerchantLogout } from '../../../../../helpers/merchantLogout';
import { runIfAccountActive } from '../../../../../helpers/accountNavigationGuard';
import { useBottomTabContext } from '../../../../../navigation/MainStack/BottomStack/BottomTabContext';
import { resolveMerchantItemModeFromDraft } from '../offerFlow/merchantItemMode';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const DRAWER_WIDTH = Math.min(SCREEN_WIDTH * 0.86, 380) - 5;

type MenuRow = {
  key: string;
  label: string;
  icon: string;
  requiresActive?: boolean;
  onPress: () => void;
  danger?: boolean;
};

type Props = {
  visible: boolean;
  onClose: () => void;
};

const HomeSideDrawer = ({ visible, onClose }: Props) => {
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const tabContext = useBottomTabContext();
  const {
    merchant,
    shopDraft,
    storeBrandingDraft,
    accountAccess,
    merchantProfileSnapshot,
    clearSession,
  } = useAppContext();

  const [qrOpen, setQrOpen] = useState(false);
  const [isSavingQr, setIsSavingQr] = useState(false);
  const [isSharingQr, setIsSharingQr] = useState(false);
  const [isMounted, setIsMounted] = useState(visible);
  const slide = useRef(new Animated.Value(0)).current;
  const overlay = useRef(new Animated.Value(0)).current;
  const closingRef = useRef(false);
  const didOpenRef = useRef(false);
  const qrExportRef = useRef<ViewShot>(null);

  const shopName = shopDraft.shopName || merchant?.name || 'My Store';
  const city = shopDraft.city || merchant?.city || '';
  const merchantId = merchant?._id || '';
  const catalogMode = resolveMerchantItemModeFromDraft(shopDraft);
  const isVerified = Boolean(accountAccess.isActive);

  const logoUri = toAbsoluteMediaUrl(
    storeBrandingDraft.logoUrl ||
      storeBrandingDraft.logo?.uri ||
      merchantProfileSnapshot?.shop?.logo ||
      merchantProfileSnapshot?.shop?.logoImage ||
      merchant?.profileImage ||
      '',
  );

  const qrValue = useMemo(() => {
    if (!merchantId) return '';
    return encodeStoreQrValue({ merchantId, shopName, city });
  }, [merchantId, shopName, city]);

  useEffect(() => {
    if (visible) {
      didOpenRef.current = true;
      closingRef.current = false;
      setIsMounted(true);
      slide.setValue(0);
      overlay.setValue(0);
      Animated.parallel([
        Animated.spring(slide, {
          toValue: 1,
          damping: 22,
          stiffness: 210,
          mass: 0.78,
          overshootClamping: false,
          useNativeDriver: true,
        }),
        Animated.timing(overlay, {
          toValue: 1,
          duration: 280,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start();
      return;
    }

    if (!didOpenRef.current) {
      return;
    }

    closingRef.current = true;
    Animated.parallel([
      Animated.timing(slide, {
        toValue: 0,
        duration: 260,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(overlay, {
        toValue: 0,
        duration: 220,
        easing: Easing.in(Easing.quad),
        useNativeDriver: true,
      }),
    ]).start(({ finished }) => {
      if (finished) {
        setIsMounted(false);
        closingRef.current = false;
      }
    });
  }, [visible, overlay, slide]);

  const requestClose = () => {
    if (closingRef.current) return;
    onClose();
  };

  useEffect(() => {
    if (!isMounted) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      requestClose();
      return true;
    });
    return () => sub.remove();
  }, [isMounted, onClose]);

  const go = (route: string, params?: Record<string, unknown>, requiresActive = false) => {
    const open = () => {
      slide.setValue(0);
      overlay.setValue(0);
      setIsMounted(false);
      onClose();
      requestAnimationFrame(() => navigation.navigate(route, params));
    };
    if (requiresActive) {
      runIfAccountActive(accountAccess.isActive, open);
      return;
    }
    open();
  };

  const goTab = (tab: 'HomeScreen' | 'BannerScreen' | 'InsightsScreen' | 'ProfileScreen') => {
    slide.setValue(0);
    overlay.setValue(0);
    setIsMounted(false);
    onClose();
    tabContext?.setActiveTab(tab);
  };

  const handleLogout = () => {
    appAlert('Logout', 'Are you sure you want to logout from your account?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Logout',
        style: 'destructive',
        onPress: () => {
          onClose();
          void performMerchantLogout(clearSession);
        },
      },
    ]);
  };

  const toggleQr = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setQrOpen((prev) => !prev);
  };

  const captureQr = async () => {
    if (!qrExportRef.current?.capture) {
      throw new Error('QR image is not ready yet. Please try again.');
    }
    await new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)));
    await new Promise((resolve) => setTimeout(resolve, 60));
    return qrExportRef.current.capture();
  };

  const handleDownloadQr = async () => {
    if (!merchantId) {
      appAlert('Store unavailable', 'Complete your merchant profile before creating a store QR code.');
      return;
    }
    try {
      setIsSavingQr(true);
      const uri = await captureQr();
      const safeShopName = shopName.replace(/[^\w\-]+/g, '_').slice(0, 24) || 'store';
      await saveImageToGallery(uri, `bachatbazaar_store_qr_${safeShopName}_${Date.now()}.png`);
      appAlert('Saved to gallery', 'Your store QR image has been saved.');
    } catch (error: any) {
      appAlert('Download failed', error?.message || 'Unable to save QR code right now.');
    } finally {
      setIsSavingQr(false);
    }
  };

  const handleShareQr = async () => {
    if (!merchantId) {
      appAlert('Store unavailable', 'Complete your merchant profile before sharing a store QR code.');
      return;
    }
    try {
      setIsSharingQr(true);
      const uri = await captureQr();
      await shareImageFile(uri, `${shopName} QR`);
    } catch (error: any) {
      if (error?.message && !/user did not share|not share|cancel/i.test(String(error.message))) {
        appAlert('Share failed', error.message);
      }
    } finally {
      setIsSharingQr(false);
    }
  };

  const businessTools: MenuRow[] = [
    { key: 'qr-poster', label: 'QR Poster', icon: 'qrcode', onPress: () => go('StoreQrCodeScreen') },
    { key: 'offers', label: 'Offer Manager', icon: 'tag-outline', onPress: () => goTab('BannerScreen') },
    {
      key: 'templates',
      label: 'Templates',
      icon: 'image-multiple-outline',
      requiresActive: true,
      onPress: () => go('AddOfferScreen', { entryType: 'offer' }, true),
    },
    {
      key: 'user-goals',
      label: 'User Goal Creation',
      icon: 'flag-outline',
      requiresActive: true,
      onPress: () => go('UserMilestonesScreen', undefined, true),
    },
    {
      key: 'delivery',
      label: 'Delivery Settings',
      icon: 'truck-delivery-outline',
      onPress: () => go('HomeDeliverySettingsScreen'),
    },
    {
      key: 'catalog',
      label: catalogMode === 'service' ? 'My Services' : 'My Products',
      icon: catalogMode === 'service' ? 'briefcase-outline' : 'package-variant-closed',
      requiresActive: true,
      onPress: () =>
        go(catalogMode === 'service' ? 'ServiceListScreen' : 'ProductListScreen', undefined, true),
    },
    {
      key: 'user-requests',
      label: 'User Requests',
      icon: 'account-question-outline',
      requiresActive: true,
      onPress: () => go('UserRequestsListScreen', undefined, true),
    },
    {
      key: 'journal',
      label: 'Customer Journal',
      icon: 'notebook-outline',
      requiresActive: true,
      onPress: () => go('CustomerJournalListScreen', undefined, true),
    },
    {
      key: 'delivery-orders',
      label: 'Delivery Orders',
      icon: 'package-variant',
      onPress: () => go('DeliveryOrdersScreen'),
    },
    {
      key: 'bulk',
      label: 'Bulk Offers',
      icon: 'layers-outline',
      requiresActive: true,
      onPress: () => go('BulkOffersScreen', undefined, true),
    },
    {
      key: 'banner',
      label: 'Create Banner',
      icon: 'image-outline',
      requiresActive: true,
      onPress: () => go('CreateBannerScreen', undefined, true),
    },
  ];

  const rewardItems: MenuRow[] = [
    { key: 'coins', label: 'Coins & Reward Task', icon: 'circle-multiple-outline', onPress: () => go('CoinWalletScreen') },
    { key: 'badges', label: 'Badge System', icon: 'shield-star-outline', onPress: () => go('LeagueLevelsScreen') },
    {
      key: 'progress',
      label: 'Progress for Reward & History',
      icon: 'chart-timeline-variant',
      onPress: () => go('LeagueDashboardScreen'),
    },
    { key: 'coin-history', label: 'Coin History', icon: 'history', onPress: () => go('CoinHistoryScreen') },
    { key: 'account', label: 'Subscription Settings', icon: 'account-cog-outline', onPress: () => go('AccountSettingsScreen') },
  ];

  const supportItems: MenuRow[] = [
    { key: 'notifications', label: 'Notifications', icon: 'bell-outline', onPress: () => go('MerchantNotificationsScreen') },
    { key: 'settings', label: 'Settings', icon: 'cog-outline', onPress: () => go('SettingsScreen') },
    { key: 'insights', label: 'Insights', icon: 'chart-box-outline', onPress: () => goTab('InsightsScreen') },
    { key: 'store-profile', label: 'Store Profile', icon: 'storefront-outline', onPress: () => go('MerchantStoreProfileScreen') },
    { key: 'help', label: 'Help Centre & Customer Support', icon: 'help-circle-outline', onPress: () => go('HelpCenterScreen') },
    { key: 'logout', label: 'Log Out', icon: 'logout', onPress: handleLogout, danger: true },
  ];

  const policyItems: MenuRow[] = [
    {
      key: 'terms',
      label: 'Terms & Conditions',
      icon: 'file-document-outline',
      onPress: () => go('LegalDocumentScreen', { slug: 'terms-and-condition', title: 'Terms & Conditions' }),
    },
    {
      key: 'privacy',
      label: 'Privacy Policy',
      icon: 'shield-lock-outline',
      onPress: () => go('LegalDocumentScreen', { slug: 'privacy-policy', title: 'Privacy Policy' }),
    },
    {
      key: 'refund',
      label: 'Refund Policy',
      icon: 'cash-refund',
      onPress: () => go('LegalDocumentScreen', { slug: 'refund-policy', title: 'Refund Policy' }),
    },
    {
      key: 'about',
      label: 'About Bachat Bazaar',
      icon: 'information-outline',
      onPress: () => go('LegalDocumentScreen', { slug: 'about-us', title: 'About Bachat Bazaar' }),
    },
  ];

  const translateX = slide.interpolate({
    inputRange: [0, 1],
    outputRange: [-DRAWER_WIDTH, 0],
  });
  const exportQrSize = 280;

  const renderSection = (title: string, rows: MenuRow[]) => (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {rows.map((row) => (
        <TouchableOpacity
          key={row.key}
          style={styles.menuRow}
          activeOpacity={0.75}
          onPress={row.onPress}
        >
          <View style={[styles.menuIcon, row.danger && styles.menuIconDanger]}>
            <MaterialCommunityIcons
              name={row.icon as any}
              size={18}
              color={row.danger ? '#DC2626' : '#334155'}
            />
          </View>
          <Text style={[styles.menuLabel, row.danger && styles.menuLabelDanger]} numberOfLines={1}>
            {row.label}
          </Text>
          <MaterialCommunityIcons name="chevron-right" size={18} color="#CBD5E1" />
        </TouchableOpacity>
      ))}
    </View>
  );

  if (!isMounted && !visible) {
    return null;
  }

  return (
    <Modal visible={isMounted} transparent animationType="none" onRequestClose={requestClose} statusBarTranslucent>
      <View style={styles.root}>
        <Pressable style={StyleSheet.absoluteFill} onPress={requestClose}>
          <Animated.View style={[styles.dim, { opacity: overlay }]} />
        </Pressable>

        <Animated.View
          style={[
            styles.drawer,
            {
              width: DRAWER_WIDTH,
              paddingTop: insets.top + 8,
              paddingBottom: Math.max(insets.bottom, 12),
              transform: [{ translateX }],
            },
          ]}
        >
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
            <View style={styles.storeHeader}>
              <View style={styles.logoRing}>
                {logoUri ? (
                  <DisplayableImage uri={logoUri} style={styles.logo} resizeMode="cover" />
                ) : (
                  <View style={[styles.logo, styles.logoFallback]}>
                    <MaterialCommunityIcons name="storefront-outline" size={28} color="#CA8A04" />
                  </View>
                )}
              </View>
              <View style={styles.storeMeta}>
                <View style={styles.nameRow}>
                  <Text style={styles.storeName} numberOfLines={1}>
                    {shopName}
                  </Text>
                  <MerchantBlueTick size={16} />
                </View>
                <View style={styles.verifiedRow}>
                  <MaterialCommunityIcons
                    name={isVerified ? 'check-circle' : 'clock-outline'}
                    size={13}
                    color={isVerified ? '#16A34A' : '#D97706'}
                  />
                  <Text style={[styles.verifiedText, !isVerified && styles.pendingText]}>
                    {isVerified ? 'Verified Merchant' : accountAccess.statusLabel || 'Pending verification'}
                  </Text>
                </View>
                <View style={styles.planRow}>
                  <View style={styles.proPill}>
                    <Text style={styles.proPillText}>PRO Plan</Text>
                  </View>
                  <TouchableOpacity
                    style={styles.managePlanBtn}
                    activeOpacity={0.85}
                    onPress={() => go('AccountSettingsScreen')}
                  >
                    <Text style={styles.managePlanText}>Manage Plan</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>

            <View style={[styles.qrCard, qrOpen && styles.qrCardOpen]}>
              <TouchableOpacity style={styles.qrHeader} onPress={toggleQr} activeOpacity={0.8}>
                <View style={styles.qrHeaderLeft}>
                  <View style={styles.qrHeaderIcon}>
                    <MaterialCommunityIcons name="qrcode" size={16} color="#1D4ED8" />
                  </View>
                  <Text style={styles.qrHeaderTitle}>My Shop QR</Text>
                </View>
                <MaterialCommunityIcons
                  name={qrOpen ? 'chevron-up' : 'chevron-down'}
                  size={22}
                  color="#94A3B8"
                />
              </TouchableOpacity>

              {qrOpen ? (
                <View style={styles.qrBody}>
                  <LinearGradient
                    colors={['#FFF8DC', '#FBE7A1']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.qrPreview}
                  >
                    <View style={styles.qrCopy}>
                      <Text style={styles.qrPreviewTitle}>Scan to View Offers</Text>
                      <Text style={styles.qrPreviewSub}>
                        Customers scan this QR to see{'\n'}offers at your store
                      </Text>
                      <View style={styles.qrHintRow}>
                        <MaterialCommunityIcons name="check-circle" size={13} color="#16A34A" />
                        <Text style={styles.qrHintText}>Keep your QR visible</Text>
                      </View>
                    </View>
                    <View style={styles.qrBoxWrap}>
                      <View style={styles.qrBox}>
                        {qrValue ? (
                          <QRCode
                            value={qrValue}
                            size={72}
                            color="#0F172A"
                            backgroundColor="#FFFFFF"
                            logo={APP_LOGO}
                            logoSize={15}
                            logoBackgroundColor="#FFFFFF"
                            logoMargin={2}
                            logoBorderRadius={4}
                            ecl="H"
                          />
                        ) : (
                          <MaterialCommunityIcons name="qrcode" size={40} color="#94A3B8" />
                        )}
                      </View>
                    </View>
                  </LinearGradient>

                  <View style={styles.qrActions}>
                    <TouchableOpacity
                      style={styles.qrActionBtn}
                      onPress={handleDownloadQr}
                      disabled={isSavingQr}
                    >
                      {isSavingQr ? (
                        <ActivityIndicator size="small" color="#2563EB" />
                      ) : (
                        <MaterialCommunityIcons name="download" size={15} color="#2563EB" />
                      )}
                      <Text style={styles.qrActionText}>Download</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.qrActionBtn}
                      onPress={handleShareQr}
                      disabled={isSharingQr}
                    >
                      {isSharingQr ? (
                        <ActivityIndicator size="small" color="#2563EB" />
                      ) : (
                        <MaterialCommunityIcons name="share-variant-outline" size={15} color="#2563EB" />
                      )}
                      <Text style={styles.qrActionText}>Share</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ) : null}
            </View>

            <View style={styles.subscriptionCard}>
              <View style={styles.subscriptionLeft}>
                <Text style={styles.subscriptionLabel}>Subscription</Text>
                <Text style={styles.subscriptionPlan}>Pro Plan</Text>
                <Text style={styles.subscriptionMeta}>
                  {isVerified ? 'Active merchant account' : 'Complete verification to unlock all tools'}
                </Text>
              </View>
              <TouchableOpacity
                style={styles.subscriptionBtn}
                activeOpacity={0.85}
                onPress={() => go('AccountSettingsScreen')}
              >
                <Text style={styles.subscriptionBtnText}>Manage Plan</Text>
              </TouchableOpacity>
            </View>

            {renderSection('BUSINESS TOOLS', businessTools)}
            {renderSection('REWARD & SUBSCRIPTION', rewardItems)}
            {renderSection('SUPPORT & SETTINGS', supportItems)}
            {renderSection('POLICY', policyItems)}
          </ScrollView>
        </Animated.View>

        <ViewShot
          ref={qrExportRef}
          collapsable={false}
          pointerEvents="none"
          options={{ format: 'png', quality: 1, result: 'tmpfile', width: 1200 }}
          style={styles.qrExportShot}
        >
          <View style={styles.qrExportCard}>
            {qrValue ? (
              <QRCode
                value={qrValue}
                size={exportQrSize}
                color="#0F172A"
                backgroundColor="#FFFFFF"
                logo={APP_LOGO}
                logoSize={Math.round(exportQrSize * 0.16)}
                logoBackgroundColor="#FFFFFF"
                logoMargin={4}
                logoBorderRadius={10}
                ecl="H"
              />
            ) : (
              <View style={styles.qrExportPlaceholder} />
            )}
            <Text style={styles.qrExportName} numberOfLines={2}>
              {shopName}
            </Text>
          </View>
        </ViewShot>
      </View>
    </Modal>
  );
};

export default HomeSideDrawer;

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  dim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
  },
  drawer: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    zIndex: 4,
    elevation: 12,
    backgroundColor: '#FFFFFF',
    borderTopRightRadius: 18,
    borderBottomRightRadius: 18,
    overflow: 'hidden',
  },
  scroll: {
    paddingHorizontal: 16,
    paddingBottom: 28,
  },
  storeHeader: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 16,
  },
  logoRing: {
    width: 62,
    height: 62,
    borderRadius: 31,
    borderWidth: 2,
    borderColor: '#F5C542',
    padding: 2,
  },
  logo: {
    width: '100%',
    height: '100%',
    borderRadius: 28,
    backgroundColor: '#FFF7D6',
  },
  logoFallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  storeMeta: {
    flex: 1,
    justifyContent: 'center',
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  storeName: {
    flexShrink: 1,
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
  },
  verifiedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 3,
  },
  verifiedText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#16A34A',
  },
  pendingText: {
    color: '#D97706',
  },
  planRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
  },
  proPill: {
    backgroundColor: '#F5C542',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  proPillText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#7A5500',
  },
  managePlanBtn: {
    backgroundColor: '#F5C542',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  managePlanText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#7A5500',
  },
  qrCard: {
    borderWidth: 1,
    borderColor: '#E8EDF3',
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    marginBottom: 12,
    overflow: 'hidden',
  },
  qrCardOpen: {
    borderColor: '#E2E8F0',
  },
  qrHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  qrHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  qrHeaderIcon: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: '#EEF4FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  qrHeaderTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1E293B',
  },
  qrBody: {
    paddingHorizontal: 10,
    paddingBottom: 10,
  },
  qrPreview: {
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1.5,
    borderColor: '#E8C547',
    borderStyle: 'dashed',
  },
  qrCopy: {
    flex: 1,
  },
  qrPreviewTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#C4A035',
  },
  qrPreviewSub: {
    marginTop: 4,
    fontSize: 11,
    lineHeight: 15,
    color: '#8B7355',
    fontWeight: '500',
  },
  qrHintRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 8,
  },
  qrHintText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
  },
  qrBoxWrap: {
    transform: [{ rotate: '4deg' }],
  },
  qrBox: {
    width: 86,
    height: 86,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  qrExportShot: {
    position: 'absolute',
    left: -1200,
    top: 0,
    width: 360,
    backgroundColor: '#FFFFFF',
  },
  qrExportCard: {
    width: 360,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 28,
    paddingHorizontal: 24,
    backgroundColor: '#FFFFFF',
  },
  qrExportPlaceholder: {
    width: 280,
    height: 280,
    backgroundColor: '#F1F5F9',
  },
  qrExportName: {
    marginTop: 18,
    fontSize: 20,
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'center',
  },
  qrActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
  },
  qrActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: '#EEF4FF',
  },
  qrActionText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#2563EB',
  },
  subscriptionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF8E1',
    borderRadius: 14,
    padding: 12,
    marginBottom: 8,
    gap: 10,
  },
  subscriptionLeft: {
    flex: 1,
  },
  subscriptionLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#92400E',
  },
  subscriptionPlan: {
    marginTop: 2,
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  subscriptionMeta: {
    marginTop: 2,
    fontSize: 11,
    color: '#64748B',
    fontWeight: '600',
  },
  subscriptionBtn: {
    backgroundColor: '#F5C542',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
  },
  subscriptionBtnText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#7A5500',
  },
  section: {
    marginTop: 10,
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: '#94A3B8',
    letterSpacing: 0.8,
    marginBottom: 4,
    marginTop: 8,
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
  },
  menuIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuIconDanger: {
    backgroundColor: '#FEF2F2',
  },
  menuLabel: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
    color: '#1E293B',
  },
  menuLabelDanger: {
    color: '#DC2626',
  },
});
