import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import ScreenSafeArea from '../../../../components/ScreenSafeArea';
import ScreenHeader from '../../../../components/ScreenHeader';
import { colors } from '../../../../helpers/styles';
import { appAlert } from '../../../../services/dialogService';

const LANGUAGES = [
  { code: 'en', label: 'English', nativeLabel: 'English' },
  { code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी', disabled: true },
];

const LanguageSettingsScreen = () => {
  const [selectedCode, setSelectedCode] = useState('en');

  return (
    <ScreenSafeArea style={styles.container}>
      <ScreenHeader title="Language" subtitle="Choose your app language" />

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.menuCard}>
          {LANGUAGES.map((language, index) => {
            const selected = selectedCode === language.code;
            return (
              <TouchableOpacity
                key={language.code}
                style={[styles.menuItem, index < LANGUAGES.length - 1 && styles.menuItemBorder]}
                activeOpacity={language.disabled ? 1 : 0.85}
                onPress={() => {
                  if (language.disabled) {
                    appAlert('Coming soon', `${language.label} language support will be available soon.`);
                    return;
                  }
                  setSelectedCode(language.code);
                }}
              >
                <View style={styles.menuIconWrap}>
                  <MaterialCommunityIcons name="earth" size={20} color={colors.primary} />
                </View>
                <View style={styles.menuBody}>
                  <Text style={styles.menuLabel}>{language.label}</Text>
                  <Text style={styles.menuSub}>{language.nativeLabel}</Text>
                </View>
                {selected ? (
                  <MaterialCommunityIcons name="check-circle" size={20} color="#16A34A" />
                ) : language.disabled ? (
                  <Text style={styles.soonText}>Soon</Text>
                ) : null}
              </TouchableOpacity>
            );
          })}
        </View>
      </ScrollView>
    </ScreenSafeArea>
  );
};

export default LanguageSettingsScreen;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  content: { padding: 14, paddingBottom: 28 },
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
  soonText: { fontSize: 11, fontWeight: '700', color: '#94A3B8' },
});
