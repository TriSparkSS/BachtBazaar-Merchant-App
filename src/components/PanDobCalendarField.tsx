import React, { useMemo, useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { formatPanDobYmd, parsePanDobYmd } from '../helpers/businessDocVerificationUtils';
import { colors } from '../helpers/styles';

const normalizeDate = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());

const getMonthGrid = (viewDate: Date) => {
  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();
  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);
  const startWeekday = firstDay.getDay();
  const cells: Array<Date | null> = [];
  for (let i = 0; i < startWeekday; i += 1) cells.push(null);
  for (let day = 1; day <= lastDay.getDate(); day += 1) cells.push(new Date(year, month, day));
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
};

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MAX_AGE_YEARS = 120;
const DEFAULT_AGE = 25;

type PickerStep = 'year' | 'month' | 'day';

type PanDobCalendarFieldProps = {
  value: string;
  error?: boolean;
  onChange: (ymd: string) => void;
  onClose?: () => void;
};

const startOfMonth = (year: number, month: number) => new Date(year, month, 1);

const PanDobCalendarField = ({ value, error, onChange, onClose }: PanDobCalendarFieldProps) => {
  const today = useMemo(() => normalizeDate(new Date()), []);
  const minDate = useMemo(
    () => normalizeDate(new Date(today.getFullYear() - MAX_AGE_YEARS, today.getMonth(), today.getDate())),
    [today],
  );
  const years = useMemo(() => {
    const list: number[] = [];
    for (let year = today.getFullYear(); year >= minDate.getFullYear(); year -= 1) {
      list.push(year);
    }
    return list;
  }, [minDate, today]);

  const selectedDate = parsePanDobYmd(value);
  const [visible, setVisible] = useState(false);
  const [step, setStep] = useState<PickerStep>('year');
  const [pickedYear, setPickedYear] = useState(today.getFullYear() - DEFAULT_AGE);
  const [pickedMonth, setPickedMonth] = useState(0);

  const calendarMonth = startOfMonth(pickedYear, pickedMonth);
  const calendarCells = useMemo(() => getMonthGrid(calendarMonth), [calendarMonth]);

  const openCalendar = () => {
    const initial = selectedDate || new Date(today.getFullYear() - DEFAULT_AGE, 0, 1);
    setPickedYear(initial.getFullYear());
    setPickedMonth(initial.getMonth());
    setStep('year');
    setVisible(true);
  };

  const closeCalendar = () => {
    setVisible(false);
    onClose?.();
  };

  const isMonthDisabled = (year: number, month: number) => {
    const monthStart = startOfMonth(year, month);
    const monthEnd = new Date(year, month + 1, 0);
    return monthEnd < minDate || monthStart > today;
  };

  const selectYear = (year: number) => {
    setPickedYear(year);
    if (isMonthDisabled(year, pickedMonth)) {
      setPickedMonth(year === today.getFullYear() ? today.getMonth() : 0);
    }
    setStep('month');
  };

  const selectMonth = (month: number) => {
    if (isMonthDisabled(pickedYear, month)) return;
    setPickedMonth(month);
    setStep('day');
  };

  const selectDate = (date: Date) => {
    const picked = normalizeDate(date);
    if (picked > today || picked < minDate) {
      return;
    }
    onChange(formatPanDobYmd(picked));
    setVisible(false);
    onClose?.();
  };

  const displayLabel = selectedDate
    ? selectedDate.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
    : 'Select date of birth';

  const stepHint =
    step === 'year' ? '1 of 3 · Tap your birth year' : step === 'month' ? '2 of 3 · Tap your birth month' : '3 of 3 · Tap your birth day';

  return (
    <>
      <TouchableOpacity
        style={[styles.field, error && styles.fieldError]}
        onPress={openCalendar}
        activeOpacity={0.85}
      >
        <MaterialCommunityIcons name="calendar-month-outline" size={22} color={colors.lightGray} />
        <Text style={[styles.fieldText, !selectedDate && styles.placeholder]}>{displayLabel}</Text>
        <MaterialCommunityIcons name="chevron-down" size={20} color="#64748B" />
      </TouchableOpacity>

      <Modal visible={visible} transparent animationType="fade" onRequestClose={closeCalendar}>
        <View style={styles.backdrop}>
          <View style={styles.card}>
            <Text style={styles.title}>Select date of birth</Text>
            <Text style={styles.hint}>{stepHint}</Text>

            <View style={styles.crumbRow}>
              <TouchableOpacity
                style={[styles.crumb, step === 'year' && styles.crumbActive]}
                onPress={() => setStep('year')}
              >
                <Text style={[styles.crumbLabel, step === 'year' && styles.crumbLabelActive]}>Year</Text>
                <Text style={[styles.crumbValue, step === 'year' && styles.crumbValueActive]}>{pickedYear}</Text>
              </TouchableOpacity>
              <MaterialCommunityIcons name="chevron-right" size={16} color="#CBD5E1" />
              <TouchableOpacity
                style={[styles.crumb, step === 'month' && styles.crumbActive]}
                onPress={() => setStep('month')}
              >
                <Text style={[styles.crumbLabel, step === 'month' && styles.crumbLabelActive]}>Month</Text>
                <Text style={[styles.crumbValue, step === 'month' && styles.crumbValueActive]}>
                  {MONTHS[pickedMonth]}
                </Text>
              </TouchableOpacity>
              <MaterialCommunityIcons name="chevron-right" size={16} color="#CBD5E1" />
              <View style={[styles.crumb, step === 'day' && styles.crumbActive]}>
                <Text style={[styles.crumbLabel, step === 'day' && styles.crumbLabelActive]}>Day</Text>
                <Text style={[styles.crumbValue, step === 'day' && styles.crumbValueActive]}>
                  {step === 'day' ? 'Pick' : '—'}
                </Text>
              </View>
            </View>

            {step === 'year' ? (
              <ScrollView style={styles.yearScroll} contentContainerStyle={styles.yearGrid} nestedScrollEnabled>
                {years.map((year) => {
                  const selected = year === pickedYear;
                  return (
                    <TouchableOpacity
                      key={year}
                      style={[styles.yearCell, selected && styles.choiceSelected]}
                      onPress={() => selectYear(year)}
                      activeOpacity={0.85}
                    >
                      <Text style={[styles.choiceText, selected && styles.choiceTextSelected]}>{year}</Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            ) : null}

            {step === 'month' ? (
              <View style={styles.monthGrid}>
                {MONTHS.map((label, month) => {
                  const disabled = isMonthDisabled(pickedYear, month);
                  const selected = month === pickedMonth;
                  return (
                    <TouchableOpacity
                      key={label}
                      style={[
                        styles.monthCell,
                        selected && styles.choiceSelected,
                        disabled && styles.choiceDisabled,
                      ]}
                      disabled={disabled}
                      onPress={() => selectMonth(month)}
                      activeOpacity={0.85}
                    >
                      <Text
                        style={[
                          styles.choiceText,
                          selected && styles.choiceTextSelected,
                          disabled && styles.choiceTextDisabled,
                        ]}
                      >
                        {label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            ) : null}

            {step === 'day' ? (
              <>
                <View style={styles.weekRow}>
                  {WEEKDAYS.map((day) => (
                    <Text key={day} style={styles.weekText}>
                      {day}
                    </Text>
                  ))}
                </View>
                <View style={styles.grid}>
                  {calendarCells.map((cell, index) => {
                    if (!cell) {
                      return <View style={styles.cellEmpty} key={`empty-${index}`} />;
                    }
                    const normalizedCell = normalizeDate(cell);
                    const disabled = normalizedCell > today || normalizedCell < minDate;
                    const selected = Boolean(
                      selectedDate && normalizedCell.getTime() === selectedDate.getTime(),
                    );
                    return (
                      <TouchableOpacity
                        key={`${cell.getFullYear()}-${cell.getMonth()}-${cell.getDate()}`}
                        style={[styles.cell, selected && styles.cellSelected, disabled && styles.cellDisabled]}
                        disabled={disabled}
                        onPress={() => selectDate(cell)}
                      >
                        <Text
                          style={[
                            styles.cellText,
                            selected && styles.cellTextSelected,
                            disabled && styles.cellTextDisabled,
                          ]}
                        >
                          {cell.getDate()}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </>
            ) : null}

            <TouchableOpacity style={styles.closeBtn} onPress={closeCalendar}>
              <Text style={styles.closeText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </>
  );
};

export default PanDobCalendarField;

const styles = StyleSheet.create({
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#CBD5E1',
    borderRadius: 12,
    paddingHorizontal: 15,
    height: 56,
    marginBottom: 20,
    gap: 10,
  },
  fieldError: {
    borderWidth: 1,
    borderColor: '#DC2626',
  },
  fieldText: {
    flex: 1,
    fontSize: 16,
    color: colors.black,
    fontWeight: '600',
  },
  placeholder: {
    color: '#94A3B8',
    fontWeight: '500',
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.45)',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 16,
    maxHeight: '88%',
  },
  title: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'center',
  },
  hint: {
    marginTop: 4,
    marginBottom: 12,
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
    fontWeight: '600',
  },
  crumbRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    gap: 4,
  },
  crumb: {
    flex: 1,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingVertical: 8,
    paddingHorizontal: 8,
  },
  crumbActive: {
    backgroundColor: '#EFF6FF',
    borderColor: '#93C5FD',
  },
  crumbLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#94A3B8',
    textTransform: 'uppercase',
  },
  crumbLabelActive: {
    color: '#2563EB',
  },
  crumbValue: {
    marginTop: 2,
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
  },
  crumbValueActive: {
    color: '#1D4ED8',
  },
  yearScroll: {
    maxHeight: 320,
  },
  yearGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  yearCell: {
    width: '31%',
    minHeight: 44,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  monthCell: {
    width: '31%',
    minHeight: 48,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  choiceSelected: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  choiceDisabled: {
    opacity: 0.35,
  },
  choiceText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  choiceTextSelected: {
    color: '#fff',
  },
  choiceTextDisabled: {
    color: '#94A3B8',
  },
  weekRow: {
    flexDirection: 'row',
    marginBottom: 6,
  },
  weekText: {
    flex: 1,
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '700',
    color: '#94A3B8',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  cell: {
    width: '14.28%',
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
  },
  cellEmpty: {
    width: '14.28%',
    aspectRatio: 1,
  },
  cellSelected: {
    backgroundColor: colors.primary,
  },
  cellDisabled: {
    opacity: 0.35,
  },
  cellText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  cellTextSelected: {
    color: '#fff',
  },
  cellTextDisabled: {
    color: '#94A3B8',
  },
  closeBtn: {
    marginTop: 12,
    alignItems: 'center',
    paddingVertical: 10,
  },
  closeText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#64748B',
  },
});
