import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Modal,
    StyleSheet,
    Text,
    View,
    TouchableOpacity,
    ScrollView,
    Dimensions,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import Feather from 'react-native-vector-icons/Feather';
import { useNavigation } from '@react-navigation/native';
import { colors } from '../../../../../helpers/styles';
import { useAppContext } from '../../../../../context/AppContext';
import { useBottomTabActive, useBottomTabContext } from '../../../../../navigation/MainStack/BottomStack/BottomTabContext';
import {
    fetchMerchantOffersRequest,
    fetchOfferAnalyticsRequest,
    MerchantOffer,
    toggleOfferPauseRequest,
    updateOfferClaimLimitRequest,
} from '../../../../../services/merchantApi';
import { canToggleOfferPause, isOfferPaused } from '../bannerFlow/bannerFlowUtils';
import {
    fetchComboOffersRequest,
    isComboListOffer,
    mapComboOfferToMerchantOffer,
    unwrapComboOffers,
} from '../../../../../services/comboOfferApi';
import OfferImageCarousel from '../../../../../components/OfferImageCarousel';
import { formatOfferDiscountShort } from '../../../../../helpers/offerDiscountDisplay';
import { appAlert } from '../../../../../services/dialogService';
import { formatMetricCount } from '../../../../../helpers/analytics';
import { CachedActiveOffer, loadHomeDashboardCache, mergeHomeDashboardCache } from '../../../../../helpers/homeDataCache';
import { ActiveOffersSkeleton } from './HomeSkeletons';
import MyPersonalGoalsSection from './MyPersonalGoalsSection';
import { UserMilestone } from '../../../../../services/milestoneApi';
// import { MerchantGoal } from '../../../../../services/goalApi';
import {
    formatOfferApprovalStatus,
    getOfferApprovalBadgeColors,
    collectOfferImageUris,
} from '../../../../../helpers/offerMediaUtils';

const { width } = Dimensions.get('window');
const MAX_ACTIVE_OFFERS = 5;

type ActiveOfferCard = {
    offer: MerchantOffer;
    claimsCount: number;
};

const isOfferExpired = (offer: MerchantOffer, now = new Date()) => {
    if (!offer.end_date) return false;
    const end = new Date(offer.end_date);
    return !Number.isNaN(end.getTime()) && end < now;
};

const isActiveOffer = (offer: MerchantOffer) =>
    offer.is_active !== false && offer.is_deleted !== true && !isOfferExpired(offer);

const MIN_CLAIM_LIMIT = 1;
const MAX_CLAIM_LIMIT = 9999;

const normalizeClaimLimit = (value: number) =>
    Math.min(MAX_CLAIM_LIMIT, Math.max(MIN_CLAIM_LIMIT, Math.round(value)));

const resolveOfferClaimLimit = (offer: MerchantOffer) =>
    normalizeClaimLimit(Number(offer.claim_limit ?? offer.number_of_winners ?? MIN_CLAIM_LIMIT));

const formatEndsIn = (endDate?: string) => {
    if (!endDate) return 'No end date';
    const end = new Date(endDate);
    if (Number.isNaN(end.getTime())) return endDate;
    const diffMs = end.getTime() - Date.now();
    const days = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
    if (days < 0) return 'Expired';
    if (days === 0) return 'Ends today';
    if (days === 1) return '1 day';
    return `${days} days`;
};

