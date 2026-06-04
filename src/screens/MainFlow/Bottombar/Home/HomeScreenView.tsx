import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
    StyleSheet,
    Text,
    View,
    TouchableOpacity,
    ScrollView,
    SafeAreaView,
    Dimensions,
    FlatList,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { colors, safeTop } from '../../../../helpers/styles';
import { BottomBar } from '../../../../components';
import { appAlert } from '../../../../services/dialogService';
import { useNavigation } from '@react-navigation/native';
import { useAppContext } from '../../../../context/AppContext';
import { fetchCalendarAvailableDatesRequest, fetchCategoriesRequest } from '../../../../services/merchantApi';
import { normalizeItemMode, resolveMerchantItemModeFromDraft } from './offerFlow/merchantItemMode';
import ProgressRewards from './components/ProgressRewards';
import HomeTasks from './components/HomeTasks';
import HomeWidgets from './components/HomeWidgets';

const { width } = Dimensions.get('window');
const CARD_WIDTH = (width - 48) / 2;
const CALENDAR_CARD_WIDTH = 62;
const CALENDAR_CARD_GAP = 8;

type CalendarItem = {
    id: string;
    date: Date;
    dayLabel: string;
    dayNumber: number;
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

const HomeScreenView = () => {
    const navigation = useNavigation<any>();
    const { shopDraft, authToken, saveShopDraft } = useAppContext();
    const calendarRef = useRef<FlatList<CalendarItem>>(null);

    const today = useMemo(() => {
        const now = new Date();
        return new Date(now.getFullYear(), now.getMonth(), now.getDate());
    }, []);

    const todayKey = useMemo(() => toLocalYmd(today), [today]);
    const [selectedDateKey, setSelectedDateKey] = useState(todayKey);

    const fallbackCalendarDays = useMemo(() => {
        const days: CalendarItem[] = [];

        for (let offset = -2; offset <= 30; offset += 1) {
            const d = new Date(today);
            d.setDate(today.getDate() + offset);

            days.push({
                id: toLocalYmd(d),
                date: d,
                dayLabel: d.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase(),
                dayNumber: d.getDate(),
                isLocked: offset < 0,
                isFull: false,
                bookedCount: 0,
                maxAllowed: 0,
            });
        }

        return days;
    }, [today]);

    const [calendarDays, setCalendarDays] = useState<CalendarItem[]>(fallbackCalendarDays);

    const selectedDate = useMemo(
        () => calendarDays.find((item) => item.id === selectedDateKey)?.date || today,
        [calendarDays, selectedDateKey, today],
    );

    const selectedDayData = useMemo(
        () => calendarDays.find((item) => item.id === selectedDateKey),
        [calendarDays, selectedDateKey],
    );

    useEffect(() => {
        const start = new Date(today);
        start.setDate(today.getDate() - 2);

        const end = new Date(today);
        end.setDate(today.getDate() + 30);

        const loadCalendarConfig = async () => {
            if (!authToken) {
                setCalendarDays(fallbackCalendarDays);
                return;
            }

            try {
                const response = await fetchCalendarAvailableDatesRequest(
                    authToken,
                    toLocalYmd(start),
                    toLocalYmd(end),
                );

                const mapByDate = new Map(
                    (response?.data || []).map((entry) => [
                        toLocalYmd(new Date(entry.date)),
                        entry,
                    ]),
                );

                const mapped = fallbackCalendarDays.map((base) => {
                    const cfg = mapByDate.get(base.id);
                    const maxAllowed = Number(cfg?.max_allowed_offers ?? 0) || 0;
                    const bookedCount = Number(cfg?.current_booked_count ?? 0) || 0;
                    const isApiLocked = Boolean(cfg?.is_locked);
                    const isPastLocked = base.date < today;
                    const isFull = maxAllowed > 0 && bookedCount >= maxAllowed;

                    return {
                        ...base,
                        maxAllowed,
                        bookedCount,
                        isFull,
                        isLocked: isPastLocked || isApiLocked || isFull,
                    };
                });

                setCalendarDays(mapped);
            } catch {
                setCalendarDays(fallbackCalendarDays);
            }
        };

        loadCalendarConfig();
    }, [authToken, today, fallbackCalendarDays]);

    useEffect(() => {
        const timer = setTimeout(() => {
            const index = calendarDays.findIndex((item) => item.id === todayKey);

            if (index >= 0) {
                calendarRef.current?.scrollToIndex({
                    index,
                    animated: false,
                    viewPosition: 0.5,
                });
            }
        }, 50);

        return () => clearTimeout(timer);
    }, [calendarDays, todayKey]);

    const selectedDateText = useMemo(() => {
        const day = selectedDate.getDate();
        const month = selectedDate.toLocaleDateString('en-US', { month: 'short' });
        const year = selectedDate.toLocaleDateString('en-US', { year: '2-digit' });

        return `${day} ${month}, ${year}`;
    }, [selectedDate]);

    const quickActions = [
        {
            label: 'Add Offer',
            icon: 'tag-plus-outline',
            color: '#EA580C',
            bg: '#FFF4EC',
            border: '#FDBA74',
            nav: () => navigation.navigate('AddOfferScreen', { entryType: 'offer' }),
        },
        {
            label: 'Items',
            icon: 'package-variant',
            color: '#16A34A',
            bg: '#F0FDF4',
            border: '#86EFAC',
            nav: () => handleItemsNav(),
        },
        {
            label: 'Add Banner',
            icon: 'image-plus-outline',
            color: '#2563EB',
            bg: '#EFF6FF',
            border: '#BFDBFE',
            nav: () => navigation.navigate('AddOfferScreen', { entryType: 'banner' }),
        },
        {
            label: 'Bulk Upload',
            icon: 'cloud-upload-outline',
            color: '#9333EA',
            bg: '#FDF4FF',
            border: '#E9D5FF',
            nav: () => appAlert('Coming soon', 'Bulk Upload will be connected here.'),
        },
        {
            label: 'Customer Journal',
            icon: 'notebook-outline',
            color: '#0D9488',
            bg: '#F0FDFA',
            border: '#99F6E4',
            nav: () => appAlert('Coming soon', 'Customer Journal will be connected here.'),
        },
        {
            label: 'My Unlocks',
            icon: 'lock-open-variant-outline',
            color: '#EA580C',
            bg: '#FFF7ED',
            border: '#FED7AA',
            nav: () => appAlert('Coming soon', 'My Unlocks will be connected here.'),
        },
    ];

    const metrics = [
        {
            label: 'Total Views',
            value: '2,456',
            trend: '+12%',
            icon: 'eye-outline',
            iconBg: '#EFF6FF',
            iconColor: '#2563EB',
        },
        {
            label: 'Offer Clicks',
            value: '987',
            trend: '+8%',
            icon: 'cursor-default-click-outline',
            iconBg: '#F0FDF4',
            iconColor: '#16A34A',
        },
        {
            label: 'Redeems',
            value: '342',
            trend: '+5%',
            icon: 'ticket-confirmation-outline',
            iconBg: '#F5F3FF',
            iconColor: '#7C3AED',
        },
        {
            label: 'Store Footfall',
            value: '156',
            trend: '+3%',
            icon: 'store-check-outline',
            iconBg: '#F0FDFA',
            iconColor: '#0D9488',
        },
    ];

    const handleItemsNav = async () => {
        let itemMode = resolveMerchantItemModeFromDraft(shopDraft);

        if (itemMode === 'unknown' && authToken && shopDraft?.categoryId) {
            try {
                const response = await fetchCategoriesRequest(authToken);
                const category = (response?.categories || []).find(
                    (cat) => cat._id === shopDraft.categoryId,
                );
                itemMode = normalizeItemMode(category?.type);
                if (itemMode !== 'unknown') {
                    await saveShopDraft({ categoryType: itemMode });
                }
            } catch {}
        }

        if (itemMode === 'service') {
            navigation.navigate('ServiceListScreen');
            return;
        }

        if (itemMode === 'product') {
            navigation.navigate('ProductListScreen');
            return;
        }

        appAlert('Category type missing', 'Please select your shop category first.');
    };

    const renderCalendarItem = ({ item }: { item: CalendarItem }) => {
        const isActive = item.id === selectedDateKey;
        const isToday = item.id === todayKey;
        const dotCount = Math.min(item.bookedCount, 3);

        return (
            <TouchableOpacity
                disabled={item.isLocked}
                activeOpacity={0.75}
                style={[
                    styles.calCard,
                    isActive && styles.calCardActive,
                    isToday && !isActive && styles.calCardToday,
                    item.isLocked && styles.calCardLocked,
                ]}
                onPress={() => {
                    setSelectedDateKey(item.id);

                    if (!item.isLocked) {
                        navigation.navigate('AddOfferScreen', {
                            entryType: 'calendar',
                            selectedDate: item.id,
                        });
                    }
                }}
            >
                <Text
                    style={[
                        styles.calDayLbl,
                        isActive && styles.textWhite,
                        item.isLocked && !isActive && styles.textMuted,
                    ]}
                >
                    {item.dayLabel}
                </Text>

                <Text
                    style={[
                        styles.calDayNum,
                        isActive && styles.textWhite,
                        item.isLocked && !isActive && styles.textMuted,
                    ]}
                >
                    {item.dayNumber}
                </Text>

                {item.isLocked ? (
                    <MaterialCommunityIcons
                        name={item.isFull ? 'close' : 'lock-outline'}
                        size={13}
                        color={isActive ? 'rgba(255,255,255,0.7)' : '#94A3B8'}
                    />
                ) : (
                    <View style={styles.calDotRow}>
                        {Array.from({ length: dotCount }).map((_, i) => (
                            <View key={i} style={[styles.calDot, isActive && styles.calDotActive]} />
                        ))}
                        {dotCount === 0 && <View style={{ height: 5 }} />}
                    </View>
                )}

                {isToday && (
                    <View style={[styles.todayTag, isActive && styles.todayTagActive]}>
                        <Text style={styles.todayTagText}>today</Text>
                    </View>
                )}

                {!item.isLocked && !isToday && (
                    <View style={[styles.calAddCircle, isActive && styles.calAddCircleActive]}>
                        <MaterialCommunityIcons
                            name="plus"
                            size={11}
                            color={isActive ? colors.orange : '#fff'}
                        />
                    </View>
                )}
            </TouchableOpacity>
        );
    };

    return (
        <SafeAreaView style={[styles.container, { paddingTop: safeTop }]}>
            <View style={styles.header}>
                <TouchableOpacity style={styles.hdrIconBtn}>
                    <MaterialCommunityIcons name="menu" size={22} color="#475569" />
                </TouchableOpacity>

                <View style={styles.logoRow}>
                    <Text style={styles.logoText}>BachatBazaar</Text>
                    <View style={styles.proBadge}>
                        <Text style={styles.proText}>PRO</Text>
                    </View>
                </View>

                <View style={styles.hdrRight}>
                    <TouchableOpacity style={styles.hdrIconBtn}>
                        <MaterialCommunityIcons name="chart-bar" size={20} color="#475569" />
                    </TouchableOpacity>

                    <TouchableOpacity style={styles.hdrIconBtn}>
                        <MaterialCommunityIcons name="bell-outline" size={20} color="#475569" />
                        <View style={styles.notifDot} />
                    </TouchableOpacity>
                </View>
            </View>

            <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.scrollContent}
            >
                <View style={styles.calPanel}>
                    <View style={styles.calPanelTop}>
                        <View>
                            <Text style={styles.calPanelTitle}>Offer Calendar</Text>
                            <Text style={styles.calPanelSub}>{selectedDateText}</Text>
                        </View>

                        <View style={styles.calPanelBadges}>
                            <View style={styles.liveBadge}>
                                <View style={styles.liveDot} />
                                <Text style={styles.liveBadgeText}>2 Active</Text>
                            </View>

                            <TouchableOpacity
                                style={styles.seeAllBtn}
                                onPress={() => navigation.navigate('CalendarOverviewScreen')}
                            >
                                <Text style={styles.seeAllText}>See all</Text>
                                <MaterialCommunityIcons
                                    name="chevron-right"
                                    size={13}
                                    color="#0369A1"
                                />
                            </TouchableOpacity>
                        </View>
                    </View>

                    <FlatList
                        ref={calendarRef}
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        data={calendarDays}
                        keyExtractor={(item) => item.id}
                        style={styles.calScroll}
                        contentContainerStyle={styles.calScrollContent}
                        getItemLayout={(_, index) => ({
                            length: CALENDAR_CARD_WIDTH + CALENDAR_CARD_GAP,
                            offset: (CALENDAR_CARD_WIDTH + CALENDAR_CARD_GAP) * index,
                            index,
                        })}
                        renderItem={renderCalendarItem}
                    />

                    <View style={styles.calStrip}>
                        <View style={styles.stripItem}>
                            <MaterialCommunityIcons
                                name="ticket-outline"
                                size={14}
                                color={colors.orange}
                            />
                            <Text style={styles.stripVal}>{selectedDayData?.bookedCount ?? 0}</Text>
                            <Text style={styles.stripLbl}>booked</Text>
                        </View>

                        <View style={styles.stripDivider} />

                        <View style={styles.stripItem}>
                            <MaterialCommunityIcons
                                name="view-grid-plus-outline"
                                size={14}
                                color="#10B981"
                            />
                            <Text style={styles.stripVal}>{selectedDayData?.maxAllowed ?? 0}</Text>
                            <Text style={styles.stripLbl}>slots</Text>
                        </View>

                        <View style={styles.stripDivider} />

                        <View style={styles.stripLegend}>
                            <View style={styles.legDotFill} />
                            <Text style={styles.legLbl}>Selected</Text>
                            <View style={styles.legDotOutline} />
                            <Text style={styles.legLbl}>Today</Text>
                        </View>
                    </View>
                </View>

                <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    style={styles.qaScroll}
                    contentContainerStyle={styles.qaContent}
                >
                    {quickActions.map((action, i) => (
                        <TouchableOpacity
                            key={i}
                            style={styles.qaItem}
                            activeOpacity={0.7}
                            onPress={action.nav}
                        >
                            <View
                                style={[
                                    styles.qaIcon,
                                    {
                                        backgroundColor: action.bg,
                                        borderColor: action.border,
                                    },
                                ]}
                            >
                                <MaterialCommunityIcons
                                    name={action.icon as any}
                                    size={26}
                                    color={action.color}
                                />
                            </View>

                            <Text style={styles.qaLabel}>{action.label}</Text>
                        </TouchableOpacity>
                    ))}
                </ScrollView>

                <View style={styles.secHeader}>
                    <Text style={styles.secTitle}>Today's Performance</Text>
                </View>

                <View style={styles.metricsGrid}>
                    {metrics.map((m, i) => (
                        <View key={i} style={styles.metCard}>
                            <View style={styles.metTop}>
                                <View style={[styles.metIcon, { backgroundColor: m.iconBg }]}>
                                    <MaterialCommunityIcons
                                        name={m.icon as any}
                                        size={18}
                                        color={m.iconColor}
                                    />
                                </View>

                                <View style={styles.metTrend}>
                                    <MaterialCommunityIcons
                                        name="trending-up"
                                        size={13}
                                        color="#10B981"
                                    />
                                    <Text style={styles.metTrendText}>{m.trend}</Text>
                                </View>
                            </View>

                            <Text style={styles.metVal}>{m.value}</Text>
                            <Text style={styles.metLbl}>{m.label}</Text>
                        </View>
                    ))}
                </View>

                <View style={styles.bottomWidgets}>
                    <ProgressRewards />
                    <HomeTasks />
                    <HomeWidgets />
                </View>
            </ScrollView>

            <BottomBar activeTab="Home" />
        </SafeAreaView>
    );
};

