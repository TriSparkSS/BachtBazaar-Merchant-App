import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import Svg, { Circle, Defs, Line, LinearGradient as SvgGradient, Path, Rect, Stop } from 'react-native-svg';

export type HomeMetricCardModel = {
  key: string;
  title: string;
  value: string;
  trendText: string;
  trendUp: boolean;
  badge: string;
  background: string;
  accent: string;
  soft: string;
  icon: string;
  chart: 'line' | 'bar';
  series: number[];
  labels?: string[];
};

type Theme = {
  primary: string;
  gradient: [string, string];
  border: string;
  iconBg: string;
};

type AnalyticsCardProps = {
  title: string;
  value: string;
  trendText: string;
  trendPositive: boolean;
  theme: Theme;
  icon: string;
  tooltipValue: string;
  tooltipLabel: string;
  chartType: 'line' | 'bar';
  chartData: number[];
  chartLabels: string[];
  cardWidth: number;
  refreshing?: boolean;
  gradientId: string;
};

type Props = {
  cards: HomeMetricCardModel[];
  cardWidth: number;
  refreshing?: boolean;
};

const CHART_HEIGHT = 44;

const THEMES: Record<string, Theme> = {
  totalViewers: {
    primary: '#22C55E',
    gradient: ['#E8FBEF', '#F6FEF9'],
    border: '#CFF3DC',
    iconBg: '#DCFCE7',
  },
  offerClicks: {
    primary: '#8B5CF6',
    gradient: ['#F1EAFF', '#FAF7FF'],
    border: '#E0D3FB',
    iconBg: '#EDE9FE',
  },
  redeems: {
    primary: '#3B82F6',
    gradient: ['#E6F0FF', '#F5F9FF'],
    border: '#CFE0FB',
    iconBg: '#DBEAFE',
  },
  footfall: {
    primary: '#F97316',
    gradient: ['#FFEFE3', '#FFF8F2'],
    border: '#FBDCC4',
    iconBg: '#FFEDD5',
  },
};

const samplePairs = (series: number[], labels: string[]) => {
  const values = series.filter((value) => Number.isFinite(value));
  const ticks = labels.slice(0, series.length);
  if (values.length === 0) return { values: [0, 0], labels: ['', ''] };
  if (values.length === 1) return { values: [0, values[0]], labels: ['', ticks[0] || ''] };
  const maxPoints = 12;
  if (values.length <= maxPoints) return { values, labels: ticks };
  const step = (values.length - 1) / (maxPoints - 1);
  const sampledValues: number[] = [];
  const sampledLabels: string[] = [];
  for (let index = 0; index < maxPoints; index += 1) {
    const source = Math.round(index * step);
    sampledValues.push(values[source]);
    sampledLabels.push(ticks[source] || '');
  }
  return { values: sampledValues, labels: sampledLabels };
};

const chartY = (value: number, min: number, max: number, height: number) => {
  const top = 10;
  const bottom = height - 4;
  if (max <= 0) return bottom;
  if (max === min) return value > 0 ? height * 0.42 : bottom;
  return bottom - ((value - min) / (max - min)) * (bottom - top);
};

const formatAxisLabel = (value: string) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
};

const axisLabels = (labels: string[]) => {
  if (labels.length === 0) return [];
  const indexes = [0, 0.25, 0.5, 0.75, 1].map((mark) => Math.round(mark * (labels.length - 1)));
  return [...new Set(indexes)].map((index) => formatAxisLabel(labels[index] || ''));
};

const smoothLine = (coords: Array<{ x: number; y: number }>) => {
  if (coords.length === 0) return '';
  let path = `M ${coords[0].x} ${coords[0].y}`;
  for (let index = 0; index < coords.length - 1; index += 1) {
    const current = coords[index];
    const next = coords[index + 1];
    const controlX = (current.x + next.x) / 2;
    path += ` C ${controlX} ${current.y}, ${controlX} ${next.y}, ${next.x} ${next.y}`;
  }
  return path;
};