const HomeTasks = ({
    tourAnchorRef,
    refreshToken = 0,
    merchantUserId = '',
    userGoals = [],
    userGoalsLoading = false,
    onRefreshUserGoals,
    onCreateUserGoal,
}: {
    tourAnchorRef?: React.RefObject<View | null>;
    refreshToken?: number;
    merchantUserId?: string;
    userGoals?: UserMilestone[];
    userGoalsLoading?: boolean;
    onRefreshUserGoals?: () => void;
    onCreateUserGoal?: () => void;
    // personalGoals?: MerchantGoal[];
    // onCreatePersonalGoal?: () => void;
}) => {
    const navigation = useNavigation<any>();
    const bottomTabContext = useBottomTabContext();
    const isHomeActive = useBottomTabActive('HomeScreen');
    const { authToken } = useAppContext();
    const [activeOffers, setActiveOffers] = useState<ActiveOfferCard[]>([]);
    const [isOffersLoading, setIsOffersLoading] = useState(false);
    const [pauseActionId, setPauseActionId] = useState('');
    const [claimLimitEditOffer, setClaimLimitEditOffer] = useState<MerchantOffer | null>(null);
    const [claimLimitDraft, setClaimLimitDraft] = useState(MIN_CLAIM_LIMIT);
    const [savedClaimLimitDraft, setSavedClaimLimitDraft] = useState(MIN_CLAIM_LIMIT);
    const [isSavingClaimLimit, setIsSavingClaimLimit] = useState(false);
    const activeOffersRef = useRef<ActiveOfferCard[]>([]);
    const cacheHydratedRef = useRef(false);
    activeOffersRef.current = activeOffers;

    const loadActiveOffers = useCallback(
        async (silent = false) => {
            if (!authToken) {
                setActiveOffers([]);
                return;
            }

            const shouldShowLoading = !silent && activeOffersRef.current.length === 0;

            try {
                if (shouldShowLoading) setIsOffersLoading(true);
                const [response, comboResponse] = await Promise.all([
                    fetchMerchantOffersRequest(authToken),
                    fetchComboOffersRequest(authToken).catch(() => ({ success: false, data: [] })),
                ]);
                const comboOffers = unwrapComboOffers(comboResponse)
                    .filter((item) => !item.is_deleted)
                    .map(mapComboOfferToMerchantOffer);
                const regularOffers = (response.data || []).filter((item) => !isComboListOffer(item));
                const offers = [...comboOffers, ...regularOffers]
                    .filter(isActiveOffer)
                    .sort((a, b) => {
                        const aTime = new Date(a.end_date || a.createdAt || 0).getTime();
                        const bTime = new Date(b.end_date || b.createdAt || 0).getTime();
                        return aTime - bTime;
                    })
                    .slice(0, MAX_ACTIVE_OFFERS);

                const cards = await Promise.all(
                    offers.map(async (offer) => {
                        if (isComboListOffer(offer)) {
                            return { offer, claimsCount: 0 };
                        }
                        try {
                            const analytics = await fetchOfferAnalyticsRequest(authToken, offer._id);
                            return {
                                offer,
                                claimsCount: Number(analytics.summary?.totalClaims ?? 0),
                            };
                        } catch {
                            return { offer, claimsCount: 0 };
                        }
                    }),
                );

                setActiveOffers(cards);
                if (merchantUserId) {
                    await mergeHomeDashboardCache(merchantUserId, { activeOffers: cards as CachedActiveOffer[] });
                }
            } catch {
                if (activeOffersRef.current.length === 0) setActiveOffers([]);
            } finally {
                if (shouldShowLoading) setIsOffersLoading(false);
            }
        },
        [authToken, merchantUserId],
    );

    useEffect(() => {
        if (!isHomeActive || !authToken) return;

        let cancelled = false;
        const bootstrap = async () => {
            if (merchantUserId && !cacheHydratedRef.current) {
                const cached = await loadHomeDashboardCache(merchantUserId);
                if (!cancelled && cached?.activeOffers?.length) {
                    setActiveOffers(cached.activeOffers as ActiveOfferCard[]);
                }
                cacheHydratedRef.current = true;
            }
            if (!cancelled) {
                await loadActiveOffers(activeOffersRef.current.length > 0);
            }
        };

        bootstrap();
        return () => {
            cancelled = true;
        };
    }, [authToken, isHomeActive, loadActiveOffers, merchantUserId]);

    useEffect(() => {
        if (!isHomeActive || refreshToken === 0) return;
        loadActiveOffers(true);
    }, [isHomeActive, loadActiveOffers, refreshToken]);

    const openOfferDetail = (offer: MerchantOffer) => {
        navigation.navigate('BannerDetailScreen', { banner: offer });
    };

    const handleTogglePause = async (offer: MerchantOffer) => {
        if (!authToken || !offer._id) {
            return;
        }
        try {
            setPauseActionId(offer._id);
            const response = await toggleOfferPauseRequest(authToken, offer._id);
            const nextPaused = Boolean(response.data?.is_paused);
            setActiveOffers((prev) =>
                prev.map((entry) =>
                    entry.offer._id === offer._id
                        ? {
                              ...entry,
                              offer: {
                                  ...entry.offer,
                                  is_paused: nextPaused,
                                  paused_at: response.data?.paused_at ?? undefined,
                                  pause_reason: response.data?.pause_reason,
                              },
                          }
                        : entry,
                ),
            );
            appAlert(
                nextPaused ? 'Offer paused' : 'Offer resumed',
                response.message || (nextPaused ? 'Offer has been paused.' : 'Offer is live again.'),
            );
        } catch (error: any) {
            appAlert('Update failed', error?.message || 'Unable to update pause status right now.');
        } finally {
            setPauseActionId('');
        }
    };

    const openClaimLimitEditor = (offer: MerchantOffer) => {
        const limit = resolveOfferClaimLimit(offer);
        setClaimLimitEditOffer(offer);
        setClaimLimitDraft(limit);
        setSavedClaimLimitDraft(limit);
    };

    const closeClaimLimitEditor = () => {
        if (isSavingClaimLimit) return;
        setClaimLimitEditOffer(null);
    };

    const handleSaveClaimLimit = async () => {
        if (!authToken || !claimLimitEditOffer?._id) return;
        if (claimLimitDraft === savedClaimLimitDraft) {
            closeClaimLimitEditor();
            return;
        }
        try {
            setIsSavingClaimLimit(true);
            const response = await updateOfferClaimLimitRequest(
                authToken,
                claimLimitEditOffer._id,
                claimLimitDraft,
            );
            const updatedLimit = normalizeClaimLimit(
                Number(response.data?.claim_limit ?? claimLimitDraft),
            );
            setActiveOffers((prev) =>
                prev.map((entry) =>
                    entry.offer._id === claimLimitEditOffer._id
                        ? {
                              ...entry,
                              offer: {
                                  ...entry.offer,
                                  claim_limit: updatedLimit,
                                  number_of_winners: updatedLimit,
                              },
                          }
                        : entry,
                ),
            );
            appAlert('Claim limit updated', `Offer claim limit is now ${updatedLimit}.`);
            setClaimLimitEditOffer(null);
        } catch (error: any) {
            appAlert('Update failed', error?.message || 'Unable to update claim limit right now.');
        } finally {
            setIsSavingClaimLimit(false);
        }
    };

    const showOffersShimmer = isOffersLoading && activeOffers.length === 0;
    const hasClaimLimitChanges = claimLimitDraft !== savedClaimLimitDraft;

    return (
        <View style={styles.container}>
            <View style={styles.sectionHeader}>
                <View style={styles.sectionTitleRow} ref={tourAnchorRef} collapsable={false}>
                    <MaterialCommunityIcons name="ticket-percent-outline" size={16} color={colors.primary} />
                    <Text style={styles.sectionTitle}>Active Offers</Text>
                </View>
                <TouchableOpacity
                    style={styles.viewAllRow}
                    onPress={() => bottomTabContext?.setActiveTab('BannerScreen')}
                >
                    <Text style={styles.viewAllText}>View All </Text>
                    <Feather name="chevron-right" size={12} color="#3B82F6" />
                </TouchableOpacity>
            </View>

            {showOffersShimmer ? (
                <ActiveOffersSkeleton />
            ) : activeOffers.length === 0 ? (
                <View style={styles.emptyOffers}>
                    <MaterialCommunityIcons name="ticket-percent-outline" size={22} color="#94A3B8" />
                    <Text style={styles.emptyOffersText}>No active offers right now.</Text>
                    <TouchableOpacity
                        style={styles.createOfferBtn}
                        onPress={() => bottomTabContext?.setActiveTab('BannerScreen')}
                    >
                        <Text style={styles.createOfferBtnText}>Create offer</Text>
                    </TouchableOpacity>
                </View>
            ) : (
                <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.offersRow}
                >
                    {activeOffers.map(({ offer, claimsCount }) => {
                        const offerPaused = isOfferPaused(offer);
                        const showPause = !isComboListOffer(offer) && canToggleOfferPause(offer);
                        const pauseBusy = pauseActionId === offer._id;
                        const imageUris = collectOfferImageUris(offer);

                        return (
                            <View key={offer._id} style={styles.offerCard}>
                                <TouchableOpacity activeOpacity={0.9} onPress={() => openOfferDetail(offer)}>
                                    <OfferImageCarousel uris={imageUris} style={styles.offerImg} resizeMode="stretch" />
                                    <View style={styles.offerBody}>
                                        <View style={styles.offerTitleRow}>
                                            <Text style={styles.offerTitle} numberOfLines={1}>
                                                {offer.title || 'Untitled Offer'}
                                            </Text>
                                            {offerPaused ? (
                                                <View style={styles.pausedPill}>
                                                    <Text style={styles.pausedPillText}>PAUSED</Text>
                                                </View>
                                            ) : formatOfferApprovalStatus(offer.approval_status) ? (
                                                <View
                                                    style={[
                                                        styles.approvalPill,
                                                        {
                                                            backgroundColor: getOfferApprovalBadgeColors(offer.approval_status).bg,
                                                        },
                                                    ]}
                                                >
                                                    <Text
                                                        style={[
                                                            styles.approvalPillText,
                                                            { color: getOfferApprovalBadgeColors(offer.approval_status).color },
                                                        ]}
                                                    >
                                                        {formatOfferApprovalStatus(offer.approval_status)}
                                                    </Text>
                                                </View>
                                            ) : null}
                                        </View>
                                        <Text style={styles.offerEnds}>Ends in {formatEndsIn(offer.end_date)}</Text>
                                        <Text style={styles.seenText}>
                                            {formatMetricCount(claimsCount)} claim{claimsCount === 1 ? '' : 's'}
                                            {` · ${formatOfferDiscountShort(offer)}`}
                                        </Text>
                                    </View>
                                </TouchableOpacity>
                                <View style={styles.offerActions}>
                                    <TouchableOpacity
                                        style={[styles.offerBtn, styles.offerBtnFlex, { backgroundColor: '#EFF6FF' }]}
                                        onPress={() => openOfferDetail(offer)}
                                    >
                                        <Text style={[styles.offerBtnText, { color: '#3B82F6' }]}>View</Text>
                                    </TouchableOpacity>
                                    {showPause ? (
                                        <TouchableOpacity
                                            style={[
                                                styles.offerBtn,
                                                styles.offerBtnFlex,
                                                { backgroundColor: offerPaused ? '#ECFDF5' : '#FFF7ED' },
                                            ]}
                                            disabled={pauseBusy}
                                            onPress={() => handleTogglePause(offer)}
                                        >
                                            {pauseBusy ? (
                                                <ActivityIndicator size="small" color={offerPaused ? '#047857' : '#B45309'} />
                                            ) : (
                                                <Text
                                                    style={[
                                                        styles.offerBtnText,
                                                        { color: offerPaused ? '#047857' : '#B45309' },
                                                    ]}
                                                >
                                                    {offerPaused ? 'Resume' : 'Pause'}
                                                </Text>
                                            )}
                                        </TouchableOpacity>
                                    ) : null}
                                    <TouchableOpacity
                                        style={[styles.offerBtn, styles.offerBtnFlex, { backgroundColor: '#F0FDF4' }]}
                                        onPress={() => openClaimLimitEditor(offer)}
                                    >
                                        <Text style={[styles.offerBtnText, { color: '#15803D' }]}>Edit</Text>
                                    </TouchableOpacity>
                                </View>
                            </View>
                        );
                    })}
                </ScrollView>
            )}

            <Modal
                visible={Boolean(claimLimitEditOffer)}
                transparent
                animationType="fade"
                onRequestClose={closeClaimLimitEditor}
            >
                <View style={styles.claimLimitModalBackdrop}>
                    <View style={styles.claimLimitModalCard}>
                        <Text style={styles.claimLimitModalTitle}>Edit claim limit</Text>
                        <Text style={styles.claimLimitModalSub} numberOfLines={2}>
                            {claimLimitEditOffer?.title || 'Offer'}
                        </Text>
                        <Text style={styles.claimLimitModalHint}>
                            Only the maximum number of claims can be changed here.
                        </Text>
                        <View style={styles.claimLimitStepper}>
                            <TouchableOpacity
                                style={[
                                    styles.claimLimitStepBtn,
                                    claimLimitDraft <= MIN_CLAIM_LIMIT && styles.claimLimitStepBtnDisabled,
                                ]}
                                disabled={claimLimitDraft <= MIN_CLAIM_LIMIT || isSavingClaimLimit}
                                onPress={() => setClaimLimitDraft((prev) => normalizeClaimLimit(prev - 1))}
                            >
                                <MaterialCommunityIcons name="minus" size={20} color="#1E293B" />
                            </TouchableOpacity>
                            <Text style={styles.claimLimitStepValue}>{claimLimitDraft}</Text>
                            <TouchableOpacity
                                style={[
                                    styles.claimLimitStepBtn,
                                    claimLimitDraft >= MAX_CLAIM_LIMIT && styles.claimLimitStepBtnDisabled,
                                ]}
                                disabled={claimLimitDraft >= MAX_CLAIM_LIMIT || isSavingClaimLimit}
                                onPress={() => setClaimLimitDraft((prev) => normalizeClaimLimit(prev + 1))}
                            >
                                <MaterialCommunityIcons name="plus" size={20} color="#1E293B" />
                            </TouchableOpacity>
                        </View>
                        <View style={styles.claimLimitModalActions}>
                            <TouchableOpacity
                                style={styles.claimLimitCancelBtn}
                                onPress={closeClaimLimitEditor}
                                disabled={isSavingClaimLimit}
                            >
                                <Text style={styles.claimLimitCancelText}>Cancel</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[
                                    styles.claimLimitSaveBtn,
                                    (!hasClaimLimitChanges || isSavingClaimLimit) && styles.claimLimitSaveBtnDisabled,
                                ]}
                                onPress={handleSaveClaimLimit}
                                disabled={!hasClaimLimitChanges || isSavingClaimLimit}
                            >
                                {isSavingClaimLimit ? (
                                    <ActivityIndicator size="small" color="#FFFFFF" />
                                ) : (
                                    <Text style={styles.claimLimitSaveText}>Save</Text>
                                )}
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>

            <MyPersonalGoalsSection
                embedded
                goals={userGoals}
                isLoading={userGoalsLoading}
                authToken={authToken}
                onRefresh={onRefreshUserGoals}
                onCreateGoalPress={onCreateUserGoal}
                onOpenGoal={(goal) => navigation.navigate('UserMilestoneDetailScreen', { milestone: goal })}
            />
            {/* Personal goals card is not shown on Home:
            <MyPersonalGoalsSection goals={personalGoals} onCreateGoalPress={onCreatePersonalGoal} /> */}
        </View>
    );
};

