import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  SectionList,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import LinearGradient from 'react-native-linear-gradient';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ScreenSafeArea from '../../../../components/ScreenSafeArea';
import ScreenHeader from '../../../../components/ScreenHeader';
import ScreenFooter from '../../../../components/ScreenFooter';
import { colors } from '../../../../helpers/styles';
import { useAppContext } from '../../../../context/AppContext';
import { appAlert } from '../../../../services/dialogService';
import {
  ExpiredOffer,
  fetchExpiredOffersRequest,
  fetchMerchantOffersRequest,
  MerchantOffer,
  reviveOffersBatchRequest,
} from '../../../../services/merchantApi';
import {
  BulkOfferItem,
  BulkOfferReviveDraft,
  BulkOfferTypeFilter,
  BulkStatusFilter,
  filterBulkOffers,
  formatBulkOfferRangeLabel,
  getBulkStatusTheme,
  getBulkTypeBadge,
  getCalendarBlockedHint,
  getCalendarEndDateForApi,
  getDefaultReviveDraft,
  mergeBulkOfferLists,
  validateReviveDraft,
} from '../../../../helpers/bulkOfferReviveUtils';
import { resolveBannerMediaUrl, getMonthGrid, normalizeDate, toApiDate } from './bannerFlow/bannerFlowUtils';
import { parseYmdDate, toLocalYmd } from '../../../../helpers/offerCalendarRules';
import OfferFeedbackModal from '../../../../components/OfferFeedbackModal';
import { useStickyFooterScrollPadding } from '../../../../helpers/safeArea';

const STATUS_TABS: Array<{ key: BulkStatusFilter; label: string; icon: string }> = [
  { key: 'all', label: 'All', icon: 'view-grid-outline' },
  { key: 'live', label: 'Live', icon: 'broadcast' },
  { key: 'upcoming', label: 'Upcoming', icon: 'clock-outline' },
  { key: 'completed', label: 'Expired', icon: 'archive-check-outline' },
];

const TYPE_TABS: Array<{ key: BulkOfferTypeFilter; label: string }> = [
  { key: 'all', label: 'All Types' },
  { key: 'calendar', label: 'Calendar' },
  { key: 'banner', label: 'Banner' },
  { key: 'offer', label: 'Offer' },
];

const SECTION_LABELS: Record<BulkOfferItem['displayTypeKey'], string> = {
  calendar: 'Calendar',
  banner: 'Banner',
  offer: 'Offers',
};

type DateTarget = {
  offerId: string;
  field: 'start' | 'end' | 'single';
};

type OfferSection = {
  key: BulkOfferItem['displayTypeKey'];
  title: string;
  data: BulkOfferItem[];
};

