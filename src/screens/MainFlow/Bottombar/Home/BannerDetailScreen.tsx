import React, { useMemo } from 'react';
import {
  Image,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useNavigation, useRoute } from '@react-navigation/native';
import { colors, safeTop } from '../../../../helpers/styles';
import { MerchantOffer } from '../../../../services/merchantApi';

const resolveOfferTypeLabel = (offerType: MerchantOffer['offer_type_id']) => {
  if (!offerType) return 'Offer';
  if (typeof offerType === 'string') return offerType;
  return offerType.label || offerType.value || offerType._id || 'Offer';
};

const formatDateLabel = (value?: string) => {
  if (!value) return '-';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

const resolveImageUri = (thumbnail?: string) => {
  if (!thumbnail) return '';
  if (thumbnail.startsWith('http')) return thumbnail;
  return `https://bachatbazaar.tech${thumbnail}`;
};

const BannerDetailScreen = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const banner = route?.params?.banner as MerchantOffer | undefined;

  const thumbnailUri = useMemo(() => resolveImageUri(banner?.thumbnail), [banner?.thumbnail]);
  const dateRange = useMemo(() => {
    const start = formatDateLabel(banner?.start_date);
    const end = formatDateLabel(banner?.end_date);
    return `${start} - ${end}`;
  }, [banner?.start_date, banner?.end_date]);

  if (!banner) {
    return (
      <SafeAreaView style={[styles.container, { paddingTop: safeTop }]}> 
        <View style={styles.centerWrap}>
          <Text style={styles.emptyText}>Banner details not found.</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { paddingTop: safeTop }]}> 
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <MaterialCommunityIcons name="arrow-left" size={22} color="#0F172A" />
        </TouchableOpacity>
        <Text style={styles.title}>Banner Detail</Text>
        <View style={{ width: 36 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {thumbnailUri ? (
          <Image source={{ uri: thumbnailUri }} style={styles.bannerImage} />
        ) : (
          <View style={[styles.bannerImage, styles.bannerPlaceholder]}>
            <MaterialCommunityIcons name="image-outline" size={34} color="#94A3B8" />
          </View>
        )}

        <View style={styles.mainCard}>
          <Text style={styles.offerTitle}>{banner.title || 'Untitled Offer'}</Text>
          <Text style={styles.offerDescription}>{banner.description || 'No description available.'}</Text>

          <View style={styles.infoGrid}>
            <InfoPill icon="tag-outline" label="Type" value={resolveOfferTypeLabel(banner.offer_type_id)} />
            <InfoPill icon="calendar-range" label="Display" value={(banner.display_type || 'calendar').toUpperCase()} />
            <InfoPill icon="percent-outline" label="Discount" value={`${banner.discount_percentage || 0}%`} />
            <InfoPill icon="ticket-confirmation-outline" label="Winners" value={`${banner.number_of_winners || 0}`} />
            <InfoPill icon="cash" label="Min Purchase" value={`₹ ${banner.minimum_purchase_amount || 0}`} />
            <InfoPill icon="clock-outline" label="Date Range" value={dateRange} full />
          </View>
        </View>

        <View style={styles.statusCard}>
          <Text style={styles.statusTitle}>Status</Text>
          <View style={styles.statusRow}>
            <View style={[styles.statusDot, banner.is_active ? styles.statusActive : styles.statusInactive]} />
            <Text style={styles.statusText}>{banner.is_active ? 'Active campaign' : 'Inactive campaign'}</Text>
          </View>
          <Text style={styles.metaText}>Created: {formatDateLabel(banner.createdAt)}</Text>
          <Text style={styles.metaText}>Updated: {formatDateLabel(banner.updatedAt)}</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const InfoPill = ({ icon, label, value, full = false }: { icon: string; label: string; value: string; full?: boolean }) => (
  <View style={[styles.infoPill, full && styles.infoPillFull]}>
    <View style={styles.infoLabelRow}>
      <MaterialCommunityIcons name={icon as any} size={13} color="#FF6B35" />
      <Text style={styles.infoLabel}>{label}</Text>
    </View>
    <Text style={styles.infoValue}>{value}</Text>
  </View>
);

export default BannerDetailScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  centerWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: {
    color: '#64748B',
    fontSize: 14,
    fontWeight: '600',
  },
  header: {
    height: 56,
    paddingHorizontal: 14,
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
  },
  content: {
    padding: 14,
    paddingBottom: 36,
    gap: 12,
  },
  bannerImage: {
    width: '100%',
    height: 220,
    borderRadius: 16,
    backgroundColor: '#E2E8F0',
  },
  bannerPlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  mainCard: {
    borderRadius: 16,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
    gap: 10,
  },
  offerTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0F172A',
  },
  offerDescription: {
    fontSize: 13,
    lineHeight: 19,
    color: '#64748B',
  },
  infoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  infoPill: {
    width: '48.5%',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    padding: 10,
    gap: 4,
  },
  infoPillFull: {
    width: '100%',
  },
  infoLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  infoLabel: {
    fontSize: 10,
    color: '#64748B',
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  infoValue: {
    fontSize: 13,
    color: '#0F172A',
    fontWeight: '700',
  },
  statusCard: {
    borderRadius: 16,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
    gap: 6,
  },
  statusTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  statusDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  statusActive: {
    backgroundColor: '#16A34A',
  },
  statusInactive: {
    backgroundColor: '#EF4444',
  },
  statusText: {
    fontSize: 13,
    color: '#334155',
    fontWeight: '700',
  },
  metaText: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '600',
  },
});