const LineChart = ({
  series,
  color,
  width,
  gradientId,
}: {
  series: number[];
  color: string;
  width: number;
  gradientId: string;
}) => {
  const height = CHART_HEIGHT;
  const min = Math.min(...series);
  const max = Math.max(...series);
  const inset = 6;
  const plotWidth = Math.max(width - inset * 2, 1);
  const step = series.length > 1 ? plotWidth / (series.length - 1) : 0;
  const coords = series.map((value, index) => ({
    x: inset + (series.length > 1 ? index * step : plotWidth / 2),
    y: chartY(value, min, max, height),
  }));
  const line = smoothLine(coords);
  const last = coords[coords.length - 1];
  const area = `${line} L ${coords[coords.length - 1].x} ${height} L ${coords[0].x} ${height} Z`;
  const grid = [0.2, 0.4, 0.6, 0.8].map((mark) => mark * width);

  return (
    <Svg width={width} height={height}>
      <Defs>
        <SvgGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={color} stopOpacity="0.35" />
          <Stop offset="1" stopColor={color} stopOpacity="0" />
        </SvgGradient>
      </Defs>
      {grid.map((x) => (
        <Line
          key={x}
          x1={x}
          y1={0}
          x2={x}
          y2={height}
          stroke="#94A3B8"
          strokeWidth={1}
          strokeDasharray="2 4"
          opacity={0.35}
        />
      ))}
      <Path d={area} fill={`url(#${gradientId})`} />
      <Path d={line} stroke={color} strokeWidth={2.5} fill="none" strokeLinecap="round" />
      <Circle cx={last.x} cy={last.y} r={5} fill="#FFFFFF" />
      <Circle cx={last.x} cy={last.y} r={3} fill={color} />
    </Svg>
  );
};

const BarChart = ({ series, color, width }: { series: number[]; color: string; width: number }) => {
  const height = CHART_HEIGHT;
  const min = Math.min(...series, 0);
  const max = Math.max(...series, 0);
  const gap = 4;
  const barWidth = Math.max(4, (width - gap * (series.length - 1)) / series.length);
  const grid = [0.2, 0.4, 0.6, 0.8].map((mark) => mark * width);

  return (
    <Svg width={width} height={height}>
      {grid.map((x) => (
        <Line
          key={x}
          x1={x}
          y1={0}
          x2={x}
          y2={height}
          stroke="#94A3B8"
          strokeWidth={1}
          strokeDasharray="2 4"
          opacity={0.28}
        />
      ))}
      {series.map((value, index) => {
        const top = chartY(value, min, Math.max(max, 1), height);
        const barHeight = Math.max(value > 0 ? 6 : 3, height - top);
        const opacity = 0.28 + (index / Math.max(series.length - 1, 1)) * 0.72;
        return (
          <Rect
            key={`${index}-${value}`}
            x={index * (barWidth + gap)}
            y={height - barHeight}
            width={barWidth}
            height={barHeight}
            rx={4}
            fill={color}
            opacity={value <= 0 ? 0.18 : opacity}
          />
        );
      })}
    </Svg>
  );
};

