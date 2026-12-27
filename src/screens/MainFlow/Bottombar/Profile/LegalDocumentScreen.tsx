import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRoute } from '@react-navigation/native';
import ScreenSafeArea from '../../../../components/ScreenSafeArea';
import ScreenHeader from '../../../../components/ScreenHeader';
import { colors } from '../../../../helpers/styles';
import { formatLegalHtmlContent } from '../../../../helpers/legalContentUtils';
import { fetchLegalDocumentBySlugRequest, LegalDocument } from '../../../../services/legalApi';
import { appAlert } from '../../../../services/dialogService';

type RouteParams = {
  slug: string;
  title?: string;
};

const LegalDocumentScreen = () => {
  const route = useRoute<any>();
  const { slug, title: routeTitle } = (route.params || {}) as RouteParams;

  const [document, setDocument] = useState<LegalDocument | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const loadDocument = useCallback(
    async (refresh = false) => {
      if (!slug) {
        setIsLoading(false);
        return;
      }

      try {
        if (refresh) setIsRefreshing(true);
        else setIsLoading(true);
        const doc = await fetchLegalDocumentBySlugRequest(slug);
        setDocument(doc);
      } catch (error: any) {
        appAlert('Unable to load document', error?.message || 'Please try again later.');
        setDocument(null);
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [slug],
  );

  useEffect(() => {
    loadDocument(false);
  }, [loadDocument]);

  const formattedContent = useMemo(
    () => formatLegalHtmlContent(document?.content || ''),
    [document?.content],
  );

  const headerTitle = routeTitle || document?.title || 'Legal Document';

  return (
    <ScreenSafeArea style={styles.container}>
      <ScreenHeader title={headerTitle} subtitle="NearEt Merchant legal information" />

      {isLoading ? (
        <View style={styles.centerWrap}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.content}
          refreshControl={
            <RefreshControl refreshing={isRefreshing} onRefresh={() => loadDocument(true)} colors={[colors.primary]} />
          }
          showsVerticalScrollIndicator={false}
        >
          {formattedContent ? (
            <Text style={styles.bodyText}>{formattedContent}</Text>
          ) : (
            <View style={styles.emptyWrap}>
              <Text style={styles.emptyText}>No content available for this document.</Text>
            </View>
          )}
        </ScrollView>
      )}
    </ScreenSafeArea>
  );
};

export default LegalDocumentScreen;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  centerWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  content: { padding: 16, paddingBottom: 32 },
  bodyText: {
    fontSize: 14,
    lineHeight: 22,
    color: '#334155',
    backgroundColor: '#fff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
  },
  emptyWrap: { paddingVertical: 48, alignItems: 'center' },
  emptyText: { fontSize: 14, color: '#64748B', fontWeight: '600' },
});
