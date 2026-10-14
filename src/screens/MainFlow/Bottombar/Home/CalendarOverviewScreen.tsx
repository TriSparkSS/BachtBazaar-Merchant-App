import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import ScreenSafeArea from '../../../../components/ScreenSafeArea';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import ScreenHeader from '../../../../components/ScreenHeader';
import { useAppContext } from '../../../../context/AppContext';
import { appAlert } from '../../../../services/dialogService';
import { fetchCalendarAvailableDatesRequest, fetchMerchantOffersRequest, MerchantOffer } from '../../../../services/merchantApi';
import { resolveOfferSlotCoordinates } from '../../../../helpers/deviceLocation';
import {
  buildCalendarOfferMaps,
  formatOfferDateRange,
  getCalendarSlotAlertMessage,
  getOfferDisplayType,
  getOfferTypeTheme,
  resolveCalendarSlotStatus,
  toLocalYmd,
} from '../../../../helpers/offerCalendarRules';


const GRID_GAP = 5;
const GRID_PADDING = 16;
const CONTENT_PADDING = 16;
const CALENDAR_ORANGE = '#FF6B00';

type DayStatus = {
  id: string;
  date: Date;
  day: number;
  isPast: boolean;
  isLocked: boolean;
  isFull: boolean;
  isGapBlocked: boolean;
  hasOffer: boolean;
  hasCalendarOffer: boolean;
  canCreate: boolean;
  bookedCount: number;
  maxAllowed: number;
  offers: MerchantOffer[];
  blockReason?: 'past' | 'window' | 'api' | 'full' | 'gap' | 'has_offer';
};

type DayVisualKind = 'active' | 'booked' | 'past_booked' | 'rest' | 'locked';

const WEEK_DAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

const monthTitle = (d: Date) =>
  d.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });

const formatSelectedDayLabel = (dateKey: string) => {
  const [y, m, d] = dateKey.split('-').map(Number);
  const date = new Date(y, (m || 1) - 1, d || 1);
  return date.toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
};

const getPrimaryOfferTheme = (offers: MerchantOffer[]) => {
  if (!offers.length) return getOfferTypeTheme('offer');
  const calendarOffer = offers.find((o) => getOfferDisplayType(o) === 'calendar');
  const primary = calendarOffer || offers[0];
  return getOfferTypeTheme(getOfferDisplayType(primary));
};

const resolveDayVisual = (cell: DayStatus): DayVisualKind => {
  if (cell.hasOffer) return cell.isPast ? 'past_booked' : 'booked';
  if (cell.canCreate) return 'active';
  if (cell.blockReason === 'past' || cell.blockReason === 'window') return 'locked';
  return 'rest';
};

const getDayCellStyle = (
  kind: DayVisualKind,
  themeColor?: string,
  isSelected?: boolean,
) => {
  if (isSelected) {
    return {
      bg: '#EFF6FF',
      border: '#3B82F6',
      text: '#2563EB',
      borderWidth: 2.5,
    };
  }

  switch (kind) {
    case 'active':
      return {
        bg: '#FFF4EC',
        border: CALENDAR_ORANGE,
        text: CALENDAR_ORANGE,
        borderWidth: 1.5,
      };
    case 'booked':
      return {
        bg: themeColor ? `${themeColor}18` : '#ECFDF5',
        border: themeColor || '#16A34A',
        text: themeColor || '#16A34A',
        borderWidth: 1.5,
      };
    case 'past_booked':
      return {
        bg: '#F8FAFC',
        border: '#E2E8F0',
        text: '#64748B',
        borderWidth: 1,
      };
    case 'rest':
      return {
        bg: '#F3F4F6',
        border: '#E5E7EB',
        text: '#9CA3AF',
        borderWidth: 1,
      };
    default:
      return {
        bg: '#F3F4F6',
        border: '#E5E7EB',
        text: '#CBD5E1',
        borderWidth: 1,
      };
  }
};

