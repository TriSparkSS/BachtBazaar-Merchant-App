import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useBottomTabActive } from '../../../../navigation/MainStack/BottomStack/BottomTabContext';
import { useAppContext } from '../../../../context/AppContext';
import { colors } from '../../../../helpers/styles';
import { useBottomTabScrollPadding } from '../../../../helpers/safeArea';
import { appAlert } from '../../../../services/dialogService';
import OfferFeedbackModal from '../../../../components/OfferFeedbackModal';
import {
  deleteOfferDraftRequest,
  ExpiredOffer,
  extractPublishedOfferId,
  fetchExpiredOffersRequest,
  fetchMerchantOffersRequest,
  fetchMerchantOfferTypesRequest,
  fetchOfferDraftsRequest,
  MerchantOffer,
  MerchantOfferType,
  OfferDraft,
  publishOfferDraftRequest,
  resolveOfferDraftId,
  toggleOfferPauseRequest,
} from '../../../../services/merchantApi';
import { canToggleOfferPause, isOfferPaused } from './bannerFlow/bannerFlowUtils';
import {
  fetchComboOffersRequest,
  isComboListOffer,
  mapComboOfferToMerchantOffer,
  unwrapComboOffers,
} from '../../../../services/comboOfferApi';
import OfferImageCarousel from '../../../../components/OfferImageCarousel';
import { formatOfferDiscountShort } from '../../../../helpers/offerDiscountDisplay';
import { isComboOfferType } from './offerFlow/rewardTypeUtils';
import {
  collectOfferImageUris,
  formatOfferApprovalStatus,
  getOfferApprovalBadgeColors,
} from '../../../../helpers/offerMediaUtils';

const offerMatchesType = (offer: MerchantOffer, type: MerchantOfferType) => {
  if (isComboOfferType(type) || isComboListOffer(offer)) {
    return isComboOfferType(type) && isComboListOffer(offer);
  }
  const raw = offer.offer_type_id;
  if (!raw) return false;
  if (typeof raw === 'string') {
    const token = raw.trim().toLowerCase();
    return token === type._id || token === String(type.value || '').trim().toLowerCase() || token === String(type.label || '').trim().toLowerCase();
  }
  const id = String(raw._id || '').trim();
  const value = String(raw.value || '').trim().toLowerCase();
  const label = String(raw.label || '').trim().toLowerCase();
  return id === type._id || value === String(type.value || '').trim().toLowerCase() || label === String(type.label || '').trim().toLowerCase();
};

const resolveOfferTypeLabel = (offerType: MerchantOffer['offer_type_id']) => {
  if (!offerType) return 'Offer';
  if (typeof offerType === 'string') return offerType;
  return offerType.label || offerType.value || offerType._id || 'Offer';
};

