import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { colors } from '../helpers/styles';
import type { CatalogSpecification } from '../helpers/catalogSpecificationsUtils';
import { mergeDraftSpecification } from '../helpers/catalogSpecificationsUtils';

type Props = {
  specifications: CatalogSpecification[];
  onChange: (next: CatalogSpecification[]) => void;
  onDraftChange?: (draftKey: string, draftValue: string) => void;
  title?: string;
  hint?: string;
};

const CatalogSpecificationsEditor = ({
  specifications,
  onChange,
  onDraftChange,
  title = 'Specifications',
  hint = 'Add details like weight, size, or duration.',
}: Props) => {
  const [draftKey, setDraftKey] = useState('');
  const [draftValue, setDraftValue] = useState('');
  const [inlineError, setInlineError] = useState('');

  useEffect(() => {
    onDraftChange?.(draftKey, draftValue);
  }, [draftKey, draftValue, onDraftChange]);

  const handleAdd = () => {
    const result = mergeDraftSpecification(specifications, draftKey, draftValue);
    if (result.error) {
      setInlineError(result.error);
      return;
    }
    setInlineError('');
    setDraftKey('');
    setDraftValue('');
    onChange(result.specs);
  };

  const handleRemove = (index: number) => {
    onChange(specifications.filter((_, idx) => idx !== index));
  };

  return (
    <View style={styles.wrap}>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.hint}>{hint}</Text>

      {specifications.map((spec, index) => (
        <View key={`${spec.key}-${index}`} style={styles.specRow}>
          <View style={styles.specTextWrap}>
            <Text style={styles.specKey}>{spec.key}</Text>
            <Text style={styles.specValue}>{spec.value}</Text>
          </View>
          <TouchableOpacity style={styles.removeBtn} onPress={() => handleRemove(index)} hitSlop={8}>
            <MaterialCommunityIcons name="close-circle" size={22} color="#DC2626" />
          </TouchableOpacity>
        </View>
      ))}

      <View style={styles.draftRow}>
        <TextInput
          style={[styles.input, styles.inputKey, inlineError ? styles.inputError : null]}
          value={draftKey}
          onChangeText={(text) => {
            setDraftKey(text);
            if (inlineError) setInlineError('');
          }}
          placeholder="Name (e.g. weight)"
          placeholderTextColor="#94A3B8"
        />
        <TextInput
          style={[styles.input, styles.inputValue, inlineError ? styles.inputError : null]}
          value={draftValue}
          onChangeText={(text) => {
            setDraftValue(text);
            if (inlineError) setInlineError('');
          }}
          placeholder="Value (e.g. 1 kg)"
          placeholderTextColor="#94A3B8"
        />
      </View>
      {inlineError ? <Text style={styles.errorText}>{inlineError}</Text> : null}

      <TouchableOpacity style={styles.addBtn} activeOpacity={0.85} onPress={handleAdd}>
        <MaterialCommunityIcons name="plus-circle-outline" size={18} color={colors.primaryDark} />
        <Text style={styles.addBtnText}>Add specification</Text>
      </TouchableOpacity>
    </View>
  );
};

export default CatalogSpecificationsEditor;

const styles = StyleSheet.create({
  wrap: {
    marginTop: 4,
  },
  title: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 4,
  },
  hint: {
    fontSize: 12,
    color: '#64748B',
    marginBottom: 12,
    lineHeight: 17,
  },
  specRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 8,
    backgroundColor: '#F8FAFC',
  },
  specTextWrap: {
    flex: 1,
  },
  specKey: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748B',
    textTransform: 'capitalize',
  },
  specValue: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
    marginTop: 2,
  },
  removeBtn: {
    marginLeft: 8,
  },
  draftRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 6,
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 14,
    color: '#0F172A',
    backgroundColor: '#fff',
  },
  inputKey: {
    flex: 0.95,
  },
  inputValue: {
    flex: 1.05,
  },
  inputError: {
    borderColor: '#EF4444',
  },
  errorText: {
    color: '#DC2626',
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 8,
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    backgroundColor: '#EFF6FF',
  },
  addBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.primaryDark,
  },
});
