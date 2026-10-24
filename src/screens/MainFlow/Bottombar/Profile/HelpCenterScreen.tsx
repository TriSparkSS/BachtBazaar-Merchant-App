import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useNavigation } from '@react-navigation/native';
import ScreenSafeArea from '../../../../components/ScreenSafeArea';
import ScreenHeader from '../../../../components/ScreenHeader';
import { colors } from '../../../../helpers/styles';
import { appAlert } from '../../../../services/dialogService';
import { MERCHANT_SUPPORT, openSupportEmail, openSupportWhatsApp } from '../../../../config/supportContact';

type HelpMenuItem = {
  key: string;
  label: string;
  subtitle: string;
  icon: string;
  iconColor: string;
  iconBg: string;
  action: 'navigate' | 'email' | 'whatsapp';
  route?: string;
};

const MENU_ITEMS: HelpMenuItem[] = [
  {
    key: 'faqs',
    label: 'FAQ',
    subtitle: 'Common merchant questions and answers',
    icon: 'frequently-asked-questions',
    iconColor: '#2563EB',
    iconBg: '#EFF6FF',
    action: 'navigate',
    route: 'HelpFaqScreen',
  },
  {
    key: 'videos',
    label: 'Video Tutorials',
    subtitle: 'Watch step-by-step merchant guides',
    icon: 'play-circle-outline',
    iconColor: '#DC2626',
    iconBg: '#FEF2F2',
    action: 'navigate',
    route: 'HelpVideoTutorialsScreen',
  },
  {
    key: 'articles',
    label: 'Help Articles',
    subtitle: 'Detailed guides for store management',
    icon: 'book-open-page-variant-outline',
    iconColor: '#7C3AED',
    iconBg: '#F5F3FF',
    action: 'navigate',
    route: 'HelpArticlesListScreen',
  },
  {
    key: 'contact',
    label: 'Contact Support',
    subtitle: MERCHANT_SUPPORT.email,
    icon: 'email-outline',
    iconColor: '#0891B2',
    iconBg: '#ECFEFF',
    action: 'email',
  },
  {
    key: 'whatsapp',
    label: 'WhatsApp Support',
    subtitle: 'Chat with our support team',
    icon: 'whatsapp',
    iconColor: '#16A34A',
    iconBg: '#DCFCE7',
    action: 'whatsapp',
  },
  {
    key: 'callback',
    label: 'Request a call',
    subtitle: 'Tell us your issue — we will call you back',
    icon: 'phone-in-talk-outline',
    iconColor: '#EA580C',
    iconBg: '#FFEDD5',
    action: 'navigate',
    route: 'RequestCallSupportScreen',
  },
];

const HelpCenterScreen = () => {
  const navigation = useNavigation<any>();
  const [busyKey, setBusyKey] = useState('');

  const handleMenuPress = useCallback(
    async (item: HelpMenuItem) => {
      try {
        if (item.action === 'navigate' && item.route) {
          navigation.navigate(item.route);
          return;
        }

        setBusyKey(item.key);
        if (item.action === 'email') await openSupportEmail();
        if (item.action === 'whatsapp') await openSupportWhatsApp();
      } catch (error: any) {
        appAlert(item.label, error?.message || 'Unable to open this support option.');
      } finally {
        setBusyKey('');
      }
    },
    [navigation],
  );

  return (
    <ScreenSafeArea style={styles.container}>
      <ScreenHeader title="Merchant Help Center" subtitle="Get help with your merchant account" />

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.heroCard}>
          <MaterialCommunityIcons name="headset" size={28} color={colors.primary} />
          <View style={styles.heroBody}>
            <Text style={styles.heroTitle}>How can we help you?</Text>
            <Text style={styles.heroSub}>Choose an option below for FAQs, tutorials, articles, or direct support.</Text>
          </View>
        </View>

        <View style={styles.menuCard}>
          {MENU_ITEMS.map((item, index) => {
            const isBusy = busyKey === item.key;
            const isExternal = item.action !== 'navigate';

            return (
              <TouchableOpacity
                key={item.key}
                style={[styles.menuItem, index < MENU_ITEMS.length - 1 && styles.menuItemBorder]}
                activeOpacity={0.85}
                onPress={() => handleMenuPress(item)}
                disabled={isBusy}
              >
                <View style={[styles.menuIconWrap, { backgroundColor: item.iconBg }]}>
                  <MaterialCommunityIcons name={item.icon as any} size={20} color={item.iconColor} />
                </View>
                <View style={styles.menuBody}>
                  <Text style={styles.menuLabel}>{item.label}</Text>
                  <Text style={styles.menuSub}>{item.subtitle}</Text>
                </View>
                {isBusy ? (
                  <ActivityIndicator size="small" color={colors.primary} />
                ) : (
                  <MaterialCommunityIcons
                    name={isExternal ? 'open-in-new' : 'chevron-right'}
                    size={18}
                    color="#94A3B8"
                  />
                )}
              </TouchableOpacity>
            );
          })}
        </View>
      </ScrollView>
    </ScreenSafeArea>
  );
};

export default HelpCenterScreen;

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
});