const AnalyticsCard = ({
  title,
  value,
  trendText,
  trendPositive,
  theme,
  icon,
  tooltipValue,
  tooltipLabel,
  chartType,
  chartData,
  chartLabels,
  cardWidth,
  refreshing,
  gradientId,
}: AnalyticsCardProps) => {
  const reveal = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(reveal, {
      toValue: 1,
      duration: 600,
      useNativeDriver: true,
    }).start();
  }, [reveal]);

  const ticks = axisLabels(chartLabels);
  const trendColor = trendPositive ? theme.primary : '#DC2626';

  return (
    <LinearGradient
      colors={theme.gradient}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[styles.card, { width: cardWidth, borderColor: theme.border }]}
    >
      <View style={styles.topRow}>
        <View style={[styles.iconWrap, { backgroundColor: theme.iconBg, shadowColor: theme.primary }]}>
          <MaterialCommunityIcons name={icon as any} size={16} color={theme.primary} />
        </View>
        <MaterialCommunityIcons name="chevron-right" size={18} color="#64748B" />
      </View>
      <Text style={[styles.value, refreshing && styles.refreshing]} numberOfLines={1}>
        {value}
      </Text>
      <Text style={styles.title} numberOfLines={1}>
        {title}
      </Text>
      <View style={[styles.trendPill, { backgroundColor: trendPositive ? theme.iconBg : '#FEE2E2' }]}>
        <MaterialCommunityIcons
          name={trendPositive ? 'arrow-up' : 'arrow-down'}
          size={12}
          color={trendColor}
        />
        <Text style={[styles.trendText, { color: trendColor }]} numberOfLines={1}>
          {trendText}
        </Text>
      </View>
      <Animated.View
        style={[
          styles.chartBlock,
          {
            opacity: reveal,
            transform: [
              {
                translateY: reveal.interpolate({
                  inputRange: [0, 1],
                  outputRange: [8, 0],
                }),
              },
            ],
          },
        ]}
      >
        <View style={styles.tooltip} pointerEvents="none">
          <Text style={[styles.tooltipValue, { color: theme.primary }]} numberOfLines={1}>
            {tooltipValue}
          </Text>
          <Text style={styles.tooltipLabel} numberOfLines={1}>
            {tooltipLabel}
          </Text>
          <View style={styles.tooltipPointer} />
        </View>
        {chartType === 'line' ? (
          <LineChart series={chartData} color={theme.primary} width={cardWidth - 24} gradientId={gradientId} />
        ) : (
          <BarChart series={chartData} color={theme.primary} width={cardWidth - 24} />
        )}
        {ticks.length > 0 ? (
          <View style={styles.axisRow}>
            {ticks.map((label, index) => (
              <Text key={`${label}-${index}`} style={styles.axisLabel} numberOfLines={1} ellipsizeMode="tail">
                {label}
              </Text>
            ))}
          </View>
        ) : null}
      </Animated.View>
    </LinearGradient>
  );
};

const HomeMetricCards = ({ cards, cardWidth, refreshing }: Props) => (
  <View style={styles.grid}>
    {cards.map((card) => {
      const theme = THEMES[card.key] || {
        primary: card.accent,
        gradient: [card.background, '#FFFFFF'] as [string, string],
        border: card.soft,
        iconBg: card.soft,
      };
      const sampled = samplePairs(card.series, card.labels || []);
      const latest = [...card.series].reverse().find((value) => Number.isFinite(value));
      return (
        <AnalyticsCard
          key={card.key}
          title={card.title}
          value={card.value}
          trendText={card.trendText}
          trendPositive={card.trendUp}
          theme={theme}
          icon={card.icon}
          tooltipValue={Number.isFinite(latest) ? Number(latest).toLocaleString('en-IN') : card.value}
          tooltipLabel={card.badge}
          chartType={card.chart}
          chartData={sampled.values}
          chartLabels={sampled.labels}
          cardWidth={cardWidth}
          refreshing={refreshing}
          gradientId={`metric-${card.key}`}
        />
      );
    })}
  </View>
);

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 10,
  },
  card: {
    borderRadius: 24,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 6,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 2,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  iconWrap: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
    elevation: 2,
  },
  value: {
    marginTop: 4,
    fontSize: 22,
    lineHeight: 26,
    fontWeight: '700',
    color: '#0F172A',
  },
  refreshing: {
    opacity: 0.7,
  },
  title: {
    marginTop: 0,
    fontSize: 12,
    fontWeight: '600',
    color: '#1E293B',
  },
  trendPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    maxWidth: '100%',
    marginTop: 4,
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  trendText: {
    flexShrink: 1,
    fontSize: 11,
    fontWeight: '700',
  },
  chartBlock: {
    marginTop: 4,
  },
  tooltip: {
    position: 'absolute',
    right: 0,
    top: -2,
    zIndex: 2,
    maxWidth: '78%',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 5,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 3,
  },
  tooltipValue: {
    fontSize: 12,
    fontWeight: '700',
  },
  tooltipLabel: {
    fontSize: 9,
    fontWeight: '600',
    color: '#64748B',
  },
  tooltipPointer: {
    position: 'absolute',
    right: 14,
    bottom: -4,
    width: 8,
    height: 8,
    backgroundColor: '#FFFFFF',
    transform: [{ rotate: '45deg' }],
  },
  axisRow: {
    marginTop: 2,
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 2,
  },
  axisLabel: {
    flex: 1,
    fontSize: 9,
    color: '#64748B',
    textAlign: 'center',
  },
});

export default HomeMetricCards;
