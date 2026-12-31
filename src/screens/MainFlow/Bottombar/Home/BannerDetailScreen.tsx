import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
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
import { TermsBulletList } from '../../../../components/TermsBulletField';
import DisplayableImage from '../../../../components/DisplayableImage';
import BrandedQrPreview from '../../../../components/BrandedQrPreview';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { colors } from '../../../../helpers/styles';
import { formatRupee } from '../../../../helpers/currency';
import ScreenHeader from '../../../../components/ScreenHeader';
import {
  fetchOfferAnalyticsRequest,
  fetchOfferReviewsRequest,
  MerchantOffer,
  OfferAnalyticsResponse,
  OfferClickDay,
  OfferReviewItem,
  OfferReviewSummary,
  OfferUserActivity,
  toggleOfferPauseRequest,
  updateOfferClaimLimitRequest,
} from '../../../../services/merchantApi';
import { resolveProfileImageUri } from '../../../../helpers/profileDocumentUtils';
import { canToggleOfferPause, isOfferPaused } from './bannerFlow/bannerFlowUtils';
import { encodeOfferQrDisplayValue } from '../../../../helpers/offerQrCode';
import { resolveJournalShopId } from '../../../../helpers/customerJournalUtils';
import { useAppContext } from '../../../../context/AppContext';
import { useCatalogWording } from '../../../../helpers/useCatalogWording';
import { formatMetricCount } from '../../../../helpers/analytics';
import { saveImageToGallery } from '../../../../helpers/saveImageToGallery';
import { appAlert } from '../../../../services/dialogService';
import { formatOfferDiscountDisplay } from '../../../../helpers/offerDiscountDisplay';
import { toAbsoluteMediaUrl } from '../../../../helpers/mediaUrl';
import { collectOfferImageUris, formatOfferApprovalStatus } from '../../../../helpers/offerMediaUtils';
import OfferImageCarousel from '../../../../components/OfferImageCarousel';
import { isComboListOffer } from '../../../../services/comboOfferApi';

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

