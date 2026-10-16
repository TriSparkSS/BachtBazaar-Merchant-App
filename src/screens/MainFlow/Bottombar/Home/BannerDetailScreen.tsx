import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import ViewShot from 'react-native-view-shot';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import ScreenSafeArea from '../../../../components/ScreenSafeArea';
import DisplayableImage from '../../../../components/DisplayableImage';
import BrandedQrPreview from '../../../../components/BrandedQrPreview';
import { useNavigation, useRoute } from '@react-navigation/native';
import { colors } from '../../../../helpers/styles';
import { formatRupee } from '../../../../helpers/currency';
import ScreenHeader from '../../../../components/ScreenHeader';
import {
  fetchOfferAnalyticsRequest,
  MerchantOffer,
  OfferAnalyticsSummary,
  toggleOfferPauseRequest,
  updateOfferClaimLimitRequest,
} from '../../../../services/merchantApi';
import { canToggleOfferPause, isOfferPaused } from './bannerFlow/bannerFlowUtils';
import { encodeOfferQrDisplayValue } from '../../../../helpers/offerQrCode';
import { resolveJournalShopId } from '../../../../helpers/customerJournalUtils';
import { useAppContext } from '../../../../context/AppContext';
import { formatMetricCount } from '../../../../helpers/analytics';
import { saveImageToGallery } from '../../../../helpers/saveImageToGallery';
import { appAlert } from '../../../../services/dialogService';
import { formatOfferDiscountDisplay } from '../../../../helpers/offerDiscountDisplay';
import { formatOfferApprovalStatus, getOfferThumbnailDisplayUri } from '../../../../helpers/offerMediaUtils';

const shouldShowOfferQr = (displayType?: string) => {
  const normalized = (displayType || '').toLowerCase();
  return normalized !== 'calendar' && normalized !== 'banner';
};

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

const MIN_CLAIM_LIMIT = 1;
const MAX_CLAIM_LIMIT = 9999;

const normalizeClaimLimit = (value: number) =>
  Math.min(MAX_CLAIM_LIMIT, Math.max(MIN_CLAIM_LIMIT, Math.round(value)));

