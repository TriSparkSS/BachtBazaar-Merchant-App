import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import ScreenSafeArea from '../../../../components/ScreenSafeArea';
import ScreenHeader from '../../../../components/ScreenHeader';
import { colors } from '../../../../helpers/styles';
import { formatRupee } from '../../../../helpers/currency';
import { useAppContext } from '../../../../context/AppContext';
import { appAlert } from '../../../../services/dialogService';
import {
  CustomerJournalEntry,
  fetchCustomerJournalListRequest,
  JournalFinancialSummary,
  JournalPaymentStatus,
  markCustomerJournalPaidRequest,
} from '../../../../services/customerJournalApi';
import {
  buildJournalListStats,
  formatJournalDate,
  getJournalInitials,
  getJournalPrimaryService,
  getPaymentStatusLabel,
  getPaymentStatusStyle,
  isRepeatCustomer,
  JOURNAL_ACCENT,
  JOURNAL_BG,
  JOURNAL_CARD_BORDER,
} from '../../../../helpers/customerJournalUtils';

type PaymentFilter = 'ALL' | JournalPaymentStatus;

const PAYMENT_FILTERS: Array<{ id: PaymentFilter; label: string }> = [
  { id: 'ALL', label: 'All' },
  { id: 'PAID', label: 'Paid' },
  { id: 'DUE', label: 'Due' },
  { id: 'UPI', label: 'UPI' },
  { id: 'CASH', label: 'Cash' },
];

const SummaryRow = ({
  totalCustomers,
  totalEarnings,
  dueAmount,
  repeatCustomers,
}: {
  totalCustomers: number;
  totalEarnings: number;
  dueAmount: number;
  repeatCustomers: number;
}) => (
  <View style={styles.summaryRow}>
    <View style={styles.summaryItem}>
      <Text style={styles.summaryValue}>{totalCustomers}</Text>
      <Text style={styles.summaryLabel}>Total Customers</Text>
    </View>
    <View style={styles.summaryItem}>
      <Text style={styles.summaryValue}>{formatRupee(totalEarnings)}</Text>
      <Text style={styles.summaryLabel}>Total Earnings</Text>
    </View>
    <View style={styles.summaryItem}>
      <Text style={[styles.summaryValue, dueAmount > 0 && styles.summaryDue]}>{formatRupee(dueAmount)}</Text>
      <Text style={styles.summaryLabel}>Due Amount</Text>
    </View>
    <View style={styles.summaryItem}>
      <Text style={styles.summaryValue}>{repeatCustomers}</Text>
      <Text style={styles.summaryLabel}>Repeat Customers</Text>
    </View>
  </View>
);

const JournalCard = ({
  entry,
  allEntries,
  onPress,
  onMarkPaid,
  isUpdating,
}: {
  entry: CustomerJournalEntry;
  allEntries: CustomerJournalEntry[];
  onPress: () => void;
  onMarkPaid: () => void;
  isUpdating: boolean;
}) => {
  const paymentStyle = getPaymentStatusStyle(entry.paymentStatus);
  const repeat = isRepeatCustomer(entry, allEntries);
  const service = getJournalPrimaryService(entry);

  return (
    <TouchableOpacity style={styles.card} activeOpacity={0.92} onPress={onPress}>
      <View style={styles.cardAccent} />
      <View style={styles.cardBody}>
        <View style={styles.cardTop}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{getJournalInitials(entry.customerName)}</Text>
          </View>
          <View style={styles.cardInfo}>
            <Text style={styles.cardName}>{entry.customerName}</Text>
            <Text style={styles.cardMeta}>{formatJournalDate(entry.visitDate)}</Text>
            <Text style={styles.cardService}>{service}</Text>
          </View>
          <View style={styles.cardBadges}>
            {repeat ? (
              <View style={styles.repeatBadge}>
                <Text style={styles.repeatBadgeText}>Repeat</Text>
              </View>
            ) : null}
            {entry.voiceNote ? (
              <MaterialCommunityIcons name="microphone" size={16} color={JOURNAL_ACCENT} style={styles.voiceIcon} />
            ) : null}
          </View>
        </View>

        <View style={styles.cardDivider} />

        <View style={styles.cardBottom}>
          <Text style={styles.cardAmount}>{formatRupee(entry.amountCharged)}</Text>
          <View style={[styles.paymentBadge, { backgroundColor: paymentStyle.bg, borderColor: paymentStyle.border }]}>
            <Text style={[styles.paymentBadgeText, { color: paymentStyle.text }]}>
              {getPaymentStatusLabel(entry.paymentStatus)}
            </Text>
          </View>
        </View>

        {entry.notes?.trim() ? (
          <Text style={styles.cardNotes} numberOfLines={2}>
            {entry.notes.trim()}
          </Text>
        ) : null}

        {entry.paymentStatus === 'DUE' ? (
          <TouchableOpacity
            style={[styles.markPaidBtn, isUpdating && styles.markPaidBtnDisabled]}
            activeOpacity={0.85}
            disabled={isUpdating}
            onPress={(event) => {
              event.stopPropagation?.();
              onMarkPaid();
            }}
          >
            {isUpdating ? (
              <ActivityIndicator size="small" color={colors.white} />
            ) : (
              <>
                <MaterialCommunityIcons name="check-circle-outline" size={16} color={colors.white} />
                <Text style={styles.markPaidText}>Mark Paid</Text>
              </>
            )}
          </TouchableOpacity>
        ) : null}
      </View>
    </TouchableOpacity>
  );
};