const CalendarGridDay = ({
  cell,
  todayKey,
  isSelected,
  onPress,
}: {
  cell: DayStatus;
  todayKey: string;
  isSelected: boolean;
  onPress: () => void;
}) => {
  const isToday = cell.id === todayKey;
  const kind = resolveDayVisual(cell);
  const offerTheme = getPrimaryOfferTheme(cell.offers);
  const styles_ = getDayCellStyle(
    kind,
    kind === 'booked' ? offerTheme.color : undefined,
    isSelected,
  );
  const hasJoined = cell.offers.length > 0;
  const tallCell = hasJoined;

  const renderIndicator = () => {
    if (isSelected && hasJoined) {
      return (
        <Text style={styles.joinedText}>
          {cell.offers.length} joined
        </Text>
      );
    }
    if (kind === 'locked') {
      return <MaterialCommunityIcons name="lock" size={11} color="#C8960C" />;
    }
    if (kind === 'active') {
      return <View style={[styles.dot, { backgroundColor: CALENDAR_ORANGE }]} />;
    }
    if (kind === 'rest') {
      return <MaterialCommunityIcons name="sleep" size={11} color="#9CA3AF" />;
    }
    if (kind === 'booked' || kind === 'past_booked') {
      if (cell.offers.length > 1) {
        return (
          <View style={styles.multiDotRow}>
            {cell.offers.slice(0, 3).map((offer, i) => {
              const t = getOfferTypeTheme(getOfferDisplayType(offer));
              return (
                <View key={`${offer._id}-${i}`} style={[styles.dot, { backgroundColor: t.color }]} />
              );
            })}
          </View>
        );
      }
      return (
        <MaterialCommunityIcons
          name={offerTheme.icon as any}
          size={11}
          color={offerTheme.color}
        />
      );
    }
    return null;
  };

  return (
    <TouchableOpacity
      activeOpacity={0.8}
      style={[
        styles.dayCell,
        tallCell && styles.dayCellTall,
        {
          backgroundColor: styles_.bg,
          borderColor: styles_.border,
          borderWidth: styles_.borderWidth,
        },
        isSelected && styles.dayCellSelected,
      ]}
      onPress={onPress}
    >
      <Text style={[styles.dayNumber, { color: styles_.text }]}>{cell.day}</Text>
      {isToday && !isSelected ? (
        <View style={styles.todayDot} />
      ) : null}
      <View style={styles.indicatorWrap}>{renderIndicator()}</View>
      {isSelected ? <View style={styles.todayBar} /> : null}
      {!isSelected && hasJoined ? (
        <Text style={styles.joinedTextSmall}>{cell.offers.length} joined</Text>
      ) : null}
    </TouchableOpacity>
  );
};

const LegendItem = ({
  color,
  label,
  icon,
  outline,
}: {
  color: string;
  label: string;
  icon?: string;
  outline?: boolean;
}) => (
  <View style={styles.legendItem}>
    {icon ? (
      <MaterialCommunityIcons name={icon as any} size={12} color={color} />
    ) : (
      <View
        style={[
          styles.legendDot,
          outline
            ? { borderWidth: 2, borderColor: color, backgroundColor: 'transparent' }
            : { backgroundColor: color },
        ]}
      />
    )}
    <Text style={styles.legendText}>{label}</Text>
  </View>
);

