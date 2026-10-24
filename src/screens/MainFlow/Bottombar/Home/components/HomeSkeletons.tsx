import React from 'react';
import { Dimensions, StyleSheet, View } from 'react-native';
import { Shimmer } from '../../../../../components/Shimmer';

const { width } = Dimensions.get('window');
const METRIC_WIDTH = (width - 48) / 2;

export const MetricsGridSkeleton = () => (
  <View style={styles.metricsGrid}>
    {[0, 1, 2, 3].map((key) => (
      <View key={key} style={styles.metricCard}>
        <View style={styles.metricTop}>
          <Shimmer width={34} height={34} borderRadius={10} />
          <Shimmer width={36} height={12} borderRadius={6} />
        </View>
        <Shimmer width={56} height={22} borderRadius={6} style={styles.metricValue} />
        <Shimmer width="72%" height={11} borderRadius={6} />
      </View>
    ))}
  </View>
);

export const ProgressRewardsSkeleton = () => (
  <View style={styles.progressCard}>
    <View style={styles.progressHeader}>
      <Shimmer width={120} height={14} borderRadius={6} />
      <Shimmer width={72} height={28} borderRadius={999} />
    </View>
    {[0, 1, 2].map((key) => (
      <View key={key} style={styles.progressRow}>
        <Shimmer width={36} height={36} borderRadius={10} />
        <View style={styles.progressRowBody}>
          <Shimmer width="68%" height={12} borderRadius={6} />
          <Shimmer width="100%" height={5} borderRadius={999} style={styles.progressBar} />
          <Shimmer width="45%" height={10} borderRadius={6} />
        </View>
      </View>
    ))}
  </View>
);

export const ActiveOffersSkeleton = () => (
  <View style={styles.offersWrap}>
    <Shimmer width={width * 0.68} height={210} borderRadius={14} />
    <Shimmer width={width * 0.68} height={210} borderRadius={14} />
  </View>
);

export const WalletChipSkeleton = () => <Shimmer width={72} height={28} borderRadius={10} />;

const styles = StyleSheet.create({
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  metricCard: {
    width: METRIC_WIDTH,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 12,
    gap: 8,
    borderWidth: 1,
    borderColor: '#EEF2F7',
  },
  metricTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  metricValue: {
    marginTop: 2,
  },
  progressCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: '#EEF2F7',
    gap: 10,
  },
  progressHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 4,
  },
  progressRowBody: {
    flex: 1,
    gap: 6,
  },
  progressBar: {
    marginTop: 2,
  },
  offersWrap: {
    flexDirection: 'row',
    gap: 12,
    paddingBottom: 8,
  },
});