const formatEndsDate = (value?: string) => {
  if (!value) return '';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

type OfferTabKey = 'calendar' | 'banner' | 'offer' | 'drafts' | 'expired';

const BannerScreen = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { authToken } = useAppContext();
  const isTabActive = useBottomTabActive('BannerScreen');
  const bottomScrollPadding = useBottomTabScrollPadding();
  const hasOffersRef = useRef(false);
  const [isLoading, setIsLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [offers, setOffers] = useState<MerchantOffer[]>([]);
  const [draftOffers, setDraftOffers] = useState<OfferDraft[]>([]);
  const [expiredOffers, setExpiredOffers] = useState<ExpiredOffer[]>([]);
  const [activeTab, setActiveTab] = useState<OfferTabKey>(route?.params?.offerTab || route?.params?.initialTab || 'calendar');
  const [draftActionId, setDraftActionId] = useState('');
  const [feedbackOfferId, setFeedbackOfferId] = useState('');
  const [feedbackOfferTitle, setFeedbackOfferTitle] = useState('');
  const [pauseActionId, setPauseActionId] = useState('');
  const [offerTypes, setOfferTypes] = useState<MerchantOfferType[]>([]);
  const [typeFilter, setTypeFilter] = useState('all');
  hasOffersRef.current = offers.length > 0 || draftOffers.length > 0 || expiredOffers.length > 0;

  const loadOffers = useCallback(async (isPullToRefresh = false) => {
    if (!authToken) {
      setIsLoading(false);
      return;
    }
    try {
      if (isPullToRefresh) {
        setRefreshing(true);
      } else if (!hasOffersRef.current) {
        setIsLoading(true);
      }
      const [offersResponse, draftsResponse, expiredResponse, comboResponse, typesResponse] = await Promise.all([
        fetchMerchantOffersRequest(authToken),
        fetchOfferDraftsRequest(authToken).catch(() => ({ success: false, data: [] as OfferDraft[] })),
        fetchExpiredOffersRequest(authToken).catch(() => ({ success: false, data: [] as ExpiredOffer[] })),
        fetchComboOffersRequest(authToken).catch(() => ({ success: false, data: [] })),
        fetchMerchantOfferTypesRequest(authToken).catch(() => ({ success: false, data: [] as MerchantOfferType[] })),
      ]);
      setOfferTypes(Array.isArray(typesResponse?.data) ? typesResponse.data : []);
      const comboOffers = unwrapComboOffers(comboResponse)
        .filter((item) => !item.is_deleted)
        .map(mapComboOfferToMerchantOffer);
      const regularOffers = (offersResponse?.data || []).filter((item) => !isComboListOffer(item));
      setOffers([...comboOffers, ...regularOffers]);
      setDraftOffers(draftsResponse?.data || []);
      setExpiredOffers(expiredResponse?.data || []);
    } catch (error: any) {
      appAlert('Offers error', error?.message || 'Unable to load offers right now.');
    } finally {
      setIsLoading(false);
      setRefreshing(false);
    }
  }, [authToken]);

  useEffect(() => {
    if (!isTabActive) return;
    loadOffers();
  }, [isTabActive, loadOffers]);

  useEffect(() => {
    const nextTab = (route?.params?.offerTab || route?.params?.initialTab) as OfferTabKey | undefined;
    if (nextTab) {
      setActiveTab(nextTab);
    }
  }, [route?.params?.offerTab, route?.params?.initialTab]);

  const filteredOffers = useMemo(() => {
    const now = new Date();
    const isExpired = (item: MerchantOffer) => {
      if (!item.end_date) return false;
      const end = new Date(item.end_date);
      return !Number.isNaN(end.getTime()) && end < now;
    };

    if (activeTab === 'drafts') {
      return draftOffers;
    }

    if (activeTab === 'expired') {
      return expiredOffers;
    }

    if (activeTab === 'calendar') {
      return offers.filter((item) => (item.display_type || '').toLowerCase() === 'calendar' && !isExpired(item));
    }

    if (activeTab === 'banner') {
      return offers.filter((item) => (item.display_type || '').toLowerCase() === 'banner' && !isExpired(item));
    }

    const offerTime = (item: MerchantOffer) => {
      const raw = item.start_date || item.createdAt || '';
      const time = new Date(raw).getTime();
      return Number.isNaN(time) ? 0 : time;
    };
    const byOfferTime = (a: MerchantOffer, b: MerchantOffer) => offerTime(a) - offerTime(b);
    const visible = offers.filter((item) => {
      const displayType = (item.display_type || '').toLowerCase();
      return displayType !== 'calendar' && displayType !== 'banner' && !isExpired(item);
    });
    const ordered = [
      ...visible.filter((item) => isComboListOffer(item)).sort(byOfferTime),
      ...visible.filter((item) => !isComboListOffer(item)).sort(byOfferTime),
    ];
    if (typeFilter === 'all') return ordered;
    const selectedType = offerTypes.find((type) => type._id === typeFilter);
    if (!selectedType) return ordered;
    return ordered.filter((item) => offerMatchesType(item, selectedType));
  }, [offers, draftOffers, expiredOffers, activeTab, typeFilter, offerTypes]);

  const handleTogglePause = async (offer: MerchantOffer) => {
    if (!authToken || !offer._id) return;
    try {
      setPauseActionId(offer._id);
      const response = await toggleOfferPauseRequest(authToken, offer._id);
      const nextPaused = Boolean(response.data?.is_paused);
      setOffers((prev) =>
        prev.map((item) =>
          item._id === offer._id
            ? {
                ...item,
                is_paused: nextPaused,
                paused_at: response.data?.paused_at ?? undefined,
                pause_reason: response.data?.pause_reason,
              }
            : item,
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

  const handlePublishDraft = async (draft: OfferDraft) => {
    const draftId = resolveOfferDraftId(draft);
    if (!authToken || !draftId) return;
    try {
      setDraftActionId(draftId);
      const response = await publishOfferDraftRequest(authToken, draftId);
      await loadOffers(true);
      const offerId = extractPublishedOfferId(response);
      if (offerId) {
        setFeedbackOfferTitle(draft.title || 'Untitled Offer');
        setFeedbackOfferId(offerId);
        return;
      }
      appAlert('Offer published', 'Your draft offer is now live.');
    } catch (error: any) {
      appAlert('Publish failed', error?.message || 'Unable to publish this draft right now.');
    } finally {
      setDraftActionId('');
    }
  };

  const handleDeleteDraft = (draft: OfferDraft) => {
    const draftId = resolveOfferDraftId(draft);
    if (!authToken || !draftId) {
      appAlert('Remove failed', 'Draft id is missing for this offer.');
      return;
    }
    appAlert('Remove draft', 'Are you sure you want to remove this draft offer?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          try {
            setDraftActionId(draftId);
            await deleteOfferDraftRequest(authToken, draftId);
            setDraftOffers((prev) => prev.filter((item) => resolveOfferDraftId(item) !== draftId));
            appAlert('Draft removed', 'The draft offer has been deleted.');
            await loadOffers(true);
          } catch (error: any) {
            appAlert('Remove failed', error?.message || 'Unable to remove this draft right now.');
          } finally {
            setDraftActionId('');
          }
        },
      },
    ]);
  };

  const tabs: Array<{ key: OfferTabKey; label: string }> = [
    { key: 'calendar', label: 'Calendar' },
    { key: 'banner', label: 'Banner' },
    { key: 'offer', label: 'Offer' },
    { key: 'drafts', label: 'Drafts' },
    { key: 'expired', label: 'Expired' },
  ];

  const isDraftTab = activeTab === 'drafts';
  const isExpiredTab = activeTab === 'expired';

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Offer Manager</Text>
          <Text style={styles.subTitle}>Manage all campaign types from one place</Text>
        </View>
        <View style={styles.countBadge}>
          <Text style={styles.countText}>{filteredOffers.length}</Text>
        </View>
      </View>

      <View style={styles.tabRow}>
        {tabs.map((tab) => {
          const active = activeTab === tab.key;
          return (
            <TouchableOpacity
              key={tab.key}
              style={[styles.tabBtn, active && styles.tabBtnActive]}
              onPress={() => setActiveTab(tab.key)}
            >
              <Text style={[styles.tabBtnText, active && styles.tabBtnTextActive]}>
                {tab.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {activeTab === 'offer' && offerTypes.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.typeFilterScroll}
          contentContainerStyle={styles.typeFilterRow}
        >
          <TouchableOpacity
            style={[styles.typeChip, typeFilter === 'all' && styles.typeChipActive]}
            onPress={() => setTypeFilter('all')}
          >
            <Text style={[styles.typeChipText, typeFilter === 'all' && styles.typeChipTextActive]}>All</Text>
          </TouchableOpacity>
          {offerTypes.map((type) => {
            const active = typeFilter === type._id;
            return (
              <TouchableOpacity
                key={type._id}
                style={[styles.typeChip, active && styles.typeChipActive]}
                onPress={() => setTypeFilter(type._id)}
              >
                <Text style={[styles.typeChipText, active && styles.typeChipTextActive]} numberOfLines={1}>
                  {type.label || type.value}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      ) : null}

      {isLoading ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={filteredOffers}
          keyExtractor={(item) => resolveOfferDraftId(item) || item._id}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[styles.listContent, { paddingBottom: bottomScrollPadding }]}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => loadOffers(true)} />}
          ListEmptyComponent={
            <Text style={styles.emptyText}>
              {isDraftTab
                ? 'No draft offers yet.'
                : isExpiredTab
                  ? 'No expired offers yet.'
                  : activeTab === 'offer' && typeFilter !== 'all'
                    ? 'No offers in this type.'
                    : 'No campaigns in this section.'}
            </Text>
          }
          renderItem={({ item }) => {
            const isDraft = isDraftTab;
            const isExpired = isExpiredTab;
            const draftId = resolveOfferDraftId(item);
            const isBusy = Boolean(draftActionId) && draftActionId === draftId;
            const isPauseBusy = pauseActionId === item._id;
            const offerPaused = isOfferPaused(item);
            const isCombo = isComboListOffer(item);
            const showPauseAction = !isDraft && !isExpired && !isCombo && canToggleOfferPause(item);
            const imageUris = collectOfferImageUris(item);

            const cardContent = (
              <>
                <OfferImageCarousel uris={imageUris} style={styles.bannerImage} resizeMode="cover" />
                <View style={styles.cardBody}>
                  <View style={styles.titleRow}>
                    <Text style={styles.offerTitle} numberOfLines={1}>{item.title || 'Untitled Offer'}</Text>
                    {isDraft ? (
                      <View style={styles.draftBadge}>
                        <Text style={styles.draftBadgeText}>DRAFT</Text>
                      </View>
                    ) : isExpired ? (
                      <View style={styles.expiredBadge}>
                        <Text style={styles.expiredBadgeText}>EXPIRED</Text>
                      </View>
                    ) : offerPaused ? (
                      <View style={styles.pausedBadge}>
                        <Text style={styles.pausedBadgeText}>PAUSED</Text>
                      </View>
                    ) : formatOfferApprovalStatus(item.approval_status) ? (
                      <View
                        style={[
                          styles.approvalBadge,
                          {
                            backgroundColor: getOfferApprovalBadgeColors(item.approval_status).bg,
                            borderColor: getOfferApprovalBadgeColors(item.approval_status).border,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.approvalBadgeText,
                            { color: getOfferApprovalBadgeColors(item.approval_status).color },
                          ]}
                        >
                          {formatOfferApprovalStatus(item.approval_status)}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                  <Text style={styles.offerDescription} numberOfLines={2}>
                    {item.description || 'No description available.'}
                  </Text>
                  <View style={styles.metaRow}>
                    <View style={styles.metaPill}>
                      <MaterialCommunityIcons name="tag-outline" size={13} color={colors.primary} />
                      <Text style={styles.metaText}>{resolveOfferTypeLabel(item.offer_type_id)}</Text>
                    </View>
                    <View style={styles.metaPill}>
                      <MaterialCommunityIcons name="percent-outline" size={13} color="#059669" />
                      <Text style={styles.metaText}>{formatOfferDiscountShort(item)}</Text>
                    </View>
                    <View style={styles.metaPill}>
                      <MaterialCommunityIcons name="calendar-range" size={13} color="#2563EB" />
                      <Text style={styles.metaText}>{(item.display_type || 'offer').toUpperCase()}</Text>
                    </View>
                    {item.end_date ? (
                      <View style={styles.metaPill}>
                        <MaterialCommunityIcons name="clock-outline" size={13} color="#7C3AED" />
                        <Text style={styles.metaText}>Ends {formatEndsDate(item.end_date)}</Text>
                      </View>
                    ) : null}
                  </View>
                </View>
              </>
            );

            return (
              <View style={[styles.card, isDraft && styles.draftCard, isExpired && styles.expiredCard]}>
                {isDraft ? (
                  <View style={styles.cardPressArea}>{cardContent}</View>
                ) : (
                  <TouchableOpacity
                    activeOpacity={0.9}
                    style={styles.cardPressArea}
                    onPress={() => {
                      if (isExpired) {
                        navigation.navigate('RepublishExpiredOfferScreen', { offer: item });
                        return;
                      }
                      navigation.navigate('BannerDetailScreen', { banner: item });
                    }}
                  >
                    {cardContent}
                  </TouchableOpacity>
                )}

                {isExpired ? (
                  <View style={styles.draftActions}>
                    <TouchableOpacity
                      style={styles.publishDraftBtn}
                      activeOpacity={0.85}
                      onPress={() => navigation.navigate('RepublishExpiredOfferScreen', { offer: item })}
                    >
                      <MaterialCommunityIcons name="refresh" size={16} color="#fff" />
                      <Text style={styles.publishDraftBtnText}>Republish</Text>
                    </TouchableOpacity>
                  </View>
                ) : null}

                {showPauseAction ? (
                  <View style={styles.draftActions}>
                    <TouchableOpacity
                      style={[styles.pauseToggleListBtn, offerPaused && styles.resumeToggleListBtn]}
                      activeOpacity={0.85}
                      disabled={isPauseBusy}
                      onPress={() => handleTogglePause(item)}
                    >
                      {isPauseBusy ? (
                        <ActivityIndicator size="small" color={offerPaused ? '#047857' : '#B45309'} />
                      ) : (
                        <>
                          <MaterialCommunityIcons
                            name={offerPaused ? 'play-circle-outline' : 'pause-circle-outline'}
                            size={16}
                            color={offerPaused ? '#047857' : '#B45309'}
                          />
                          <Text
                            style={[
                              styles.pauseToggleListBtnText,
                              offerPaused && styles.resumeToggleListBtnText,
                            ]}
                          >
                            {offerPaused ? 'Resume Offer' : 'Pause Offer'}
                          </Text>
                        </>
                      )}
                    </TouchableOpacity>
                  </View>
                ) : null}

                {isDraft ? (
                  <View style={styles.draftActions}>
                    <TouchableOpacity
                      style={styles.publishDraftBtn}
                      activeOpacity={0.85}
                      onPress={() => handlePublishDraft(item as OfferDraft)}
                      disabled={isBusy}
                    >
                      {isBusy ? (
                        <ActivityIndicator size="small" color="#fff" />
                      ) : (
                        <>
                          <MaterialCommunityIcons name="rocket-launch-outline" size={16} color="#fff" />
                          <Text style={styles.publishDraftBtnText}>Publish</Text>
                        </>
                      )}
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.removeDraftBtn}
                      activeOpacity={0.85}
                      hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
                      onPress={() => handleDeleteDraft(item as OfferDraft)}
                      disabled={isBusy}
                    >
                      <MaterialCommunityIcons name="trash-can-outline" size={16} color="#DC2626" />
                      <Text style={styles.removeDraftBtnText}>Remove</Text>
                    </TouchableOpacity>
                  </View>
                ) : null}
              </View>
            );
          }}
        />
      )}

      {authToken ? (
        <OfferFeedbackModal
          visible={Boolean(feedbackOfferId)}
          offerId={feedbackOfferId}
          offerTitle={feedbackOfferTitle}
          authToken={authToken}
          onClose={() => {
            setFeedbackOfferId('');
            setFeedbackOfferTitle('');
          }}
          onComplete={() => {
            setFeedbackOfferId('');
            setFeedbackOfferTitle('');
          }}
        />
      ) : null}
    </View>
  );
};

export default BannerScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 14,
    paddingTop: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: '#0F172A',
  },
  subTitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
    fontWeight: '600',
  },
  countBadge: {
    minWidth: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  countText: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.primaryDark,
  },
  tabRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  tabBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  tabBtnActive: {
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
  },
  tabBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748B',
  },
  tabBtnTextActive: {
    color: colors.primaryDark,
  },
  typeFilterScroll: {
    flexGrow: 0,
    height: 44,
    marginBottom: 12,
  },
  typeFilterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingRight: 8,
  },
  typeChip: {
    flexShrink: 0,
    alignSelf: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  typeChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  typeChipText: {
    flexShrink: 0,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '700',
    color: '#334155',
  },
  typeChipTextActive: {
    color: '#fff',
  },
  loadingWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listContent: {
    gap: 12,
    paddingBottom: 24,
  },
  emptyText: {
    textAlign: 'center',
    color: '#64748B',
    fontWeight: '600',
    marginTop: 40,
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
  },
  draftCard: {
    borderColor: '#FDE68A',
    backgroundColor: '#FFFBEB',
  },
  expiredCard: {
    borderColor: '#FECACA',
    backgroundColor: '#FEF2F2',
  },
  cardPressArea: {
    flexDirection: 'row',
    gap: 12,
    padding: 12,
  },
  bannerImage: {
    width: 92,
    height: 92,
    borderRadius: 12,
    backgroundColor: '#E2E8F0',
  },
  bannerPlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardBody: {
    flex: 1,
    gap: 6,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  offerTitle: {
    flex: 1,
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  draftBadge: {
    backgroundColor: '#FEF3C7',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  draftBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#92400E',
  },
  expiredBadge: {
    backgroundColor: '#FEE2E2',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  expiredBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#B91C1C',
  },
  pausedBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  pausedBadgeText: {
    color: '#B45309',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  approvalBadge: {
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderWidth: 1,
  },
  approvalBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  pauseToggleListBtn: {
    flex: 1,
    height: 42,
    borderRadius: 12,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FCD34D',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  resumeToggleListBtn: {
    backgroundColor: '#ECFDF3',
    borderColor: '#86EFAC',
  },
  pauseToggleListBtnText: {
    color: '#B45309',
    fontSize: 13,
    fontWeight: '800',
  },
  resumeToggleListBtnText: {
    color: '#047857',
  },
  offerDescription: {
    fontSize: 12,
    color: '#64748B',
    lineHeight: 17,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  metaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F8FAFC',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  metaText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#475569',
  },
  draftActions: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 12,
    paddingBottom: 12,
    zIndex: 2,
    elevation: 2,
  },
  publishDraftBtn: {
    flex: 1,
    height: 42,
    borderRadius: 12,
    backgroundColor: colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  publishDraftBtnText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '800',
  },
  removeDraftBtn: {
    flex: 1,
    height: 42,
    borderRadius: 12,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  removeDraftBtnText: {
    color: '#DC2626',
    fontSize: 13,
    fontWeight: '800',
  },
});
