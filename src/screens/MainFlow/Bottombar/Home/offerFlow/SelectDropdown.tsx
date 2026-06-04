import React, { useState } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';

type Props = {
  label: string;
  value: string;
  options: string[];
  onSelect: (value: string) => void;
  placeholder?: string;
};

const SelectDropdown = ({ label, value, options, onSelect, placeholder = 'Select' }: Props) => {
  const [open, setOpen] = useState(false);
  const displayValue = value || options[0] || placeholder;

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{label}</Text>
      <TouchableOpacity style={styles.trigger} activeOpacity={0.85} onPress={() => setOpen(true)}>
        <Text style={styles.triggerText} numberOfLines={2}>
          {displayValue}
        </Text>
        <MaterialCommunityIcons name="chevron-down" size={22} color="#64748B" />
      </TouchableOpacity>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)}>
          <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.sheetTitle}>{label}</Text>
            {options.map((opt) => {
              const selected = displayValue === opt;
              return (
                <TouchableOpacity
                  key={opt}
                  style={[styles.optionRow, selected && styles.optionRowActive]}
                  onPress={() => {
                    onSelect(opt);
                    setOpen(false);
                  }}
                >
                  <Text style={[styles.optionText, selected && styles.optionTextActive]}>{opt}</Text>
                  {selected ? <MaterialCommunityIcons name="check" size={18} color="#EA580C" /> : null}
                </TouchableOpacity>
              );
            })}
            <TouchableOpacity style={styles.cancelBtn} onPress={() => setOpen(false)}>
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
};

export default SelectDropdown;

const styles = StyleSheet.create({
  wrap: { marginBottom: 10 },
  label: { fontSize: 11, fontWeight: '700', color: '#334155', marginBottom: 6 },
  trigger: {
    minHeight: 52,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    backgroundColor: '#FAFAFA',
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  triggerText: { flex: 1, fontSize: 14, color: '#111827', fontWeight: '600' },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 24,
    maxHeight: '70%',
  },
  sheetTitle: { fontSize: 16, fontWeight: '800', color: '#111827', marginBottom: 12 },
  optionRow: {
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 14,
    marginBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F8FAFC',
  },
  optionRowActive: { borderColor: '#FDBA74', backgroundColor: '#FFF7ED' },
  optionText: { flex: 1, fontSize: 14, color: '#334155', fontWeight: '600' },
  optionTextActive: { color: '#C2410C', fontWeight: '800' },
  cancelBtn: {
    marginTop: 4,
    height: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F1F5F9',
  },
  cancelBtnText: { fontSize: 14, fontWeight: '700', color: '#475569' },
});
