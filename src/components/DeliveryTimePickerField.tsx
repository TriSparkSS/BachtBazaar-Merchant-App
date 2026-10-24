import React, { useEffect, useRef, useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { deliveryTheme } from '../helpers/deliveryTheme';
import {
  dateToApiTime,
  formatDisplayTime12h,
  timeStringToDate,
} from '../helpers/deliveryTimeUtils';

type DeliveryTimePickerFieldProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
};

const DeliveryTimePickerField = ({ label, value, onChange }: DeliveryTimePickerFieldProps) => {
  const [visible, setVisible] = useState(false);
  const [draft, setDraft] = useState(() => timeStringToDate(value));
  const closingRef = useRef(false);

  useEffect(() => {
    if (!visible) {
      setDraft(timeStringToDate(value));
    }
  }, [value, visible]);

  const openPicker = () => {
    if (closingRef.current) {
      return;
    }
    setDraft(timeStringToDate(value));
    setVisible(true);
  };

  const closePicker = () => {
    closingRef.current = true;
    setVisible(false);
    setTimeout(() => {
      closingRef.current = false;
    }, 400);
  };

  const confirmPicker = () => {
    onChange(dateToApiTime(draft));
    closePicker();
  };

  const displayValue = formatDisplayTime12h(value);
  const hasValue = Boolean(value && displayValue !== 'Select time');

  const handleIosPickerChange = (_event: DateTimePickerEvent, date?: Date) => {
    if (date) {
      setDraft(date);
    }
  };

  const handleAndroidPickerChange = (event: DateTimePickerEvent, date?: Date) => {
    closePicker();
    if (event.type === 'set' && date) {
      onChange(dateToApiTime(date));
    }
  };

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{label}</Text>
      <TouchableOpacity style={styles.field} activeOpacity={0.85} onPress={openPicker}>
        <MaterialCommunityIcons name="clock-outline" size={20} color={deliveryTheme.primary} />
        <Text style={[styles.valueText, !hasValue && styles.placeholderText]}>{displayValue}</Text>
        <MaterialCommunityIcons name="chevron-down" size={20} color="#94A3B8" />
      </TouchableOpacity>

      {Platform.OS === 'android' && visible ? (
        <DateTimePicker
          value={draft}
          mode="time"
          is24Hour
          display="spinner"
          onChange={handleAndroidPickerChange}
        />
      ) : null}

      {Platform.OS === 'ios' ? (
        <Modal visible={visible} transparent animationType="slide" onRequestClose={closePicker}>
          <Pressable style={styles.backdrop} onPress={closePicker} />
          <View style={styles.sheet}>
            <View style={styles.sheetHeader}>
              <TouchableOpacity onPress={closePicker} hitSlop={12}>
                <Text style={styles.sheetActionMuted}>Cancel</Text>
              </TouchableOpacity>
              <Text style={styles.sheetTitle}>{label}</Text>
              <TouchableOpacity onPress={confirmPicker} hitSlop={12}>
                <Text style={styles.sheetAction}>Done</Text>
              </TouchableOpacity>
            </View>
            <DateTimePicker
              value={draft}
              mode="time"
              is24Hour
              display="spinner"
              themeVariant="light"
              onChange={handleIosPickerChange}
              style={styles.picker}
            />
          </View>
        </Modal>
      ) : null}
    </View>
  );
};

export default DeliveryTimePickerField;

const styles = StyleSheet.create({
  wrap: { flex: 1, gap: 6 },
  label: { fontSize: 12, fontWeight: '700', color: deliveryTheme.textMuted },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: deliveryTheme.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: deliveryTheme.bg,
  },
  valueText: { flex: 1, fontSize: 15, fontWeight: '600', color: deliveryTheme.text },
  placeholderText: { color: '#94A3B8', fontWeight: '500' },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
  },
  sheet: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingBottom: 24,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: deliveryTheme.borderLight,
  },
  sheetTitle: { fontSize: 15, fontWeight: '800', color: deliveryTheme.text },
  sheetAction: { fontSize: 15, fontWeight: '800', color: deliveryTheme.primary },
  sheetActionMuted: { fontSize: 15, fontWeight: '600', color: '#64748B' },
  picker: { height: 216, alignSelf: 'stretch' },
});