export default HomeTasks;

const styles = StyleSheet.create({
    container: {
        marginTop: 12,
    },
    sectionHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 2,
        marginBottom: 10,
    },
    sectionTitleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    sectionTitle: {
        fontSize: 15,
        fontWeight: 'bold',
        color: '#1B202D',
    },
    viewAllRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    viewAllText: {
        fontSize: 11,
        fontWeight: 'bold',
        color: '#3B82F6',
    },
    emptyOffers: {
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#fff',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#F3F4F6',
        paddingVertical: 20,
        paddingHorizontal: 16,
        marginBottom: 4,
    },
    emptyOffersText: {
        fontSize: 12,
        color: '#64748B',
        fontWeight: '600',
    },
    createOfferBtn: {
        marginTop: 4,
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 8,
        backgroundColor: '#EFF6FF',
    },
    createOfferBtnText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#2563EB',
    },
    offersRow: {
        paddingBottom: 8,
        gap: 12,
    },
    offerCard: {
        width: Math.min(width * 0.52, 196),
        backgroundColor: '#fff',
        borderRadius: 16,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: '#F3F4F6',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 8,
        elevation: 2,
    },
    offerImg: {
        width: '100%',
        height: 124,
    },
    offerImgPlaceholder: {
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#F1F5F9',
    },
    offerBody: {
        paddingHorizontal: 10,
        paddingTop: 8,
        paddingBottom: 6,
    },
    offerTitleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginBottom: 3,
    },
    offerTitle: {
        flex: 1,
        fontSize: 14,
        fontWeight: 'bold',
        color: '#1B202D',
    },
    pausedPill: {
        backgroundColor: '#FFEDD5',
        borderRadius: 6,
        paddingHorizontal: 6,
        paddingVertical: 2,
    },
    pausedPillText: {
        fontSize: 9,
        fontWeight: '800',
        color: '#B45309',
    },
    approvalPill: {
        borderRadius: 6,
        paddingHorizontal: 6,
        paddingVertical: 2,
    },
    approvalPillText: {
        fontSize: 9,
        fontWeight: '800',
    },
    offerEnds: {
        fontSize: 11,
        color: colors.lightGray,
        marginBottom: 10,
    },
    offerActions: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
        paddingHorizontal: 12,
        paddingBottom: 12,
    },
    offerBtn: {
        paddingVertical: 6,
        paddingHorizontal: 12,
        borderRadius: 7,
        minWidth: 60,
        alignItems: 'center',
    },
    offerBtnFlex: {
        flex: 1,
    },
    claimLimitModalBackdrop: {
        flex: 1,
        backgroundColor: 'rgba(15, 23, 42, 0.45)',
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 24,
    },
    claimLimitModalCard: {
        width: '100%',
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        paddingHorizontal: 18,
        paddingVertical: 20,
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    claimLimitModalTitle: {
        fontSize: 18,
        fontWeight: '800',
        color: '#111827',
    },
    claimLimitModalSub: {
        marginTop: 6,
        fontSize: 13,
        fontWeight: '600',
        color: '#475569',
    },
    claimLimitModalHint: {
        marginTop: 8,
        fontSize: 12,
        lineHeight: 17,
        color: '#64748B',
    },
    claimLimitStepper: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 20,
        marginTop: 20,
        marginBottom: 20,
    },
    claimLimitStepBtn: {
        width: 40,
        height: 40,
        borderRadius: 10,
        backgroundColor: '#F1F5F9',
        alignItems: 'center',
        justifyContent: 'center',
    },
    claimLimitStepBtnDisabled: {
        opacity: 0.45,
    },
    claimLimitStepValue: {
        fontSize: 28,
        fontWeight: '800',
        color: '#1B202D',
        minWidth: 48,
        textAlign: 'center',
    },
    claimLimitModalActions: {
        flexDirection: 'row',
        gap: 10,
    },
    claimLimitCancelBtn: {
        flex: 1,
        height: 44,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#CBD5E1',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#F8FAFC',
    },
    claimLimitCancelText: {
        fontSize: 14,
        fontWeight: '700',
        color: '#334155',
    },
    claimLimitSaveBtn: {
        flex: 1,
        height: 44,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.primary,
    },
    claimLimitSaveBtnDisabled: {
        opacity: 0.5,
    },
    claimLimitSaveText: {
        fontSize: 14,
        fontWeight: '700',
        color: '#FFFFFF',
    },
    offerBtnText: {
        fontSize: 11,
        fontWeight: 'bold',
    },
    seenText: {
        fontSize: 10,
        color: colors.lightGray,
        fontWeight: '500',
    },
});