export default HomeScreenView;

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#F4F6FA',
    },

    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 12,
        backgroundColor: '#fff',
        borderBottomWidth: 0.5,
        borderBottomColor: '#E8ECF2',
    },

    hdrIconBtn: {
        width: 36,
        height: 36,
        borderRadius: 10,
        backgroundColor: '#F8F9FB',
        borderWidth: 0.5,
        borderColor: '#E8ECF2',
        alignItems: 'center',
        justifyContent: 'center',
    },

    logoRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 7,
    },

    logoText: {
        fontSize: 19,
        fontWeight: '700',
        color: colors.orange,
        letterSpacing: -0.3,
    },

    proBadge: {
        backgroundColor: '#FFD700',
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 4,
    },

    proText: {
        fontSize: 9,
        fontWeight: '700',
        color: '#7A5500',
        letterSpacing: 0.5,
    },

    hdrRight: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },

    notifDot: {
        position: 'absolute',
        top: 7,
        right: 7,
        width: 7,
        height: 7,
        borderRadius: 3.5,
        backgroundColor: colors.orange,
        borderWidth: 1.5,
        borderColor: '#fff',
    },

    scrollContent: {
        paddingBottom: 110,
    },

    calPanel: {
        marginHorizontal: 12,
        marginTop: 14,
        backgroundColor: '#fff',
        borderRadius: 20,
        borderWidth: 0.5,
        borderColor: '#E8ECF2',
        overflow: 'hidden',
    },

    calPanelTop: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        justifyContent: 'space-between',
        padding: 14,
        paddingBottom: 0,
    },

    calPanelTitle: {
        fontSize: 15,
        fontWeight: '700',
        color: '#1E293B',
    },

    calPanelSub: {
        fontSize: 11,
        color: '#94A3B8',
        marginTop: 2,
    },

    calPanelBadges: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 7,
    },

    liveBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: '#FFF4EC',
        borderWidth: 0.5,
        borderColor: '#FDBA74',
        borderRadius: 999,
        paddingHorizontal: 9,
        paddingVertical: 4,
    },

    liveDot: {
        width: 6,
        height: 6,
        borderRadius: 3,
        backgroundColor: colors.orange,
    },

    liveBadgeText: {
        fontSize: 10,
        color: '#B84A0A',
        fontWeight: '700',
    },

    seeAllBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 1,
        backgroundColor: '#F0F9FF',
        borderWidth: 0.5,
        borderColor: '#BAE6FD',
        borderRadius: 999,
        paddingHorizontal: 8,
        paddingVertical: 4,
    },

    seeAllText: {
        fontSize: 10,
        color: '#0369A1',
        fontWeight: '700',
    },

    calScroll: {
        marginTop: 12,
    },

    calScrollContent: {
        gap: CALENDAR_CARD_GAP,
        paddingHorizontal: 14,
        paddingBottom: 8,
    },

    calCard: {
        width: CALENDAR_CARD_WIDTH,
        height: 90,
        borderRadius: 14,
        borderWidth: 0.5,
        borderColor: '#E2E8F0',
        backgroundColor: '#F8FAFC',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 3,
        position: 'relative',
    },

    calCardActive: {
        backgroundColor: colors.orange,
        borderColor: colors.orange,
    },

    calCardToday: {
        borderWidth: 1.5,
        borderColor: colors.orange,
        backgroundColor: '#FFF8F3',
    },

    calCardLocked: {
        opacity: 0.42,
    },

    calDayLbl: {
        fontSize: 9,
        fontWeight: '700',
        color: '#64748B',
        letterSpacing: 0.5,
    },

    calDayNum: {
        fontSize: 22,
        fontWeight: '700',
        color: '#1E293B',
        lineHeight: 26,
    },

    textWhite: {
        color: '#fff',
    },

    textMuted: {
        color: '#94A3B8',
    },

    calDotRow: {
        flexDirection: 'row',
        gap: 3,
        alignItems: 'center',
        height: 6,
    },

    calDot: {
        width: 5,
        height: 5,
        borderRadius: 999,
        backgroundColor: colors.orange,
    },

    calDotActive: {
        backgroundColor: 'rgba(255,255,255,0.75)',
    },

    todayTag: {
        position: 'absolute',
        bottom: 5,
        backgroundColor: colors.orange,
        paddingHorizontal: 5,
        paddingVertical: 1,
        borderRadius: 999,
    },

    todayTagActive: {
        backgroundColor: 'rgba(255,255,255,0.25)',
    },

    todayTagText: {
        fontSize: 8,
        fontWeight: '700',
        color: '#fff',
        letterSpacing: 0.3,
    },

    calAddCircle: {
        position: 'absolute',
        bottom: 7,
        right: 7,
        width: 17,
        height: 17,
        borderRadius: 999,
        backgroundColor: colors.orange,
        alignItems: 'center',
        justifyContent: 'center',
    },

    calAddCircleActive: {
        backgroundColor: '#fff',
    },

    calStrip: {
        flexDirection: 'row',
        alignItems: 'center',
        borderTopWidth: 0.5,
        borderTopColor: '#EEF2F7',
        paddingHorizontal: 14,
        paddingVertical: 10,
    },

    stripItem: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
    },

    stripVal: {
        fontSize: 12,
        fontWeight: '700',
        color: '#1E293B',
    },

    stripLbl: {
        fontSize: 11,
        color: '#94A3B8',
    },

    stripDivider: {
        width: 0.5,
        height: 16,
        backgroundColor: '#E2E8F0',
        marginHorizontal: 10,
    },

    stripLegend: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'flex-end',
        gap: 5,
    },

    legDotFill: {
        width: 8,
        height: 8,
        borderRadius: 4,
        backgroundColor: colors.orange,
    },

    legDotOutline: {
        width: 8,
        height: 8,
        borderRadius: 4,
        borderWidth: 1.5,
        borderColor: colors.orange,
    },

    legLbl: {
        fontSize: 10,
        color: '#94A3B8',
        marginRight: 4,
    },

    qaScroll: {
        marginTop: 14,
        marginBottom: 12,
    },

    qaContent: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 10,
        paddingHorizontal: 12,
        paddingVertical: 2,
    },

    qaItem: {
        width: 68,
        alignItems: 'center',
        gap: 7,
    },

    qaIcon: {
        width: 58,
        height: 58,
        borderRadius: 18,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 0.5,
    },

    qaLabel: {
        fontSize: 10,
        fontWeight: '600',
        color: '#475569',
        textAlign: 'center',
        lineHeight: 14,
    },

    secHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingTop: 10,
        paddingBottom: 10,
    },

    secTitle: {
        fontSize: 15,
        fontWeight: '700',
        color: '#1E293B',
    },

    metricsGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        gap: 10,
        marginHorizontal: 12,
        marginBottom: 14,
    },

    metCard: {
        width: CARD_WIDTH,
        backgroundColor: '#fff',
        borderRadius: 16,
        padding: 14,
        borderWidth: 0.5,
        borderColor: '#E8ECF2',
    },

    metTop: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 10,
    },

    metIcon: {
        width: 34,
        height: 34,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
    },

    metTrend: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 3,
    },

    metTrendText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#10B981',
    },

    metVal: {
        fontSize: 22,
        fontWeight: '700',
        color: '#1E293B',
        lineHeight: 26,
    },

    metLbl: {
        fontSize: 11,
        color: '#94A3B8',
        fontWeight: '500',
        marginTop: 3,
    },

    bottomWidgets: {
        marginHorizontal: 12,
        marginTop: 4,
        gap: 14,
    },
});