import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useNavigation } from '@react-navigation/native';
import ScreenSafeArea from '../../../../components/ScreenSafeArea';
import ScreenHeader from '../../../../components/ScreenHeader';
import { colors } from '../../../../helpers/styles';

type SettingsMenuItem = {
  key: string;
  label: string;
  subtitle: string;
  icon: string;
  iconColor: string;
  iconBg: string;
  route: string;
  rightText?: string;
};

const MENU_ITEMS: SettingsMenuItem[] = [
  {
    key: 'shop',
    label: 'Shop Settings',
    subtitle: 'Store details, location and business info',
    icon: 'storefront-outline',
    iconColor: '#2563EB',
    iconBg: '#EFF6FF',
    route: 'ShopSettingsScreen',
  },
  {
    key: 'notifications',
    label: 'Notification Settings',
    subtitle: 'Manage push alerts and notifications',
    icon: 'bell-outline',
    iconColor: '#7C3AED',
    iconBg: '#F5F3FF',
    route: 'NotificationSettingsScreen',
  },
  {
    key: 'delivery',
    label: 'Delivery Settings',
    subtitle: 'Enable home delivery and manage requests',
    icon: 'truck-delivery-outline',
    iconColor: '#16A34A',
    iconBg: '#DCFCE7',
    route: 'HomeDeliverySettingsScreen',
  },
  {
    key: 'visibility-radius',
    label: 'Store Visibility Radius',
    subtitle: 'Set how far customers can discover your shop',
    icon: 'map-marker-radius',
    iconColor: '#EA580C',
    iconBg: '#FFEDD5',
    route: 'StoreVisibilityRadiusScreen',
  },
  {
    key: 'language',
    label: 'Language',
    subtitle: 'App display language',
    icon: 'earth',
    iconColor: '#0891B2',
    iconBg: '#ECFEFF',
    route: 'LanguageSettingsScreen',
    rightText: 'English',
  },
  {
    key: 'account',
    label: 'Account',
    subtitle: 'Profile, password and account actions',
    icon: 'account-cog-outline',
    iconColor: '#EA580C',
    iconBg: '#FFEDD5',
    route: 'AccountSettingsScreen',
  },
];

const SettingsScreen = () => {
  const navigation = useNavigation<any>();

  return (
    <ScreenSafeArea style={styles.container}>
      <ScreenHeader title="Settings" subtitle="Manage your merchant app preferences" />

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.heroCard}>
          <MaterialCommunityIcons name="cog-outline" size={28} color={colors.primary} />
          <View style={styles.heroBody}>
            <Text style={styles.heroTitle}>App Settings</Text>
            <Text style={styles.heroSub}>Configure shop, notifications, delivery, language and account.</Text>
          </View>
        </View>

        <View style={styles.menuCard}>
          {MENU_ITEMS.map((item, index) => (
            <TouchableOpacity
              key={item.key}
              style={[styles.menuItem, index < MENU_ITEMS.length - 1 && styles.menuItemBorder]}
              activeOpacity={0.85}
              onPress={() => navigation.navigate(item.route)}
            >
              <View style={[styles.menuIconWrap, { backgroundColor: item.iconBg }]}>
                <MaterialCommunityIcons name={item.icon as any} size={20} color={item.iconColor} />
              </View>
              <View style={styles.menuBody}>
                <Text style={styles.menuLabel}>{item.label}</Text>
                <Text style={styles.menuSub}>{item.subtitle}</Text>
              </View>
              {item.rightText ? (
                <Text style={styles.rightText}>{item.rightText}</Text>
              ) : null}
              <MaterialCommunityIcons name="chevron-right" size={18} color="#94A3B8" />
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>
    </ScreenSafeArea>
  );
};

export default SettingsScreen;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  content: { padding: 14, paddingBottom: 28, gap: 12 },
  heroCard: {
    flexDirection: 'row',
    gap: 12,
    backgroundColor: '#fff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
    alignItems: 'center',
  },
  heroBody: { flex: 1, gap: 4 },
  heroTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
  heroSub: { fontSize: 13, color: '#64748B', lineHeight: 18 },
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
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuBody: { flex: 1, gap: 2 },
  menuLabel: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
  menuSub: { fontSize: 12, color: '#64748B' },
  rightText: { fontSize: 12, fontWeight: '700', color: '#64748B', marginRight: 4 },
});
