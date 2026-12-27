import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    StyleSheet,
    Text,
    View,
    Image,
    TouchableOpacity,
    ScrollView,
    Dimensions,
    FlatList,
    Platform,
    RefreshControl,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import LinearGradient from 'react-native-linear-gradient';
import { colors } from '../../../../helpers/styles';
import { useBottomTabScrollPadding, useTabBarHeight } from '../../../../helpers/safeArea';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import HomeFeatureTour, { TourTargetRect } from '../../../../components/HomeFeatureTour';
import { isHomeTourCompleted, markHomeTourCompleted } from '../../../../helpers/homeTourStorage';
import type { HomeTourStepId } from '../../../../config/homeTourConfig';
import { useBottomTabActive, useBottomTabContext } from '../../../../navigation/MainStack/BottomStack/BottomTabContext';
import { useHomeIncomingRequests } from '../../../../hooks/useHomeIncomingRequests';
import { HOME_REQUEST_WIDGET_HEIGHT } from '../../../../helpers/homeRequestUtils';
import HomeIncomingRequestsWidget from './components/HomeIncomingRequestsWidget';
import { appAlert } from '../../../../services/dialogService';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { useAppContext } from '../../../../context/AppContext';
import { runIfAccountActive } from '../../../../helpers/accountNavigationGuard';
import { navigateMainScreen } from '../../../../navigation';
import { fetchCoinHistorySummaryRequest } from '../../../../services/coinApi';
import { fetchQuestDashboardRequest, QuestDashboardItem } from '../../../../services/questApi';
import { fetchCreatedMerchantMilestonesRequest, UserMilestone } from '../../../../services/milestoneApi';
// Personal goals are hidden on Home. The loader below is kept commented, not removed.
// import { fetchMerchantGoalsRequest, MerchantGoal } from '../../../../services/goalApi';
import {
    fetchCalendarAvailableDatesRequest,
    fetchCategoriesRequest,
    fetchMerchantAnalyticsRequest,
    fetchMerchantOffersRequest,
    fetchMerchantSlotStatusRequest,
    fetchUserRequestsRequest,
    MerchantAnalyticsDailyPoint,
    MerchantAnalyticsSummary,
    MerchantOffer,
    MerchantSlotStatusResponse,
} from '../../../../services/merchantApi';
import { fetchComboOffersRequest, isComboListOffer, mapComboOfferToMerchantOffer, unwrapComboOffers } from '../../../../services/comboOfferApi';
import { fetchDeliveryOrdersRequest } from '../../../../services/deliveryApi';
import { isOutForDeliveryOrder, isPendingDeliveryOrder, isPreparingDeliveryOrder } from '../../../../helpers/deliveryUtils';
import { isActiveUserRequest } from '../../../../helpers/homeRequestUtils';
import HomeOfferStatusChip, { HomeStatusSlide } from './components/HomeOfferStatusChip';
import { formatMetricCount, getAnalyticsPeriodDays } from '../../../../helpers/analytics';
import {
    buildCalendarOfferMaps,
    getCalendarSlotAlertMessage,
    getMerchantLocationSlotMessage,
    isMerchantLocationSlotAvailable,
    resolveCalendarSlotStatus,
    toLocalYmd,
} from '../../../../helpers/offerCalendarRules';
import { resolveOfferSlotCoordinates } from '../../../../helpers/deviceLocation';
import { normalizeItemMode, resolveMerchantItemModeFromDraft } from './offerFlow/merchantItemMode';
import ProgressRewards from './components/ProgressRewards';
import HomeTasks from './components/HomeTasks';
import HomeWidgets from './components/HomeWidgets';
import QuickActionsBar from './components/QuickActionsBar';
import type { QuickActionId } from '../../../../helpers/quickActionsStorage';
import { loadHomeDashboardCache, mergeHomeDashboardCache } from '../../../../helpers/homeDataCache';
import { MetricsGridSkeleton, ProgressRewardsSkeleton } from './components/HomeSkeletons';
import HomePlanMenu from './components/HomePlanMenu';
import { loadMerchantPlan, MerchantPlanId, saveMerchantPlan } from '../../../../helpers/merchantPlanStorage';
import StoreStatusBar from './components/StoreStatusBar';
import HomeMetricCards from './components/HomeMetricCards';
import HomeSideDrawer from './components/HomeSideDrawer';

const { width, height: SCREEN_HEIGHT } = Dimensions.get('window');
const CARD_WIDTH = (width - 48) / 2;
const CALENDAR_CARD_WIDTH = 65;
const CALENDAR_CARD_HEIGHT = 80;
const CALENDAR_CARD_GAP = 8;
const CALENDAR_SNAP_INTERVAL = CALENDAR_CARD_WIDTH + CALENDAR_CARD_GAP;
const CALENDAR_SCROLL_FADE_WIDTH = 32;
const CALENDAR_ORANGE = colors.orange;

type MetricsPeriod = 'Today' | 'Weekly' | 'Monthly' | 'Yearly';

const METRICS_PERIODS: MetricsPeriod[] = ['Today', 'Weekly', 'Monthly', 'Yearly'];

const METRIC_ITEMS = [
    {
        key: 'totalViewers' as const,
        title: 'Store View',
        badge: 'Store',
        background: '#E9FBF3',
        accent: '#16A34A',
        soft: '#D1FAE5',
        icon: 'eye-outline',
        chart: 'line' as const,
    },
    {
        key: 'offerClicks' as const,
        title: 'Offer Clicks',
        badge: 'Clicks',
        background: '#F4EEFF',
        accent: '#7C3AED',
        soft: '#EDE9FE',
        icon: 'gesture-tap',
        chart: 'bar' as const,
    },
    {
        key: 'redeems' as const,
        title: 'Redeems',
        badge: 'Redeems',
        background: '#EAF4FF',
        accent: '#2563EB',
        soft: '#DBEAFE',
        icon: 'account-group-outline',
        chart: 'line' as const,
    },
    {
        key: 'footfall' as const,
        title: 'Store Footfall',
        badge: 'Footfall',
        background: '#FFF3E8',
        accent: '#EA580C',
        soft: '#FFEDD5',
        icon: 'shoe-print',
        chart: 'bar' as const,
    },
] as const;

type CalendarSlotTone = 'grey' | 'green' | 'red';

type CalendarItem = {
    id: string;
    date: Date;
    dayLabel: string;
    dayNumber: number;
    isLocked: boolean;
    isFull: boolean;
    bookedCount: number;
    maxAllowed: number;
    canCreate: boolean;
    hasCalendarOffer: boolean;
    blockReason?: 'past' | 'window' | 'api' | 'full' | 'gap' | 'has_offer';
};

const getCalendarSlotTone = (item: CalendarItem): CalendarSlotTone => {
    if (item.hasCalendarOffer || item.blockReason === 'has_offer') return 'red';
    if (item.canCreate) return 'green';
    return 'grey';
};

const shouldShowCalendarLock = (item: CalendarItem) =>
    item.blockReason === 'past' || item.blockReason === 'window';

