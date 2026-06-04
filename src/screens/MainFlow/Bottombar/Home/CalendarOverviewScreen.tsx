import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useNavigation } from '@react-navigation/native';
import { colors, safeTop } from '../../../../helpers/styles';
import { useAppContext } from '../../../../context/AppContext';
import { fetchCalendarAvailableDatesRequest } from '../../../../services/merchantApi';

type DayStatus = {
  id: string;
  date: Date;
  day: number;
  isPast: boolean;
  isLocked: boolean;
  isFull: boolean;
  bookedCount: number;
  maxAllowed: number;
};

const toLocalYmd = (date: Date) => {
  const y = date.getFullYear();
  const m = `${date.getMonth() + 1}`.padStart(2, '0');
  const d = `${date.getDate()}`.padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const monthTitle = (d: Date) => d.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });

const CalendarOverviewScreen = () => {
  const navigation = useNavigation<any>();
  const { authToken } = useAppContext();
  const [viewDate, setViewDate] = useState(new Date());
  const [isLoading, setIsLoading] = useState(false);
  const [daysMap, setDaysMap] = useState<Record<string, DayStatus>>({});

  const today = useMemo(() => {
    const n = new Date();
    return new Date(n.getFullYear(), n.getMonth(), n.getDate());
  }, []);

  const calendarCells = useMemo(() => {
    const year = viewDate.getFullYear();
    const month = viewDate.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const startWeekday = firstDay.getDay();
    const cells: Array<DayStatus | null> = [];

    for (let i = 0; i < startWeekday; i += 1) cells.push(null);

    for (let d = 1; d <= lastDay.getDate(); d += 1) {
      const date = new Date(year, month, d);
      const key = toLocalYmd(date);
      const fallback: DayStatus = {
        id: key,
        date,
        day: d,
        isPast: date < today,
        isLocked: date < today,
        isFull: false,
        bookedCount: 0,
        maxAllowed: 0,
      };
      cells.push(daysMap[key] || fallback);
    }

    while (cells.length % 7 !== 0) cells.push(null);
    return cells;
  }, [viewDate, daysMap, today]);

  const summary = useMemo(() => {
    const values = Object.values(daysMap).filter(d => d.date.getMonth() === viewDate.getMonth() && d.date.getFullYear() === viewDate.getFullYear());
    const available = values.filter(v => !v.isLocked && !v.isFull && !v.isPast).length;
    const full = values.filter(v => v.isFull).length;
    const blocked = values.filter(v => v.isLocked && !v.isFull).length;
    return { available, full, blocked };
  }, [daysMap, viewDate]);

  useEffect(() => {
    const loadMonth = async () => {
      if (!authToken) return;
      const y = viewDate.getFullYear();
      const m = viewDate.getMonth();
      const start = new Date(y, m, 1);
      const end = new Date(y, m + 1, 0);

      try {
        setIsLoading(true);
        const response = await fetchCalendarAvailableDatesRequest(authToken, toLocalYmd(start), toLocalYmd(end));
        const mapped: Record<string, DayStatus> = {};

        (response?.data || []).forEach((entry: any) => {
          const date = new Date(entry.date);
          const key = toLocalYmd(date);
          const maxAllowed = Number(entry?.max_allowed_offers ?? 0) || 0;
          const bookedCount = Number(entry?.current_booked_count ?? 0) || 0;
          const isPast = date < today;
          const isFull = maxAllowed > 0 && bookedCount >= maxAllowed;
          const isLocked = Boolean(entry?.is_locked) || isFull || isPast;
          mapped[key] = {
            id: key,
            date,
            day: date.getDate(),
            isPast,
            isLocked,
            isFull,
            bookedCount,
            maxAllowed,
          };
        });

        setDaysMap(mapped);
      } finally {
        setIsLoading(false);
      }
    };

    loadMonth();
  }, [authToken, viewDate, today]);

  const goPrevMonth = () => {
    setViewDate(prev => new Date(prev.getFullYear(), prev.getMonth() - 1, 1));
  };

  const goNextMonth = () => {
    setViewDate(prev => new Date(prev.getFullYear(), prev.getMonth() + 1, 1));
  };

  return (
    <SafeAreaView style={[styles.container, { paddingTop: safeTop }]}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <MaterialCommunityIcons name="arrow-left" size={20} color="#0F172A" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Calendar Slots</Text>
        <View style={{ width: 36 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.monthCard}>
          <View style={styles.monthHeader}>
            <TouchableOpacity style={styles.monthArrow} onPress={goPrevMonth}>
              <MaterialCommunityIcons name="chevron-left" size={20} color="#334155" />
            </TouchableOpacity>
            <Text style={styles.monthTitle}>{monthTitle(viewDate)}</Text>
            <TouchableOpacity style={styles.monthArrow} onPress={goNextMonth}>
              <MaterialCommunityIcons name="chevron-right" size={20} color="#334155" />
            </TouchableOpacity>
          </View>

          <View style={styles.summaryRow}>
            <View style={[styles.summaryPill, styles.summaryAvailable]}>
              <Text style={styles.summaryText}>Available: {summary.available}</Text>
            </View>
            <View style={[styles.summaryPill, styles.summaryFull]}>
              <Text style={styles.summaryText}>Full: {summary.full}</Text>
            </View>
            <View style={[styles.summaryPill, styles.summaryBlocked]}>
              <Text style={styles.summaryText}>Blocked: {summary.blocked}</Text>
            </View>
          </View>

          <View style={styles.weekRow}>
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => (
              <Text key={day} style={styles.weekText}>{day}</Text>
            ))}
          </View>

          {isLoading ? (
            <View style={styles.loaderWrap}>
              <ActivityIndicator color={colors.orange} />
            </View>
          ) : (
            <View style={styles.grid}>
              {calendarCells.map((cell, idx) => {
                if (!cell) return <View key={`empty-${idx}`} style={styles.emptyCell} />;

                const isDisabled = cell.isPast || cell.isLocked || cell.isFull;
                const statusLabel = cell.isPast
                  ? 'Past'
                  : cell.isFull
                    ? 'Full'
                    : cell.isLocked
                      ? 'Blocked'
                      : 'Open';

                const slotsText = `${cell.bookedCount}/${cell.maxAllowed || 0}`;

                return (
                  <TouchableOpacity
                    key={cell.id}
                    style={[
                      styles.dayCell,
                      cell.isFull && styles.dayCellFull,
                      cell.isLocked && !cell.isFull && styles.dayCellBlocked,
                      !isDisabled && styles.dayCellOpen,
                    ]}
                    disabled={isDisabled}
                    onPress={() =>
                      navigation.navigate('AddOfferScreen', {
                        entryType: 'calendar',
                        selectedDate: cell.id,
                      })
                    }
                  >
                    <Text style={[styles.dayNumber, isDisabled && styles.dayNumberDisabled]}>{cell.day}</Text>
                    <Text style={[styles.daySlot, isDisabled && styles.daySlotDisabled]}>Slots {slotsText}</Text>
                    <View style={[styles.statusBadge, !isDisabled ? styles.badgeOpen : styles.badgeBlocked]}>
                      <Text style={[styles.statusText, !isDisabled ? styles.statusOpenText : styles.statusBlockedText]}>{statusLabel}</Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

export default CalendarOverviewScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  header: {
    height: 56,
    paddingHorizontal: 14,
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#EEF2F7',
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F1F5F9',
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
  },
  content: {
    padding: 14,
    paddingBottom: 28,
  },
  monthCard: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#fff',
    padding: 12,
  },
  monthHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  monthArrow: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  monthTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  summaryRow: {
    marginTop: 12,
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap',
  },
  summaryPill: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  summaryAvailable: { backgroundColor: '#ECFDF5' },
  summaryFull: { backgroundColor: '#FEF2F2' },
  summaryBlocked: { backgroundColor: '#F1F5F9' },
  summaryText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#334155',
  },
  weekRow: {
    marginTop: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  weekText: {
    width: '14.28%',
    textAlign: 'center',
    color: '#64748B',
    fontSize: 11,
    fontWeight: '700',
  },
  loaderWrap: {
    height: 220,
    alignItems: 'center',
    justifyContent: 'center',
  },
  grid: {
    marginTop: 8,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  emptyCell: {
    width: '13%',
    height: 78,
  },
  dayCell: {
    width: '13%',
    minHeight: 78,
    borderRadius: 10,
    borderWidth: 1,
    padding: 5,
    justifyContent: 'space-between',
  },
  dayCellOpen: {
    backgroundColor: '#ECFDF5',
    borderColor: '#86EFAC',
  },
  dayCellFull: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FCA5A5',
  },
  dayCellBlocked: {
    backgroundColor: '#F8FAFC',
    borderColor: '#CBD5E1',
  },
  dayNumber: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
  },
  dayNumberDisabled: {
    color: '#64748B',
  },
  daySlot: {
    fontSize: 9,
    fontWeight: '700',
    color: '#0F172A',
  },
  daySlotDisabled: {
    color: '#64748B',
  },
  statusBadge: {
    borderRadius: 8,
    paddingVertical: 2,
    alignItems: 'center',
  },
  badgeOpen: {
    backgroundColor: '#10B981',
  },
  badgeBlocked: {
    backgroundColor: '#CBD5E1',
  },
  statusText: {
    fontSize: 8,
    fontWeight: '800',
  },
  statusOpenText: {
    color: '#fff',
  },
  statusBlockedText: {
    color: '#334155',
  },
});
