import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useNavigation } from '@react-navigation/native';
import ScreenSafeArea from '../../../../components/ScreenSafeArea';
import ScreenHeader from '../../../../components/ScreenHeader';
import MerchantBlueTick from '../../../../components/MerchantBlueTick';
import { colors } from '../../../../helpers/styles';
import { useAppContext } from '../../../../context/AppContext';

const ShopSettingsScreen = () => {
  const navigation = useNavigation<any>();
  const { shopDraft, merchantProfileSnapshot, merchant } = useAppContext();

  const shopName = shopDraft.shopName || merchantProfileSnapshot?.shop?.shopName || merchant?.name || 'Your Store';
  const shopAddress = shopDraft.address || merchantProfileSnapshot?.shop?.address || 'Address not set';
  const shopCategory = shopDraft.category || merchantProfileSnapshot?.shop?.category || 'Category not set';

  const items = [
    {
      key: 'shop-details',
      label: 'Shop Details',
      subtitle: 'Name, category, address and location',
      icon: 'store-outline',
      route: 'ShopDetails',
    },
    {
      key: 'business-docs',
      label: 'Business Documentation',
      subtitle: 'Update business and verification documents',
      icon: 'file-document-outline',
      route: 'BusinessDocumentation',
    },
    {
      key: 'store-profile',
      label: 'Store Profile',
      subtitle: 'View logo, banner, premise photo and documents',
      icon: 'storefront-outline',
      route: 'MerchantStoreProfileScreen',
    },
  ];

  return (
    <ScreenSafeArea style={styles.container}>
      <ScreenHeader title="Shop Settings" subtitle="Manage your store information" />

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.summaryCard}>
          <View style={styles.nameRow}>
            <Text style={styles.summaryTitle}>{shopName}</Text>
            <MerchantBlueTick size={16} />
          </View>
          <Text style={styles.summarySub}>{shopCategory}</Text>
          <Text style={styles.summaryAddress}>{shopAddress}</Text>
        </View>

        <View style={styles.menuCard}>
          {items.map((item, index) => (
            <TouchableOpacity
              key={item.key}
              style={[styles.menuItem, index < items.length - 1 && styles.menuItemBorder]}
              activeOpacity={0.85}
              onPress={() =>
                navigation.navigate(
                  item.route,
                  item.key === 'business-docs' ? { mode: 'edit' } : undefined,
                )
              }
            >
              <View style={styles.menuIconWrap}>
                <MaterialCommunityIcons name={item.icon as any} size={20} color={colors.primary} />
              </View>
              <View style={styles.menuBody}>
                <Text style={styles.menuLabel}>{item.label}</Text>
                <Text style={styles.menuSub}>{item.subtitle}</Text>
              </View>
              <MaterialCommunityIcons name="chevron-right" size={18} color="#94A3B8" />
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>
    </ScreenSafeArea>
  );
};

export default ShopSettingsScreen;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  content: { padding: 14, paddingBottom: 28, gap: 12 },
  summaryCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
    gap: 4,
  },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  summaryTitle: { flexShrink: 1, fontSize: 18, fontWeight: '800', color: '#0F172A' },
  summarySub: { fontSize: 13, fontWeight: '700', color: colors.primaryDark },
  summaryAddress: { fontSize: 13, color: '#64748B', lineHeight: 18, marginTop: 4 },
  menuCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  menuItemBorder: {
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  menuIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuBody: { flex: 1, gap: 2 },
  menuLabel: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
  menuSub: { fontSize: 12, color: '#64748B' },
});