const BannerDetailScreen = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const banner = route?.params?.banner as MerchantOffer | undefined;
  const { authToken, merchant, merchantProfileSnapshot } = useAppContext();
  const qrPreviewRef = useRef<ViewShot>(null);
  const [analyticsSummary, setAnalyticsSummary] = useState<OfferAnalyticsSummary | null>(null);
  const [isAnalyticsLoading, setIsAnalyticsLoading] = useState(false);
  const [isSavingQr, setIsSavingQr] = useState(false);
  const initialClaimLimit = normalizeClaimLimit(
    Number(banner?.claim_limit ?? banner?.number_of_winners ?? MIN_CLAIM_LIMIT),
  );
  const [claimLimit, setClaimLimit] = useState(initialClaimLimit);
  const [savedClaimLimit, setSavedClaimLimit] = useState(initialClaimLimit);
  const [isSavingClaimLimit, setIsSavingClaimLimit] = useState(false);
  const [isPaused, setIsPaused] = useState(() => isOfferPaused(banner || {}));
  const [pausedAt, setPausedAt] = useState(banner?.paused_at || '');
  const [pauseReason, setPauseReason] = useState(banner?.pause_reason || '');
  const [isTogglingPause, setIsTogglingPause] = useState(false);

  const thumbnailUri = useMemo(() => getOfferThumbnailDisplayUri(banner), [banner]);
  const qrValue = useMemo(
    () =>
      banner
        ? encodeOfferQrDisplayValue(banner, resolveJournalShopId(merchantProfileSnapshot, merchant))
        : '',
    [banner, merchant, merchantProfileSnapshot],
  );
  const dateRange = useMemo(() => {
    const start = formatDateLabel(banner?.start_date);
    const end = formatDateLabel(banner?.end_date);
    return `${start} - ${end}`;
  }, [banner?.start_date, banner?.end_date]);
  const showOfferQr = useMemo(
    () => (banner ? shouldShowOfferQr(banner.display_type) : false),
    [banner],
  );

  useEffect(() => {
    const nextLimit = normalizeClaimLimit(
      Number(banner?.claim_limit ?? banner?.number_of_winners ?? MIN_CLAIM_LIMIT),
    );
    setClaimLimit(nextLimit);
    setSavedClaimLimit(nextLimit);
  }, [banner?._id, banner?.claim_limit, banner?.number_of_winners]);

  useEffect(() => {
    setIsPaused(isOfferPaused(banner || {}));
    setPausedAt(banner?.paused_at || '');
    setPauseReason(banner?.pause_reason || '');
  }, [banner?._id, banner?.is_paused, banner?.paused_at, banner?.pause_reason]);

  const showPauseControls = banner ? canToggleOfferPause(banner) : false;
  const discountLabel = useMemo(
    () => (banner ? formatOfferDiscountDisplay(banner) : '-'),
    [banner],
  );

  const handleTogglePause = async () => {
    if (!authToken || !banner?._id || isTogglingPause) return;
    try {
      setIsTogglingPause(true);
      const response = await toggleOfferPauseRequest(authToken, banner._id);
      const nextPaused = Boolean(response.data?.is_paused);
      setIsPaused(nextPaused);
      setPausedAt(response.data?.paused_at || '');
      setPauseReason(response.data?.pause_reason || '');
      navigation.setParams({
        banner: {
          ...banner,
          is_paused: nextPaused,
          paused_at: response.data?.paused_at,
          pause_reason: response.data?.pause_reason,
        },
      });
      appAlert(
        nextPaused ? 'Offer paused' : 'Offer resumed',
        response.message || (nextPaused ? 'Customers cannot claim this offer while paused.' : 'Offer is live again.'),
      );
    } catch (error: any) {
      appAlert('Update failed', error?.message || 'Unable to update offer pause status right now.');
    } finally {
      setIsTogglingPause(false);
    }
  };

  const hasClaimLimitChanges = claimLimit !== savedClaimLimit;

  const handleSaveClaimLimit = async () => {
    if (!authToken || !banner?._id || !hasClaimLimitChanges) return;
    try {
      setIsSavingClaimLimit(true);
      const response = await updateOfferClaimLimitRequest(authToken, banner._id, claimLimit);
      const updatedLimit = normalizeClaimLimit(
        Number(response.data?.claim_limit ?? claimLimit),
      );
      setClaimLimit(updatedLimit);
      setSavedClaimLimit(updatedLimit);
      appAlert('Claim limit updated', `Offer claim limit is now ${updatedLimit}.`);
    } catch (error: any) {
      appAlert('Update failed', error?.message || 'Unable to update claim limit right now.');
    } finally {
      setIsSavingClaimLimit(false);
    }
  };

  useEffect(() => {
    if (!authToken || !banner?._id) {
      setAnalyticsSummary(null);
      return;
    }

    let cancelled = false;

    const loadAnalytics = async () => {
      try {
        setIsAnalyticsLoading(true);
        const response = await fetchOfferAnalyticsRequest(authToken, banner._id);
        if (!cancelled) {
          setAnalyticsSummary(response.summary || null);
        }
      } catch {
        if (!cancelled) {
          setAnalyticsSummary({
            totalClicks: 0,
            totalRedeems: 0,
            totalClaims: 0,
            totalFootfall: 0,
            clickToRedeemRate: '0%',
            redeemToClaimRate: '0%',
          });
        }
      } finally {
        if (!cancelled) {
          setIsAnalyticsLoading(false);
        }
      }
    };

    loadAnalytics();

    return () => {
      cancelled = true;
    };
  }, [authToken, banner?._id]);

  const handleDownloadQr = async () => {
    if (!qrValue) {
      appAlert('QR unavailable', 'Offer QR code is not ready yet.');
      return;
    }
    if (!qrPreviewRef.current?.capture) {
      appAlert('Download failed', 'QR preview is not ready yet. Please try again.');
      return;
    }

    try {
      setIsSavingQr(true);
      const uri = await qrPreviewRef.current.capture();
      const safeTitle = (banner?.title || 'offer').replace(/[^\w\-]+/g, '_').slice(0, 24);
      const fileName = `bachatbazaar_offer_qr_${safeTitle}_${Date.now()}.png`;
      await saveImageToGallery(uri, fileName);
      appAlert('Saved to gallery', 'Offer QR code saved to your photo gallery.');
    } catch (error: any) {
      appAlert('Download failed', error?.message || 'Unable to save offer QR code right now.');
    } finally {
      setIsSavingQr(false);
    }
  };

  if (!banner) {
    return (
      <ScreenSafeArea style={styles.container}> 
        <View style={styles.centerWrap}>
          <Text style={styles.emptyText}>Banner details not found.</Text>
        </View>
      </ScreenSafeArea>
    );
  }

  return (
    <ScreenSafeArea style={styles.container}> 
      <ScreenHeader title="Offer Detail" />

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {thumbnailUri ? (
          <DisplayableImage uri={thumbnailUri} style={styles.bannerImage} resizeMode="contain" />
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
            {formatOfferApprovalStatus(banner.approval_status) ? (
              <InfoPill icon="shield-check-outline" label="Status" value={formatOfferApprovalStatus(banner.approval_status)} />
            ) : null}
            <InfoPill icon="calendar-range" label="Display" value={(banner.display_type || 'calendar').toUpperCase()} />
            <InfoPill icon="tag-outline" label="Discount" value={discountLabel} />
            <InfoPill icon="ticket-confirmation-outline" label="Winners" value={`${banner.number_of_winners || 0}`} />
            <InfoPill icon="currency-inr" label="Min Purchase" value={formatRupee(banner.minimum_purchase_amount || 0)} />
            <InfoPill icon="clock-outline" label="Date Range" value={dateRange} full />
          </View>
        </View>

        <View style={styles.claimLimitCard}>
          <View style={styles.claimLimitHeader}>
            <MaterialCommunityIcons name="ticket-percent-outline" size={20} color={colors.primaryDark} />
            <View style={styles.claimLimitHeaderText}>
              <Text style={styles.claimLimitTitle}>Claim Limit</Text>
              <Text style={styles.claimLimitSubtext}>
                Maximum number of customers who can claim this offer.
              </Text>
            </View>
          </View>

          <View style={styles.claimLimitStepper}>
            <TouchableOpacity
              style={[styles.claimLimitBtn, claimLimit <= MIN_CLAIM_LIMIT && styles.claimLimitBtnDisabled]}
              disabled={claimLimit <= MIN_CLAIM_LIMIT || isSavingClaimLimit}
              onPress={() => setClaimLimit((prev) => normalizeClaimLimit(prev - 1))}
            >
              <MaterialCommunityIcons name="minus" size={18} color="#0F172A" />
            </TouchableOpacity>
            <Text style={styles.claimLimitValue}>{claimLimit}</Text>
            <TouchableOpacity
              style={[styles.claimLimitBtn, claimLimit >= MAX_CLAIM_LIMIT && styles.claimLimitBtnDisabled]}
              disabled={claimLimit >= MAX_CLAIM_LIMIT || isSavingClaimLimit}
              onPress={() => setClaimLimit((prev) => normalizeClaimLimit(prev + 1))}
            >
              <MaterialCommunityIcons name="plus" size={18} color="#0F172A" />
            </TouchableOpacity>
          </View>

          <Text style={styles.claimLimitHint}>
            Saved limit: {savedClaimLimit}
            {(banner as MerchantOffer & { claimedCount?: number })?.claimedCount != null
              ? ` · Claimed: ${(banner as MerchantOffer & { claimedCount?: number }).claimedCount}`
              : ''}
          </Text>

          <TouchableOpacity
            style={[
              styles.saveClaimLimitBtn,
              (!hasClaimLimitChanges || isSavingClaimLimit) && styles.saveClaimLimitBtnDisabled,
            ]}
            activeOpacity={0.85}
            disabled={!hasClaimLimitChanges || isSavingClaimLimit}
            onPress={handleSaveClaimLimit}
          >
            {isSavingClaimLimit ? (
              <ActivityIndicator color="#fff" size="small" />
            ) : (
              <>
                <MaterialCommunityIcons name="content-save-outline" size={18} color="#fff" />
                <Text style={styles.saveClaimLimitBtnText}>Save Claim Limit</Text>
              </>
            )}
          </TouchableOpacity>
        </View>

        <View style={styles.statusCard}>
          <Text style={styles.statusTitle}>Status</Text>
          <View style={styles.statusRow}>
            <View
              style={[
                styles.statusDot,
                isPaused ? styles.statusPaused : banner.is_active ? styles.statusActive : styles.statusInactive,
              ]}
            />
            <Text style={styles.statusText}>
              {isPaused ? 'Paused' : banner.is_active ? 'Active campaign' : 'Inactive campaign'}
            </Text>
            {isPaused ? (
              <View style={styles.pausedBadge}>
                <MaterialCommunityIcons name="pause-circle-outline" size={12} color="#B45309" />
                <Text style={styles.pausedBadgeText}>PAUSED</Text>
              </View>
            ) : null}
          </View>
          {isPaused && pauseReason ? (
            <Text style={styles.metaText}>Reason: {pauseReason}</Text>
          ) : null}
          {isPaused && pausedAt ? (
            <Text style={styles.metaText}>Paused on: {formatDateLabel(pausedAt)}</Text>
          ) : null}
          <Text style={styles.metaText}>Created: {formatDateLabel(banner.createdAt)}</Text>
          <Text style={styles.metaText}>Updated: {formatDateLabel(banner.updatedAt)}</Text>

          {showPauseControls ? (
            <TouchableOpacity
              style={[styles.pauseToggleBtn, isPaused ? styles.resumeToggleBtn : styles.pauseToggleBtnActive]}
              activeOpacity={0.88}
              disabled={isTogglingPause}
              onPress={handleTogglePause}
            >
              {isTogglingPause ? (
                <ActivityIndicator color={isPaused ? '#047857' : '#B45309'} size="small" />
              ) : (
                <>
                  <MaterialCommunityIcons
                    name={isPaused ? 'play-circle-outline' : 'pause-circle-outline'}
                    size={20}
                    color={isPaused ? '#047857' : '#B45309'}
                  />
                  <Text style={[styles.pauseToggleBtnText, isPaused && styles.resumeToggleBtnText]}>
                    {isPaused ? 'Resume Offer' : 'Pause Offer'}
                  </Text>
                </>
              )}
            </TouchableOpacity>
          ) : null}
        </View>

        <View style={styles.analyticsCard}>
          <View style={styles.analyticsHeader}>
            <View style={styles.analyticsHeaderLeft}>
              <MaterialCommunityIcons name="chart-line" size={20} color={colors.primaryDark} />
              <Text style={styles.analyticsTitle}>Offer Analytics</Text>
            </View>
            <TouchableOpacity
              style={styles.usersLink}
              activeOpacity={0.85}
              onPress={() =>
                navigation.navigate('OfferClaimedUsersScreen', {
                  offerId: banner._id,
                  offerTitle: banner.title || 'Untitled Offer',
                })
              }
            >
              <MaterialCommunityIcons name="account-group-outline" size={16} color={colors.primaryDark} />
              <Text style={styles.usersLinkText}>Users</Text>
              {!isAnalyticsLoading ? (
                <View style={styles.usersCountBadge}>
                  <Text style={styles.usersCountBadgeText}>
                    {formatMetricCount(analyticsSummary?.totalClaims)}
                  </Text>
                </View>
              ) : null}
              <MaterialCommunityIcons name="chevron-right" size={18} color="#64748B" />
            </TouchableOpacity>
          </View>

          {isAnalyticsLoading ? (
            <ActivityIndicator size="small" color={colors.primary} style={styles.analyticsLoader} />
          ) : (
            <>
              <View style={styles.analyticsGrid}>
                <AnalyticsPill icon="cursor-default-click-outline" label="Clicks" value={formatMetricCount(analyticsSummary?.totalClicks)} />
                <AnalyticsPill icon="ticket-confirmation-outline" label="Redeems" value={formatMetricCount(analyticsSummary?.totalRedeems)} />
                <AnalyticsPill icon="account-check-outline" label="Claims" value={formatMetricCount(analyticsSummary?.totalClaims)} />
                <AnalyticsPill icon="store-check-outline" label="Footfall" value={formatMetricCount(analyticsSummary?.totalFootfall)} />
              </View>

              <View style={styles.rateRow}>
                <Text style={styles.rateText}>
                  Click to redeem: {analyticsSummary?.clickToRedeemRate || '0%'}
                </Text>
                <Text style={styles.rateText}>
                  Redeem to claim: {analyticsSummary?.redeemToClaimRate || '0%'}
                </Text>
              </View>
            </>
          )}
        </View>

        {showOfferQr ? (
          <View style={styles.qrCard}>
            <View style={styles.qrHeader}>
              <MaterialCommunityIcons name="qrcode" size={20} color={colors.primaryDark} />
              <Text style={styles.qrTitle}>Offer QR Code</Text>
            </View>
            <Text style={styles.qrSubtext}>
              Customers can scan this QR in the user app to view full offer details instantly.
            </Text>

            <TouchableOpacity
              style={styles.customizeQrBtn}
              activeOpacity={0.88}
              onPress={() => navigation.navigate('CustomizeOfferQrScreen', { offer: banner })}
            >
              <MaterialCommunityIcons name="palette-outline" size={18} color={colors.primaryDark} />
              <Text style={styles.customizeQrBtnText}>Customize QR Code</Text>
              <MaterialCommunityIcons name="chevron-right" size={18} color="#94A3B8" />
            </TouchableOpacity>

            <ViewShot ref={qrPreviewRef} options={{ format: 'png', quality: 1 }} style={styles.qrPreviewShot}>
              <BrandedQrPreview
                qrValue={qrValue}
                qrColor="#1E3A8A"
                backgroundColor="#FFFFFF"
                designStyle="storefront"
                title={banner.title || 'Untitled Offer'}
                subtitle={`${discountLabel} · Min ${formatRupee(banner.minimum_purchase_amount || 0)}`}
                hint={`Valid: ${dateRange}`}
                badgeLabel="Offer QR"
                badgeIcon="ticket-confirmation-outline"
                qrSize={196}
              />
            </ViewShot>

            <TouchableOpacity
              style={[styles.downloadQrBtn, (!qrValue || isSavingQr) && styles.downloadQrBtnDisabled]}
              onPress={handleDownloadQr}
              disabled={!qrValue || isSavingQr}
            >
              {isSavingQr ? (
                <ActivityIndicator color={colors.white} />
              ) : (
                <>
                  <MaterialCommunityIcons name="download" size={18} color={colors.white} />
                  <Text style={styles.downloadQrBtnText}>Download Offer QR</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        ) : null}
      </ScrollView>
    </ScreenSafeArea>
  );
};

const InfoPill = ({ icon, label, value, full = false }: { icon: string; label: string; value: string; full?: boolean }) => (
  <View style={[styles.infoPill, full && styles.infoPillFull]}>
    <View style={styles.infoLabelRow}>
      <MaterialCommunityIcons name={icon as any} size={13} color="#2563EB" />
      <Text style={styles.infoLabel}>{label}</Text>
    </View>
    <Text style={styles.infoValue}>{value}</Text>
  </View>
);

const AnalyticsPill = ({ icon, label, value }: { icon: string; label: string; value: string }) => (
  <View style={styles.analyticsPill}>
    <View style={styles.infoLabelRow}>
      <MaterialCommunityIcons name={icon as any} size={13} color="#2563EB" />
      <Text style={styles.infoLabel}>{label}</Text>
    </View>
    <Text style={styles.analyticsValue}>{value}</Text>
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
  claimLimitCard: {
    borderRadius: 16,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
    gap: 12,
  },
  claimLimitHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  claimLimitHeaderText: {
    flex: 1,
    gap: 2,
  },
  claimLimitTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
  },
  claimLimitSubtext: {
    fontSize: 12,
    lineHeight: 17,
    color: '#64748B',
    fontWeight: '600',
  },
  claimLimitStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 18,
  },
  claimLimitBtn: {
    width: 42,
    height: 42,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  claimLimitBtnDisabled: {
    opacity: 0.45,
  },
  claimLimitValue: {
    minWidth: 72,
    textAlign: 'center',
    fontSize: 28,
    fontWeight: '800',
    color: '#0F172A',
  },
  claimLimitHint: {
    textAlign: 'center',
    fontSize: 12,
    color: '#64748B',
    fontWeight: '600',
  },
  saveClaimLimitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingVertical: 12,
  },
  saveClaimLimitBtnDisabled: {
    opacity: 0.55,
  },
  saveClaimLimitBtnText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '800',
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
  statusPaused: {
    backgroundColor: '#F59E0B',
  },
  pausedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginLeft: 'auto',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  pausedBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#B45309',
    letterSpacing: 0.4,
  },
  pauseToggleBtn: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 12,
    paddingVertical: 12,
    borderWidth: 1,
  },
  pauseToggleBtnActive: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FCD34D',
  },
  resumeToggleBtn: {
    backgroundColor: '#ECFDF3',
    borderColor: '#86EFAC',
  },
  pauseToggleBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#B45309',
  },
  resumeToggleBtnText: {
    color: '#047857',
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
  analyticsCard: {
    borderRadius: 16,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
    gap: 12,
  },
  analyticsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  analyticsHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  analyticsTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
  },
  usersLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  usersLinkText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.primaryDark,
  },
  usersCountBadge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EFF6FF',
  },
  usersCountBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#2563EB',
  },
  analyticsLoader: {
    alignSelf: 'center',
    marginVertical: 8,
  },
  analyticsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  analyticsPill: {
    width: '48.5%',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    padding: 10,
    gap: 4,
  },
  analyticsValue: {
    fontSize: 18,
    color: '#0F172A',
    fontWeight: '800',
  },
  rateRow: {
    gap: 4,
    paddingTop: 2,
  },
  rateText: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '600',
  },
  qrCard: {
    borderRadius: 16,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
    gap: 12,
    alignItems: 'center',
  },
  qrHeader: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  qrTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  qrSubtext: {
    alignSelf: 'stretch',
    fontSize: 13,
    lineHeight: 19,
    color: '#64748B',
    textAlign: 'center',
  },
  qrPreviewShot: {
    alignSelf: 'center',
  },
  customizeQrBtn: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  customizeQrBtnText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '800',
    color: colors.primaryDark,
  },
  downloadQrBtn: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.primary,
    borderRadius: 14,
    paddingVertical: 14,
    marginTop: 4,
  },
  downloadQrBtnDisabled: {
    opacity: 0.55,
  },
  downloadQrBtnText: {
    color: colors.white,
    fontSize: 14,
    fontWeight: '800',
  },
});
