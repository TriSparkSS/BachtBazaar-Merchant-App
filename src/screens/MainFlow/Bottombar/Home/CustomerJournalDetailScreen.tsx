import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import ScreenSafeArea from '../../../../components/ScreenSafeArea';
import ScreenHeader from '../../../../components/ScreenHeader';
import DisplayableImage from '../../../../components/DisplayableImage';
import JournalImageViewer from '../../../../components/JournalImageViewer';
import JournalVoicePlayer from '../../../../components/JournalVoicePlayer';
import { colors } from '../../../../helpers/styles';
import { formatRupee } from '../../../../helpers/currency';
import { useAppContext } from '../../../../context/AppContext';
import { appAlert } from '../../../../services/dialogService';
import { useJournalVoicePlayer } from '../../../../hooks/useJournalVoicePlayer';
import {
  CustomerJournalEntry,
  deleteCustomerJournalEntryRequest,
  fetchCustomerJournalEntryRequest,
  markCustomerJournalPaidRequest,
} from '../../../../services/customerJournalApi';
import {
  formatJournalDate,
  getJournalPrimaryService,
  getPaymentStatusLabel,
  getPaymentStatusStyle,
  JOURNAL_ACCENT,
  JOURNAL_BG,
  resolveJournalMediaUrl,
} from '../../../../helpers/customerJournalUtils';

type RouteParams = {
  entryId: string;
};

const DetailRow = ({ label, value }: { label: string; value: string }) => (
  <View style={styles.detailRow}>
    <Text style={styles.detailLabel}>{label}</Text>
    <Text style={styles.detailValue}>{value}</Text>
  </View>
);

