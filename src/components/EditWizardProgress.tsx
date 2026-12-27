import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { colors } from '../helpers/styles';

const STEPS = [
  { key: 'personal', label: 'You' },
  { key: 'store', label: 'Store' },
  { key: 'branding', label: 'Look' },
  { key: 'idDocs', label: 'ID' },
  { key: 'bizDocs', label: 'Biz' },
] as const;

const HINTS = [
  'Update your name, phone, city and photo. Nothing is sent yet.',
  'Update shop name, category and address. Nothing is sent yet.',
  'Add logo, banner, storefront photo and hours. Documents are next, and optional.',
  'Personal documents are optional. Skip if you do not want to change them.',
  'Last step. Submit everything together, or go back to change a previous page.',
];

type EditWizardProgressProps = {
  step: 1 | 2 | 3 | 4 | 5;
};

const EditWizardProgress = ({ step }: EditWizardProgressProps) => (
  <View style={styles.wrap}>
    <View style={styles.row}>
      {STEPS.map((item, index) => {
        const number = index + 1;
        const done = number < step;
        const active = number === step;
        return (
          <View key={item.key} style={styles.step}>
            <View style={[styles.dot, done && styles.dotDone, active && styles.dotActive]}>
              {done ? (
                <MaterialCommunityIcons name="check" size={12} color="#fff" />
              ) : (
                <Text style={[styles.dotText, active && styles.dotTextActive]}>{number}</Text>
              )}
            </View>
            <Text style={[styles.label, active && styles.labelActive]} numberOfLines={1}>
              {item.label}
            </Text>
          </View>
        );
      })}
    </View>
    <Text style={styles.meta}>Step {step} of 5</Text>
    <Text style={styles.hint}>{HINTS[step - 1]}</Text>
  </View>
);

export default EditWizardProgress;

const styles = StyleSheet.create({
  wrap: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 8,
    gap: 8,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  step: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  dot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotDone: {
    backgroundColor: '#16A34A',
  },
  dotActive: {
    backgroundColor: colors.primary,
  },
  dotText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#64748B',
  },
  dotTextActive: {
    color: '#fff',
  },
  label: {
    fontSize: 10,
    fontWeight: '700',
    color: '#94A3B8',
  },
  labelActive: {
    color: colors.primary,
  },
  meta: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748B',
  },
  hint: {
    fontSize: 12,
    lineHeight: 17,
    color: '#475569',
  },
});
