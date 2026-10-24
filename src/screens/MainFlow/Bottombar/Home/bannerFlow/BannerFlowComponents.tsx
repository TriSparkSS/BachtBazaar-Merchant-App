import React, { useState } from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { colors } from '../../../../../helpers/styles';
import { MerchantOffer } from '../../../../../services/merchantApi';
import {
  BANNER_POLICY_RULES,
  formatDateLabel,
  formatOfferDateTime,
  getBannerDurationDays,
  resolveBannerMediaUrl,
} from './bannerFlowUtils';

const InfoTipToggle = ({
  open,
  onPress,
  label,
}: {
  open: boolean;
  onPress: () => void;
  label: string;
}) => (
  <TouchableOpacity
    onPress={onPress}
    style={[styles.infoTipBtn, open && styles.infoTipBtnActive]}
    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
    accessibilityRole="button"
    accessibilityLabel={`${open ? 'Hide' : 'Show'} information about ${label}`}
  >
    <MaterialCommunityIcons
      name={open ? 'chevron-up' : 'chevron-down'}
      size={20}
      color={open ? colors.white : colors.primary}
    />
  </TouchableOpacity>
);

export const CollapsibleBannerRules = () => {
  const [open, setOpen] = useState(false);

  return (
    <View style={styles.rulesWrap}>
      <View style={styles.rulesToggleRow}>
        <MaterialCommunityIcons name="information-outline" size={18} color="#2563EB" />
        <Text style={styles.rulesToggleLabel}>Banner publishing rules</Text>
        <InfoTipToggle
          open={open}
          onPress={() => setOpen((prev) => !prev)}
          label="banner publishing rules"
        />
      </View>
      {open ? (
        <View style={styles.rulesPanel}>
          {BANNER_POLICY_RULES.map((rule) => (
            <View style={styles.policyItem} key={rule.title}>
              <View style={styles.policyBullet}>
                <MaterialCommunityIcons name={rule.icon as any} size={16} color="#2563EB" />
              </View>
              <View style={styles.policyItemText}>
                <Text style={styles.policyItemTitle}>{rule.title}</Text>
                <Text style={styles.policyItemDesc}>{rule.description}</Text>
              </View>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
};

type ActiveBannerNoticeProps = {
  banner: MerchantOffer;
  onViewBanner?: () => void;
};

export const ActiveBannerNotice = ({ banner, onViewBanner }: ActiveBannerNoticeProps) => {
  const thumbnailUri = resolveBannerMediaUrl(banner.thumbnail);

  return (
    <View style={styles.activeCard}>
      <View style={styles.activeHeader}>
        <View style={styles.activeBadge}>
          <View style={styles.activeDot} />
          <Text style={styles.activeBadgeText}>Live banner running</Text>
        </View>
        <MaterialCommunityIcons name="alert-circle-outline" size={20} color="#B45309" />
      </View>

      <Text style={styles.activeTitle}>You already have an active banner</Text>
      <Text style={styles.activeDesc}>
        Publish a new banner after this one expires on{' '}
        <Text style={styles.activeHighlight}>{formatOfferDateTime(banner.end_date)}</Text>.
      </Text>

      <View style={styles.activePreviewRow}>
        {thumbnailUri ? (
          <Image source={{ uri: thumbnailUri }} style={styles.activeThumb} resizeMode="contain" />
        ) : (
          <View style={[styles.activeThumb, styles.activeThumbPlaceholder]}>
            <MaterialCommunityIcons name="image-outline" size={20} color="#94A3B8" />
          </View>
        )}
        <View style={styles.activeMeta}>
          <Text style={styles.activeBannerTitle} numberOfLines={1}>
            {banner.title || 'Active Banner'}
          </Text>
          <Text style={styles.activeBannerDates}>
            Live until {formatOfferDateTime(banner.end_date)}
          </Text>
        </View>
      </View>

      {onViewBanner ? (
        <TouchableOpacity style={styles.activeActionBtn} onPress={onViewBanner} activeOpacity={0.85}>
          <Text style={styles.activeActionBtnText}>View active banner</Text>
          <MaterialCommunityIcons name="arrow-right" size={16} color="#B45309" />
        </TouchableOpacity>
      ) : null}
    </View>
  );
};

type FormSectionCardProps = {
  children: React.ReactNode;
  style?: object;
};

export const FormSectionCard = ({ children, style }: FormSectionCardProps) => (
  <View style={[styles.sectionCard, style]}>{children}</View>
);

type SectionHeadingProps = {
  number: number;
  title: string;
  subtitle?: string;
  infoText?: string;
};

export const SectionHeading = ({ number, title, subtitle, infoText }: SectionHeadingProps) => {
  const [infoOpen, setInfoOpen] = useState(false);

  return (
    <View style={styles.sectionHeadingBlock}>
      <View style={styles.sectionHeadingWrap}>
        <View style={styles.sectionNumberBadge}>
          <Text style={styles.sectionNumberText}>{number}</Text>
        </View>
        <View style={styles.sectionHeadingTextWrap}>
          <View style={styles.sectionHeadingTitleRow}>
            <Text style={styles.sectionHeadingTitle}>{title}</Text>
            {infoText ? (
              <InfoTipToggle
                open={infoOpen}
                onPress={() => setInfoOpen((prev) => !prev)}
                label={title}
              />
            ) : null}
          </View>
          {subtitle ? <Text style={styles.sectionHeadingSubtitle}>{subtitle}</Text> : null}
        </View>
      </View>
      {infoText && infoOpen ? (
        <View style={styles.infoExpandPanel}>
          <Text style={styles.infoExpandText}>{infoText}</Text>
        </View>
      ) : null}
    </View>
  );
};

type BannerLifecycleTimelineProps = {
  startDate: Date;
  endDate: Date;
};

export const CollapsibleBannerLifecycle = ({ startDate, endDate }: BannerLifecycleTimelineProps) => {
  const [open, setOpen] = useState(false);
  const durationDays = getBannerDurationDays(startDate, endDate);

  return (
    <View style={styles.rulesWrap}>
      <View style={styles.rulesToggleRow}>
        <MaterialCommunityIcons name="timeline-clock-outline" size={18} color="#2563EB" />
        <Text style={styles.rulesToggleLabel}>What happens after publish</Text>
        <InfoTipToggle
          open={open}
          onPress={() => setOpen((prev) => !prev)}
          label="what happens after publish"
        />
      </View>
      {open ? (
        <View style={styles.timelinePanel}>
          <View style={styles.timelineRow}>
            <View style={styles.timelineStep}>
              <View style={[styles.timelineDot, styles.timelineDotPrimary]}>
                <MaterialCommunityIcons name="upload" size={14} color={colors.white} />
              </View>
              <Text style={styles.timelineStepTitle}>Publish</Text>
              <Text style={styles.timelineStepDesc}>Banner goes live immediately</Text>
            </View>
            <View style={styles.timelineLine} />
            <View style={styles.timelineStep}>
              <View style={[styles.timelineDot, styles.timelineDotGreen]}>
                <MaterialCommunityIcons name="broadcast" size={14} color={colors.white} />
              </View>
              <Text style={styles.timelineStepTitle}>Live</Text>
              <Text style={styles.timelineStepDesc}>
                {durationDays} day{durationDays === 1 ? '' : 's'} on app
              </Text>
            </View>
            <View style={styles.timelineLine} />
            <View style={styles.timelineStep}>
              <View style={[styles.timelineDot, styles.timelineDotMuted]}>
                <MaterialCommunityIcons name="file-document-outline" size={14} color="#64748B" />
              </View>
              <Text style={styles.timelineStepTitle}>Draft</Text>
              <Text style={styles.timelineStepDesc}>Auto-moves on {formatDateLabel(endDate)}</Text>
            </View>
          </View>
        </View>
      ) : null}
    </View>
  );
};

export const FieldLabel = ({ label, required }: { label: string; required?: boolean }) => (
  <Text style={styles.fieldLabel}>
    {label}
    {required ? <Text style={styles.fieldRequired}> *</Text> : null}
  </Text>
);

const styles = StyleSheet.create({
  rulesWrap: {
    backgroundColor: colors.white,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E8EDF4',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  rulesToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  rulesToggleLabel: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
  },
  rulesPanel: {
    marginTop: 10,
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    paddingTop: 10,
  },
  policyItem: { flexDirection: 'row', gap: 10 },
  policyBullet: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  policyItemText: { flex: 1 },
  policyItemTitle: { fontSize: 12, fontWeight: '800', color: '#1E3A8A' },
  policyItemDesc: { marginTop: 2, fontSize: 11, color: '#334155', lineHeight: 16 },
  infoTipBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#EFF6FF',
  },
  infoTipBtnActive: {
    backgroundColor: colors.primary,
  },
  infoExpandPanel: {
    marginTop: 8,
    marginLeft: 36,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  infoExpandText: {
    fontSize: 12,
    color: '#475569',
    lineHeight: 18,
  },
  activeCard: {
    backgroundColor: '#FFFBEB',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#FCD34D',
    padding: 14,
    gap: 10,
  },
  activeHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  activeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FEF3C7',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  activeDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#D97706' },
  activeBadgeText: { fontSize: 11, fontWeight: '800', color: '#92400E' },
  activeTitle: { fontSize: 15, fontWeight: '800', color: '#92400E' },
  activeDesc: { fontSize: 12, color: '#78350F', lineHeight: 18 },
  activeHighlight: { fontWeight: '800', color: '#B45309' },
  activePreviewRow: {
    flexDirection: 'row',
    gap: 10,
    backgroundColor: colors.white,
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  activeThumb: { width: 72, height: 40, borderRadius: 8, backgroundColor: '#F1F5F9' },
  activeThumbPlaceholder: { alignItems: 'center', justifyContent: 'center' },
  activeMeta: { flex: 1, justifyContent: 'center', gap: 2 },
  activeBannerTitle: { fontSize: 13, fontWeight: '800', color: '#0F172A' },
  activeBannerDates: { fontSize: 11, color: '#64748B', fontWeight: '600' },
  activeActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: '#FCD34D',
  },
  activeActionBtnText: { fontSize: 12, fontWeight: '800', color: '#B45309' },
  sectionCard: {
    backgroundColor: colors.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E8EDF4',
    padding: 14,
    gap: 12,
    shadowColor: '#0F172A',
    shadowOpacity: 0.04,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  sectionHeadingBlock: { gap: 0 },
  sectionHeadingWrap: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  sectionHeadingTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  sectionNumberBadge: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#FFF7ED',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionNumberText: { fontSize: 12, fontWeight: '800', color: colors.primary },
  sectionHeadingTextWrap: { flex: 1 },
  sectionHeadingTitle: { fontSize: 15, fontWeight: '800', color: '#0F172A', flex: 1 },
  sectionHeadingSubtitle: { marginTop: 2, fontSize: 12, color: '#64748B', lineHeight: 17 },
  timelinePanel: {
    marginTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    paddingTop: 12,
  },
  timelineRow: { flexDirection: 'row', alignItems: 'flex-start' },
  timelineStep: { flex: 1, alignItems: 'center', gap: 4 },
  timelineDot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timelineDotPrimary: { backgroundColor: colors.primary },
  timelineDotGreen: { backgroundColor: '#16A34A' },
  timelineDotMuted: { backgroundColor: '#E2E8F0' },
  timelineLine: {
    width: 18,
    height: 2,
    backgroundColor: '#CBD5E1',
    marginTop: 13,
  },
  timelineStepTitle: { fontSize: 11, fontWeight: '800', color: '#0F172A', textAlign: 'center' },
  timelineStepDesc: { fontSize: 10, color: '#64748B', textAlign: 'center', lineHeight: 14 },
  fieldLabel: { fontSize: 12, fontWeight: '700', color: '#334155', marginBottom: -4 },
  fieldRequired: { color: '#DC2626' },
});