const CustomerJournalDetailScreen = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { authToken } = useAppContext();
  const { stop: stopVoicePlayback } = useJournalVoicePlayer();
  const entryId = (route.params as RouteParams).entryId;
  const [entry, setEntry] = useState<CustomerJournalEntry | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isMarkingPaid, setIsMarkingPaid] = useState(false);
  const [viewerUri, setViewerUri] = useState('');

  const loadEntry = useCallback(async () => {
    if (!authToken || !entryId) return;
    setIsLoading(true);
    try {
      const response = await fetchCustomerJournalEntryRequest(authToken, entryId);
      setEntry(response.data);
    } catch (error: any) {
      appAlert('Could not load entry', error?.message || 'Please try again.');
      navigation.goBack();
    } finally {
      setIsLoading(false);
    }
  }, [authToken, entryId, navigation]);

  useFocusEffect(
    useCallback(() => {
      loadEntry();
      return () => {
        stopVoicePlayback();
      };
    }, [loadEntry, stopVoicePlayback]),
  );

  const handleDelete = async () => {
    if (!authToken || !entryId) return;
    const confirmed = await new Promise<boolean>((resolve) => {
      Alert.alert('Delete entry?', 'This journal entry will be removed permanently.', [
        { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
        { text: 'Delete', style: 'destructive', onPress: () => resolve(true) },
      ]);
    });
    if (!confirmed) return;

    setIsDeleting(true);
    try {
      await deleteCustomerJournalEntryRequest(authToken, entryId);
      navigation.goBack();
    } catch (error: any) {
      appAlert('Delete failed', error?.message || 'Could not delete entry.');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleMarkPaid = async () => {
    if (!authToken || !entryId) return;
    setIsMarkingPaid(true);
    try {
      const response = await markCustomerJournalPaidRequest(authToken, entryId);
      setEntry(response.data);
    } catch (error: any) {
      appAlert('Update failed', error?.message || 'Could not mark as paid.');
    } finally {
      setIsMarkingPaid(false);
    }
  };

  if (isLoading || !entry) {
    return (
      <ScreenSafeArea style={styles.safeArea}>
        <ScreenHeader title="Journal Detail" />
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color={JOURNAL_ACCENT} />
        </View>
      </ScreenSafeArea>
    );
  }

  const paymentStyle = getPaymentStatusStyle(entry.paymentStatus);
  const services = entry.service?.trim()
    ? [entry.service.trim()]
    : (entry.items || []).map((item) => item.title).filter(Boolean);
  const voiceUri = entry.voiceNote ? resolveJournalMediaUrl(entry.voiceNote) : '';

  return (
    <ScreenSafeArea style={styles.safeArea}>
      <ScreenHeader
        title="Journal Detail"
        rightElement={
          <View style={styles.headerActions}>
            <TouchableOpacity
              style={styles.iconBtn}
              onPress={() => navigation.navigate('CustomerJournalFormScreen', { entryId: entry._id })}
            >
              <MaterialCommunityIcons name="pencil-outline" size={20} color="#334155" />
            </TouchableOpacity>
            <TouchableOpacity style={styles.iconBtn} onPress={handleDelete} disabled={isDeleting}>
              {isDeleting ? (
                <ActivityIndicator size="small" color={colors.red} />
              ) : (
                <MaterialCommunityIcons name="trash-can-outline" size={20} color={colors.red} />
              )}
            </TouchableOpacity>
          </View>
        }
      />

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.heroCard}>
          <Text style={styles.customerName}>{entry.customerName}</Text>
          <Text style={styles.heroSub}>{formatJournalDate(entry.visitDate)}</Text>
          <Text style={styles.heroService}>{getJournalPrimaryService(entry)}</Text>
          <View style={styles.heroBottom}>
            <Text style={styles.heroAmount}>{formatRupee(entry.amountCharged)}</Text>
            <View style={[styles.paymentBadge, { backgroundColor: paymentStyle.bg, borderColor: paymentStyle.border }]}>
              <Text style={[styles.paymentBadgeText, { color: paymentStyle.text }]}>
                {getPaymentStatusLabel(entry.paymentStatus)}
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.section}>
          <DetailRow label="Phone" value={entry.phoneNumber || '—'} />
          <DetailRow label="Services" value={services.length ? services.join(', ') : '—'} />
          <DetailRow label="Notes" value={entry.notes?.trim() || '—'} />
        </View>

        {voiceUri ? <JournalVoicePlayer uri={voiceUri} label="Voice Note" /> : null}

        {(entry.images || []).length > 0 ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Photos</Text>
            <Text style={styles.sectionHint}>Tap a photo to view full screen</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.imageRow}>
              {(entry.images || []).map((uri) => {
                const displayUri = resolveJournalMediaUrl(uri);
                return (
                  <TouchableOpacity key={uri} activeOpacity={0.9} onPress={() => setViewerUri(displayUri)}>
                    <DisplayableImage uri={displayUri} style={styles.imagePreview} />
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        ) : null}

        {entry.paymentStatus === 'DUE' ? (
          <TouchableOpacity
            style={[styles.markPaidBtn, isMarkingPaid && styles.markPaidBtnDisabled]}
            activeOpacity={0.85}
            disabled={isMarkingPaid}
            onPress={handleMarkPaid}
          >
            {isMarkingPaid ? (
              <ActivityIndicator size="small" color={colors.white} />
            ) : (
              <>
                <MaterialCommunityIcons name="check-circle-outline" size={18} color={colors.white} />
                <Text style={styles.markPaidText}>Mark Paid</Text>
              </>
            )}
          </TouchableOpacity>
        ) : null}
      </ScrollView>

      <JournalImageViewer visible={Boolean(viewerUri)} uri={viewerUri} onClose={() => setViewerUri('')} />
    </ScreenSafeArea>
  );
};

export default CustomerJournalDetailScreen;

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: JOURNAL_BG,
  },
  loadingWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    padding: 16,
    paddingBottom: 28,
  },
  heroCard: {
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#F1E7C8',
    marginBottom: 12,
  },
  customerName: {
    fontSize: 22,
    fontWeight: '800',
    color: '#0F172A',
  },
  heroSub: {
    marginTop: 4,
    fontSize: 13,
    color: '#64748B',
  },
  heroService: {
    marginTop: 6,
    fontSize: 15,
    fontWeight: '700',
    color: JOURNAL_ACCENT,
  },
  heroBottom: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroAmount: {
    fontSize: 24,
    fontWeight: '800',
    color: '#0F172A',
  },
  paymentBadge: {
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderWidth: 1,
  },
  paymentBadgeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  section: {
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#F1E7C8',
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 4,
  },
  sectionHint: {
    fontSize: 12,
    color: '#94A3B8',
    marginBottom: 10,
  },
  detailRow: {
    marginBottom: 10,
  },
  detailLabel: {
    fontSize: 12,
    color: '#64748B',
    marginBottom: 2,
  },
  detailValue: {
    fontSize: 14,
    color: '#0F172A',
    lineHeight: 20,
  },
  imageRow: {
    gap: 10,
  },
  imagePreview: {
    width: 120,
    height: 120,
    borderRadius: 12,
    backgroundColor: '#E2E8F0',
  },
  markPaidBtn: {
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.darkgreen,
    borderRadius: 12,
    paddingVertical: 14,
  },
  markPaidBtnDisabled: {
    opacity: 0.7,
  },
  markPaidText: {
    color: colors.white,
    fontSize: 15,
    fontWeight: '700',
  },
});
