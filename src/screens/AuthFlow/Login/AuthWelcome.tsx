import React from 'react';
import { Image, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';

const HERO_RATIO = 1024 / 473;
const HERO_CROP = 0.23;

const FEATURES = [
  { label: 'Register\nShop', icon: 'store-outline', tint: '#16A34A', soft: '#DCFCE7' },
  { label: 'Create\nOffers', icon: 'chart-bar', tint: '#7C3AED', soft: '#F3E8FF' },
  { label: 'Reach\nCustomers', icon: 'account-group-outline', tint: '#F97316', soft: '#FFEDD5' },
];

export const AuthWelcome = () => {
  const { width } = useWindowDimensions();
  const heroHeight = Math.round(width * HERO_RATIO * HERO_CROP);

  return (
    <View style={styles.wrap}>
      <View style={[styles.heroBand, { height: heroHeight }]}>
        <Image
          source={require('../../../assets/auth-hero.png')}
          style={{ width, height: width * HERO_RATIO }}
          resizeMode="stretch"
        />
        <View style={styles.brand}>
          <Image source={require('../../../assets/logo.png')} style={styles.logo} resizeMode="contain" />
          <Text style={styles.headline}>Grow your business{'\n'}with NearEt</Text>
        </View>
      </View>

      <View style={styles.featureCard}>
        {FEATURES.map((item) => (
          <View key={item.label} style={styles.feature}>
            <View style={[styles.featureIcon, { backgroundColor: item.soft }]}>
              <MaterialCommunityIcons name={item.icon as any} size={22} color={item.tint} />
            </View>
            <Text style={styles.featureLabel}>{item.label}</Text>
          </View>
        ))}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: {
    marginHorizontal: -20,
  },
  heroBand: {
    overflow: 'hidden',
    alignItems: 'center',
  },
  brand: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 18,
  },
  logo: {
    width: 168,
    height: 58,
  },
  headline: {
    marginTop: 6,
    textAlign: 'center',
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '700',
    color: '#1E293B',
  },
  featureCard: {
    marginTop: -8,
    marginHorizontal: 20,
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    paddingVertical: 16,
    paddingHorizontal: 6,
    shadowColor: '#64748B',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.12,
    shadowRadius: 16,
    elevation: 4,
  },
  feature: {
    flex: 1,
    alignItems: 'center',
  },
  featureIcon: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
  },
  featureLabel: {
    marginTop: 8,
    textAlign: 'center',
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
    color: '#334155',
  },
});