const CalendarOverviewScreen = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const pickSlotForOffer = Boolean(route?.params?.pickSlotForOffer);
  const { authToken, shopDraft } = useAppContext();
  const [viewDate, setViewDate] = useState(new Date());
  const [isLoading, setIsLoading] = useState(false);
  const [daysMap, setDaysMap] = useState<Record<string, DayStatus>>({});
  const [selectedDayKey, setSelectedDayKey] = useState('');

  const today = useMemo(() => {
    const n = new Date();
    return new Date(n.getFullYear(), n.getMonth(), n.getDate());
  }, []);
  const todayKey = useMemo(() => toLocalYmd(today), [today]);
  const tomorrowKey = useMemo(() => {
    const tomorrow = new Date(today);
    tomorrow.setDate(today.getDate() + 1);
    return toLocalYmd(tomorrow);
  }, [today]);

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
        isLocked: key !== todayKey && key !== tomorrowKey,
        isFull: false,
        isGapBlocked: false,
        hasOffer: false,
        hasCalendarOffer: false,
        canCreate: key === todayKey || key === tomorrowKey,
        bookedCount: 0,
        maxAllowed: 0,
        offers: [],
      };
      cells.push(daysMap[key] || fallback);
    }

    while (cells.length % 7 !== 0) cells.push(null);
    return cells;
  }, [viewDate, daysMap, today, todayKey, tomorrowKey]);

  const calendarWeeks = useMemo(() => {
    const weeks: Array<Array<DayStatus | null>> = [];
    for (let i = 0; i < calendarCells.length; i += 7) {
      weeks.push(calendarCells.slice(i, i + 7));
    }
    return weeks;
  }, [calendarCells]);

  const selectedDay = useMemo(
    () => (selectedDayKey ? daysMap[selectedDayKey] || null : null),
    [selectedDayKey, daysMap],
  );

  const buildMonthDaysMap = async () => {
    if (!authToken) return;
    const y = viewDate.getFullYear();
    const m = viewDate.getMonth();
    const start = new Date(y, m, 1);
    const end = new Date(y, m + 1, 0);

    try {
      setIsLoading(true);

      const coords = await resolveOfferSlotCoordinates({
        latitude: shopDraft.latitude,
        longitude: shopDraft.longitude,
      });

      if (!coords) {
        return;
      }

      const [calendarRes, offersRes] = await Promise.all([
        fetchCalendarAvailableDatesRequest(
          authToken,
          toLocalYmd(start),
          toLocalYmd(end),
          coords.latitude,
          coords.longitude,
        ),
        fetchMerchantOffersRequest(authToken),
      ]);

      const offers = offersRes?.data || [];
      const { allOffersByDate, calendarOffersByDate, allCalendarOfferDateKeys } =
        buildCalendarOfferMaps(offers);
      const apiMapByDate = new Map(
        (calendarRes?.data || []).map((entry: any) => [toLocalYmd(new Date(entry.date)), entry]),
      );

      const mapped: Record<string, DayStatus> = {};
      const daysInMonth = end.getDate();

      for (let d = 1; d <= daysInMonth; d += 1) {
        const date = new Date(y, m, d);
        const key = toLocalYmd(date);
        const cfg = apiMapByDate.get(key);
        const isPast = date < today;
        const isOutsideActiveWindow = key !== todayKey && key !== tomorrowKey;
        const slot = resolveCalendarSlotStatus({
          dateKey: key,
          allOffersByDate,
          calendarOffersByDate,
          allCalendarOfferDateKeys,
          isPast,
          isOutsideActiveWindow,
          apiLocked: Boolean(cfg?.is_locked),
          apiBookedCount: Number(cfg?.current_booked_count ?? 0) || 0,
        });

        mapped[key] = {
          id: key,
          date,
          day: d,
          isPast,
          isLocked: slot.isLocked,
          isFull: slot.isFull,
          isGapBlocked: slot.isGapBlocked,
          hasOffer: slot.hasOffer,
          hasCalendarOffer: slot.hasCalendarOffer,
          canCreate: slot.canCreate,
          bookedCount: slot.bookedCount,
          maxAllowed: slot.maxAllowed,
          offers: slot.offers,
          blockReason: slot.blockReason,
        };
      }

      setDaysMap(mapped);
      if (selectedDayKey && !mapped[selectedDayKey]) {
        setSelectedDayKey('');
      }
    } finally {
      setIsLoading(false);
    }
  };

  useFocusEffect(
    React.useCallback(() => {
      buildMonthDaysMap();
    }, [authToken, shopDraft.latitude, shopDraft.longitude, viewDate, today, todayKey, tomorrowKey]),
  );

  const goPrevMonth = () => {
    setViewDate((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1));
    setSelectedDayKey('');
  };

  const goNextMonth = () => {
    setViewDate((prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1));
    setSelectedDayKey('');
  };

  const openOfferDetail = (offer: MerchantOffer) => {
    navigation.navigate('BannerDetailScreen', { banner: offer });
  };

  const handleDayPress = (cell: DayStatus) => {
    setSelectedDayKey(cell.id);

    if (cell.hasOffer || cell.blockReason === 'has_offer') {
      return;
    }

    if (cell.canCreate) {
      if (pickSlotForOffer) {
        navigation.replace('CreateCalendarOfferScreen', {
          selectedDate: cell.id,
        });
        return;
      }

      navigation.navigate('CreateCalendarOfferScreen', {
        selectedDate: cell.id,
      });
      return;
    }

    if (cell.blockReason) {
      appAlert(
        'Date unavailable',
        getCalendarSlotAlertMessage(
          {
            bookedCount: cell.bookedCount,
            maxAllowed: cell.maxAllowed,
            isFull: cell.isFull,
            isGapBlocked: cell.isGapBlocked,
            hasOffer: cell.hasOffer,
            hasCalendarOffer: cell.hasCalendarOffer,
            offers: cell.offers,
            canCreate: cell.canCreate,
            isLocked: cell.isLocked,
            blockReason: cell.blockReason,
          },
          cell.id,
        ),
      );
    }
  };

  return (
    <ScreenSafeArea style={styles.container}>
      <ScreenHeader
        title="Add Offers to Calendar"
        subtitle="Tap on any open date to add a calendar offer"
      />

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.monthCard}>
          <View style={styles.monthHeader}>
            <TouchableOpacity style={styles.monthArrow} onPress={goPrevMonth} activeOpacity={0.7}>
              <MaterialCommunityIcons name="chevron-left" size={20} color={CALENDAR_ORANGE} />
            </TouchableOpacity>
            <Text style={styles.monthTitle}>{monthTitle(viewDate)}</Text>
            <TouchableOpacity style={styles.monthArrow} onPress={goNextMonth} activeOpacity={0.7}>
              <MaterialCommunityIcons name="chevron-right" size={20} color={CALENDAR_ORANGE} />
            </TouchableOpacity>
          </View>

          <View style={styles.weekRow}>
            {WEEK_DAYS.map((day, index) => (
              <Text
                key={day}
                style={[styles.weekText, index === 0 && styles.weekTextSunday]}
              >
                {day}
              </Text>
            ))}
          </View>

          {isLoading ? (
            <View style={styles.loaderWrap}>
              <ActivityIndicator color={CALENDAR_ORANGE} size="large" />
              <Text style={styles.loaderText}>Loading calendar...</Text>
            </View>
          ) : (
            <View style={styles.grid}>
              {calendarWeeks.map((week, weekIdx) => (
                <View key={`week-${weekIdx}`} style={styles.weekRowGrid}>
                  {week.map((cell, idx) => {
                    if (!cell) {
                      return (
                        <View key={`empty-${weekIdx}-${idx}`} style={styles.emptyCell} />
                      );
                    }

                    return (
                      <CalendarGridDay
                        key={cell.id}
                        cell={cell}
                        todayKey={todayKey}
                        isSelected={cell.id === selectedDayKey}
                        onPress={() => handleDayPress(cell)}
                      />
                    );
                  })}
                </View>
              ))}
            </View>
          )}

          <View style={styles.legendRow}>
            <LegendItem color={CALENDAR_ORANGE} label="Active" outline />
            <LegendItem color="#16A34A" label="Booked" outline />
            <LegendItem color="#3B82F6" label="Selected" outline />
            <LegendItem color="#9CA3AF" label="Rest" />
            <LegendItem color="#C8960C" label="Past" icon="lock" />
          </View>
        </View>

        {selectedDay ? (
          <View style={styles.offerSection}>
            <View style={styles.offerSectionHeader}>
              <Text style={styles.offerSectionTitle}>
                {formatSelectedDayLabel(selectedDay.id)}
              </Text>
              {selectedDay.canCreate ? (
                <TouchableOpacity
                  style={styles.addOfferBtn}
                  onPress={() =>
                    navigation.navigate('CreateCalendarOfferScreen', {
                      selectedDate: selectedDay.id,
                    })
                  }
                >
                  <MaterialCommunityIcons name="plus" size={16} color="#fff" />
                  <Text style={styles.addOfferBtnText}>Add Offer</Text>
                </TouchableOpacity>
              ) : null}
            </View>

            {selectedDay.offers.length > 0 ? (
              selectedDay.offers.map((offer) => {
                const theme = getOfferTypeTheme(getOfferDisplayType(offer));
                return (
                  <TouchableOpacity
                    key={`${selectedDay.id}-${offer._id}`}
                    style={styles.offerListCard}
                    onPress={() => openOfferDetail(offer)}
                    activeOpacity={0.85}
                  >
                    <View style={[styles.offerColorStrip, { backgroundColor: theme.color }]} />
                    <View style={[styles.offerListIcon, { backgroundColor: theme.bg }]}>
                      <MaterialCommunityIcons
                        name={theme.icon as any}
                        size={22}
                        color={theme.color}
                      />
                    </View>
                    <View style={styles.offerListBody}>
                      <Text style={styles.offerListTitle} numberOfLines={1}>
                        {offer.title || 'Untitled Offer'}
                      </Text>
                      <Text style={styles.offerListDate}>{formatOfferDateRange(offer)}</Text>
                      <View style={[styles.offerListBadge, { backgroundColor: theme.bg }]}>
                        <Text style={[styles.offerListBadgeText, { color: theme.color }]}>
                          {theme.label}
                        </Text>
                      </View>
                    </View>
                    <MaterialCommunityIcons name="chevron-right" size={22} color="#CBD5E1" />
                  </TouchableOpacity>
                );
              })
            ) : (
              <View style={styles.offerEmptyCard}>
                <MaterialCommunityIcons name="calendar-plus" size={32} color="#CBD5E1" />
                <Text style={styles.offerEmptyTitle}>No offers on this date</Text>
                <Text style={styles.offerEmptyText}>
                  {selectedDay.canCreate
                    ? 'This slot is open. Tap Add Offer to create one.'
                    : 'This date is not available for new offers.'}
                </Text>
              </View>
            )}
          </View>
        ) : null}

        <View style={{ height: 24 }} />
      </ScrollView>
    </ScreenSafeArea>
  );
};