const CustomerJournalListScreen = () => {
  const navigation = useNavigation<any>();
  const { authToken } = useAppContext();
  const [entries, setEntries] = useState<CustomerJournalEntry[]>([]);
  const [summary, setSummary] = useState<JournalFinancialSummary | null>(null);
  const [search, setSearch] = useState('');
  const [paymentFilter, setPaymentFilter] = useState<PaymentFilter>('ALL');
  const [showFilterModal, setShowFilterModal] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [markingPaidId, setMarkingPaidId] = useState('');

  const loadEntries = useCallback(
    async (refresh = false) => {
      if (!authToken) return;
      if (refresh) {
        setIsRefreshing(true);
      } else {
        setIsLoading(true);
      }
      try {
        const response = await fetchCustomerJournalListRequest(authToken);
        setEntries(response.data || []);
        setSummary(response.financialSummary || null);
      } catch (error: any) {
        appAlert('Could not load journal', error?.message || 'Please try again.');
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [authToken],
  );

  useFocusEffect(
    useCallback(() => {
      loadEntries(true);
    }, [loadEntries]),
  );

  const filteredEntries = useMemo(() => {
    const query = search.trim().toLowerCase();
    return entries.filter((entry) => {
      const matchesSearch =
        !query ||
        entry.customerName.toLowerCase().includes(query) ||
        (entry.phoneNumber || '').toLowerCase().includes(query);
      const matchesPayment = paymentFilter === 'ALL' || entry.paymentStatus === paymentFilter;
      return matchesSearch && matchesPayment;
    });
  }, [entries, paymentFilter, search]);

  const stats = useMemo(() => buildJournalListStats(entries, summary || undefined), [entries, summary]);

  const handleMarkPaid = async (entryId: string) => {
    if (!authToken) return;
    setMarkingPaidId(entryId);
    try {
      await markCustomerJournalPaidRequest(authToken, entryId);
      setEntries((prev) =>
        prev.map((entry) => (entry._id === entryId ? { ...entry, paymentStatus: 'PAID' } : entry)),
      );
    } catch (error: any) {
      appAlert('Update failed', error?.message || 'Could not mark as paid.');
    } finally {
      setMarkingPaidId('');
    }
  };

  return (
    <ScreenSafeArea style={styles.safeArea}>
      <ScreenHeader
        title="Customer Journal 📒"
        subtitle="Record & track customer visits"
        rightElement={
          <TouchableOpacity
            style={styles.addBtn}
            activeOpacity={0.85}
            onPress={() => navigation.navigate('CustomerJournalFormScreen')}
          >
            <MaterialCommunityIcons name="plus" size={22} color={colors.white} />
          </TouchableOpacity>
        }
      />

      <FlatList
        data={filteredEntries}
        keyExtractor={(item) => item._id}
        contentContainerStyle={styles.listContent}
        refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={() => loadEntries(true)} tintColor={JOURNAL_ACCENT} />}
        ListHeaderComponent={
          <>
            <SummaryRow {...stats} />
            <View style={styles.searchRow}>
              <View style={styles.searchBox}>
                <MaterialCommunityIcons name="magnify" size={20} color="#94A3B8" />
                <TextInput
                  value={search}
                  onChangeText={setSearch}
                  placeholder="Search by name or phone..."
                  placeholderTextColor="#94A3B8"
                  style={styles.searchInput}
                  returnKeyType="search"
                />
              </View>
              <TouchableOpacity style={styles.filterBtn} activeOpacity={0.85} onPress={() => setShowFilterModal(true)}>
                <MaterialCommunityIcons name="filter-variant" size={20} color="#334155" />
              </TouchableOpacity>
            </View>
            {paymentFilter !== 'ALL' ? (
              <View style={styles.activeFilterChip}>
                <Text style={styles.activeFilterText}>{getPaymentStatusLabel(paymentFilter)}</Text>
                <TouchableOpacity onPress={() => setPaymentFilter('ALL')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                  <MaterialCommunityIcons name="close" size={14} color="#64748B" />
                </TouchableOpacity>
              </View>
            ) : null}
          </>
        }
        renderItem={({ item }) => (
          <JournalCard
            entry={item}
            allEntries={entries}
            onPress={() => navigation.navigate('CustomerJournalDetailScreen', { entryId: item._id })}
            onMarkPaid={() => handleMarkPaid(item._id)}
            isUpdating={markingPaidId === item._id}
          />
        )}
        ListEmptyComponent={
          isLoading ? (
            <View style={styles.emptyWrap}>
              <ActivityIndicator size="large" color={JOURNAL_ACCENT} />
            </View>
          ) : (
            <View style={styles.emptyWrap}>
              <MaterialCommunityIcons name="notebook-outline" size={48} color="#CBD5E1" />
              <Text style={styles.emptyTitle}>No journal entries yet</Text>
              <Text style={styles.emptySub}>Tap + to record your first customer visit.</Text>
            </View>
          )
        }
      />

      <Modal visible={showFilterModal} transparent animationType="fade" onRequestClose={() => setShowFilterModal(false)}>
        <TouchableOpacity style={styles.modalBackdrop} activeOpacity={1} onPress={() => setShowFilterModal(false)}>
          <View style={styles.filterSheet}>
            <Text style={styles.filterTitle}>Filter by payment</Text>
            {PAYMENT_FILTERS.map((filter) => (
              <TouchableOpacity
                key={filter.id}
                style={[styles.filterOption, paymentFilter === filter.id && styles.filterOptionActive]}
                onPress={() => {
                  setPaymentFilter(filter.id);
                  setShowFilterModal(false);
                }}
              >
                <Text style={[styles.filterOptionText, paymentFilter === filter.id && styles.filterOptionTextActive]}>
                  {filter.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </TouchableOpacity>
      </Modal>
    </ScreenSafeArea>
  );
};

export default CustomerJournalListScreen;

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: JOURNAL_BG,
  },
  addBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: JOURNAL_ACCENT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 24,
    flexGrow: 1,
  },
  summaryRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 14,
  },
  summaryItem: {
    width: '48%',
    backgroundColor: colors.white,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#F1E7C8',
  },
  summaryValue: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
  },
  summaryDue: {
    color: colors.red,
  },
  summaryLabel: {
    marginTop: 4,
    fontSize: 11,
    color: '#64748B',
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.white,
    borderRadius: 14,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    minHeight: 46,
  },
  searchInput: {
    flex: 1,
    marginLeft: 8,
    fontSize: 14,
    color: '#0F172A',
    paddingVertical: 8,
  },
  filterBtn: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  activeFilterChip: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFEDD5',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginBottom: 10,
  },
  activeFilterText: {
    fontSize: 12,
    color: '#C2410C',
    fontWeight: '600',
  },
  card: {
    flexDirection: 'row',
    backgroundColor: colors.white,
    borderRadius: 16,
    marginBottom: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#F1E7C8',
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  cardAccent: {
    width: 4,
    backgroundColor: JOURNAL_CARD_BORDER,
  },
  cardBody: {
    flex: 1,
    padding: 14,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  avatarText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#475569',
  },
  cardInfo: {
    flex: 1,
  },
  cardName: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  cardMeta: {
    marginTop: 2,
    fontSize: 12,
    color: '#64748B',
  },
  cardService: {
    marginTop: 2,
    fontSize: 13,
    fontWeight: '600',
    color: JOURNAL_ACCENT,
  },
  cardBadges: {
    alignItems: 'flex-end',
    gap: 4,
  },
  repeatBadge: {
    backgroundColor: '#DBEAFE',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  repeatBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#1D4ED8',
  },
  voiceIcon: {
    marginTop: 2,
  },
  cardDivider: {
    height: 1,
    backgroundColor: '#F1F5F9',
    marginVertical: 10,
  },
  cardBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cardAmount: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
  },
  paymentBadge: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: 1,
  },
  paymentBadgeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  cardNotes: {
    marginTop: 10,
    fontSize: 13,
    color: '#64748B',
    lineHeight: 18,
  },
  markPaidBtn: {
    marginTop: 12,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.darkgreen,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  markPaidBtnDisabled: {
    opacity: 0.7,
  },
  markPaidText: {
    color: colors.white,
    fontSize: 13,
    fontWeight: '700',
  },
  emptyWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 48,
    gap: 8,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#334155',
  },
  emptySub: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.35)',
    justifyContent: 'flex-end',
  },
  filterSheet: {
    backgroundColor: colors.white,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 28,
  },
  filterTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 10,
  },
  filterOption: {
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  filterOptionActive: {
    backgroundColor: '#FFF7ED',
    marginHorizontal: -8,
    paddingHorizontal: 8,
    borderRadius: 10,
  },
  filterOptionText: {
    fontSize: 15,
    color: '#334155',
  },
  filterOptionTextActive: {
    color: JOURNAL_ACCENT,
    fontWeight: '700',
  },
});
