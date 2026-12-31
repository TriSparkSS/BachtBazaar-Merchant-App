import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { formatRupee, getRewardCategory } from './rewardTypeUtils';
import { MerchantItemMode, toCatalogWording } from './merchantItemMode';
import { MerchantOfferType, MerchantProduct, MerchantService, MerchantSubOfferType } from '../../../../../services/merchantApi';
import { TermsBulletList } from '../../../../../components/TermsBulletField';

type ReviewRow = { icon: string; label: string; value: string };

type Props = {
  title: string;
  description: string;
  startDate: string;
  endDate: string;
  winnerLimit: string;
  selectedRewardType: MerchantOfferType | null;
  selectedSubOfferType: MerchantSubOfferType | null;
  discountPercent: string;
  minimumPurchase: string;
  maximumDiscountCap: string;
  autoOfferLabel: string;
  autoVisibleHours: string;
  termsText: string;
  onlyWalkIn: boolean;
  ruleOnePerUser: boolean;
  qrRequired: boolean;
  nearbyOnly: boolean;
  freeItemQty: string;
  maxFreeQtyPerOrder: string;
  offerValidOn: string;
  bogoMinQty: string;
  bogoFreeQty: string;
  paidProduct?: MerchantProduct | null;
  paidService?: MerchantService | null;
  freeProduct?: MerchantProduct | null;
  freeService?: MerchantService | null;
  merchantItemMode: MerchantItemMode;
  isCalendarOffer?: boolean;
  bannerPreview: React.ReactNode;
  resolveAssetUrl: (url?: string) => string;
  productImages?: Record<string, string>;
};