const HomeScreenView = () => {
    const navigation = useNavigation<any>();
    const { shopDraft, authToken, merchant, saveShopDraft, accountAccess } = useAppContext();
    const calendarRef = useRef<FlatList<CalendarItem>>(null);
    const homeScrollRef = useRef<ScrollView>(null);
    const tabBarHeight = useTabBarHeight();
    const insets = useSafeAreaInsets();
    const tourWalletRef = useRef<View>(null);
    const tourCalendarRef = useRef<View>(null);
    const tourQuickActionsRef = useRef<View>(null);
    const tourMetricsRef = useRef<View>(null);
    const tourRewardsRef = useRef<View>(null);
    const tourOffersRef = useRef<View>(null);
    const tourTargetRefs = useMemo(
        () => ({
            wallet: tourWalletRef,
            calendar: tourCalendarRef,
            quickActions: tourQuickActionsRef,
            metrics: tourMetricsRef,
            rewards: tourRewardsRef,
            offers: tourOffersRef,
        }),
        [],
    );
    const bottomScrollPadding = useBottomTabScrollPadding();
    const isHomeTabActive = useBottomTabActive('HomeScreen');
    const bottomTabs = useBottomTabContext();
    const [isTourVisible, setIsTourVisible] = useState(false);
    const [isSideDrawerOpen, setIsSideDrawerOpen] = useState(false);
    const [tourStepIndex, setTourStepIndex] = useState(0);
    const merchantUserId = String(merchant?._id || '');
    const {
        requests: incomingRequests,
        refresh: refreshIncomingRequests,
        dismissRequest,
        hasRequests: hasIncomingRequests,
    } = useHomeIncomingRequests(authToken, isHomeTabActive);
    const homeScrollPadding = bottomScrollPadding + (hasIncomingRequests ? HOME_REQUEST_WIDGET_HEIGHT + 8 : 0);

    const tourReservedBottom = tabBarHeight + 12;

    const tourFixedTargets = useMemo<Partial<Record<HomeTourStepId, TourTargetRect>>>(
        () => ({
            bottomNav: {
                x: 8,
                y: SCREEN_HEIGHT - tabBarHeight,
                width: width - 16,
                height: tabBarHeight,
            },
        }),
        [tabBarHeight],
    );

    useEffect(() => {
        if (!authToken || !merchantUserId || !isHomeTabActive) {
            return;
        }

        let cancelled = false;
        const timer = setTimeout(async () => {
            const completed = await isHomeTourCompleted(merchantUserId);
            if (!cancelled && !completed) {
                setTourStepIndex(0);
                setIsTourVisible(true);
            }
        }, 900);

        return () => {
            cancelled = true;
            clearTimeout(timer);
        };
    }, [authToken, merchantUserId, isHomeTabActive]);

    const finishTour = useCallback(async () => {
        setIsTourVisible(false);
        await markHomeTourCompleted(merchantUserId);
    }, [merchantUserId]);

    const skipTour = useCallback(async () => {
        await finishTour();
    }, [finishTour]);

    useEffect(() => {
        let cancelled = false;
        loadMerchantPlan().then((plan) => {
            if (!cancelled) setMerchantPlan(plan);
        });
        return () => {
            cancelled = true;
        };
    }, []);

    const today = useMemo(() => {
        const now = new Date();
        return new Date(now.getFullYear(), now.getMonth(), now.getDate());
    }, []);

    const todayKey = useMemo(() => toLocalYmd(today), [today]);
    const tomorrowKey = useMemo(() => {
        const tomorrow = new Date(today);
        tomorrow.setDate(today.getDate() + 1);
        return toLocalYmd(tomorrow);
    }, [today]);
    const [selectedDateKey, setSelectedDateKey] = useState(todayKey);
    const [isQuickActionsEditing, setIsQuickActionsEditing] = useState(false);
    const [metricsPeriod, setMetricsPeriod] = useState<MetricsPeriod>('Today');
    const [showMetricsPeriodMenu, setShowMetricsPeriodMenu] = useState(false);
    const [analyticsSummary, setAnalyticsSummary] = useState<MerchantAnalyticsSummary | null>(null);
    const [dailyPoints, setDailyPoints] = useState<MerchantAnalyticsDailyPoint[]>([]);
    const [offerPulse, setOfferPulse] = useState({
        active: 0,
        recent: 0,
        expiring: 0,
        paused: 0,
        scheduled: 0,
        bannerExpire: 0,
        delivery: 0,
        deals: 0,
    });
    const [isAnalyticsLoading, setIsAnalyticsLoading] = useState(false);
    const [rewardQuests, setRewardQuests] = useState<QuestDashboardItem[]>([]);
    const [isRewardQuestsLoading, setIsRewardQuestsLoading] = useState(false);
    const [userGoals, setUserGoals] = useState<UserMilestone[]>([]);
    const [isUserGoalsLoading, setIsUserGoalsLoading] = useState(false);
    // const [merchantGoals, setMerchantGoals] = useState<MerchantGoal[]>([]);
    // const [isMerchantGoalsLoading, setIsMerchantGoalsLoading] = useState(false);
    const [walletBalance, setWalletBalance] = useState(0);
    const [isWalletReady, setIsWalletReady] = useState(false);
    const [merchantPlan, setMerchantPlan] = useState<MerchantPlanId>('pro');
    const [planMenuOpen, setPlanMenuOpen] = useState(false);
    const [isHomeRefreshing, setIsHomeRefreshing] = useState(false);
    const [homeRefreshToken, setHomeRefreshToken] = useState(0);
    const [selectedSlotStatus, setSelectedSlotStatus] = useState<{
        dateKey: string;
        response: MerchantSlotStatusResponse;
    } | null>(null);
    const cacheHydratedRef = useRef(false);
    const analyticsSummaryRef = useRef<MerchantAnalyticsSummary | null>(null);
    const rewardQuestsRef = useRef<QuestDashboardItem[]>([]);
    const userGoalsRef = useRef<UserMilestone[]>([]);
    // const merchantGoalsRef = useRef<MerchantGoal[]>([]);
    const slotCheckRequestRef = useRef(0);
    analyticsSummaryRef.current = analyticsSummary;
    rewardQuestsRef.current = rewardQuests;
    userGoalsRef.current = userGoals;
    // merchantGoalsRef.current = merchantGoals;

    const fallbackCalendarDays = useMemo(() => {
        const days: CalendarItem[] = [];

        for (let offset = -1; offset <= 30; offset += 1) {
            const d = new Date(today);
            d.setDate(today.getDate() + offset);
            const id = toLocalYmd(d);
            const isPast = offset < 0;
            const isOutsideActiveWindow = id !== todayKey && id !== tomorrowKey;

            days.push({
                id,
                date: d,
                dayLabel: d.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase(),
                dayNumber: d.getDate(),
                isLocked: isPast || isOutsideActiveWindow,
                isFull: false,
                bookedCount: 0,
                maxAllowed: 0,
                canCreate: !isPast && !isOutsideActiveWindow,
                hasCalendarOffer: false,
                blockReason: isPast ? 'past' : isOutsideActiveWindow ? 'window' : undefined,
            });
        }

        return days;
    }, [today, todayKey, tomorrowKey]);

    const [calendarDays, setCalendarDays] = useState<CalendarItem[]>(fallbackCalendarDays);

    const selectedDate = useMemo(
        () => calendarDays.find((item) => item.id === selectedDateKey)?.date || today,
        [calendarDays, selectedDateKey, today],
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
                const coords = await resolveOfferSlotCoordinates({
                    latitude: shopDraft.latitude,
                    longitude: shopDraft.longitude,
                });

                if (!coords) {
                    setCalendarDays(fallbackCalendarDays);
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

                const { allOffersByDate, calendarOffersByDate, allCalendarOfferDateKeys } =
                    buildCalendarOfferMaps(offersRes?.data || []);

                const mapByDate = new Map(
                    (calendarRes?.data || []).map((entry) => [
                        toLocalYmd(new Date(entry.date)),
                        entry,
                    ]),
                );

                const mapped = fallbackCalendarDays.map((base) => {
                    const cfg = mapByDate.get(base.id);
                    const isPast = base.date < today;
                    const isOutsideActiveWindow = base.id !== todayKey && base.id !== tomorrowKey;
                    const slot = resolveCalendarSlotStatus({
                        dateKey: base.id,
                        allOffersByDate,
                        calendarOffersByDate,
                        allCalendarOfferDateKeys,
                        isPast,
                        isOutsideActiveWindow,
                        apiLocked: Boolean(cfg?.is_locked),
                        apiBookedCount: Number(cfg?.current_booked_count ?? 0) || 0,
                    });

                    return {
                        ...base,
                        maxAllowed: slot.maxAllowed,
                        bookedCount: slot.bookedCount,
                        isFull: slot.isFull,
                        isLocked: slot.isLocked,
                        canCreate: slot.canCreate,
                        hasCalendarOffer: slot.hasCalendarOffer,
                        blockReason: slot.blockReason,
                    };
                });

                setCalendarDays(mapped);
            } catch {
                setCalendarDays(fallbackCalendarDays);
            }
        };

        loadCalendarConfig();
    }, [authToken, shopDraft.latitude, shopDraft.longitude, today, todayKey, tomorrowKey, fallbackCalendarDays]);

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

    const statusSlides = useMemo<HomeStatusSlide[]>(() => {
        const deliveryCount = offerPulse.delivery;
        const dealCount = offerPulse.deals;
        const slides: HomeStatusSlide[] = [
            {
                key: 'active',
                label: 'Active Offers',
                count: offerPulse.active,
                color: '#15803D',
                soft: '#E7F8EE',
                badge: '#DCFCE7',
                icon: 'tag-outline',
            },
            {
                key: 'recent',
                label: 'Recent',
                count: offerPulse.recent,
                color: '#0F766E',
                soft: '#CCFBF1',
                badge: '#99F6E4',
                icon: 'clock-outline',
            },
            {
                key: 'expiring',
                label: 'Expiring',
                count: offerPulse.expiring,
                color: '#C2410C',
                soft: '#FFEDD5',
                badge: '#FED7AA',
                icon: 'timer-sand',
                urgent: true,
            },
            {
                key: 'delivery',
                label: 'Delivery',
                count: deliveryCount,
                color: '#EA580C',
                soft: '#FFF7ED',
                badge: '#FFEDD5',
                icon: 'truck-outline',
                urgent: true,
            },
            {
                key: 'paused',
                label: 'Paused',
                count: offerPulse.paused,
                color: '#A16207',
                soft: '#FEF9C3',
                badge: '#FDE68A',
                icon: 'pause',
            },
            {
                key: 'deal',
                label: 'Deal Request',
                count: dealCount,
                color: '#BE123C',
                soft: '#FFE4E6',
                badge: '#FECDD3',
                icon: 'heart-outline',
            },
            {
                key: 'scheduled',
                label: 'Scheduled',
                count: offerPulse.scheduled,
                color: '#1D4ED8',
                soft: '#DBEAFE',
                badge: '#BFDBFE',
                icon: 'calendar-month-outline',
            },
            {
                key: 'banner',
                label: 'Banner Expire',
                count: offerPulse.bannerExpire,
                color: '#6D28D9',
                soft: '#F3E8FF',
                badge: '#E9D5FF',
                icon: 'image-off-outline',
            },
        ];
        return slides.filter((slide) => slide.key === 'active' || slide.count > 0);
    }, [offerPulse]);

    const selectedSlotUnavailableMessage = useMemo(() => {
        if (!selectedSlotStatus || selectedSlotStatus.dateKey !== selectedDateKey) {
            return '';
        }

        if (isMerchantLocationSlotAvailable(selectedSlotStatus.response)) {
            return '';
        }

        return getMerchantLocationSlotMessage(selectedSlotStatus.response, selectedDateKey);
    }, [selectedDateKey, selectedSlotStatus]);

    const checkDateSlotStatus = useCallback(
        async (dateKey: string): Promise<MerchantSlotStatusResponse | null> => {
            if (!authToken) {
                return null;
            }

            const requestId = slotCheckRequestRef.current + 1;
            slotCheckRequestRef.current = requestId;

            try {
                const coords = await resolveOfferSlotCoordinates({
                    latitude: shopDraft.latitude,
                    longitude: shopDraft.longitude,
                });

                if (!coords) {
                    appAlert(
                        'Location required',
                        'Enable location access or update your shop address to check slot availability.',
                    );
                    return null;
                }

                const response = await fetchMerchantSlotStatusRequest(
                    authToken,
                    dateKey,
                    coords.latitude,
                    coords.longitude,
                );

                if (slotCheckRequestRef.current !== requestId) {
                    return response;
                }

                setSelectedSlotStatus({ dateKey, response });
                return response;
            } catch (error: any) {
                if (slotCheckRequestRef.current === requestId) {
                    appAlert('Unable to check slots', error?.message || 'Please try again.');
                }
                return null;
            }
        },
        [authToken, shopDraft.latitude, shopDraft.longitude],
    );

    useEffect(() => {
        if (!authToken) {
            return;
        }
        checkDateSlotStatus(todayKey);
    }, [authToken, todayKey, checkDateSlotStatus]);

    const metrics = useMemo(() => {
        const periodBadge =
            metricsPeriod === 'Today'
                ? 'today'
                : metricsPeriod === 'Weekly'
                  ? 'this week'
                  : metricsPeriod === 'Monthly'
                    ? 'this month'
                    : 'this year';
        return METRIC_ITEMS.map((item) => {
            const series = dailyPoints.map((point) => Number(point[item.key] ?? 0));
            const latest = series.length ? series[series.length - 1] : 0;
            const previous = series.length > 1 ? series[series.length - 2] : 0;
            let percent = 0;
            if (previous === 0) {
                percent = latest === 0 ? 0 : 100;
            } else {
                percent = Math.round(((latest - previous) / previous) * 100);
            }
            return {
                key: item.key,
                title: item.title,
                value: formatMetricCount(analyticsSummary?.[item.key] ?? 0),
                trendText: `${Math.abs(percent)}% vs previous day`,
                trendUp: percent >= 0,
                badge: `${item.badge} ${periodBadge}`,
                background: item.background,
                accent: item.accent,
                soft: item.soft,
                icon: item.icon,
                chart: item.chart,
                series,
                labels: dailyPoints.map((point) => (point.date ? String(point.date) : '')),
            };
        });
    }, [analyticsSummary, dailyPoints, metricsPeriod]);

    const loadAnalytics = useCallback(async (silent = false) => {
        if (!authToken) {
            setAnalyticsSummary(null);
            return;
        }

        const shouldShowLoading = !silent && analyticsSummaryRef.current === null;
        try {
            if (shouldShowLoading) setIsAnalyticsLoading(true);
            const days = getAnalyticsPeriodDays(metricsPeriod);
            const response = await fetchMerchantAnalyticsRequest(authToken, days);
            const summary = response.summary || null;
            setAnalyticsSummary(summary);
            setDailyPoints(response.dailyBreakdown || []);
            if (merchantUserId) {
                await mergeHomeDashboardCache(merchantUserId, {
                    analyticsSummary: summary,
                    metricsPeriod,
                });
            }
        } catch {
            if (analyticsSummaryRef.current === null) {
                setAnalyticsSummary({
                    totalViewers: 0,
                    offerClicks: 0,
                    redeems: 0,
                    footfall: 0,
                    conversionRates: { clickToRedeem: '0%', redeemToClaimFootfall: '0%' },
                });
            }
        } finally {
            if (shouldShowLoading) setIsAnalyticsLoading(false);
        }
    }, [authToken, metricsPeriod, merchantUserId]);

    useEffect(() => {
        if (!authToken || !cacheHydratedRef.current) return;
        loadAnalytics(true);
    }, [authToken, loadAnalytics, metricsPeriod]);

    const loadRewardQuests = useCallback(async (silent = false) => {
        if (!authToken) {
            setRewardQuests([]);
            return;
        }

        const shouldShowLoading = !silent && rewardQuestsRef.current.length === 0;
        try {
            if (shouldShowLoading) setIsRewardQuestsLoading(true);
            const response = await fetchQuestDashboardRequest(authToken);
            const quests = response.data || [];
            setRewardQuests(quests);
            if (merchantUserId) {
                await mergeHomeDashboardCache(merchantUserId, { rewardQuests: quests });
            }
        } catch {
            if (rewardQuestsRef.current.length === 0) setRewardQuests([]);
        } finally {
            if (shouldShowLoading) setIsRewardQuestsLoading(false);
        }
    }, [authToken, merchantUserId]);

    const loadUserGoals = useCallback(async (silent = false) => {
        if (!authToken) {
            setUserGoals([]);
            return;
        }

        const shouldShowLoading = !silent && userGoalsRef.current.length === 0;
        try {
            if (shouldShowLoading) setIsUserGoalsLoading(true);
            const response = await fetchCreatedMerchantMilestonesRequest(authToken);
            setUserGoals(response.data || []);
        } catch {
            if (userGoalsRef.current.length === 0) setUserGoals([]);
        } finally {
            if (shouldShowLoading) setIsUserGoalsLoading(false);
        }
    }, [authToken]);
    // Personal goals loader is not used on Home:
    // const loadMerchantGoals = useCallback(async (silent = false) => {
    //     const response = await fetchMerchantGoalsRequest(authToken);
    //     setMerchantGoals(response.data || []);
    // }, [authToken, merchantUserId]);

    const loadWalletBalance = useCallback(async (silent = false) => {
        if (!authToken) {
            setWalletBalance(0);
            setIsWalletReady(true);
            return;
        }
        try {
            const response = await fetchCoinHistorySummaryRequest(authToken);
            const balance = Number(response.data?.currentBalance ?? 0);
            setWalletBalance(balance);
            setIsWalletReady(true);
            if (merchantUserId) {
                await mergeHomeDashboardCache(merchantUserId, { walletBalance: balance });
            }
        } catch {
            if (!silent && !isWalletReady) {
                setWalletBalance(0);
                setIsWalletReady(true);
            }
        }
    }, [authToken, isWalletReady, merchantUserId]);

    const loadOfferPulse = useCallback(async () => {
        if (!authToken) {
            setOfferPulse({
                active: 0,
                recent: 0,
                expiring: 0,
                paused: 0,
                scheduled: 0,
                bannerExpire: 0,
                delivery: 0,
                deals: 0,
            });
            return;
        }

        try {
            const [offersRes, comboRes, deliveryRes, requestRes] = await Promise.all([
                fetchMerchantOffersRequest(authToken),
                fetchComboOffersRequest(authToken).catch(() => ({ success: false, data: [] })),
                fetchDeliveryOrdersRequest(authToken).catch(() => ({ data: [] as never[] })),
                fetchUserRequestsRequest(authToken).catch(() => ({ requests: [] as never[] })),
            ]);
            const now = Date.now();
            const dayMs = 1000 * 60 * 60 * 24;
            const daysFromNow = (value?: string) => {
                if (!value) return null;
                const time = new Date(value).getTime();
                if (Number.isNaN(time)) return null;
                return (time - now) / dayMs;
            };
            const offers: MerchantOffer[] = [
                ...(offersRes?.data || []).filter((offer) => !isComboListOffer(offer)),
                ...unwrapComboOffers(comboRes).map(mapComboOfferToMerchantOffer),
            ].filter((offer) => offer.is_deleted !== true);
            const isLive = (offer: MerchantOffer) => {
                if (offer.is_active === false || offer.is_paused) return false;
                const remaining = daysFromNow(offer.end_date);
                return remaining == null || remaining >= 0;
            };

            setOfferPulse({
                active: offers.filter(isLive).length,
                recent: offers.filter((offer) => {
                    const age = daysFromNow(offer.createdAt);
                    return age != null && age >= -7 && age <= 0;
                }).length,
                expiring: offers.filter((offer) => {
                    const remaining = daysFromNow(offer.end_date);
                    return isLive(offer) && remaining != null && remaining <= 3;
                }).length,
                paused: offers.filter((offer) => offer.is_paused === true).length,
                scheduled: offers.filter((offer) => {
                    const untilStart = daysFromNow(offer.start_date);
                    return untilStart != null && untilStart > 0;
                }).length,
                bannerExpire: offers.filter((offer) => {
                    const remaining = daysFromNow(offer.end_date);
                    return String(offer.display_type || '').toLowerCase() === 'banner'
                        && remaining != null
                        && remaining >= 0
                        && remaining <= 7;
                }).length,
                delivery: (deliveryRes.data || []).filter(
                    (order) => isPendingDeliveryOrder(order) || isPreparingDeliveryOrder(order) || isOutForDeliveryOrder(order),
                ).length,
                deals: (requestRes.requests || []).filter(isActiveUserRequest).length,
            });
        } catch {
            // Keep the last live counts if a refresh fails.
        }
    }, [authToken]);

    const refreshHomeData = useCallback(
        async (silent = true) => {
            await Promise.all([
                loadAnalytics(silent),
                loadRewardQuests(silent),
                loadUserGoals(silent),
                // loadMerchantGoals(silent),
                loadWalletBalance(silent),
                refreshIncomingRequests(silent),
                loadOfferPulse(),
            ]);
            setHomeRefreshToken((prev) => prev + 1);
        },
        [loadAnalytics, loadRewardQuests, loadUserGoals, loadWalletBalance, refreshIncomingRequests, loadOfferPulse],
    );

    const handleHomeRefresh = useCallback(async () => {
        setIsHomeRefreshing(true);
        try {
            await refreshHomeData(true);
        } finally {
            setIsHomeRefreshing(false);
        }
    }, [refreshHomeData]);

    useEffect(() => {
        if (!merchantUserId) return;

        let cancelled = false;
        const hydrateCache = async () => {
            const cached = await loadHomeDashboardCache(merchantUserId);
            if (cancelled || !cached) {
                cacheHydratedRef.current = true;
                if (authToken && isHomeTabActive) {
                    await refreshHomeData(false);
                }
                return;
            }

            if (cached.analyticsSummary) setAnalyticsSummary(cached.analyticsSummary);
            if (cached.rewardQuests?.length) setRewardQuests(cached.rewardQuests);
            // if (cached.merchantGoals?.length) setMerchantGoals(cached.merchantGoals);
            if (typeof cached.walletBalance === 'number') {
                setWalletBalance(cached.walletBalance);
                setIsWalletReady(true);
            }
            cacheHydratedRef.current = true;

            if (authToken && isHomeTabActive) {
                await refreshHomeData(true);
            }
        };

        hydrateCache();
        return () => {
            cancelled = true;
        };
    }, [authToken, isHomeTabActive, merchantUserId, refreshHomeData]);

    useFocusEffect(
        useCallback(() => {
            if (!authToken || !cacheHydratedRef.current) return;
            refreshHomeData(true);
        }, [authToken, refreshHomeData]),
    );

    const handleCalendarDatePress = async (item: CalendarItem) => {
        setSelectedDateKey(item.id);

        if (item.hasCalendarOffer || item.blockReason === 'has_offer') {
            return;
        }

        const slotResponse = await checkDateSlotStatus(item.id);
        if (!slotResponse) {
            return;
        }

        if (!isMerchantLocationSlotAvailable(slotResponse)) {
            appAlert('Slots unavailable', getMerchantLocationSlotMessage(slotResponse, item.id));
            return;
        }

        if (item.canCreate) {
            runIfAccountActive(accountAccess, () =>
                navigation.navigate('CreateCalendarOfferScreen', {
                    selectedDate: item.id,
                }),
            );
            return;
        }

        if (item.blockReason) {
            appAlert(
                'Date unavailable',
                getCalendarSlotAlertMessage(
                    {
                        bookedCount: item.bookedCount,
                        maxAllowed: item.maxAllowed,
                        isFull: item.isFull,
                        isGapBlocked: item.blockReason === 'gap',
                        hasOffer: item.hasCalendarOffer,
                        hasCalendarOffer: item.hasCalendarOffer,
                        offers: [],
                        canCreate: item.canCreate,
                        isLocked: item.isLocked,
                        blockReason: item.blockReason,
                    },
                    item.id,
                ),
            );
        }
    };

    const handleQuickActionPress = (id: QuickActionId) => {
        switch (id) {
            case 'add_offer':
                runIfAccountActive(accountAccess, () =>
                    navigation.navigate('AddOfferScreen', { entryType: 'offer' }),
                );
                break;
            case 'add_items':
                runIfAccountActive(accountAccess, handleItemsNav);
                break;
            case 'add_banner':
                runIfAccountActive(accountAccess, () =>
                    navigation.navigate('CreateBannerScreen'),
                );
                break;
            case 'bulk_upload':
                runIfAccountActive(accountAccess, () =>
                    navigation.navigate('BulkOffersScreen'),
                );
                break;
            case 'home_delivery':
                runIfAccountActive(accountAccess, () =>
                    navigation.navigate('HomeDeliverySettingsScreen'),
                );
                break;
            case 'user_requests':
                runIfAccountActive(accountAccess, () =>
                    navigation.navigate('UserRequestsListScreen'),
                );
                break;
            case 'customer_journal':
                runIfAccountActive(accountAccess, () =>
                    navigation.navigate('CustomerJournalListScreen'),
                );
                break;
            default:
                break;
        }
    };

    const showMetricsShimmer = isAnalyticsLoading && analyticsSummary === null;
    const showRewardsShimmer = isRewardQuestsLoading && rewardQuests.length === 0;

    const handleMetricsPeriodSelect = (period: MetricsPeriod) => {
        setMetricsPeriod(period);
        setShowMetricsPeriodMenu(false);
    };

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

    const renderCalendarCornerIcon = (
        tone: CalendarSlotTone,
        isActive: boolean,
    ) => {
        if (tone === 'red') {
            return (
                <View
                    style={[
                        styles.calActionBtn,
                        styles.calActionBtnRed,
                        isActive && styles.calActionBtnRedActive,
                    ]}
                >
                    <MaterialCommunityIcons
                        name="ticket-confirmation"
                        size={13}
                        color={isActive ? '#FFFFFF' : '#EF8888'}
                    />
                </View>
            );
        }

        if (tone === 'green') {
            return (
                <View
                    style={[
                        styles.calActionBtn,
                        styles.calActionBtnGreen,
                        isActive && styles.calActionBtnGreenActive,
                    ]}
                >
                    <MaterialCommunityIcons name="plus" size={15} color="#FFFFFF" />
                </View>
            );
        }

        return (
            <View style={[styles.calActionBtn, styles.calActionBtnGrey]}>
                <MaterialCommunityIcons name="sleep" size={14} color="#6B7280" />
            </View>
        );
    };

    const renderCalendarItem = ({ item }: { item: CalendarItem }) => {
        const isActive = item.id === selectedDateKey;
        const tone = getCalendarSlotTone(item);
        const toneCardStyle = isActive
            ? tone === 'green'
                ? styles.calCardGreenActive
                : tone === 'red'
                  ? styles.calCardRedActive
                  : styles.calCardGreyActive
            : tone === 'green'
              ? styles.calCardGreen
              : tone === 'red'
                ? styles.calCardRed
                : styles.calCardGrey;
        const toneLabelStyle =
            tone === 'green'
                ? isActive
                    ? styles.calDayLblGreenActive
                    : styles.calDayLblGreen
                : tone === 'red'
                  ? isActive
                      ? styles.calDayLblRedActive
                      : styles.calDayLblRed
                  : isActive
                    ? styles.calDayLblGreyActive
                    : styles.calDayLblGrey;
        const toneNumStyle =
            tone === 'green'
                ? isActive
                    ? styles.calDayNumGreenActive
                    : styles.calDayNumGreen
                : tone === 'red'
                  ? isActive
                      ? styles.calDayNumRedActive
                      : styles.calDayNumRed
                  : isActive
                    ? styles.calDayNumGreyActive
                    : styles.calDayNumGrey;

        return (
            <View style={styles.calCardWrap}>
                <TouchableOpacity
                    ref={isActive ? tourCalendarRef : undefined}
                    collapsable={false}
                    activeOpacity={0.75}
                    style={[
                        styles.calCard,
                        toneCardStyle,
                        isActive && styles.calCardSelected,
                    ]}
                    onPress={() => {
                        handleCalendarDatePress(item);
                    }}
                >
                    {shouldShowCalendarLock(item) && (
                        <View style={styles.calLockBadge}>
                            <MaterialCommunityIcons name="lock" size={12} color="#B45309" />
                        </View>
                    )}

                    <Text style={[styles.calDayLbl, toneLabelStyle]}>{item.dayLabel}</Text>

                    <Text style={[styles.calDayNum, toneNumStyle]}>{item.dayNumber}</Text>

                    {!shouldShowCalendarLock(item) && (
                        <View style={styles.calCutout}>
                            {renderCalendarCornerIcon(tone, isActive)}
                        </View>
                    )}
                </TouchableOpacity>
            </View>
        );
    };

    return (
        <View style={styles.container}>
            <View style={styles.header}>
                <View style={styles.logoRow}>
                    <TouchableOpacity
                        style={styles.hdrIconBtn}
                        activeOpacity={0.7}
                        onPress={() => setIsSideDrawerOpen(true)}
                    >
                        <MaterialCommunityIcons name="menu" size={20} color={colors.primaryDark} />
                    </TouchableOpacity>
                    <Image
                        source={require('../../../../assets/nearet-home-logo.png')}
                        style={styles.logoImage}
                        resizeMode="contain"
                        resizeMethod="scale"
                        accessibilityLabel="NearEt"
                    />
                </View>

                <View style={styles.hdrRight}>
                    <View ref={tourWalletRef} collapsable={false}>
                    <HomePlanMenu
                        plan={merchantPlan}
                        menuOpen={planMenuOpen}
                        coins={walletBalance}
                        coinsReady={isWalletReady}
                        onToggleMenu={() => setPlanMenuOpen((open) => !open)}
                        onSelectPlan={(nextPlan) => {
                            setMerchantPlan(nextPlan);
                            setPlanMenuOpen(false);
                            saveMerchantPlan(nextPlan).catch(() => undefined);
                        }}
                        onOpenWallet={() => navigation.navigate('CoinWalletScreen')}
                    />
                    </View>

                    <TouchableOpacity
                        style={styles.hdrIconBtn}
                        activeOpacity={0.7}
                        onPress={() =>
                            runIfAccountActive(accountAccess, () =>
                                navigation.navigate('OfferQrScanScreen'),
                            )
                        }
                    >
                        <MaterialCommunityIcons name="qrcode-scan" size={20} color={colors.primaryDark} />
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={styles.bellBtn}
                        activeOpacity={0.7}
                        onPress={() =>
                            runIfAccountActive(accountAccess, () =>
                                navigateMainScreen('MerchantNotificationsScreen'),
                            )
                        }
                    >
                        <MaterialCommunityIcons name="bell" size={22} color="#1E293B" />
                        <View style={styles.notifDot} />
                    </TouchableOpacity>
                </View>
            </View>

            <ScrollView
                ref={homeScrollRef}
                showsVerticalScrollIndicator={false}
                scrollEnabled={!isQuickActionsEditing && !isTourVisible}
                contentContainerStyle={[styles.scrollContent, { paddingBottom: homeScrollPadding }]}
                refreshControl={
                    <RefreshControl
                        refreshing={isHomeRefreshing}
                        onRefresh={handleHomeRefresh}
                        colors={[colors.primary]}
                        tintColor={colors.primary}
                    />
                }
            >
               <View>
                   <View style={styles.calPanelTop}>
                       <Text style={styles.calPanelDate}>{selectedDateText}</Text>

                       <HomeOfferStatusChip
                           slides={statusSlides}
                           onPress={(key) => {
                               if (key === 'active') {
                                   runIfAccountActive(accountAccess, () =>
                                       navigation.navigate('CalendarOverviewScreen'),
                                   );
                                   return;
                               }
                               if (key === 'delivery') {
                                   runIfAccountActive(accountAccess, () => navigation.navigate('DeliveryOrdersScreen'));
                                   return;
                               }
                               if (key === 'deal') {
                                   runIfAccountActive(accountAccess, () => navigation.navigate('UserRequestsListScreen'));
                                   return;
                               }
                               bottomTabs?.setActiveTab('BannerScreen');
                           }}
                       />
                   </View>

                   <View style={styles.calScrollWrap}>
                       <FlatList
                           ref={calendarRef}
                           horizontal
                           showsHorizontalScrollIndicator={false}
                           data={calendarDays}
                           keyExtractor={(item) => item.id}
                           style={styles.calScroll}
                           contentContainerStyle={styles.calScrollContent}
                           snapToInterval={CALENDAR_SNAP_INTERVAL}
                           snapToAlignment="start"
                           decelerationRate="fast"
                           disableIntervalMomentum
                           getItemLayout={(_, index) => ({
                               length: CALENDAR_SNAP_INTERVAL,
                               offset: CALENDAR_SNAP_INTERVAL * index,
                               index,
                           })}
                           renderItem={renderCalendarItem}
                       />
                   </View>

                   {selectedSlotUnavailableMessage ? (
                       <View style={[styles.slotStatusBanner, styles.slotStatusBannerUnavailable]}>
                           <View style={styles.slotStatusMessageRow}>
                               <MaterialCommunityIcons
                                   name="alert-circle-outline"
                                   size={18}
                                   color="#DC2626"
                               />
                               <Text style={[styles.slotStatusText, styles.slotStatusTextUnavailable]}>
                                   {selectedSlotUnavailableMessage}
                               </Text>
                           </View>
                       </View>
                   ) : null}
               </View>
               <View style={styles.secHeader}>
                    <Text style={styles.secTitle}>Quick Action</Text>
                    <StoreStatusBar />
                </View>
                <QuickActionsBar
                    onActionPress={handleQuickActionPress}
                    onInteractionChange={setIsQuickActionsEditing}
                    tourAnchorRef={tourQuickActionsRef}
                />
 <View style={[styles.secHeader, styles.analyticsHeader]}>
                    <Text style={styles.secTitle}>Analytics</Text>
                    <View style={styles.periodAnchor}>
                        <TouchableOpacity
                            style={styles.periodTrigger}
                            activeOpacity={0.8}
                            onPress={() => setShowMetricsPeriodMenu((open) => !open)}
                        >
                            <Text style={styles.periodTriggerText}>{metricsPeriod}</Text>
                            <MaterialCommunityIcons
                                name={showMetricsPeriodMenu ? 'chevron-up' : 'chevron-down'}
                                size={18}
                                color="#1E293B"
                            />
                        </TouchableOpacity>
                        {showMetricsPeriodMenu ? (
                            <View style={styles.periodMenuPopover}>
                                {METRICS_PERIODS.map((period, index) => {
                                    const isSelected = period === metricsPeriod;
                                    const isLast = index === METRICS_PERIODS.length - 1;
                                    return (
                                        <TouchableOpacity
                                            key={period}
                                            style={[
                                                styles.periodMenuItem,
                                                isSelected && styles.periodMenuItemActive,
                                                isLast && styles.periodMenuItemLast,
                                            ]}
                                            activeOpacity={0.75}
                                            onPress={() => handleMetricsPeriodSelect(period)}
                                        >
                                            <Text
                                                style={[
                                                    styles.periodMenuItemText,
                                                    isSelected && styles.periodMenuItemTextActive,
                                                ]}
                                            >
                                                {period}
                                            </Text>
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>
                        ) : null}
                    </View>
                </View>
                <View style={styles.metricsSection}>
                    {showMetricsShimmer ? (
                        <View ref={tourMetricsRef} collapsable={false}>
                            <MetricsGridSkeleton />
                        </View>
                    ) : (
                    <View ref={tourMetricsRef} collapsable={false}>
                    <HomeMetricCards
                        cards={metrics}
                        cardWidth={CARD_WIDTH}
                        refreshing={isAnalyticsLoading && analyticsSummary !== null}
                    />
                    </View>
                    )}
                </View>

                <View style={styles.bottomWidgets}>
                    {showRewardsShimmer ? (
                        <ProgressRewardsSkeleton />
                    ) : (
                    <ProgressRewards
                        quests={rewardQuests}
                        isLoading={showRewardsShimmer}
                        tourAnchorRef={tourRewardsRef}
                    />
                    )}
                    <HomeTasks
                        tourAnchorRef={tourOffersRef}
                        refreshToken={homeRefreshToken}
                        merchantUserId={merchantUserId}
                        userGoals={userGoals}
                        userGoalsLoading={isUserGoalsLoading && userGoals.length === 0}
                        onRefreshUserGoals={() => loadUserGoals(true)}
                        onCreateUserGoal={() => navigation.navigate('SelectMilestoneUserScreen')}
                    />
                    <HomeWidgets />
                </View>
            </ScrollView>

            <HomeFeatureTour
                visible={isTourVisible}
                stepIndex={tourStepIndex}
                scrollRef={homeScrollRef}
                targetRefs={tourTargetRefs}
                fixedTargets={tourFixedTargets}
                headerHeight={56 + insets.top}
                reservedBottomHeight={tourReservedBottom}
                onStepChange={setTourStepIndex}
                onComplete={finishTour}
                onSkip={skipTour}
            />

            {hasIncomingRequests && !isTourVisible ? (
                <HomeIncomingRequestsWidget
                    requests={incomingRequests}
                    onDismiss={dismissRequest}
                />
            ) : null}

            <HomeSideDrawer visible={isSideDrawerOpen} onClose={() => setIsSideDrawerOpen(false)} />
        </View>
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
        justifyContent: 'flex-start',
        paddingHorizontal: 12,
        paddingVertical: 8,
        backgroundColor: '#fff',
        borderBottomWidth: 0.5,
        borderBottomColor: '#E8ECF2',
        zIndex: 30,
    },

    bellBtn: {
        width: 36,
        height: 36,
        alignItems: 'center',
        justifyContent: 'center',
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
        justifyContent: 'flex-start',
        gap: 6,
        marginRight: 'auto',
    },

    logoImage: {
        width: 68,
        height: 34,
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

    walletChip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        height: 36,
        paddingHorizontal: 10,
        borderRadius: 10,
        backgroundColor: '#FFFBEB',
        borderWidth: 0.5,
        borderColor: '#FDE68A',
    },

    walletChipIcon: {
        width: 22,
        height: 22,
        borderRadius: 7,
        backgroundColor: '#FEF3C7',
        alignItems: 'center',
        justifyContent: 'center',
    },

    walletChipText: {
        fontSize: 13,
        fontWeight: '800',
        color: '#92400E',
    },

    notifDot: {
        position: 'absolute',
        top: 7,
        right: 7,
        width: 7,
        height: 7,
        borderRadius: 3.5,
        backgroundColor: colors.primary,
        borderWidth: 1.5,
        borderColor: '#fff',
    },

    scrollContent: {
        paddingBottom: 24,
    },

    calPanel: {
        marginHorizontal: 16,
        marginTop: 14,
        backgroundColor: '#fff',
        borderRadius: 24,
        paddingBottom: 16,
        overflow: 'hidden',
        ...Platform.select({
            ios: {
                shadowColor: '#000',
                shadowOffset: { width: 0, height: 4 },
                shadowOpacity: 0.08,
                shadowRadius: 12,
            },
            android: {
                elevation: 4,
            },
        }),
    },

    calPanelTop: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 18,
        paddingTop: 8,
    },

    calPanelDate: {
        fontSize: 18,
        fontWeight: '800',
        color: '#1E293B',
        letterSpacing: -0.2,
    },

    calActiveOffersRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: '#E7F8EE',
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 6,
    },

    calActiveDot: {
        width: 8,
        height: 8,
        borderRadius: 4,
        backgroundColor: '#16A34A',
    },

    calActiveOffersText: {
        fontSize: 13,
        fontWeight: '700',
        color: '#15803D',
    },

    calScrollWrap: {
        position: 'relative',
        overflow: 'hidden',
    },

    calScroll: {
        flexGrow: 0,
    },

    calScrollContent: {
        gap: CALENDAR_CARD_GAP,
        paddingHorizontal: 18,
        paddingTop: 4,
        paddingBottom: 4,
    },

    slotStatusBanner: {
        marginHorizontal: 18,
        marginTop: 12,
        borderRadius: 14,
        paddingHorizontal: 12,
        paddingVertical: 10,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },

    slotStatusBannerUnavailable: {
        backgroundColor: '#FEF2F2',
        borderColor: '#FECACA',
    },

    slotStatusMessageRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 8,
    },

    slotStatusText: {
        flex: 1,
        fontSize: 12,
        lineHeight: 18,
        color: '#475569',
        fontWeight: '600',
    },

    slotStatusTextUnavailable: {
        color: '#B91C1C',
    },

    calScrollFadeLeft: {
        position: 'absolute',
        left: 0,
        top: 0,
        bottom: 0,
        width: CALENDAR_SCROLL_FADE_WIDTH,
        zIndex: 2,
    },

    calScrollFadeRight: {
        position: 'absolute',
        right: 0,
        top: 0,
        bottom: 0,
        width: CALENDAR_SCROLL_FADE_WIDTH,
        zIndex: 2,
    },

    calCardWrap: {
        width: CALENDAR_CARD_WIDTH,
        paddingTop: 6,
        paddingRight: 4,
        paddingBottom: 8,
        overflow: 'visible',
    },

    calCard: {
        width: CALENDAR_CARD_WIDTH,
        height: CALENDAR_CARD_HEIGHT,
        borderRadius: 18,
        alignItems: 'center',
        justifyContent: 'center',
        paddingTop: 6,
        position: 'relative',
        borderWidth: 1,
    },

    calCardSelected: {
        borderWidth: 2,
        borderColor: '#FFFFFF',
        ...Platform.select({
            ios: {
                shadowColor: '#000',
                shadowOffset: { width: 0, height: 3 },
                shadowOpacity: 0.12,
                shadowRadius: 6,
            },
            android: {
                elevation: 5,
            },
        }),
    },

    calCardGrey: {
        backgroundColor: '#ECEEF2',
        borderColor: '#D5DAE3',
    },

    calCardGreyActive: {
        backgroundColor: '#9CA3AF',
        borderColor: '#9CA3AF',
    },

    calCardGreen: {
        backgroundColor: '#E5F9ED',
        borderColor: '#A7EBC3',
    },

    calCardGreenActive: {
        backgroundColor: '#22C55E',
        borderColor: '#22C55E',
        ...Platform.select({
            ios: {
                shadowColor: '#22C55E',
                shadowOffset: { width: 0, height: 4 },
                shadowOpacity: 0.35,
                shadowRadius: 8,
            },
            android: {
                elevation: 6,
            },
        }),
    },

    calCardRed: {
        backgroundColor: '#FFF5F5',
        borderColor: '#FAD4D4',
    },

    calCardRedActive: {
        backgroundColor: '#DC2626',
        borderColor: '#F87171',
        ...Platform.select({
            ios: {
                shadowColor: '#F87171',
                shadowOffset: { width: 0, height: 4 },
                shadowOpacity: 0.25,
                shadowRadius: 8,
            },
            android: {
                elevation: 6,
            },
        }),
    },

    calLockBadge: {
        position: 'absolute',
        top: 5,
        right: 5,
        width: 22,
        height: 22,
        borderRadius: 11,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#E5E7EB',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 3,
        ...Platform.select({
            ios: {
                shadowColor: '#000',
                shadowOffset: { width: 0, height: 1 },
                shadowOpacity: 0.1,
                shadowRadius: 2,
            },
            android: {
                elevation: 2,
            },
        }),
    },

    calDayLbl: {
        fontSize: 8,
        fontWeight: '600',
        letterSpacing: 0.6,
    },

    calDayLblGrey: { color: '#9CA3AF' },
    calDayLblGreyActive: { color: '#F9FAFB' },
    calDayLblGreen: { color: '#22C55E' },
    calDayLblGreenActive: { color: '#F0FDF4' },
    calDayLblRed: { color: '#EF8888' },
    calDayLblRedActive: { color: '#FFF5F5' },

    calDayNum: {
        fontSize: 18,
        fontWeight: '700',
        lineHeight: 28,
        marginTop: 0,
    },

    calDayNumGrey: { color: '#6B7280' },
    calDayNumGreyActive: { color: '#FFFFFF' },
    calDayNumGreen: { color: '#16A34A' },
    calDayNumGreenActive: { color: '#FFFFFF' },
    calDayNumRed: { color: '#EF8888' },
    calDayNumRedActive: { color: '#FFFFFF' },

    calCutout: {
        position: 'absolute',
        bottom: 4,
        right: 4,
        width: 28,
        height: 28,
        borderRadius: 14,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#E5E7EB',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 2,
        ...Platform.select({
            ios: {
                shadowColor: '#000',
                shadowOffset: { width: 0, height: 1 },
                shadowOpacity: 0.12,
                shadowRadius: 3,
            },
            android: {
                elevation: 3,
            },
        }),
    },

    calActionBtn: {
        width: 22,
        height: 22,
        borderRadius: 11,
        alignItems: 'center',
        justifyContent: 'center',
    },

    calActionBtnGrey: {
        backgroundColor: '#F3F4F6',
    },

    calActionBtnGreen: {
        backgroundColor: '#22C55E',
    },

    calActionBtnGreenActive: {
        backgroundColor: '#15803D',
        width: 24,
        height: 24,
        borderRadius: 12,
    },

    calActionBtnRed: {
        backgroundColor: '#FEE2E2',
    },

    calActionBtnRedActive: {
        backgroundColor: '#EF8888',
        width: 24,
        height: 24,
        borderRadius: 12,
    },

    secHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 18,
        paddingTop: 8,
    },

    analyticsHeader: {
        zIndex: 40,
        overflow: 'visible',
    },

    periodAnchor: {
        position: 'relative',
        zIndex: 40,
    },

    periodTrigger: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 2,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: 999,
        paddingLeft: 12,
        paddingRight: 8,
        paddingVertical: 6,
    },

    periodTriggerText: {
        fontSize: 13,
        fontWeight: '700',
        color: '#1E293B',
    },

    secTitle: {
        fontSize: 15,
        fontWeight: '700',
        color: '#1E293B',
    },

    metricsSection: {
        marginTop: 16, // Add top space
        marginBottom: 14,
        marginHorizontal: 12,
        zIndex: 20,
    },

    metricsGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        gap: 10,
    },

    metCardWrap: {
        width: CARD_WIDTH,
        position: 'relative',
        zIndex: 1,
    },

    metCardWrapRaised: {
        zIndex: 50,
    },

    metCard: {
        width: '100%',
        borderRadius: 16,
        padding: 14,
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
    metValRefreshing: {
        opacity: 0.72,
    },

    metLoader: {
        alignSelf: 'flex-start',
        marginVertical: 4,
    },

    metLblTouchable: {
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'flex-start',
        marginTop: 4,
        gap: 2,
    },

    metLbl: {
        fontSize: 11,
        color: '#64748B',
        fontWeight: '500',
        lineHeight: 15,
        flexShrink: 1,
    },

    metLblArrow: {
        marginTop: 0,
    },

    periodMenuPopover: {
        position: 'absolute',
        right: 0,
        top: '100%',
        marginTop: 6,
        minWidth: 148,
        backgroundColor: '#FFFFFF',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        overflow: 'hidden',
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.12,
        shadowRadius: 12,
        elevation: 12,
        zIndex: 40,
    },

    periodMenuItem: {
        paddingHorizontal: 12,
        paddingVertical: 9,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: '#EEF2F7',
    },

    periodMenuItemActive: {
        backgroundColor: '#F8FAFC',
    },

    periodMenuItemLast: {
        borderBottomWidth: 0,
    },

    periodMenuItemText: {
        fontSize: 12,
        fontWeight: '500',
        color: '#475569',
    },

    periodMenuItemTextActive: {
        color: '#1E293B',
        fontWeight: '700',
    },

    bottomWidgets: {
        marginHorizontal: 12,
        marginTop: 4,
        gap: 14,
    },
});