const formatDateTimeLabel = (value?: string | null) => {
  if (!value) return '-';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const readClickerProfile = (entry: OfferUserActivity) => {
  const profile = entry.user;
  if (!profile || typeof profile === 'string') {
    return {
      name: typeof profile === 'string' && profile ? profile : 'Customer',
      phone: '',
      email: '',
      avatarUri: '',
    };
  }
  return {
    name: profile.name?.trim() || 'Customer',
    phone: profile.phone?.trim() || '',
    email: profile.email?.trim() || '',
    avatarUri: resolveProfileImageUri(profile.profileImage),
  };
};

const MIN_CLAIM_LIMIT = 1;
const MAX_CLAIM_LIMIT = 9999;

const normalizeClaimLimit = (value: number) =>
  Math.min(MAX_CLAIM_LIMIT, Math.max(MIN_CLAIM_LIMIT, Math.round(value)));

type OfferProductDetail = {
  id: string;
  name: string;
  price?: number;
  discountedPrice?: number;
  unitSize?: string;
  thumbnail?: string;
};

const readAmount = (value: unknown) => {
  const amount = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(amount) ? amount : undefined;
};

const resolveOfferProducts = (offer: MerchantOffer): OfferProductDetail[] => {
  const raw = (offer as MerchantOffer & { product_id?: unknown; products?: unknown }).product_id
    ?? (offer as { products?: unknown }).products;
  const list = Array.isArray(raw) ? raw : raw ? [raw] : [];

  return list.flatMap((item, index) => {
    if (!item || typeof item !== 'object') return [];
    const record = item as Record<string, unknown>;
    const name = String(record.name || '').trim();
    const thumbnail = collectOfferImageUris({
      thumbnail: record.thumbnail,
      images: record.images,
    })[0];
    if (!name && !thumbnail) return [];
    return [{
      id: String(record._id || index),
      name: name || 'Item',
      price: readAmount(record.price),
      discountedPrice: readAmount(record.discounted_price),
      unitSize: record.unit_size ? String(record.unit_size) : '',
      thumbnail,
    }];
  });
};

const BannerDetailScreen = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();

  useFocusEffect(
    useCallback(() => {
      const onHardwareBackPress = () => {
        if (navigation.canGoBack()) {
          navigation.goBack();
          return true;
        }
        return false;
      };
      const subscription = BackHandler.addEventListener('hardwareBackPress', onHardwareBackPress);
      return () => subscription.remove();
    }, [navigation]),
  );
  const banner = route?.params?.banner as MerchantOffer | undefined;
  const { authToken, merchant, merchantProfileSnapshot } = useAppContext();
  const { w } = useCatalogWording();
  const qrPreviewRef = useRef<ViewShot>(null);
  const [analytics, setAnalytics] = useState<OfferAnalyticsResponse | null>(null);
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
  const [reviewSummary, setReviewSummary] = useState<OfferReviewSummary | null>(null);
  const [reviews, setReviews] = useState<OfferReviewItem[]>([]);
  const [isReviewsLoading, setIsReviewsLoading] = useState(false);

  const imageUris = useMemo(() => collectOfferImageUris(banner), [banner]);
  const isCombo = isComboListOffer(banner);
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

  const showPauseControls = banner ? !isCombo && canToggleOfferPause(banner) : false;
  const discountLabel = useMemo(
    () => (banner ? formatOfferDiscountDisplay(banner) : '-'),
    [banner],
  );
  const offerProducts = useMemo(
    () => (banner && !isCombo ? resolveOfferProducts(banner) : []),
    [banner, isCombo],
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
    if (!authToken || !banner?._id || isComboListOffer(banner)) {
      setAnalytics(null);
      return;
    }

    let cancelled = false;

    const loadAnalytics = async () => {
      try {
        setIsAnalyticsLoading(true);
        const response = await fetchOfferAnalyticsRequest(authToken, banner._id);
        if (!cancelled) {
          setAnalytics(response);
        }
      } catch {
        if (!cancelled) {
          setAnalytics(null);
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

  useEffect(() => {
    if (!authToken || !banner?._id) {
      setReviewSummary(null);
      setReviews([]);
      return;
    }

    let cancelled = false;
    const loadReviews = async () => {
      try {
        setIsReviewsLoading(true);
        const response = await fetchOfferReviewsRequest(authToken, banner._id);
        if (!cancelled) {
          setReviewSummary(response.summary);
          setReviews(response.reviews);
        }
      } catch {
        if (!cancelled) {
          setReviewSummary(null);
          setReviews([]);
        }
      } finally {
        if (!cancelled) setIsReviewsLoading(false);
      }
    };

    loadReviews();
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
      const fileName = `nearet_offer_qr_${safeTitle}_${Date.now()}.png`;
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
      <ScreenHeader
        title={isCombo ? 'Combo Offer' : 'Offer Detail'}
        onBack={() => navigation.goBack()}
      />

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <OfferImageCarousel uris={imageUris} style={styles.bannerImage} resizeMode="cover" intervalMs={2400} />

        <View style={styles.mainCard}>
          <Text style={styles.offerTitle}>{banner.title || 'Untitled Offer'}</Text>
          <Text style={styles.offerDescription}>{banner.description || 'No description available.'}</Text>
          {banner.terms_and_conditions ? (
            <View style={styles.termsBlock}>
              <Text style={styles.offerTitle}>Terms & Conditions</Text>
              <TermsBulletList text={banner.terms_and_conditions} textStyle={styles.metaText} />
            </View>
          ) : null}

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

        {!isCombo && offerProducts.length ? (
          <View style={styles.mainCard}>
            <Text style={styles.offerTitle}>{w('Products')}</Text>
            {offerProducts.map((product) => {
              const salePrice = product.discountedPrice;
              const hasSale = salePrice != null && product.price != null && salePrice > 0 && salePrice < product.price;
              return (
                <View key={product.id} style={styles.comboItem}>
                  {product.thumbnail ? (
                    <DisplayableImage uri={product.thumbnail} style={styles.comboThumb} resizeMode="cover" />
                  ) : (
                    <View style={[styles.comboThumb, styles.bannerPlaceholder]}>
                      <MaterialCommunityIcons name="package-variant" size={18} color="#94A3B8" />
                    </View>
                  )}
                  <View style={styles.comboCopy}>
                    <Text style={styles.comboName}>{product.name}</Text>
                    {product.unitSize ? (
                      <Text style={styles.metaText}>Size {product.unitSize}</Text>
                    ) : null}
                  </View>
                  {product.price != null || salePrice != null ? (
                    <View style={styles.comboPrices}>
                      {hasSale ? <Text style={styles.comboStrike}>{formatRupee(product.price || 0)}</Text> : null}
                      <Text style={styles.comboPrice}>{formatRupee((hasSale ? salePrice : product.price ?? salePrice) || 0)}</Text>
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
        ) : null}

        {isCombo && banner.combo_products?.length ? (
          <View style={styles.mainCard}>
            <Text style={styles.offerTitle}>Combo items</Text>
            {banner.combo_products.map((product, index) => {
              const image = collectOfferImageUris({ thumbnail: product.image })[0];
              return (
                <View key={`${product.name}-${index}`} style={styles.comboItem}>
                  {image ? (
                    <DisplayableImage uri={image} style={styles.comboThumb} resizeMode="cover" />
                  ) : (
                    <View style={[styles.comboThumb, styles.bannerPlaceholder]}>
                      <MaterialCommunityIcons name="image-outline" size={18} color="#94A3B8" />
                    </View>
                  )}
                  <View style={styles.comboCopy}>
                    <Text style={styles.comboName}>{product.name || 'Item'}</Text>
                    <Text style={styles.metaText}>
                      Qty {product.quantity || 1}
                      {product.weight_size ? ` · ${product.weight_size}` : ''}
                    </Text>
                    {product.description ? (
                      <Text style={styles.metaText} numberOfLines={2}>{product.description}</Text>
                    ) : null}
                  </View>
                  <View style={styles.comboPrices}>
                    <Text style={styles.comboStrike}>{formatRupee(product.original_price || 0)}</Text>
                    <Text style={styles.comboPrice}>{formatRupee(product.combo_price || 0)}</Text>
                  </View>
                </View>
              );
            })}
            {banner.combo_tags?.length ? (
              <View style={styles.tagRow}>
                {banner.combo_tags.map((tag) => (
                  <View key={tag} style={styles.tagChip}>
                    <Text style={styles.tagText}>#{tag}</Text>
                  </View>
                ))}
              </View>
            ) : null}
          </View>
        ) : null}

        <View style={styles.mainCard}>
          <View style={styles.reviewHeader}>
            <Text style={styles.offerTitle}>Reviews</Text>
            {reviewSummary ? (
              <Text style={styles.reviewCount}>{reviewSummary.totalCount} review{reviewSummary.totalCount === 1 ? '' : 's'}</Text>
            ) : null}
          </View>
          {isReviewsLoading ? (
            <ActivityIndicator color={colors.primary} style={styles.reviewLoader} />
          ) : (
            <>
              <View style={styles.reviewSummaryRow}>
                <Text style={styles.reviewAverage}>
                  {reviewSummary ? reviewSummary.averageRating.toFixed(1) : '0.0'}
                </Text>
                <View style={styles.reviewSummaryCopy}>
                  <StarRow rating={reviewSummary?.averageRating || 0} />
                  <Text style={styles.metaText}>
                    {reviewSummary?.verifiedCount || 0} verified
                  </Text>
                </View>
              </View>
              {[5, 4, 3, 2, 1].map((star) => {
                const count = reviewSummary?.breakdown[String(star) as '1' | '2' | '3' | '4' | '5'] || 0;
                const total = reviewSummary?.totalCount || 0;
                const width = total > 0 ? `${Math.round((count / total) * 100)}%` : '0%';
                return (
                  <View key={star} style={styles.breakdownRow}>
                    <Text style={styles.breakdownLabel}>{star}</Text>
                    <View style={styles.breakdownTrack}>
                      <View style={[styles.breakdownFill, { width }]} />
                    </View>
                    <Text style={styles.breakdownCount}>{count}</Text>
                  </View>
                );
              })}
              {reviews.length ? (
                reviews.map((review) => (
                  <View key={review.id} style={styles.reviewItem}>
                    <View style={styles.reviewItemTop}>
                      {review.avatar ? (
                        <Image source={{ uri: toAbsoluteMediaUrl(review.avatar) }} style={styles.reviewAvatar} />
                      ) : (
                        <View style={styles.reviewAvatarFallback}>
                          <MaterialCommunityIcons name="account" size={16} color="#64748B" />
                        </View>
                      )}
                      <View style={styles.reviewAuthorWrap}>
                        <Text style={styles.reviewAuthor}>{review.author}</Text>
                        <View style={styles.reviewMetaRow}>
                          {review.verified ? <Text style={styles.verifiedText}>Verified purchase</Text> : null}
                          {review.approvalStatus ? (
                            <Text style={styles.reviewStatus}>{review.approvalStatus}</Text>
                          ) : null}
                        </View>
                      </View>
                    </View>
                    <StarRow rating={review.rating} />
                    {review.title ? <Text style={styles.reviewTitle}>{review.title}</Text> : null}
                    {review.comment ? <Text style={styles.reviewComment}>{review.comment}</Text> : null}
                    {review.tags.length ? (
                      <View style={styles.reviewTagRow}>
                        {review.tags.map((tag) => (
                          <View key={tag} style={styles.reviewTag}>
                            <Text style={styles.reviewTagText}>{tag}</Text>
                          </View>
                        ))}
                      </View>
                    ) : null}
                    {review.images.length ? (
                      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.reviewImages}>
                        {review.images.map((image) => (
                          <DisplayableImage key={image} uri={toAbsoluteMediaUrl(image)} style={styles.reviewPhoto} />
                        ))}
                      </ScrollView>
                    ) : null}
                    <Text style={styles.metaText}>
                      {review.createdAt ? formatDateLabel(review.createdAt) : ''}
                      {review.helpfulVotesCount ? `${review.createdAt ? ' · ' : ''}${review.helpfulVotesCount} helpful` : ''}
                    </Text>
                    {review.merchantReply ? (
                      <View style={styles.merchantReply}>
                        <Text style={styles.merchantReplyLabel}>Your reply</Text>
                        <Text style={styles.reviewComment}>{review.merchantReply}</Text>
                      </View>
                    ) : null}
                  </View>
                ))
              ) : (
                <Text style={styles.metaText}>No reviews for this offer yet.</Text>
              )}
            </>
          )}
        </View>

        {!isCombo ? <View style={styles.claimLimitCard}>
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
        </View> : null}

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
                    {formatMetricCount(analytics?.summary?.uniqueUsersCount || reviews.length)}
                  </Text>
                </View>
              ) : null}
              <MaterialCommunityIcons name="chevron-right" size={18} color="#64748B" />
            </TouchableOpacity>
          </View>

          {isAnalyticsLoading ? (
            <ActivityIndicator size="small" color={colors.primary} style={styles.analyticsLoader} />
          ) : (
            <OfferAnalyticsBody analytics={analytics} />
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

const StarRow = ({ rating }: { rating: number }) => (
  <View style={styles.starRow}>
    {[1, 2, 3, 4, 5].map((star) => (
      <MaterialCommunityIcons
        key={star}
        name={rating >= star ? 'star' : rating >= star - 0.5 ? 'star-half-full' : 'star-outline'}
        size={14}
        color="#F59E0B"
      />
    ))}
  </View>
);

const InfoPill = ({ icon, label, value, full = false }: { icon: string; label: string; value: string; full?: boolean }) => (
  <View style={[styles.infoPill, full && styles.infoPillFull]}>
    <View style={styles.infoLabelRow}>
      <MaterialCommunityIcons name={icon as any} size={13} color="#2563EB" />
      <Text style={styles.infoLabel}>{label}</Text>
    </View>
    <Text style={styles.infoValue}>{value}</Text>
  </View>
);

const OfferAnalyticsBody = ({ analytics }: { analytics: OfferAnalyticsResponse | null }) => {
  const summary = analytics?.summary;
  const clickPage = analytics?.clickedUsers && !Array.isArray(analytics.clickedUsers)
    ? analytics.clickedUsers
    : undefined;
  const clickers = Array.isArray(clickPage?.data) ? (clickPage.data as OfferUserActivity[]) : [];
  const days = Array.isArray(analytics?.dailyBreakdown) ? (analytics.dailyBreakdown as OfferClickDay[]) : [];
  const showLegacy = Boolean(
    summary &&
      (summary.totalRedeems || summary.totalClaims || summary.totalFootfall || summary.clickToRedeemRate || summary.redeemToClaimRate),
  );
  const hiddenClickers = Math.max(0, Number(clickPage?.total || 0) - clickers.length);

  return (
    <>
      <View style={styles.analyticsGrid}>
        <AnalyticsPill icon="cursor-default-click-outline" label="Clicks" value={formatMetricCount(summary?.totalClicks)} />
        <AnalyticsPill icon="account-group-outline" label="Unique users" value={formatMetricCount(summary?.uniqueUsersCount)} />
        <AnalyticsPill icon="calendar-check-outline" label="Active days" value={formatMetricCount(summary?.activeDaysCount)} />
        {showLegacy ? (
          <>
            <AnalyticsPill icon="ticket-confirmation-outline" label="Redeems" value={formatMetricCount(summary?.totalRedeems)} />
            <AnalyticsPill icon="account-check-outline" label="Claims" value={formatMetricCount(summary?.totalClaims)} />
            <AnalyticsPill icon="store-check-outline" label="Footfall" value={formatMetricCount(summary?.totalFootfall)} />
          </>
        ) : null}
      </View>

      {showLegacy ? (
        <View style={styles.rateRow}>
          {summary?.clickToRedeemRate ? (
            <Text style={styles.rateText}>Click to redeem: {summary.clickToRedeemRate}</Text>
          ) : null}
          {summary?.redeemToClaimRate ? (
            <Text style={styles.rateText}>Redeem to claim: {summary.redeemToClaimRate}</Text>
          ) : null}
        </View>
      ) : null}

      <View style={styles.analyticsSection}>
        <Text style={styles.analyticsSectionTitle}>Who clicked</Text>
        {clickers.length === 0 ? (
          <Text style={styles.analyticsEmpty}>No clicks in this date range yet.</Text>
        ) : (
          clickers.map((entry, index) => {
            const profile = readClickerProfile(entry);
            return (
              <View key={`${profile.phone || profile.name}-${index}`} style={styles.clickerRow}>
                {profile.avatarUri ? (
                  <Image source={{ uri: profile.avatarUri }} style={styles.clickerAvatar} />
                ) : (
                  <View style={styles.clickerAvatarPlaceholder}>
                    <MaterialCommunityIcons name="account" size={18} color="#64748B" />
                  </View>
                )}
                <View style={styles.clickerBody}>
                  <Text style={styles.clickerName}>{profile.name}</Text>
                  {profile.phone ? <Text style={styles.clickerMeta}>{profile.phone}</Text> : null}
                  {profile.email ? <Text style={styles.clickerMeta}>{profile.email}</Text> : null}
                  <Text style={styles.clickerMeta}>Clicked {formatDateTimeLabel(entry.clickedAt)}</Text>
                </View>
              </View>
            );
          })
        )}
        {hiddenClickers > 0 ? (
          <Text style={styles.analyticsEmpty}>
            Showing {clickers.length} of {clickPage?.total} clicked users.
          </Text>
        ) : null}
      </View>

      {days.length > 0 ? (
        <View style={styles.analyticsSection}>
          <Text style={styles.analyticsSectionTitle}>Daily breakdown</Text>
          {days.map((day, index) => (
            <View key={`${day.date || index}`} style={styles.dayBlock}>
              <View style={styles.dayHeader}>
                <Text style={styles.dayDate}>{formatDateLabel(day.date)}</Text>
                <Text style={styles.dayCounts}>
                  {formatMetricCount(day.totalClicks)} clicks · {formatMetricCount(day.uniqueUsersCount)} users
                </Text>
              </View>
              {day.clickedUsers.map((entry, userIndex) => {
                const profile = readClickerProfile(entry);
                return (
                  <Text key={`${profile.phone || profile.name}-${userIndex}`} style={styles.dayUser}>
                    {profile.name}
                    {profile.phone ? ` · ${profile.phone}` : ''}
                    {entry.clickedAt ? ` · ${formatDateTimeLabel(entry.clickedAt)}` : ''}
                  </Text>
                );
              })}
            </View>
          ))}
        </View>
      ) : null}
    </>
  );
};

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
  comboItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  comboThumb: { width: 54, height: 54, borderRadius: 12, backgroundColor: '#E2E8F0' },
  comboCopy: { flex: 1, minWidth: 0, gap: 2 },
  comboName: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
  comboPrices: { alignItems: 'flex-end', gap: 2 },
  comboStrike: { color: '#94A3B8', textDecorationLine: 'line-through', fontWeight: '700', fontSize: 12 },
  comboPrice: { color: '#EA580C', fontWeight: '800', fontSize: 15 },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tagChip: { backgroundColor: '#EFF6FF', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  tagText: { color: '#2563EB', fontWeight: '700', fontSize: 12 },
  offerTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0F172A',
  },
  reviewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  reviewCount: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748B',
  },
  reviewLoader: {
    marginVertical: 12,
  },
  reviewSummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  reviewAverage: {
    fontSize: 28,
    fontWeight: '800',
    color: '#0F172A',
  },
  reviewSummaryCopy: {
    gap: 4,
  },
  starRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  breakdownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  breakdownLabel: {
    width: 12,
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
  },
  breakdownTrack: {
    flex: 1,
    height: 6,
    borderRadius: 6,
    backgroundColor: '#E2E8F0',
    overflow: 'hidden',
  },
  breakdownFill: {
    height: '100%',
    borderRadius: 6,
    backgroundColor: '#F59E0B',
  },
  breakdownCount: {
    width: 24,
    textAlign: 'right',
    fontSize: 12,
    fontWeight: '700',
    color: '#64748B',
  },
  reviewItem: {
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    paddingTop: 10,
    gap: 4,
  },
  reviewItemTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  reviewAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#E2E8F0',
  },
  reviewAvatarFallback: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  reviewAuthorWrap: { flex: 1, gap: 2 },
  reviewAuthor: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
  },
  reviewMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  reviewStatus: { fontSize: 11, fontWeight: '700', color: '#15803D', textTransform: 'capitalize' },
  reviewTitle: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
  reviewTagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  reviewTag: { backgroundColor: '#F1F5F9', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  reviewTagText: { fontSize: 11, fontWeight: '700', color: '#475569' },
  reviewImages: { gap: 8 },
  reviewPhoto: { width: 72, height: 72, borderRadius: 10, backgroundColor: '#E2E8F0' },
  merchantReply: { backgroundColor: '#F8FAFC', borderRadius: 10, padding: 8, gap: 2 },
  merchantReplyLabel: { fontSize: 11, fontWeight: '800', color: '#64748B' },
  verifiedText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#047857',
  },
  reviewComment: {
    fontSize: 13,
    lineHeight: 18,
    color: '#334155',
  },
  termsBlock: { marginTop: 12, gap: 4 },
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
  analyticsSection: {
    gap: 8,
    paddingTop: 4,
  },
  analyticsSectionTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0F172A',
  },
  analyticsEmpty: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '600',
  },
  clickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 6,
  },
  clickerAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#E2E8F0',
  },
  clickerAvatarPlaceholder: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  clickerBody: {
    flex: 1,
    gap: 1,
  },
  clickerName: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0F172A',
  },
  clickerMeta: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '600',
  },
  dayBlock: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    padding: 10,
    gap: 4,
  },
  dayHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  dayDate: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0F172A',
  },
  dayCounts: {
    fontSize: 11,
    fontWeight: '700',
    color: '#2563EB',
  },
  dayUser: {
    fontSize: 12,
    color: '#475569',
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
