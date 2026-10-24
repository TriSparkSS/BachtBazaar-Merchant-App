import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useNavigation } from '@react-navigation/native';
import ScreenSafeArea from '../../../../components/ScreenSafeArea';
import ScreenHeader from '../../../../components/ScreenHeader';
import { useAppContext } from '../../../../context/AppContext';
import {
  formatGoalDateInput,
  isCustomTimeframe,
  METRIC_TYPE_OPTIONS,
  metricRequiresOfferConstraint,
  OFFER_CONSTRAINT_OPTIONS,
  TIMEFRAME_TYPE_OPTIONS,
} from '../../../../helpers/goalUtils';
import { appAlert } from '../../../../services/dialogService';
import { createMerchantGoalRequest } from '../../../../services/goalApi';
import SelectDropdown from './offerFlow/SelectDropdown';
import { formatDateLabel, getMonthGrid, normalizeDate } from './bannerFlow/bannerFlowUtils';
import { colors } from '../../../../helpers/styles';

type DateTarget = 'start' | 'end';

const CreateMerchantGoalScreen = () => {
  const navigation = useNavigation<any>();
  const { authToken } = useAppContext();

  const [title, setTitle] = useState('');
  const [timeframeLabel, setTimeframeLabel] = useState(TIMEFRAME_TYPE_OPTIONS[0].label);
  const [metricLabel, setMetricLabel] = useState(METRIC_TYPE_OPTIONS[2].label);
  const [offerConstraintLabel, setOfferConstraintLabel] = useState(OFFER_CONSTRAINT_OPTIONS[0].label);
  const [targetValue, setTargetValue] = useState('');
  const [startDateValue, setStartDateValue] = useState<Date | null>(null);
  const [endDateValue, setEndDateValue] = useState<Date | null>(null);
  const [dateTarget, setDateTarget] = useState<DateTarget>('start');
  const [showDateModal, setShowDateModal] = useState(false);
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [isSubmitting, setIsSubmitting] = useState(false);

  const today = useMemo(() => normalizeDate(new Date()), []);

  const selectedTimeframe = useMemo(
    () =>
      TIMEFRAME_TYPE_OPTIONS.find((option) => option.label === timeframeLabel) ||
      TIMEFRAME_TYPE_OPTIONS[0],
    [timeframeLabel],
  );

  const selectedMetric = useMemo(
    () => METRIC_TYPE_OPTIONS.find((option) => option.label === metricLabel) || METRIC_TYPE_OPTIONS[0],
    [metricLabel],
  );

  const selectedOfferConstraint = useMemo(
    () =>
      OFFER_CONSTRAINT_OPTIONS.find((option) => option.label === offerConstraintLabel) ||
      OFFER_CONSTRAINT_OPTIONS[0],
    [offerConstraintLabel],
  );

  const showOfferConstraint = metricRequiresOfferConstraint(selectedMetric.value);
  const showCustomDates = isCustomTimeframe(selectedTimeframe.value);

  const calendarCells = useMemo(() => getMonthGrid(calendarMonth), [calendarMonth]);
  const canGoToPreviousCalendarMonth = useMemo(() => {
    const monthStart = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), 1);
    const todayMonthStart = new Date(today.getFullYear(), today.getMonth(), 1);
    return monthStart > todayMonthStart;
  }, [calendarMonth, today]);

  const startDateLabel = startDateValue ? formatDateLabel(startDateValue) : 'Select start date';
  const endDateLabel = endDateValue ? formatDateLabel(endDateValue) : 'Select end date';
  const startDateApi = startDateValue ? formatGoalDateInput(startDateValue) : '';
  const endDateApi = endDateValue ? formatGoalDateInput(endDateValue) : '';

  useEffect(() => {
    if (!showCustomDates) {
      return;
    }
    setStartDateValue((current) => current ?? today);
    setEndDateValue((current) => current ?? today);
  }, [showCustomDates, today]);

  const openDatePicker = (target: DateTarget) => {
    setDateTarget(target);
    const anchor = target === 'end' ? endDateValue : startDateValue;
    const base = anchor ?? today;
    setCalendarMonth(new Date(base.getFullYear(), base.getMonth(), 1));
    setShowDateModal(true);
  };

  const selectCalendarDate = (date: Date) => {
    const picked = normalizeDate(date);
    if (picked < today) {
      appAlert('Invalid date', 'Please choose today or a future date.');
      return;
    }
    if (dateTarget === 'start') {
      setStartDateValue(picked);
      if (endDateValue && endDateValue < picked) {
        setEndDateValue(picked);
      }
    } else if (startDateValue && picked < startDateValue) {
      appAlert('Invalid end date', 'End date cannot be earlier than the start date.');
      return;
    } else {
      setEndDateValue(picked);
    }
    setShowDateModal(false);
  };

  const handleCreate = async () => {
    if (!authToken || isSubmitting) return;

    const trimmedTitle = title.trim();
    const parsedTarget = Number(targetValue.replace(/[^0-9]/g, ''));

    if (!trimmedTitle) {
      appAlert('Title required', 'Please enter a goal title.');
      return;
    }

    if (!parsedTarget || parsedTarget < 1) {
      appAlert('Target required', 'Please enter a target value of at least 1.');
      return;
    }

    if (showCustomDates) {
      if (!startDateValue || !endDateValue) {
        appAlert('Date range required', 'Please select start and end dates from the calendar.');
        return;
      }

      if (endDateValue.getTime() < startDateValue.getTime()) {
        appAlert('Invalid date range', 'End date must be on or after the start date.');
        return;
      }
    }

    try {
      setIsSubmitting(true);
      await createMerchantGoalRequest(authToken, {
        title: trimmedTitle,
        metricType: selectedMetric.value,
        targetValue: parsedTarget,
        timeframeType: selectedTimeframe.value.toUpperCase(),
        offerTypeConstraint: showOfferConstraint ? selectedOfferConstraint.value : undefined,
        startDate: showCustomDates && startDateValue ? formatGoalDateInput(startDateValue) : undefined,
        endDate: showCustomDates && endDateValue ? formatGoalDateInput(endDateValue) : undefined,
      });
      appAlert('Goal created', 'Your personal growth goal has been created.', [
        { text: 'OK', onPress: () => navigation.goBack() },
      ]);
    } catch (error: any) {
      appAlert('Create failed', error?.message || 'Unable to create this goal.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <ScreenSafeArea style={styles.container}>
      <ScreenHeader title="Create Goal" subtitle="Set a personal growth target" />

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 8 : 0}
      >
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <TouchableOpacity
            style={styles.userGoalBanner}
            activeOpacity={0.9}
            onPress={() => navigation.navigate('SelectMilestoneUserScreen')}
          >
            <View style={styles.userGoalIcon}>
              <MaterialCommunityIcons name="account-star-outline" size={22} color="#2563EB" />
            </View>
            <View style={styles.userGoalBody}>
              <Text style={styles.userGoalTitle}>Add User Goal</Text>
              <Text style={styles.userGoalSub}>
                Assign a milestone task to a specific customer
              </Text>
            </View>
            <MaterialCommunityIcons name="chevron-right" size={22} color="#94A3B8" />
          </TouchableOpacity>

          <View style={styles.card}>
            <Text style={styles.fieldLabel}>GOAL TITLE *</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. Create 7 banner offers this month"
              placeholderTextColor="#94A3B8"
              value={title}
              onChangeText={setTitle}
              maxLength={80}
            />
          </View>

          <View style={styles.row}>
            <View style={styles.halfField}>
              <SelectDropdown
                label="TIMEFRAME CYCLE *"
                value={timeframeLabel}
                options={TIMEFRAME_TYPE_OPTIONS.map((option) => option.label)}
                onSelect={setTimeframeLabel}
              />
            </View>
            <View style={styles.halfField}>
              <SelectDropdown
                label="ACTION METRIC GOAL *"
                value={metricLabel}
                options={METRIC_TYPE_OPTIONS.map((option) => option.label)}
                onSelect={setMetricLabel}
              />
            </View>
          </View>

          <View style={styles.card}>
            <Text style={styles.fieldLabel}>TARGET VALUE *</Text>
            <TextInput
              style={styles.input}
              placeholder="7"
              placeholderTextColor="#94A3B8"
              keyboardType="number-pad"
              value={targetValue}
              onChangeText={setTargetValue}
              maxLength={4}
            />
          </View>

          {showCustomDates ? (
            <View style={styles.dateCard}>
              <View style={styles.constraintHeader}>
                <MaterialCommunityIcons name="calendar-range" size={16} color="#2563EB" />
                <Text style={styles.dateTitle}>CUSTOM DATE RANGE *</Text>
              </View>
              <Text style={styles.dateHint}>Tap a date to open the calendar — no manual typing needed.</Text>
              <View style={styles.dateRow}>
                <TouchableOpacity style={styles.datePickBtn} activeOpacity={0.85} onPress={() => openDatePicker('start')}>
                  <MaterialCommunityIcons name="calendar-month-outline" size={18} color="#2563EB" />
                  <View style={styles.datePickBody}>
                    <Text style={styles.datePickLabel}>Start date</Text>
                    <Text style={[styles.datePickText, !startDateValue && styles.datePickPlaceholder]}>{startDateLabel}</Text>
                  </View>
                </TouchableOpacity>
                <Text style={styles.toText}>to</Text>
                <TouchableOpacity style={styles.datePickBtn} activeOpacity={0.85} onPress={() => openDatePicker('end')}>
                  <MaterialCommunityIcons name="calendar-month-outline" size={18} color="#2563EB" />
                  <View style={styles.datePickBody}>
                    <Text style={styles.datePickLabel}>End date</Text>
                    <Text style={[styles.datePickText, !endDateValue && styles.datePickPlaceholder]}>{endDateLabel}</Text>
                  </View>
                </TouchableOpacity>
              </View>
            </View>
          ) : null}

          {showOfferConstraint ? (
            <View style={styles.constraintCard}>
              <View style={styles.constraintHeader}>
                <MaterialCommunityIcons name="tag-outline" size={16} color="#B45309" />
                <Text style={styles.constraintTitle}>TARGET OFFER TYPE CONSTRAINT</Text>
              </View>
              <SelectDropdown
                label=""
                value={offerConstraintLabel}
                options={OFFER_CONSTRAINT_OPTIONS.map((option) => option.label)}
                onSelect={setOfferConstraintLabel}
              />
            </View>
          ) : null}

          <View style={styles.previewCard}>
            <Text style={styles.previewLabel}>Preview</Text>
            <Text style={styles.previewTitle}>{trimmedPreview(title, selectedMetric.label)}</Text>
            <Text style={styles.previewSub}>
              {selectedTimeframe.label} · Track {targetValue || '0'}/{targetValue || '0'} ·{' '}
              {selectedMetric.label}
              {showOfferConstraint ? ` · ${selectedOfferConstraint.label}` : ''}
              {showCustomDates && startDateApi && endDateApi ? ` · ${startDateApi} to ${endDateApi}` : ''}
            </Text>
          </View>
        </ScrollView>

        <Modal visible={showDateModal} transparent animationType="fade" onRequestClose={() => setShowDateModal(false)}>
          <View style={styles.modalBackdrop}>
            <View style={styles.modalCard}>
              <Text style={styles.modalTitle}>
                {dateTarget === 'start' ? 'Select start date' : 'Select end date'}
              </Text>
              <View style={styles.calendarHeader}>
                <TouchableOpacity
                  disabled={!canGoToPreviousCalendarMonth}
                  onPress={() => setCalendarMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1))}
                  style={[styles.calendarNavBtn, !canGoToPreviousCalendarMonth && styles.calendarNavBtnDisabled]}
                >
                  <MaterialCommunityIcons
                    name="chevron-left"
                    size={20}
                    color={canGoToPreviousCalendarMonth ? '#334155' : '#CBD5E1'}
                  />
                </TouchableOpacity>
                <Text style={styles.calendarTitle}>
                  {calendarMonth.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}
                </Text>
                <TouchableOpacity
                  style={styles.calendarNavBtn}
                  onPress={() => setCalendarMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1))}
                >
                  <MaterialCommunityIcons name="chevron-right" size={20} color="#334155" />
                </TouchableOpacity>
              </View>

              <View style={styles.weekRow}>
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => (
                  <Text key={day} style={styles.weekText}>
                    {day}
                  </Text>
                ))}
              </View>

              <View style={styles.calendarGrid}>
                {calendarCells.map((cell, index) => {
                  if (!cell) {
                    return <View style={styles.calendarCellEmpty} key={`empty-${index}`} />;
                  }
                  const normalizedCell = normalizeDate(cell);
                  const disabled = normalizedCell < today;
                  const selected =
                    (dateTarget === 'start' &&
                      startDateValue &&
                      normalizedCell.getTime() === startDateValue.getTime()) ||
                    (dateTarget === 'end' &&
                      endDateValue &&
                      normalizedCell.getTime() === endDateValue.getTime());
                  const inRange =
                    startDateValue &&
                    endDateValue &&
                    normalizedCell.getTime() >= startDateValue.getTime() &&
                    normalizedCell.getTime() <= endDateValue.getTime();

                  return (
                    <TouchableOpacity
                      key={cell.toISOString()}
                      style={[
                        styles.calendarCell,
                        inRange && styles.calendarCellInRange,
                        selected && styles.calendarCellSelected,
                        disabled && styles.calendarCellDisabled,
                      ]}
                      disabled={disabled}
                      onPress={() => selectCalendarDate(cell)}
                    >
                      <Text
                        style={[
                          styles.calendarCellText,
                          selected && styles.calendarCellTextSelected,
                          disabled && styles.calendarCellTextDisabled,
                        ]}
                      >
                        {cell.getDate()}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <TouchableOpacity style={styles.modalCloseBtn} onPress={() => setShowDateModal(false)}>
                <Text style={styles.modalCloseText}>Close</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>

        <View style={styles.footer}>
          <TouchableOpacity
            style={[styles.primaryBtn, isSubmitting && styles.btnDisabled]}
            activeOpacity={0.9}
            disabled={isSubmitting}
            onPress={handleCreate}
          >
            {isSubmitting ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <>
                <MaterialCommunityIcons name="bullseye-arrow" size={20} color="#fff" />
                <Text style={styles.primaryBtnText}>Create Goal</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </ScreenSafeArea>
  );
};

const trimmedPreview = (title: string, metricLabel: string) =>
  title.trim() || metricLabel.replace(' Target', '');

export default CreateMerchantGoalScreen;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  flex: { flex: 1 },
  content: { padding: 14, paddingBottom: 24, gap: 12 },
  userGoalBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#EFF6FF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    padding: 14,
  },
  userGoalIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  userGoalBody: { flex: 1, gap: 2 },
  userGoalTitle: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
  userGoalSub: { fontSize: 12, color: '#64748B', lineHeight: 17 },
  card: {
    backgroundColor: '#fff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
  },
  fieldLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
    marginBottom: 8,
    letterSpacing: 0.3,
  },
  input: {
    minHeight: 52,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    backgroundColor: '#FAFAFA',
    paddingHorizontal: 14,
    fontSize: 14,
    color: '#111827',
    fontWeight: '600',
  },
  row: { flexDirection: 'row', gap: 10 },
  halfField: { flex: 1 },
  dateCard: {
    backgroundColor: '#EFF6FF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    padding: 14,
    gap: 8,
  },
  dateTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: '#2563EB',
    letterSpacing: 0.3,
  },
  dateHint: { fontSize: 12, color: '#64748B', lineHeight: 17 },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  datePickBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 12,
    backgroundColor: '#fff',
  },
  datePickBody: { flex: 1, gap: 2 },
  datePickLabel: { fontSize: 10, fontWeight: '700', color: '#64748B', textTransform: 'uppercase' },
  datePickText: { fontSize: 13, fontWeight: '800', color: '#0F172A' },
  datePickPlaceholder: { color: '#94A3B8', fontWeight: '600' },
  toText: { fontSize: 12, color: '#64748B', fontWeight: '700' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 16,
  },
  modalTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A', marginBottom: 12 },
  calendarHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  calendarNavBtn: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  calendarNavBtnDisabled: { opacity: 0.4 },
  calendarTitle: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
  weekRow: { flexDirection: 'row', marginBottom: 8 },
  weekText: { flex: 1, textAlign: 'center', fontSize: 11, fontWeight: '700', color: '#94A3B8' },
  calendarGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  calendarCellEmpty: { width: '14.28%', aspectRatio: 1 },
  calendarCell: {
    width: '14.28%',
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
  },
  calendarCellInRange: { backgroundColor: '#DBEAFE' },
  calendarCellSelected: { backgroundColor: colors.primary },
  calendarCellDisabled: { opacity: 0.35 },
  calendarCellText: { fontSize: 13, fontWeight: '700', color: '#334155' },
  calendarCellTextSelected: { color: '#fff' },
  calendarCellTextDisabled: { color: '#CBD5E1' },
  modalCloseBtn: {
    marginTop: 14,
    alignSelf: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  modalCloseText: { fontSize: 14, fontWeight: '700', color: colors.primaryDark },
  constraintCard: {
    backgroundColor: '#FFFBEB',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#FDE68A',
    padding: 14,
  },
  constraintHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  constraintTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: '#B45309',
    letterSpacing: 0.3,
  },
  previewCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
    gap: 4,
  },
  previewLabel: { fontSize: 11, fontWeight: '700', color: '#64748B' },
  previewTitle: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
  previewSub: { fontSize: 12, color: '#64748B', lineHeight: 18 },
  footer: {
    padding: 14,
    paddingBottom: Platform.OS === 'ios' ? 24 : 16,
    backgroundColor: '#fff',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  primaryBtn: {
    backgroundColor: '#16A34A',
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  primaryBtnText: { fontSize: 15, fontWeight: '800', color: '#fff' },
  btnDisabled: { opacity: 0.6 },
});
