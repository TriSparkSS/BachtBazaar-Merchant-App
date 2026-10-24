import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Linking,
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
import { fetchMerchantFaqsRequest, MerchantFaq } from '../../../../services/supportApi';

const hasVideoUrl = (faq: MerchantFaq) => Boolean(String(faq.videoUrl || '').trim());

const HelpVideoTutorialsScreen = () => {
  const { authToken } = useAppContext();
  const [faqs, setFaqs] = useState<MerchantFaq[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [openingId, setOpeningId] = useState('');

  const loadVideos = useCallback(
    async (isPullToRefresh = false) => {
      if (!authToken) {
        setIsLoading(false);
        return;
      }

      try {
        if (isPullToRefresh) setRefreshing(true);
        else setIsLoading(true);
        const response = await fetchMerchantFaqsRequest(authToken);
        setFaqs((response.data || []).filter(hasVideoUrl));
      } catch (error: any) {
        appAlert('Video tutorials', error?.message || 'Unable to load video tutorials right now.');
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
      loadVideos();
    }, [loadVideos]),
  );

  const videoItems = useMemo(() => faqs.filter(hasVideoUrl), [faqs]);

  const handleOpenVideo = async (faq: MerchantFaq) => {
    const url = String(faq.videoUrl || '').trim();
    if (!url) {
      appAlert('Video tutorial', 'Video link is not available for this item.');
      return;
    }

    try {
      setOpeningId(faq._id);
      const canOpen = await Linking.canOpenURL(url);
      if (!canOpen) {
        throw new Error('Unable to open this video link.');
      }
      await Linking.openURL(url);
    } catch (error: any) {
      appAlert('Video tutorial', error?.message || 'Unable to open video link.');
    } finally {
      setOpeningId('');
    }
  };

  return (
    <ScreenSafeArea style={styles.container}>
      <ScreenHeader title="Video Tutorials" subtitle="Watch merchant help videos" />

      {isLoading ? (
        <View style={styles.centerWrap}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={videoItems}
          keyExtractor={(item) => item._id}
          contentContainerStyle={videoItems.length === 0 ? styles.emptyList : styles.listContent}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => loadVideos(true)} colors={[colors.primary]} />
          }
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <MaterialCommunityIcons name="play-circle-outline" size={40} color="#94A3B8" />
              <Text style={styles.emptyTitle}>No video tutorials yet</Text>
              <Text style={styles.emptySub}>Videos linked to FAQs will appear here.</Text>
            </View>
          }
          renderItem={({ item }) => {
            const isOpening = openingId === item._id;

            return (
              <TouchableOpacity
                style={styles.card}
                activeOpacity={0.9}
                onPress={() => handleOpenVideo(item)}
                disabled={isOpening}
              >
                <View style={styles.thumbWrap}>
                  <MaterialCommunityIcons name="play-circle" size={34} color="#DC2626" />
                </View>
                <View style={styles.body}>
                  <Text style={styles.title}>{item.question}</Text>
                  {item.videoDuration ? (
                    <Text style={styles.duration}>{item.videoDuration}</Text>
                  ) : null}
                  <View style={styles.linkRow}>
                    {isOpening ? (
                      <ActivityIndicator size="small" color={colors.primary} />
                    ) : (
                      <>
                        <MaterialCommunityIcons name="link-variant" size={14} color={colors.primary} />
                        <Text style={styles.linkText} numberOfLines={1}>
                          {item.videoUrl}
                        </Text>
                      </>
                    )}
                  </View>
                </View>
                <MaterialCommunityIcons name="open-in-new" size={18} color="#94A3B8" />
              </TouchableOpacity>
            );
          }}
        />
      )}
    </ScreenSafeArea>
  );
};

export default HelpVideoTutorialsScreen;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  centerWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  listContent: { padding: 14, paddingBottom: 24, gap: 10 },
  emptyList: { flexGrow: 1, padding: 14 },
  emptyState: { alignItems: 'center', gap: 8, paddingVertical: 48 },
  emptyTitle: { fontSize: 15, fontWeight: '700', color: '#64748B' },
  emptySub: { fontSize: 13, color: '#94A3B8', textAlign: 'center' },
  card: {
    backgroundColor: '#fff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  thumbWrap: {
    width: 56,
    height: 56,
    borderRadius: 14,
    backgroundColor: '#FEF2F2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { flex: 1, gap: 4 },
  title: { fontSize: 14, fontWeight: '800', color: '#0F172A', lineHeight: 20 },
  duration: { fontSize: 12, color: '#64748B', fontWeight: '600' },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  linkText: { flex: 1, fontSize: 11, color: colors.primary, fontWeight: '600' },
});
