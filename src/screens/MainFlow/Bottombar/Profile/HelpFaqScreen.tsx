import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useFocusEffect } from '@react-navigation/native';
import ScreenSafeArea from '../../../../components/ScreenSafeArea';
import ScreenHeader from '../../../../components/ScreenHeader';
import { colors } from '../../../../helpers/styles';
import { useAppContext } from '../../../../context/AppContext';
import { appAlert } from '../../../../services/dialogService';
import { formatLegalHtmlContent } from '../../../../helpers/legalContentUtils';
import { fetchFaqByIdRequest, fetchMerchantFaqsRequest, MerchantFaq } from '../../../../services/supportApi';

const HelpFaqScreen = () => {
  const { authToken } = useAppContext();
  const [faqs, setFaqs] = useState<MerchantFaq[]>([]);
  const [expandedFaqId, setExpandedFaqId] = useState('');
  const [faqDetails, setFaqDetails] = useState<Record<string, MerchantFaq>>({});
  const [loadingFaqId, setLoadingFaqId] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadFaqs = useCallback(
    async (isPullToRefresh = false) => {
      if (!authToken) {
        setIsLoading(false);
        return;
      }

      try {
        if (isPullToRefresh) setRefreshing(true);
        else setIsLoading(true);
        const response = await fetchMerchantFaqsRequest(authToken);
        setFaqs(response.data || []);
      } catch (error: any) {
        appAlert('FAQ', error?.message || 'Unable to load FAQs right now.');
        setFaqs([]);
      } finally {
        setIsLoading(false);
        setRefreshing(false);
      }
    },
    [authToken],
  );

  useFocusEffect(
    useCallback(() => {
      loadFaqs();
    }, [loadFaqs]),
  );

  const handleToggleFaq = async (faq: MerchantFaq) => {
    const faqId = faq._id;
    if (!faqId) return;

    if (expandedFaqId === faqId) {
      setExpandedFaqId('');
      return;
    }

    setExpandedFaqId(faqId);

    const cached = faqDetails[faqId];
    if (cached?.answer || faq.answer) {
      if (!cached && faq.answer) {
        setFaqDetails((prev) => ({ ...prev, [faqId]: faq }));
      }
      return;
    }

    if (!authToken) return;

    try {
      setLoadingFaqId(faqId);
      const detail = await fetchFaqByIdRequest(authToken, faqId);
      setFaqDetails((prev) => ({ ...prev, [faqId]: detail }));
    } catch (error: any) {
      appAlert('FAQ', error?.message || 'Unable to load this answer.');
      setExpandedFaqId('');
    } finally {
      setLoadingFaqId('');
    }
  };

  return (
    <ScreenSafeArea style={styles.container}>
      <ScreenHeader title="FAQ" subtitle="Frequently asked merchant questions" />

      {isLoading ? (
        <View style={styles.centerWrap}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={faqs}
          keyExtractor={(item) => item._id}
          contentContainerStyle={faqs.length === 0 ? styles.emptyList : styles.listContent}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => loadFaqs(true)} colors={[colors.primary]} />
          }
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <MaterialCommunityIcons name="frequently-asked-questions" size={40} color="#94A3B8" />
              <Text style={styles.emptyTitle}>No FAQs available yet</Text>
            </View>
          }
          renderItem={({ item }) => {
            const isExpanded = expandedFaqId === item._id;
            const answerSource = faqDetails[item._id] || item;
            const answerText = formatLegalHtmlContent(answerSource.answer || '');

            return (
              <View style={styles.card}>
                <TouchableOpacity style={styles.faqHeader} activeOpacity={0.85} onPress={() => handleToggleFaq(item)}>
                  <View style={styles.faqIconWrap}>
                    <MaterialCommunityIcons name="help-circle-outline" size={20} color={colors.primary} />
                  </View>
                  <Text style={styles.faqQuestion}>{item.question}</Text>
                  <MaterialCommunityIcons name={isExpanded ? 'chevron-up' : 'chevron-down'} size={20} color="#64748B" />
                </TouchableOpacity>

                {isExpanded ? (
                  <View style={styles.faqAnswerWrap}>
                    {loadingFaqId === item._id ? (
                      <ActivityIndicator size="small" color={colors.primary} />
                    ) : (
                      <Text style={styles.faqAnswer}>{answerText || 'No answer available.'}</Text>
                    )}
                  </View>
                ) : null}
              </View>
            );
          }}
        />
      )}
    </ScreenSafeArea>
  );
};

export default HelpFaqScreen;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  centerWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  listContent: { padding: 14, paddingBottom: 24, gap: 10 },
  emptyList: { flexGrow: 1, padding: 14 },
  emptyState: { alignItems: 'center', gap: 8, paddingVertical: 48 },
  emptyTitle: { fontSize: 15, fontWeight: '700', color: '#64748B' },
  card: {
    backgroundColor: '#fff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
  },
  faqHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14 },
  faqIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  faqQuestion: { flex: 1, fontSize: 14, fontWeight: '700', color: '#0F172A', lineHeight: 20 },
  faqAnswerWrap: {
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    paddingHorizontal: 14,
    paddingBottom: 14,
    paddingTop: 10,
  },
  faqAnswer: { fontSize: 13, lineHeight: 20, color: '#475569' },
});
