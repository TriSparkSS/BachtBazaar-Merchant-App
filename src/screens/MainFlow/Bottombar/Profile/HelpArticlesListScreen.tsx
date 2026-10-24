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
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import ScreenSafeArea from '../../../../components/ScreenSafeArea';
import ScreenHeader from '../../../../components/ScreenHeader';
import { colors } from '../../../../helpers/styles';
import { useAppContext } from '../../../../context/AppContext';
import { appAlert } from '../../../../services/dialogService';
import { formatLegalHtmlContent } from '../../../../helpers/legalContentUtils';
import { fetchMerchantHelpArticlesRequest, HelpArticle } from '../../../../services/supportApi';

const HelpArticlesListScreen = () => {
  const navigation = useNavigation<any>();
  const { authToken } = useAppContext();
  const [articles, setArticles] = useState<HelpArticle[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadArticles = useCallback(
    async (isPullToRefresh = false) => {
      if (!authToken) {
        setIsLoading(false);
        return;
      }

      try {
        if (isPullToRefresh) setRefreshing(true);
        else setIsLoading(true);
        const response = await fetchMerchantHelpArticlesRequest(authToken);
        setArticles(response.data || []);
      } catch (error: any) {
        appAlert('Help articles', error?.message || 'Unable to load help articles right now.');
        setArticles([]);
      } finally {
        setIsLoading(false);
        setRefreshing(false);
      }
    },
    [authToken],
  );

  useFocusEffect(
    useCallback(() => {
      loadArticles();
    }, [loadArticles]),
  );

  return (
    <ScreenSafeArea style={styles.container}>
      <ScreenHeader title="Help Articles" subtitle="Guides for merchant operations" />

      {isLoading ? (
        <View style={styles.centerWrap}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={articles}
          keyExtractor={(item) => item._id}
          contentContainerStyle={articles.length === 0 ? styles.emptyList : styles.listContent}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => loadArticles(true)} colors={[colors.primary]} />
          }
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <MaterialCommunityIcons name="book-open-page-variant-outline" size={40} color="#94A3B8" />
              <Text style={styles.emptyTitle}>No help articles yet</Text>
            </View>
          }
          renderItem={({ item }) => (
            <TouchableOpacity
              style={styles.card}
              activeOpacity={0.9}
              onPress={() => {
                if (!item.slug) {
                  appAlert('Help article', 'This article is missing a link slug.');
                  return;
                }
                navigation.navigate('HelpArticleDetailScreen', {
                  slug: item.slug,
                  title: item.title,
                });
              }}
            >
              <View style={styles.articleIconWrap}>
                <MaterialCommunityIcons name="file-document-outline" size={20} color="#2563EB" />
              </View>
              <View style={styles.articleBody}>
                <Text style={styles.articleTitle}>{item.title}</Text>
                {item.summary || item.description ? (
                  <Text style={styles.articleSummary} numberOfLines={2}>
                    {formatLegalHtmlContent(item.summary || item.description || '')}
                  </Text>
                ) : null}
              </View>
              <MaterialCommunityIcons name="chevron-right" size={20} color="#94A3B8" />
            </TouchableOpacity>
          )}
        />
      )}
    </ScreenSafeArea>
  );
};

export default HelpArticlesListScreen;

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
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  articleIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  articleBody: { flex: 1, gap: 4 },
  articleTitle: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
  articleSummary: { fontSize: 12, color: '#64748B', lineHeight: 17 },
});