const BulkOffersScreen = () => {
  const navigation = useNavigation<any>();
  const { authToken } = useAppContext();
  const insets = useSafeAreaInsets();
  const footerScrollPadding = useStickyFooterScrollPadding(12);

  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [liveOffers, setLiveOffers] = useState<MerchantOffer[]>([]);
  const [allOffers, setAllOffers] = useState<BulkOfferItem[]>([]);
  const [statusFilter, setStatusFilter] = useState<BulkStatusFilter>('completed');
  const [typeFilter, setTypeFilter] = useState<BulkOfferTypeFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [reviveDrafts, setReviveDrafts] = useState<Record<string, BulkOfferReviveDraft>>({});
  const [dateTarget, setDateTarget] = useState<DateTarget | null>(null);
  const [calendarMonth, setCalendarMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [feedbackOfferId, setFeedbackOfferId] = useState('');
  const [feedbackOfferTitle, setFeedbackOfferTitle] = useState('');

  const today = useMemo(() => normalizeDate(new Date()), []);

  const loadOffers = useCallback(async (isPull = false) => {
    if (!authToken) return;
    try {
      if (isPull) setRefreshing(true);
      else setIsLoading(true);

      const [liveResponse, expiredResponse] = await Promise.all([
        fetchMerchantOffersRequest(authToken),
        fetchExpiredOffersRequest(authToken).catch(() => ({ success: false, data: [] as ExpiredOffer[] })),
      ]);

      setLiveOffers(liveResponse?.data || []);
      setAllOffers(mergeBulkOfferLists(liveResponse?.data || [], expiredResponse?.data || []));
    } catch (error: any) {
      appAlert('Load failed', error?.message || 'Unable to load offers right now.');
    } finally {
      setIsLoading(false);
      setRefreshing(false);
    }
  }, [authToken]);

  useEffect(() => {
    loadOffers();
  }, [loadOffers]);

  const filteredOffers = useMemo(
    () => filterBulkOffers(allOffers, statusFilter, typeFilter, searchQuery),
    [allOffers, statusFilter, typeFilter, searchQuery],
  );

  const statusCounts = useMemo(() => {
    const counts = { all: allOffers.length, live: 0, upcoming: 0, completed: 0 };
    allOffers.forEach((offer) => {
      counts[offer.lifecycleStatus] += 1;
    });
    return counts;
  }, [allOffers]);

  const selectableOffers = useMemo(
    () => filteredOffers.filter((offer) => offer.lifecycleStatus === 'completed'),
    [filteredOffers],
  );

  const selectedOffers = useMemo(
    () => allOffers.filter((offer) => selectedIds.has(offer._id)),
    [allOffers, selectedIds],
  );

  const hasSelection = selectedOffers.length > 0;

  const sections = useMemo(() => {
    if (typeFilter !== 'all') {
      return [{ key: typeFilter, title: SECTION_LABELS[typeFilter], data: filteredOffers }] as OfferSection[];
    }

    const groups: OfferSection[] = [];
    (['calendar', 'banner', 'offer'] as const).forEach((key) => {
      const data = filteredOffers.filter((offer) => offer.displayTypeKey === key);
      if (data.length > 0) groups.push({ key, title: SECTION_LABELS[key], data });
    });
    return groups;
  }, [filteredOffers, typeFilter]);

  const toggleSelection = (offer: BulkOfferItem) => {
    if (offer.lifecycleStatus !== 'completed') return;

    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(offer._id)) {
        next.delete(offer._id);
        setReviveDrafts((drafts) => {
          const copy = { ...drafts };
          delete copy[offer._id];
          return copy;
        });
      } else {
        next.add(offer._id);
        setReviveDrafts((drafts) => ({
          ...drafts,
          [offer._id]: drafts[offer._id] || getDefaultReviveDraft(offer, liveOffers),
        }));
      }
      return next;
    });
  };

  const selectAllVisible = () => {
    if (selectableOffers.length === 0) return;
    const allSelected = selectableOffers.every((offer) => selectedIds.has(offer._id));
    if (allSelected) {
      setSelectedIds(new Set());
      setReviveDrafts({});
      return;
    }

    const nextIds = new Set(selectedIds);
    const nextDrafts = { ...reviveDrafts };
    selectableOffers.forEach((offer) => {
      nextIds.add(offer._id);
      nextDrafts[offer._id] = nextDrafts[offer._id] || getDefaultReviveDraft(offer, liveOffers);
    });
    setSelectedIds(nextIds);
    setReviveDrafts(nextDrafts);
  };

  const openOfferDetail = (offer: BulkOfferItem) => {
    if (offer.lifecycleStatus === 'completed') {
      navigation.navigate('RepublishExpiredOfferScreen', { offer });
      return;
    }
    navigation.navigate('BannerDetailScreen', { banner: offer });
  };

  const updateDraft = (offerId: string, patch: Partial<BulkOfferReviveDraft>) => {
    setReviveDrafts((prev) => {
      const current = prev[offerId];
      if (!current) return prev;
      return { ...prev, [offerId]: { ...current, ...patch } };
    });
  };

  const openDatePicker = (offer: BulkOfferItem, field: DateTarget['field']) => {
    if (!selectedIds.has(offer._id)) return;
    setDateTarget({ offerId: offer._id, field });
    const draft = reviveDrafts[offer._id];
    const seedKey = field === 'end' ? draft?.endDate : draft?.startDate;
    const seed = parseYmdDate(seedKey || toLocalYmd(today)) || today;
    setCalendarMonth(new Date(seed.getFullYear(), seed.getMonth(), 1));
  };

  const handleDatePick = (date: Date) => {
    if (!dateTarget) return;
    const offer = allOffers.find((item) => item._id === dateTarget.offerId);
    if (!offer) return;

    const pickedKey = toApiDate(date);

    if (offer.displayTypeKey === 'calendar') {
      const validation = validateReviveDraft(
        offer,
        { startDate: pickedKey, endDate: getCalendarEndDateForApi(pickedKey) },
        liveOffers,
      );
      if (!validation.ok) {
        appAlert('Date unavailable', validation.message);
        return;
      }
      updateDraft(offer._id, {
        startDate: pickedKey,
        endDate: getCalendarEndDateForApi(pickedKey),
      });
    } else if (offer.displayTypeKey === 'banner' || dateTarget.field === 'single') {
      updateDraft(offer._id, { startDate: pickedKey, endDate: pickedKey });
    } else if (dateTarget.field === 'start') {
      const draft = reviveDrafts[offer._id];
      let endDate = draft?.endDate || pickedKey;
      const start = parseYmdDate(pickedKey);
      const end = parseYmdDate(endDate);
      if (start && end && end < start) endDate = pickedKey;
      updateDraft(offer._id, { startDate: pickedKey, endDate });
    } else {
      const draft = reviveDrafts[offer._id];
      const nextDraft = { startDate: draft?.startDate || pickedKey, endDate: pickedKey };
      const validation = validateReviveDraft(offer, nextDraft, liveOffers);
      if (!validation.ok) {
        appAlert('Invalid end date', validation.message);
        return;
      }
      updateDraft(offer._id, { endDate: pickedKey });
    }

    setDateTarget(null);
  };

  const handleReviveBatch = async () => {
    if (!authToken || selectedOffers.length === 0) return;

    for (const offer of selectedOffers) {
      const draft = reviveDrafts[offer._id];
      if (!draft) {
        appAlert('Missing dates', `Choose dates for "${offer.title || 'Untitled Offer'}".`);
        return;
      }
      const validation = validateReviveDraft(offer, draft, liveOffers);
      if (!validation.ok) {
        appAlert('Invalid dates', `${offer.title || 'Offer'}: ${validation.message}`);
        return;
      }
    }

    try {
      setIsSubmitting(true);
      const revivedOffers = [...selectedOffers];
      const payload = revivedOffers.map((offer) => {
        const draft = reviveDrafts[offer._id];
        return {
          id: offer._id,
          start_date: draft.startDate,
          end_date: offer.displayTypeKey === 'calendar'
            ? getCalendarEndDateForApi(draft.startDate)
            : draft.endDate,
        };
      });

      await reviveOffersBatchRequest(authToken, payload);
      setSelectedIds(new Set());
      setReviveDrafts({});
      await loadOffers(true);

      if (revivedOffers.length === 1) {
        setFeedbackOfferId(revivedOffers[0]._id);
        setFeedbackOfferTitle(revivedOffers[0].title || 'Offer');
      } else {
        appAlert('Offers revived', `${payload.length} offer(s) are live again.`);
      }
    } catch (error: any) {
      appAlert('Bulk revive failed', error?.message || 'Unable to revive selected offers right now.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const calendarCells = useMemo(() => getMonthGrid(calendarMonth), [calendarMonth]);
  const activeDateOffer = dateTarget
    ? allOffers.find((item) => item._id === dateTarget.offerId)
    : undefined;

  const allVisibleSelected =
    selectableOffers.length > 0 && selectableOffers.every((offer) => selectedIds.has(offer._id));

  const renderOfferCard = (item: BulkOfferItem) => {
    const isSelected = selectedIds.has(item._id);
    const isSelectable = item.lifecycleStatus === 'completed';
    const statusTheme = getBulkStatusTheme(item.lifecycleStatus);
    const typeBadge = getBulkTypeBadge(item.displayTypeKey);
    const draft = reviveDrafts[item._id];
    const thumbnailUri = resolveBannerMediaUrl(item.thumbnail);

    return (
      <View style={[styles.card, isSelected && styles.cardSelected]}>
        <View style={styles.cardMainRow}>
          {isSelectable ? (
            <TouchableOpacity
              style={[styles.checkbox, isSelected && styles.checkboxSelected]}
              onPress={() => toggleSelection(item)}
              activeOpacity={0.85}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
            >
              <MaterialCommunityIcons
                name={isSelected ? 'check-bold' : 'checkbox-blank-outline'}
                size={isSelected ? 18 : 22}
                color={isSelected ? '#fff' : '#94A3B8'}
              />
            </TouchableOpacity>
          ) : (
            <View style={styles.checkboxSpacer} />
          )}

          <Pressable
            style={({ pressed }) => [styles.cardPressable, pressed && styles.cardPressablePressed]}
            onPress={() => openOfferDetail(item)}
          >
            {thumbnailUri ? (
              <Image source={{ uri: thumbnailUri }} style={styles.thumb} resizeMode="contain" />
            ) : (
              <View style={[styles.thumb, styles.thumbPlaceholder]}>
                <MaterialCommunityIcons name="image-outline" size={26} color="#94A3B8" />
              </View>
            )}

            <View style={styles.cardBody}>
              <View style={styles.badgeRow}>
                <View style={[styles.typeBadge, { backgroundColor: typeBadge.bg }]}>
                  <Text style={[styles.typeBadgeText, { color: typeBadge.color }]}>{typeBadge.label}</Text>
                </View>
                <View style={[styles.statusBadge, { backgroundColor: statusTheme.bg, borderColor: statusTheme.border }]}>
                  <Text style={[styles.statusBadgeText, { color: statusTheme.color }]}>{statusTheme.label}</Text>
                </View>
              </View>
              <Text style={styles.cardTitle} numberOfLines={2}>{item.title || 'Untitled Offer'}</Text>
              <Text style={styles.cardMeta} numberOfLines={1}>
                {formatBulkOfferRangeLabel(item.start_date, item.end_date)}
              </Text>
            </View>

            <MaterialCommunityIcons name="chevron-right" size={22} color="#CBD5E1" />
          </Pressable>
        </View>

        {isSelected && draft ? (
          <View style={styles.dateEditBlock}>
            <View style={styles.dateEditHeader}>
              <MaterialCommunityIcons name="calendar-edit" size={16} color={colors.primaryDark} />
              <Text style={styles.newDatesLabel}>Set new dates</Text>
            </View>
            {item.displayTypeKey === 'offer' ? (
              <View style={styles.dateRow}>
                <TouchableOpacity style={styles.dateChip} onPress={() => openDatePicker(item, 'start')}>
                  <Text style={styles.dateChipLabel}>Start</Text>
                  <Text style={styles.dateChipValue}>{formatBulkOfferRangeLabel(draft.startDate)}</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.dateChip} onPress={() => openDatePicker(item, 'end')}>
                  <Text style={styles.dateChipLabel}>End</Text>
                  <Text style={styles.dateChipValue}>{formatBulkOfferRangeLabel(draft.endDate)}</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <TouchableOpacity style={styles.dateChipFull} onPress={() => openDatePicker(item, 'single')}>
                <Text style={styles.dateChipLabel}>
                  {item.displayTypeKey === 'banner' ? 'Valid day' : 'Play date'}
                </Text>
                <View style={styles.dateChipValueRow}>
                  <Text style={styles.dateChipValue}>{formatBulkOfferRangeLabel(draft.startDate)}</Text>
                  <MaterialCommunityIcons name="chevron-right" size={18} color="#94A3B8" />
                </View>
              </TouchableOpacity>
            )}
            <Text style={styles.dateHint}>
              {item.displayTypeKey === 'offer'
                ? 'Max 7 days · Tap card above for full details'
                : item.displayTypeKey === 'banner'
                  ? 'Single-day banner · Tap card for details'
                  : getCalendarBlockedHint(liveOffers)}
            </Text>
          </View>
        ) : null}
      </View>
    );
  };

  return (
    <ScreenSafeArea style={styles.container} edges={['top', 'left', 'right']}>
      <ScreenHeader
        title="Bulk Revive"
        subtitle="Select expired offers & republish"
        onBack={() => navigation.goBack()}
        rightElement={
          statusFilter === 'completed' && selectableOffers.length > 0 ? (
            <TouchableOpacity style={styles.headerSelectBtn} onPress={selectAllVisible} activeOpacity={0.85}>
              <Text style={styles.headerSelectBtnText}>{allVisibleSelected ? 'Clear' : 'Select all'}</Text>
            </TouchableOpacity>
          ) : undefined
        }
      />

      <View style={styles.compactFilters}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.statusScrollContent}
        >
          {STATUS_TABS.map((tab) => {
            const active = statusFilter === tab.key;
            const count = statusCounts[tab.key];
            return (
              <TouchableOpacity
                key={tab.key}
                style={[styles.statusPill, active && styles.statusPillActive]}
                onPress={() => setStatusFilter(tab.key)}
                activeOpacity={0.88}
              >
                <MaterialCommunityIcons
                  name={tab.icon as any}
                  size={14}
                  color={active ? '#fff' : '#64748B'}
                  style={styles.statusPillIcon}
                />
                <Text style={[styles.statusPillText, active && styles.statusPillTextActive]}>{tab.label}</Text>
                <View style={[styles.statusPillCount, active && styles.statusPillCountActive]}>
                  <Text style={[styles.statusPillCountText, active && styles.statusPillCountTextActive]}>{count}</Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.typeScrollContent}
        >
          {TYPE_TABS.map((tab) => {
            const active = typeFilter === tab.key;
            return (
              <TouchableOpacity
                key={tab.key}
                style={[styles.typePill, active && styles.typePillActive]}
                onPress={() => setTypeFilter(tab.key)}
                activeOpacity={0.88}
              >
                <Text style={[styles.typePillText, active && styles.typePillTextActive]}>{tab.label}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        <View style={styles.searchRow}>
          <MaterialCommunityIcons name="magnify" size={20} color="#94A3B8" />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search offers..."
            placeholderTextColor="#94A3B8"
            style={styles.searchInput}
            returnKeyType="search"
          />
          {searchQuery ? (
            <TouchableOpacity onPress={() => setSearchQuery('')}>
              <MaterialCommunityIcons name="close-circle" size={18} color="#CBD5E1" />
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      {isLoading ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.loadingText}>Loading offers...</Text>
        </View>
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(item) => item._id}
          style={styles.list}
          contentContainerStyle={[
            styles.listContent,
            { paddingBottom: hasSelection ? footerScrollPadding : insets.bottom + 24 },
          ]}
          stickySectionHeadersEnabled={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => loadOffers(true)} />}
          renderSectionHeader={({ section }) =>
            typeFilter === 'all' && sections.length > 1 ? (
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>{section.title}</Text>
                <Text style={styles.sectionCount}>{section.data.length}</Text>
              </View>
            ) : null
          }
          renderItem={({ item }) => renderOfferCard(item)}
          ListEmptyComponent={
            <View style={styles.emptyWrap}>
              <MaterialCommunityIcons name="package-variant-closed" size={40} color="#CBD5E1" />
              <Text style={styles.emptyTitle}>No offers here</Text>
              <Text style={styles.emptySub}>Try a different filter or search term.</Text>
            </View>
          }
        />
      )}

      {hasSelection ? (
        <ScreenFooter style={styles.reviveFooter} row={false}>
          <View style={styles.reviveSummaryRow}>
            <View style={styles.reviveSummaryBadge}>
              <Text style={styles.reviveSummaryBadgeText}>{selectedOffers.length}</Text>
            </View>
            <View style={styles.reviveSummaryText}>
              <Text style={styles.reviveSummaryTitle}>Ready to revive</Text>
              <Text style={styles.reviveSummarySub}>Confirm dates on selected cards</Text>
            </View>
          </View>
          <TouchableOpacity
            activeOpacity={0.9}
            disabled={isSubmitting}
            onPress={handleReviveBatch}
            style={styles.reviveBtnWrap}
          >
            <LinearGradient
              colors={isSubmitting ? ['#93C5FD', '#93C5FD'] : [colors.primaryDark, colors.primary]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.reviveBtn}
            >
              {isSubmitting ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <>
                  <MaterialCommunityIcons name="rocket-launch-outline" size={20} color="#fff" />
                  <Text style={styles.reviveBtnText}>Revive {selectedOffers.length} Offer{selectedOffers.length === 1 ? '' : 's'}</Text>
                </>
              )}
            </LinearGradient>
          </TouchableOpacity>
        </ScreenFooter>
      ) : null}

      <Modal visible={Boolean(dateTarget)} transparent animationType="fade" onRequestClose={() => setDateTarget(null)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { paddingBottom: 20 + insets.bottom }]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {activeDateOffer?.displayTypeKey === 'calendar'
                  ? 'Choose play date'
                  : activeDateOffer?.displayTypeKey === 'banner'
                    ? 'Choose valid day'
                    : dateTarget?.field === 'end'
                      ? 'Choose end date'
                      : 'Choose start date'}
              </Text>
              <TouchableOpacity onPress={() => setDateTarget(null)} style={styles.modalCloseBtn}>
                <MaterialCommunityIcons name="close" size={20} color="#64748B" />
              </TouchableOpacity>
            </View>

            <View style={styles.weekdayRow}>
              {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((day, index) => (
                <Text key={`${day}-${index}`} style={styles.weekdayLabel}>{day}</Text>
              ))}
            </View>

            <View style={styles.monthNav}>
              <TouchableOpacity
                style={styles.monthNavBtn}
                onPress={() => setCalendarMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1))}
              >
                <MaterialCommunityIcons name="chevron-left" size={22} color="#334155" />
              </TouchableOpacity>
              <Text style={styles.monthLabel}>
                {calendarMonth.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}
              </Text>
              <TouchableOpacity
                style={styles.monthNavBtn}
                onPress={() => setCalendarMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1))}
              >
                <MaterialCommunityIcons name="chevron-right" size={22} color="#334155" />
              </TouchableOpacity>
            </View>

            <View style={styles.calendarGrid}>
              {calendarCells.map((cell, index) => {
                if (!cell) {
                  return <View key={`blank-${index}`} style={styles.calendarCellBlank} />;
                }

                const cellKey = toApiDate(cell);
                const isPast = normalizeDate(cell) < today;
                const draft = dateTarget ? reviveDrafts[dateTarget.offerId] : undefined;
                const isSelected =
                  draft &&
                  (cellKey === draft.startDate ||
                    cellKey === draft.endDate ||
                    (dateTarget?.field === 'single' && cellKey === draft.startDate));

                let isBlocked = isPast;
                if (!isBlocked && activeDateOffer?.displayTypeKey === 'calendar') {
                  const validation = validateReviveDraft(
                    activeDateOffer,
                    { startDate: cellKey, endDate: getCalendarEndDateForApi(cellKey) },
                    liveOffers,
                  );
                  isBlocked = !validation.ok;
                }

                return (
                  <TouchableOpacity
                    key={cellKey}
                    disabled={isBlocked}
                    style={[
                      styles.calendarCell,
                      isSelected && styles.calendarCellSelected,
                      isBlocked && styles.calendarCellBlocked,
                    ]}
                    onPress={() => handleDatePick(cell)}
                  >
                    <Text
                      style={[
                        styles.calendarCellText,
                        isSelected && styles.calendarCellTextSelected,
                        isBlocked && styles.calendarCellTextBlocked,
                      ]}
                    >
                      {cell.getDate()}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </View>
      </Modal>

      {authToken ? (
        <OfferFeedbackModal
          visible={Boolean(feedbackOfferId)}
          offerId={feedbackOfferId}
          offerTitle={feedbackOfferTitle}
          authToken={authToken}
          onClose={() => setFeedbackOfferId('')}
          onComplete={() => setFeedbackOfferId('')}
        />
      ) : null}
    </ScreenSafeArea>
  );
};

export default BulkOffersScreen;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  headerSelectBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#F5F3FF',
    borderWidth: 1,
    borderColor: '#DDD6FE',
  },
  headerSelectBtnText: { fontSize: 12, fontWeight: '800', color: '#6D28D9' },
  compactFilters: {
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#EEF2F7',
    paddingBottom: 10,
  },
  statusScrollContent: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 8,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: '#F1F5F9',
    marginRight: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  statusPillActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  statusPillIcon: { marginRight: 6 },
  statusPillText: { fontSize: 13, fontWeight: '700', color: '#475569' },
  statusPillTextActive: { color: '#fff' },
  statusPillCount: {
    marginLeft: 6,
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#E2E8F0',
  },
  statusPillCountActive: { backgroundColor: 'rgba(255,255,255,0.25)' },
  statusPillCountText: { fontSize: 11, fontWeight: '800', color: '#475569' },
  statusPillCountTextActive: { color: '#fff' },
  typeScrollContent: {
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  typePill: {
    paddingVertical: 7,
    paddingHorizontal: 14,
    borderRadius: 999,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginRight: 8,
  },
  typePillActive: {
    backgroundColor: '#F5F3FF',
    borderColor: '#A78BFA',
  },
  typePillText: { fontSize: 13, fontWeight: '700', color: '#64748B' },
  typePillTextActive: { color: '#6D28D9' },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 16,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 46,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    color: '#0F172A',
    paddingVertical: 0,
    marginLeft: 8,
  },
  loadingWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  loadingText: { marginTop: 10, fontSize: 14, color: '#64748B', fontWeight: '600' },
  list: { flex: 1 },
  listContent: { paddingHorizontal: 16, paddingTop: 8 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
    marginBottom: 8,
    paddingHorizontal: 2,
  },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
  sectionCount: { fontSize: 13, fontWeight: '700', color: '#64748B' },
  card: {
    backgroundColor: '#fff',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E8EDF4',
    padding: 14,
    marginBottom: 12,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 1,
  },
  cardSelected: {
    borderColor: '#93C5FD',
    backgroundColor: '#FAFCFF',
  },
  cardMainRow: { flexDirection: 'row', alignItems: 'center' },
  checkbox: {
    width: 32,
    height: 32,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
    backgroundColor: '#fff',
  },
  checkboxSelected: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  checkboxSpacer: { width: 0, marginRight: 0 },
  cardPressable: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  cardPressablePressed: { opacity: 0.88 },
  thumb: {
    width: 76,
    height: 76,
    borderRadius: 16,
    backgroundColor: '#E2E8F0',
  },
  thumbPlaceholder: { alignItems: 'center', justifyContent: 'center' },
  cardBody: { flex: 1, marginLeft: 12, marginRight: 4 },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 6 },
  typeBadge: {
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 4,
    marginRight: 6,
    marginBottom: 4,
  },
  typeBadgeText: { fontSize: 10, fontWeight: '800', letterSpacing: 0.3 },
  statusBadge: {
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderWidth: 1,
    marginBottom: 4,
  },
  statusBadgeText: { fontSize: 10, fontWeight: '800' },
  cardTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
    lineHeight: 22,
    marginBottom: 4,
  },
  cardMeta: { fontSize: 13, color: '#64748B', fontWeight: '600' },
  dateEditBlock: {
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: '#EEF2F7',
  },
  dateEditHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  newDatesLabel: {
    marginLeft: 6,
    fontSize: 13,
    fontWeight: '800',
    color: colors.primaryDark,
  },
  dateRow: { flexDirection: 'row' },
  dateChip: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    backgroundColor: '#EFF6FF',
    padding: 12,
    marginRight: 8,
  },
  dateChipFull: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    backgroundColor: '#EFF6FF',
    padding: 12,
  },
  dateChipLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  dateChipValueRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  dateChipValue: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
  dateHint: { marginTop: 8, fontSize: 12, color: '#64748B', lineHeight: 17 },
  emptyWrap: { alignItems: 'center', paddingVertical: 56 },
  emptyTitle: { marginTop: 12, fontSize: 16, fontWeight: '800', color: '#334155' },
  emptySub: { marginTop: 4, fontSize: 13, color: '#64748B' },
  reviveFooter: {
    paddingTop: 12,
    paddingHorizontal: 16,
    borderTopColor: '#E8EDF4',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 12,
  },
  reviveSummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  reviveSummaryBadge: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  reviveSummaryBadgeText: { fontSize: 16, fontWeight: '800', color: colors.primaryDark },
  reviveSummaryText: { flex: 1 },
  reviveSummaryTitle: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
  reviveSummarySub: { fontSize: 12, color: '#64748B', marginTop: 2, fontWeight: '600' },
  reviveBtnWrap: { width: '100%' },
  reviveBtn: {
    height: 52,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  reviveBtnText: {
    marginLeft: 8,
    color: '#fff',
    fontSize: 16,
    fontWeight: '800',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  modalTitle: { fontSize: 18, fontWeight: '800', color: '#0F172A' },
  modalCloseBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekdayRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  weekdayLabel: {
    width: '14.28%',
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '700',
    color: '#94A3B8',
  },
  monthNav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginVertical: 8 },
  monthNavBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthLabel: { fontSize: 17, fontWeight: '800', color: '#334155' },
  calendarGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  calendarCellBlank: { width: '14.28%', aspectRatio: 1 },
  calendarCell: {
    width: '14.28%',
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    marginVertical: 2,
  },
  calendarCellSelected: { backgroundColor: colors.primary },
  calendarCellBlocked: { opacity: 0.28 },
  calendarCellText: { fontSize: 15, fontWeight: '700', color: '#334155' },
  calendarCellTextSelected: { color: '#fff' },
  calendarCellTextBlocked: { color: '#CBD5E1' },
});