const OfferReviewStep = ({
  title,
  description,
  startDate,
  endDate,
  winnerLimit,
  selectedRewardType,
  selectedSubOfferType,
  discountPercent,
  minimumPurchase,
  maximumDiscountCap,
  autoOfferLabel,
  autoVisibleHours,
  termsText,
  onlyWalkIn,
  ruleOnePerUser,
  qrRequired,
  nearbyOnly,
  freeItemQty,
  maxFreeQtyPerOrder,
  offerValidOn,
  bogoMinQty,
  bogoFreeQty,
  paidProduct,
  paidService,
  freeProduct,
  freeService,
  merchantItemMode,
  isCalendarOffer = false,
  bannerPreview,
  resolveAssetUrl,
  productImages = {},
}: Props) => {
  const category = getRewardCategory(selectedRewardType);
  const paidItem = paidProduct || paidService;
  const freeItem = freeProduct || freeService;

  const rewardValue = () => {
    if (category === 'percentage') return `${discountPercent || '0'}% OFF`;
    if (category === 'flat_amount' || category === 'flat_discount') return `${formatRupee(discountPercent || 0)} OFF`;
    if (category === 'bogo') return `Buy ${bogoMinQty || '1'} Get ${bogoFreeQty || '1'} Free`;
    if (category === 'free_item') return `Free item (qty ${freeItemQty || '1'})`;
    return discountPercent ? `${discountPercent}%` : 'Configured reward';
  };

  const basicRows: ReviewRow[] = [
    { icon: 'tag-outline', label: 'Offer Title', value: title || 'Not set' },
    { icon: 'text-box-outline', label: 'Description', value: description || 'Not set' },
    { icon: 'calendar-range', label: 'Validity', value: `${startDate || '-'} to ${endDate || '-'}` },
    isCalendarOffer
      ? { icon: 'account-group-outline', label: 'Winners', value: winnerLimit ? `${winnerLimit} users` : 'Not set' }
      : { icon: 'package-variant-closed', label: 'Stock', value: winnerLimit ? `${winnerLimit}` : 'Not set' },
  ];

  const rewardRows: ReviewRow[] = [
    { icon: 'ticket-percent-outline', label: 'Discount Type', value: toCatalogWording(selectedRewardType?.label || '-', merchantItemMode) },
    {
      icon: 'shape-outline',
      label: 'Subtype',
      value: toCatalogWording(
        selectedSubOfferType?.label || selectedSubOfferType?.value || 'Not selected',
        merchantItemMode,
      ),
    },
    { icon: 'gift-outline', label: 'Reward', value: rewardValue() },
    {
      icon: 'cart-outline',
      label: 'Min. Purchase',
      value: minimumPurchase ? formatRupee(minimumPurchase) : 'No minimum',
    },
  ];

  if (maximumDiscountCap) {
    rewardRows.push({
      icon: 'tag-outline',
      label: 'Max Discount Cap',
      value: formatRupee(maximumDiscountCap),
    });
  }

  rewardRows.push({
    icon: 'label-outline',
    label: 'Customer Label',
    value: autoOfferLabel || 'Not set',
  });

  const ruleRows: ReviewRow[] = [
    { icon: 'clock-outline', label: 'Visible on app', value: `${autoVisibleHours} hours` },
    { icon: 'walk', label: 'Walk-in only', value: onlyWalkIn ? 'Yes' : 'No' },
    { icon: 'card-account-details-outline', label: 'Limit per user', value: ruleOnePerUser ? '1 per user' : 'No limit' },
    { icon: 'qrcode', label: 'QR redemption', value: qrRequired ? 'Required' : 'Not required' },
    { icon: 'map-marker-radius', label: 'Nearby users only', value: nearbyOnly ? 'Yes' : 'No' },
  ];

  if (category === 'free_item') {
    ruleRows.unshift(
      { icon: 'numeric', label: 'Free item qty', value: freeItemQty || '1' },
      { icon: 'numeric-1-box-multiple-outline', label: 'Max free / order', value: maxFreeQtyPerOrder || '1' },
      { icon: 'filter-outline', label: 'Valid on', value: offerValidOn || 'All items' },
    );
  }

  const renderItemChip = (
    label: string,
    product?: MerchantProduct | null,
    service?: MerchantService | null,
    isFree?: boolean,
  ) => {
    const item = product || service;
    if (!item) return null;
    const thumb = productImages[item._id] || resolveAssetUrl(item.thumbnail || (item as any).image);
    return (
      <View style={styles.itemChip}>
        {thumb ? (
          <Image source={{ uri: thumb }} style={styles.itemChipImage} resizeMode="contain" />
        ) : (
          <View style={styles.itemChipImageFallback}>
            <MaterialCommunityIcons
              name={merchantItemMode === 'service' ? 'briefcase-outline' : 'package-variant'}
              size={20}
              color="#94A3B8"
            />
          </View>
        )}
        <View style={{ flex: 1 }}>
          <Text style={styles.itemChipLabel}>{label}</Text>
          <Text style={styles.itemChipName} numberOfLines={1}>
            {item.name || 'Untitled'}
          </Text>
          <Text style={styles.itemChipPrice}>
            {isFree ? 'FREE' : formatRupee(item.discounted_price ?? item.price ?? 0)}
          </Text>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.gap12}>
      <View style={styles.heroCard}>
        <MaterialCommunityIcons name="clipboard-check-outline" size={22} color="#6D28D9" />
        <View style={{ flex: 1 }}>
          <Text style={styles.heroTitle}>Review & Preview</Text>
          <Text style={styles.heroSub}>Check everything before publishing your offer.</Text>
        </View>
      </View>

      <View style={styles.bannerSection}>
        <Text style={styles.sectionHeading}>Offer Preview</Text>
        {bannerPreview}
      </View>

      <ReviewSection title="Offer Details" rows={basicRows} />
      <ReviewSection title="Reward Setup" rows={rewardRows} accent="#2563EB" />

      {(paidItem || freeItem) && (category === 'bogo' || category === 'free_item' || category === 'custom') ? (
        <View style={styles.sectionCard}>
          <Text style={styles.sectionHeading}>
            {merchantItemMode === 'service' ? 'Services' : merchantItemMode === 'product' ? 'Products' : 'Items'}
          </Text>
          {renderItemChip(
            category === 'bogo' ? 'Customer buys' : category === 'free_item' ? 'Free item' : 'Reward item',
            paidProduct,
            paidService,
          )}
          {category === 'bogo'
            ? renderItemChip('Customer gets (free)', freeProduct, freeService, true)
            : null}
        </View>
      ) : null}

      <ReviewSection title="Rules & Visibility" rows={ruleRows} accent="#0D9488" />

      {termsText.trim() ? (
        <View style={styles.termsCard}>
          <Text style={styles.sectionHeading}>Terms & Conditions</Text>
          <TermsBulletList text={termsText} textStyle={styles.termsText} />
        </View>
      ) : null}

      <View style={styles.readyBanner}>
        <MaterialCommunityIcons name="check-decagram" size={18} color="#16A34A" />
        <Text style={styles.readyText}>Ready to publish — customers will see this offer in the app.</Text>
      </View>
    </View>
  );
};

