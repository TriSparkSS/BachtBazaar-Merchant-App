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
import { useAppContext } from '../../../../context/AppContext';
import { formatLegalHtmlContent } from '../../../../helpers/legalContentUtils';
import { appAlert } from '../../../../services/dialogService';
import { fetchHelpArticleBySlugRequest, HelpArticle } from '../../../../services/supportApi';

type RouteParams = {
  slug: string;
  title?: string;
};

const HelpArticleDetailScreen = () => {
  const route = useRoute<any>();
  const { authToken } = useAppContext();
  const { slug, title: routeTitle } = (route.params || {}) as RouteParams;

  const [article, setArticle] = useState<HelpArticle | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const loadArticle = useCallback(
    async (refresh = false) => {
      if (!authToken || !slug) {
        setIsLoading(false);
        return;
      }

      try {
        if (refresh) setIsRefreshing(true);
        else setIsLoading(true);
        const data = await fetchHelpArticleBySlugRequest(authToken, slug);
        setArticle(data);
      } catch (error: any) {
        appAlert('Help article', error?.message || 'Unable to load this article.');
        setArticle(null);
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [authToken, slug],
  );

  useEffect(() => {
    loadArticle(false);
  }, [loadArticle]);

  const formattedContent = useMemo(
    () => formatLegalHtmlContent(article?.content || article?.summary || article?.description || ''),
    [article?.content, article?.summary, article?.description],
  );

  return (
    <ScreenSafeArea style={styles.container}>
      <ScreenHeader title={routeTitle || article?.title || 'Help Article'} subtitle="Merchant help guide" />

      {isLoading ? (
        <View style={styles.centerWrap}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.content}
          refreshControl={
            <RefreshControl refreshing={isRefreshing} onRefresh={() => loadArticle(true)} colors={[colors.primary]} />
          }
          showsVerticalScrollIndicator={false}
        >
          {formattedContent ? (
            <Text style={styles.bodyText}>{formattedContent}</Text>
          ) : (
            <View style={styles.emptyWrap}>
              <Text style={styles.emptyText}>No content available for this article.</Text>
            </View>
          )}
        </ScrollView>
      )}
    </ScreenSafeArea>
  );
};

export default HelpArticleDetailScreen;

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
