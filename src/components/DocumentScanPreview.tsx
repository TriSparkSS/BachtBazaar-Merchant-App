import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors } from '../helpers/styles';
import { DOCUMENT_KIND_LABELS, VerificationDocumentKind } from '../helpers/documentVerificationUi';
import VerificationAnimation from './VerificationAnimation';

type Props = {
  document: VerificationDocumentKind;
};

export default function DocumentScanPreview({ document }: Props) {
  return (
    <View style={styles.card}>
      <Text style={styles.label}>{DOCUMENT_KIND_LABELS[document]}</Text>
      <VerificationAnimation document={document} status="preview" />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#F8FBFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#DBEAFE',
    paddingHorizontal: 12,
    paddingTop: 12,
    paddingBottom: 10,
    marginBottom: 16,
  },
  label: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.primary,
    marginBottom: 4,
  },
});