export default CalendarOverviewScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F4F6FA',
  },
  content: {
    padding: CONTENT_PADDING,
    gap: 16,
  },
  monthCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: GRID_PADDING,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.07,
        shadowRadius: 14,
      },
      android: { elevation: 4 },
    }),
  },
  monthHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  monthArrow: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFF4EC',
  },
  monthTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#111827',
  },
  weekRow: {
    flexDirection: 'row',
    gap: GRID_GAP,
    marginBottom: 10,
  },
  weekText: {
    flex: 1,
    textAlign: 'center',
    color: '#94A3B8',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  weekTextSunday: {
    color: CALENDAR_ORANGE,
  },
  loaderWrap: {
    height: 280,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  loaderText: {
    fontSize: 13,
    color: '#64748B',
    fontWeight: '500',
  },
  grid: {
    gap: GRID_GAP,
  },
  weekRowGrid: {
    flexDirection: 'row',
    gap: GRID_GAP,
  },
  emptyCell: {
    flex: 1,
    height: 56,
  },
  dayCell: {
    flex: 1,
    height: 56,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 6,
    paddingBottom: 4,
    position: 'relative',
    overflow: 'hidden',
  },
  dayCellTall: {
    height: 64,
  },
  dayCellSelected: {
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.12,
        shadowRadius: 4,
      },
      android: { elevation: 3 },
    }),
  },
  dayNumber: {
    fontSize: 15,
    fontWeight: '700',
    lineHeight: 18,
  },
  indicatorWrap: {
    minHeight: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  multiDotRow: {
    flexDirection: 'row',
    gap: 2,
    alignItems: 'center',
  },
  joinedText: {
    fontSize: 8,
    fontWeight: '600',
    color: '#2563EB',
    marginTop: 1,
  },
  joinedTextSmall: {
    fontSize: 7,
    fontWeight: '600',
    color: '#94A3B8',
    marginTop: 1,
  },
  todayDot: {
    position: 'absolute',
    top: 5,
    right: 5,
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: '#3B82F6',
  },
  todayBar: {
    position: 'absolute',
    bottom: 0,
    left: 8,
    right: 8,
    height: 3,
    borderRadius: 2,
    backgroundColor: '#3B82F6',
  },
  legendRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 16,
    paddingTop: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#EEF2F7',
    justifyContent: 'center',
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  legendDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  legendText: {
    fontSize: 10,
    color: '#64748B',
    fontWeight: '600',
  },
  offerSection: {
    gap: 10,
  },
  offerSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  offerSectionTitle: {
    flex: 1,
    fontSize: 15,
    fontWeight: '700',
    color: '#1E293B',
  },
  addOfferBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: CALENDAR_ORANGE,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  addOfferBtnText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '700',
  },
  offerListCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#EEF2F7',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.04,
        shadowRadius: 6,
      },
      android: { elevation: 2 },
    }),
  },
  offerColorStrip: {
    width: 4,
    alignSelf: 'stretch',
  },
  offerListIcon: {
    width: 46,
    height: 46,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 12,
    marginVertical: 12,
  },
  offerListBody: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 10,
    gap: 3,
  },
  offerListTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1E293B',
  },
  offerListDate: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '500',
  },
  offerListBadge: {
    alignSelf: 'flex-start',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
    marginTop: 4,
  },
  offerListBadgeText: {
    fontSize: 10,
    fontWeight: '700',
  },
  offerEmptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 28,
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: '#EEF2F7',
  },
  offerEmptyTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#475569',
  },
  offerEmptyText: {
    fontSize: 12,
    color: '#94A3B8',
    textAlign: 'center',
    lineHeight: 18,
  },
});