const ReviewSection = ({
  title,
  rows,
  accent = '#6D28D9',
}: {
  title: string;
  rows: ReviewRow[];
  accent?: string;
}) => (
  <View style={styles.sectionCard}>
    <View style={styles.sectionTitleRow}>
      <View style={[styles.sectionDot, { backgroundColor: accent }]} />
      <Text style={styles.sectionHeading}>{title}</Text>
    </View>
    {rows.map((row) => (
      <View style={styles.reviewRow} key={`${title}-${row.label}`}>
        <View style={[styles.rowIconWrap, { backgroundColor: `${accent}14` }]}>
          <MaterialCommunityIcons name={row.icon as any} size={16} color={accent} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.rowLabel}>{row.label}</Text>
          <Text style={styles.rowValue}>{row.value}</Text>
        </View>
      </View>
    ))}
  </View>
);

export default OfferReviewStep;

const styles = StyleSheet.create({
  gap12: { gap: 12, paddingBottom: 12 },
  heroCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: '#E9D5FF',
    backgroundColor: '#F5F3FF',
    borderRadius: 14,
    padding: 14,
  },
  heroTitle: { fontSize: 18, fontWeight: '800', color: '#111827' },
  heroSub: { fontSize: 12, color: '#64748B', marginTop: 2 },
  bannerSection: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    padding: 12,
    backgroundColor: '#fff',
    gap: 10,
  },
  sectionCard: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    padding: 12,
    backgroundColor: '#fff',
    gap: 8,
  },
  sectionTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  sectionDot: { width: 8, height: 8, borderRadius: 4 },
  sectionHeading: { fontSize: 14, fontWeight: '800', color: '#111827' },
  reviewRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 6 },
  rowIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowLabel: { fontSize: 11, color: '#64748B', fontWeight: '700' },
  rowValue: { fontSize: 14, color: '#111827', fontWeight: '700', marginTop: 2, lineHeight: 20 },
  itemChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 10,
    backgroundColor: '#F8FAFC',
    marginTop: 4,
  },
  itemChipImage: { width: 52, height: 52, borderRadius: 10, backgroundColor: '#E2E8F0' },
  itemChipImageFallback: {
    width: 52,
    height: 52,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemChipLabel: { fontSize: 10, color: '#64748B', fontWeight: '700', textTransform: 'uppercase' },
  itemChipName: { fontSize: 14, fontWeight: '800', color: '#111827', marginTop: 2 },
  itemChipPrice: { fontSize: 12, fontWeight: '800', color: '#1D4ED8', marginTop: 2 },
  termsCard: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    padding: 12,
    backgroundColor: '#F8FAFC',
  },
  termsText: { fontSize: 13, color: '#475569', lineHeight: 20, marginTop: 6 },
  readyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: 12,
    padding: 12,
  },
  readyText: { flex: 1, fontSize: 12, color: '#166534', fontWeight: '600', lineHeight: 18 },
});
