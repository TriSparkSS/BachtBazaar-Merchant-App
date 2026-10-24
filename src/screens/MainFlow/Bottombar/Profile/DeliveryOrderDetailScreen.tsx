import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ScreenSafeArea from '../../../../components/ScreenSafeArea';
import ScreenHeader from '../../../../components/ScreenHeader';
import { useAppContext } from '../../../../context/AppContext';
import { resolveCatalogKind } from '../Home/offerFlow/merchantItemMode';
import type { CatalogPickerResult } from '../Home/offerFlow/OfferCatalogPickerScreen';
import { formatRupee } from '../../../../helpers/currency';
import { formatDisplayText } from '../../../../helpers/addressUtils';
import { appAlert } from '../../../../services/dialogService';
import {
  DeliveryOrder,
  respondDeliveryOrderRequest,
  updateDeliveryOrderStatusRequest,
} from '../../../../services/deliveryApi';
import {
  DELIVERY_TIME_OPTIONS,
  formatDeliveryTimestamp,
  getDeliveryStatusColor,
  getDeliveryStatusLabel,
  isCancelledDeliveryOrder,
  isCompletedDeliveryOrder,
  isDeclinedDeliveryOrder,
  isDeliveredDeliveryOrder,
  isOutForDeliveryOrder,
  isPendingDeliveryOrder,
  isPreparingDeliveryOrder,
  parseDeliveryMinutes,
  resolveEstimatedMinutes,
  resolveOrderAddress,
  resolveOrderCancelReason,
  resolveOrderCustomerName,
  resolveOrderCustomerPhone,
  resolveOrderDeclineReason,
  resolveOrderDistance,
  resolveOrderEarnings,
  resolveOrderItems,
  resolveOrderNumber,
} from '../../../../helpers/deliveryUtils';
import { deliveryTheme } from '../../../../helpers/deliveryTheme';
import DeliveryProgressSteps from './delivery/DeliveryProgressSteps';

type RouteParams = {
  order: DeliveryOrder;
};

const GREEN = deliveryTheme.success;
const GREEN_LIGHT = deliveryTheme.successLight;
const GREEN_DARK = deliveryTheme.successDark;

type InfoRowProps = {
  icon: string;
  label: string;
  value: string;
  onPress?: () => void;
};

const InfoRow = ({ icon, label, value, onPress }: InfoRowProps) => {
  const content = (
    <View style={styles.infoRow}>
      <View style={styles.infoIconWrap}>
        <MaterialCommunityIcons name={icon as any} size={18} color={deliveryTheme.primary} />
      </View>
      <View style={styles.infoTextWrap}>
        <Text style={styles.infoLabel}>{label}</Text>
        <Text style={styles.infoValue}>{value}</Text>
      </View>
      {onPress ? <MaterialCommunityIcons name="chevron-right" size={20} color="#94A3B8" /> : null}
    </View>
  );

  if (onPress) {
    return (
      <TouchableOpacity activeOpacity={0.85} onPress={onPress}>
        {content}
      </TouchableOpacity>
    );
  }
  return content;
};

const StatusIllustration = ({
  icon,
  title,
  subtitle,
  accent = GREEN,
}: {
  icon: string;
  title: string;
  subtitle: string;
  accent?: string;
}) => (
  <View style={styles.illustrationCard}>
    <View style={[styles.illustrationCircle, { backgroundColor: `${accent}18` }]}>
      <View style={[styles.illustrationInner, { backgroundColor: `${accent}22` }]}>
        <MaterialCommunityIcons name={icon as any} size={72} color={accent} />
      </View>
    </View>
    <Text style={styles.illustrationTitle}>{title}</Text>
    <Text style={styles.illustrationSub}>{subtitle}</Text>
  </View>
);

const DeliveryOrderDetailScreen = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const insets = useSafeAreaInsets();
  const { authToken, shopDraft } = useAppContext();
  const initialOrder = (route.params as RouteParams)?.order;

  const [order, setOrder] = useState<DeliveryOrder>(initialOrder);
  const [showAcceptPanel, setShowAcceptPanel] = useState(false);
  const [selectedMinutes, setSelectedMinutes] = useState(30);
  const [useCustomTime, setUseCustomTime] = useState(false);
  const [customMinutes, setCustomMinutes] = useState('');
  const [merchantDeliversSelf, setMerchantDeliversSelf] = useState(true);
  const [giftItem, setGiftItem] = useState<CatalogPickerResult | null>(null);
  const [showDeclineModal, setShowDeclineModal] = useState(false);
  const [declineReason, setDeclineReason] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isPending = isPendingDeliveryOrder(order);
  const isPreparing = isPreparingDeliveryOrder(order);
  const isOutForDelivery = isOutForDeliveryOrder(order);
  const isDelivered = isDeliveredDeliveryOrder(order);
  const isCancelled = isCancelledDeliveryOrder(order);
  const isDeclined = isDeclinedDeliveryOrder(order);
  const isCompleted = isCompletedDeliveryOrder(order);
  const statusStyle = getDeliveryStatusColor(order.status);
  const cancelReason = resolveOrderCancelReason(order);
  const orderDeclineReason = resolveOrderDeclineReason(order);

  const effectiveMinutes = useMemo(() => {
    if (useCustomTime) return parseDeliveryMinutes(customMinutes, selectedMinutes);
    return selectedMinutes;
  }, [useCustomTime, customMinutes, selectedMinutes]);

  const headerTitle = useMemo(() => {
    if (showAcceptPanel) return 'Accept Request';
    if (isPending) return 'New Delivery Request';
    if (isPreparing) return 'Order Accepted';
    if (isOutForDelivery) return 'Out for Delivery';
    return 'Order Details';
  }, [showAcceptPanel, isPending, isPreparing, isOutForDelivery]);

  const catalogKind = resolveCatalogKind(shopDraft);
  const catalogLabel = catalogKind === 'service' ? 'service' : 'product';

  const openGiftCatalogPicker = () => {
    navigation.navigate('OfferCatalogPickerScreen', {
      catalogType: catalogKind,
      selectedId: giftItem?.id || '',
      title: catalogKind === 'service' ? 'Select Gift Service' : 'Select Gift Product',
      onSelect: (result: CatalogPickerResult) => {
        setGiftItem(result);
      },
    });
  };

  const handleAccept = async () => {
    if (!authToken || isSubmitting) return;
    if (useCustomTime && !customMinutes.trim()) {
      appAlert('Delivery time required', 'Please enter custom delivery time in minutes.');
      return;
    }
    try {
      setIsSubmitting(true);
      const response = await respondDeliveryOrderRequest(authToken, order._id, {
        action: 'accept',
        estimatedMinutes: effectiveMinutes,
        timeUnit: 'minutes',
        giftProductId: giftItem?.id,
        merchantDeliversSelf,
      });
      const updated = response.data || {
        ...order,
        status: 'accepted',
        estimatedDeliveryMinutes: effectiveMinutes,
      };
      setOrder({
        ...order,
        ...updated,
        status: updated.status || 'accepted',
        estimatedDeliveryMinutes: resolveEstimatedMinutes(updated) ?? effectiveMinutes,
      });
      setShowAcceptPanel(false);
      appAlert('Order accepted', `Delivery time set to ${effectiveMinutes} minutes.`);
    } catch (error: any) {
      appAlert('Accept failed', error?.message || 'Unable to accept this delivery request.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDecline = async () => {
    if (!authToken || isSubmitting) return;
    const reason = declineReason.trim();
    if (!reason) {
      appAlert('Decline reason required', 'Please enter a reason for declining this request.');
      return;
    }
    try {
      setIsSubmitting(true);
      await respondDeliveryOrderRequest(authToken, order._id, {
        action: 'decline',
        declineReason: reason,
      });
      setShowDeclineModal(false);
      appAlert('Request declined', 'The delivery request has been declined.');
      navigation.goBack();
    } catch (error: any) {
      appAlert('Decline failed', error?.message || 'Unable to decline this delivery request.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReadyForDelivery = async () => {
    if (!authToken || isSubmitting) return;
    try {
      setIsSubmitting(true);
      const response = await updateDeliveryOrderStatusRequest(authToken, order._id, {
        status: 'dispatched',
      });
      const updated = response.data || { ...order, status: 'dispatched' };
      setOrder({ ...order, ...updated, status: updated.status || 'dispatched' });
      appAlert('Ready for delivery', 'Order is now dispatched for delivery.');
    } catch (error: any) {
      appAlert('Update failed', error?.message || 'Unable to update order status.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleMarkDelivered = async () => {
    if (!authToken || isSubmitting) return;
    try {
      setIsSubmitting(true);
      const response = await updateDeliveryOrderStatusRequest(authToken, order._id, {
        status: 'delivered',
        paymentStatus: 'paid_cash_on_delivery',
      });
      const updated = response.data || { ...order, status: 'delivered' };
      setOrder({ ...order, ...updated, status: updated.status || 'delivered' });
      appAlert('Order delivered', 'This delivery has been marked as completed.');
      navigation.goBack();
    } catch (error: any) {
      appAlert('Update failed', error?.message || 'Unable to mark order as delivered.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const callCustomer = () => {
    const phone = resolveOrderCustomerPhone(order);
    if (!phone) return;
    Linking.openURL(`tel:${phone.replace(/\s/g, '')}`).catch(() => {
      appAlert('Call failed', 'Unable to open phone dialer.');
    });
  };

  if (!order) {
    return (
      <ScreenSafeArea style={styles.container}>
        <ScreenHeader title="Delivery Order" />
        <View style={styles.centerWrap}>
          <Text style={styles.emptyText}>Order not found.</Text>
        </View>
      </ScreenSafeArea>
    );
  }

  const orderNumber = resolveOrderNumber(order);
  const customerPhone = resolveOrderCustomerPhone(order);
  const items = resolveOrderItems(order);
  const estimatedMinutes = resolveEstimatedMinutes(order);

  const renderPriceBreakdown = () => (
    <View style={styles.priceCard}>
      <Text style={styles.sectionTitle}>Order Summary</Text>
      {order.itemPrice != null ? (
        <View style={styles.priceRow}>
          <Text style={styles.priceLabel}>Item Price</Text>
          <Text style={styles.priceValue}>{formatRupee(order.itemPrice)}</Text>
        </View>
      ) : null}
      {order.deliveryFee != null ? (
        <View style={styles.priceRow}>
          <Text style={styles.priceLabel}>Delivery Fee</Text>
          <Text style={[styles.priceValue, styles.earningsValue]}>{formatRupee(order.deliveryFee)}</Text>
        </View>
      ) : null}
      {order.platformFee != null ? (
        <View style={styles.priceRow}>
          <Text style={styles.priceLabel}>Platform Fee</Text>
          <Text style={styles.priceValue}>{formatRupee(order.platformFee)}</Text>
        </View>
      ) : null}
      {order.totalAmount != null ? (
        <>
          <View style={styles.priceDivider} />
          <View style={styles.priceRow}>
            <Text style={styles.totalLabel}>Total Amount</Text>
            <Text style={styles.totalValue}>{formatRupee(order.totalAmount)}</Text>
          </View>
        </>
      ) : null}
      {order.paymentStatus ? (
        <View style={styles.paymentBadge}>
          <MaterialCommunityIcons name="credit-card-outline" size={14} color="#64748B" />
          <Text style={styles.paymentText}>Payment: {order.paymentStatus.replace(/_/g, ' ')}</Text>
        </View>
      ) : null}
      {isDelivered ? (
        <View style={styles.earningsBanner}>
          <MaterialCommunityIcons name="cash-multiple" size={20} color={GREEN_DARK} />
          <View style={{ flex: 1 }}>
            <Text style={styles.earningsBannerLabel}>Your Delivery Earnings</Text>
            <Text style={styles.earningsBannerValue}>{resolveOrderEarnings(order)}</Text>
          </View>
        </View>
      ) : isCancelled || isDeclined ? (
        <View style={styles.noEarningsBanner}>
          <MaterialCommunityIcons name="information-outline" size={18} color={deliveryTheme.textMuted} />
          <Text style={styles.noEarningsText}>No delivery earnings — this order did not complete.</Text>
        </View>
      ) : (
        <View style={styles.earningsBanner}>
          <MaterialCommunityIcons name="cash-multiple" size={20} color={GREEN_DARK} />
          <View style={{ flex: 1 }}>
            <Text style={styles.earningsBannerLabel}>Your Delivery Earnings</Text>
            <Text style={styles.earningsBannerValue}>{resolveOrderEarnings(order)}</Text>
          </View>
        </View>
      )}
    </View>
  );

  const renderAcceptPanel = () => (
    <>
      <View style={styles.card}>
        <InfoRow icon="account-outline" label="Customer" value={resolveOrderCustomerName(order)} />
        {customerPhone ? (
          <InfoRow icon="phone-outline" label="Phone" value={customerPhone} onPress={callCustomer} />
        ) : null}
        <InfoRow
          icon="package-variant-closed"
          label="Items"
          value={items.map((i) => formatDisplayText(i.name || i.productName, 'Item')).join(', ') || '—'}
        />
        <InfoRow icon="map-marker-outline" label="Delivery Address" value={resolveOrderAddress(order)} />
      </View>

      <View style={styles.card}>
        <View style={styles.sectionHeader}>
          <MaterialCommunityIcons name="clock-outline" size={18} color={deliveryTheme.primary} />
          <Text style={styles.sectionTitle}>Select Delivery Time</Text>
        </View>
        <View style={styles.timeGrid}>
          {DELIVERY_TIME_OPTIONS.map((minutes) => {
            const selected = !useCustomTime && selectedMinutes === minutes;
            return (
              <TouchableOpacity
                key={minutes}
                style={[styles.timeTile, selected && styles.timeTileSelected]}
                activeOpacity={0.9}
                onPress={() => {
                  setUseCustomTime(false);
                  setSelectedMinutes(minutes);
                }}
              >
                <Text style={[styles.timeTileValue, selected && styles.timeTileValueSelected]}>{minutes}</Text>
                <Text style={[styles.timeTileUnit, selected && styles.timeTileUnitSelected]}>min</Text>
              </TouchableOpacity>
            );
          })}

          <TouchableOpacity
            style={[styles.timeTile, styles.timeTileCustom, useCustomTime && styles.timeTileSelected]}
            activeOpacity={0.9}
            onPress={() => setUseCustomTime(true)}
          >
            <MaterialCommunityIcons
              name="pencil-outline"
              size={18}
              color={useCustomTime ? GREEN_DARK : deliveryTheme.textMuted}
            />
            <Text style={[styles.timeTileUnit, useCustomTime && styles.timeTileUnitSelected]}>Custom</Text>
          </TouchableOpacity>
        </View>

        {useCustomTime ? (
          <View style={styles.customTimeWrap}>
            <TextInput
              style={styles.customTimeInput}
              placeholder="Enter minutes (e.g. 10)"
              placeholderTextColor="#94A3B8"
              keyboardType="number-pad"
              value={customMinutes}
              onChangeText={setCustomMinutes}
              maxLength={3}
            />
            <Text style={styles.customTimeHint}>Between 5 and 180 minutes</Text>
          </View>
        ) : null}

        <View style={styles.giftSection}>
          <Text style={styles.giftSectionTitle}>
            {catalogKind === 'service' ? 'Gift service' : 'Gift product'}
            <Text style={styles.giftOptionalLabel}>  Optional</Text>
          </Text>
          <Text style={styles.giftSectionHint}>
            You can skip this, or send one {catalogLabel} from your catalog with this delivery.
          </Text>

          {giftItem?.id ? (
            <View style={styles.giftSelectedCard}>
              {giftItem.thumbnail ? (
                <Image source={{ uri: giftItem.thumbnail }} style={styles.giftThumb} resizeMode="contain" />
              ) : (
                <View style={styles.giftThumbFallback}>
                  <MaterialCommunityIcons
                    name={giftItem.kind === 'service' ? 'briefcase-outline' : 'package-variant'}
                    size={22}
                    color="#94A3B8"
                  />
                </View>
              )}
              <View style={styles.giftSelectedBody}>
                <View style={styles.giftBadge}>
                  <MaterialCommunityIcons name="gift-outline" size={11} color={GREEN_DARK} />
                  <Text style={styles.giftBadgeText}>Selected gift</Text>
                </View>
                <Text style={styles.giftSelectedName} numberOfLines={2}>
                  {giftItem.name || giftItem.id}
                </Text>
                {giftItem.price != null ? (
                  <Text style={styles.giftSelectedPrice}>{formatRupee(giftItem.price)}</Text>
                ) : null}
              </View>
              <View style={styles.giftSelectedActions}>
                <TouchableOpacity style={styles.giftChangeBtn} onPress={openGiftCatalogPicker} activeOpacity={0.85}>
                  <Text style={styles.giftChangeBtnText}>Change</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setGiftItem(null)} hitSlop={8} style={styles.giftSkipBtn}>
                  <Text style={styles.giftSkipBtnText}>Skip</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            <TouchableOpacity style={styles.giftPickerBtn} activeOpacity={0.9} onPress={openGiftCatalogPicker}>
              <View style={styles.giftPickerIcon}>
                <MaterialCommunityIcons name="gift-outline" size={22} color={deliveryTheme.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.giftPickerLabel}>
                  {catalogKind === 'service' ? 'Select gift service' : 'Select gift product'}
                </Text>
                <Text style={styles.giftPickerValue}>Optional — tap to choose from your catalog</Text>
              </View>
              <MaterialCommunityIcons name="chevron-right" size={20} color="#94A3B8" />
            </TouchableOpacity>
          )}
        </View>

        <TouchableOpacity
          style={[styles.selfDeliveryRow, merchantDeliversSelf && styles.selfDeliveryRowActive]}
          activeOpacity={0.9}
          onPress={() => setMerchantDeliversSelf((prev) => !prev)}
        >
          <View style={[styles.checkbox, merchantDeliversSelf && styles.checkboxChecked]}>
            {merchantDeliversSelf ? <MaterialCommunityIcons name="check" size={14} color="#fff" /> : null}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.selfDeliveryText}>I will deliver this order myself</Text>
            <Text style={styles.selfDeliverySub}>Uncheck if a staff member will handle delivery</Text>
          </View>
        </TouchableOpacity>
      </View>
    </>
  );

  const renderOrderDetailBody = () => (
    <>
      <InfoRow icon="account-outline" label="Customer" value={resolveOrderCustomerName(order)} />
      {customerPhone ? (
        <InfoRow icon="phone-outline" label="Phone" value={customerPhone} onPress={callCustomer} />
      ) : null}

      <View style={styles.itemsSection}>
        <Text style={styles.itemsSectionTitle}>Items</Text>
        {items.length ? (
          items.map((item, index) => {
            const name = formatDisplayText(item.name || item.productName, 'Item');
            const qty = item.quantity ? ` × ${item.quantity}` : '';
            return (
              <View key={`${name}-${index}`} style={styles.itemRow}>
                <View style={styles.itemIconWrap}>
                  <MaterialCommunityIcons name="package-variant" size={16} color={deliveryTheme.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemName}>
                    {name}
                    {qty}
                  </Text>
                  {item.description ? (
                    <Text style={styles.itemDesc}>{formatDisplayText(item.description)}</Text>
                  ) : null}
                  {item.price != null ? <Text style={styles.itemPrice}>{formatRupee(item.price)}</Text> : null}
                </View>
              </View>
            );
          })
        ) : (
          <Text style={styles.mutedText}>No item details available</Text>
        )}
      </View>

      <InfoRow icon="map-marker-outline" label="Delivery Address" value={resolveOrderAddress(order)} />
      {resolveOrderDistance(order) ? (
        <InfoRow icon="map-marker-distance" label="Distance" value={resolveOrderDistance(order)} />
      ) : null}
      {order.note ? (
        <InfoRow icon="note-text-outline" label="Customer Note" value={formatDisplayText(order.note)} />
      ) : null}

      {customerPhone ? (
        <TouchableOpacity style={styles.callBtn} activeOpacity={0.9} onPress={callCustomer}>
          <MaterialCommunityIcons name="phone-outline" size={18} color="#fff" />
          <Text style={styles.callBtnText}>Call Customer</Text>
        </TouchableOpacity>
      ) : null}
    </>
  );

  const renderHistoricalOrderDetail = () => {
    const statusLabel = getDeliveryStatusLabel(order.status);

    return (
      <>
        <View style={styles.heroCard}>
          <View style={[styles.statusBanner, { backgroundColor: statusStyle.bg, borderColor: `${statusStyle.text}33` }]}>
            <View style={[styles.statusBannerIcon, { backgroundColor: `${statusStyle.text}18` }]}>
              <MaterialCommunityIcons
                name={
                  isDelivered ? 'check-circle-outline' : isCancelled ? 'cancel' : isDeclined ? 'close-circle-outline' : 'information-outline'
                }
                size={22}
                color={statusStyle.text}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.statusBannerLabel}>Order Status</Text>
              <Text style={[styles.statusBannerValue, { color: statusStyle.text }]}>{statusLabel}</Text>
            </View>
          </View>

          <View style={styles.heroBody}>
            <View style={styles.heroTop}>
              <View style={styles.orderBadge}>
                <MaterialCommunityIcons name="receipt" size={14} color={GREEN_DARK} />
                <Text style={styles.orderBadgeText}>#{orderNumber}</Text>
              </View>
              <View style={[styles.statusBadgeInline, { backgroundColor: statusStyle.bg }]}>
                <Text style={[styles.statusBadgeInlineText, { color: statusStyle.text }]}>{statusLabel}</Text>
              </View>
            </View>

            {order.createdAt ? (
              <View style={styles.placedAtRow}>
                <MaterialCommunityIcons name="calendar-clock" size={15} color={deliveryTheme.textMuted} />
                <Text style={styles.placedAtText}>Placed on {formatDeliveryTimestamp(order.createdAt)}</Text>
              </View>
            ) : null}

            {renderOrderDetailBody()}
          </View>
        </View>

        {isCancelled ? (
          <View style={styles.reasonCard}>
            <View style={styles.reasonHeader}>
              <MaterialCommunityIcons name="message-alert-outline" size={20} color={deliveryTheme.danger} />
              <Text style={styles.reasonTitle}>Cancellation Reason</Text>
            </View>
            <Text style={styles.reasonBody}>
              {cancelReason || 'No cancellation reason provided by the customer.'}
            </Text>
            {order.updatedAt ? (
              <Text style={styles.reasonMeta}>Updated on {formatDeliveryTimestamp(order.updatedAt)}</Text>
            ) : null}
          </View>
        ) : null}

        {isDeclined ? (
          <View style={styles.reasonCard}>
            <View style={styles.reasonHeader}>
              <MaterialCommunityIcons name="message-alert-outline" size={20} color={deliveryTheme.danger} />
              <Text style={styles.reasonTitle}>Decline Reason</Text>
            </View>
            <Text style={styles.reasonBody}>{orderDeclineReason || 'No decline reason recorded.'}</Text>
          </View>
        ) : null}

        {isDelivered ? (
          <View style={styles.deliveredMetaCard}>
            <View style={styles.deliveredMetaRow}>
              <MaterialCommunityIcons name="clock-check-outline" size={18} color={deliveryTheme.successDark} />
              <View style={{ flex: 1 }}>
                <Text style={styles.deliveredMetaLabel}>Delivered on</Text>
                <Text style={styles.deliveredMetaValue}>
                  {formatDeliveryTimestamp(order.updatedAt) || '—'}
                </Text>
              </View>
            </View>
            {estimatedMinutes ? (
              <View style={styles.deliveredMetaRow}>
                <MaterialCommunityIcons name="timer-outline" size={18} color={deliveryTheme.successDark} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.deliveredMetaLabel}>Delivery time</Text>
                  <Text style={styles.deliveredMetaValue}>{estimatedMinutes} minutes</Text>
                </View>
              </View>
            ) : null}
            {order.paymentStatus ? (
              <View style={[styles.paymentStatusPill, styles.paymentStatusPillPaid]}>
                <MaterialCommunityIcons
                  name={order.paymentStatus.includes('paid') ? 'check-circle' : 'clock-outline'}
                  size={16}
                  color={deliveryTheme.successDark}
                />
                <Text style={styles.paymentStatusText}>
                  Payment: {order.paymentStatus.replace(/_/g, ' ')}
                </Text>
              </View>
            ) : null}
          </View>
        ) : null}

        {renderPriceBreakdown()}
      </>
    );
  };

  const renderPendingRequest = () => (
    <>
      <View style={styles.heroCard}>
        <View style={styles.heroBanner}>
          <View style={styles.heroBannerIcon}>
            <MaterialCommunityIcons name="bell-ring-outline" size={22} color="#fff" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroBannerTitle}>Incoming delivery request</Text>
            <Text style={styles.heroBannerSub}>Review details and accept or decline below</Text>
          </View>
        </View>

        <View style={styles.heroBody}>
          <View style={styles.heroTop}>
            <View style={styles.orderBadge}>
              <MaterialCommunityIcons name="receipt" size={14} color={GREEN_DARK} />
              <Text style={styles.orderBadgeText}>#{orderNumber}</Text>
            </View>
            <View style={styles.newBadge}>
              <Text style={styles.newBadgeText}>New Request</Text>
            </View>
          </View>

          {renderOrderDetailBody()}
        </View>
      </View>

      {renderPriceBreakdown()}
    </>
  );

  return (
    <ScreenSafeArea style={styles.container} edges={['top']}>
      <ScreenHeader
        title={headerTitle}
        onBack={
          showAcceptPanel
            ? () => setShowAcceptPanel(false)
            : undefined
        }
      />

      <KeyboardAvoidingView
        style={styles.body}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 8 : 0}
      >
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
        {!showAcceptPanel && !isCompleted ? (
          <DeliveryProgressSteps status={order.status} />
        ) : null}

        {showAcceptPanel ? renderAcceptPanel() : null}

        {isPending && !showAcceptPanel ? renderPendingRequest() : null}

        {(isPreparing || isOutForDelivery) && !showAcceptPanel ? (
          <View style={styles.summaryChip}>
            <View style={styles.summaryChipItem}>
              <Text style={styles.summaryChipLabel}>Order ID</Text>
              <Text style={styles.summaryChipValue}>#{orderNumber}</Text>
            </View>
            {estimatedMinutes ? (
              <>
                <View style={styles.summaryDivider} />
                <View style={styles.summaryChipItem}>
                  <Text style={styles.summaryChipLabel}>Delivery Time</Text>
                  <Text style={styles.summaryChipValue}>{estimatedMinutes} min</Text>
                </View>
              </>
            ) : null}
          </View>
        ) : null}

        {isPreparing && !showAcceptPanel ? (
          <>
            <StatusIllustration
              icon="package-variant-closed"
              title="Preparing Order"
              subtitle="Please prepare the order and pack it properly."
            />
            {!isPending ? (
              <View style={styles.card}>
                <InfoRow icon="account-outline" label="Customer" value={resolveOrderCustomerName(order)} />
                <InfoRow icon="map-marker-outline" label="Delivery Address" value={resolveOrderAddress(order)} />
              </View>
            ) : null}
          </>
        ) : null}

        {isOutForDelivery && !showAcceptPanel ? (
          <>
            <View style={styles.card}>
              <InfoRow icon="receipt" label="Order ID" value={`#${orderNumber}`} />
              <InfoRow icon="account-outline" label="Customer" value={resolveOrderCustomerName(order)} />
              {customerPhone ? (
                <InfoRow icon="phone-outline" label="Phone" value={customerPhone} onPress={callCustomer} />
              ) : null}
              <InfoRow icon="map-marker-outline" label="Delivery Address" value={resolveOrderAddress(order)} />
            </View>
            <StatusIllustration
              icon="moped"
              title="Out for Delivery"
              subtitle="Order is on the way to customer."
            />
          </>
        ) : null}

        {isCompleted && !showAcceptPanel ? renderHistoricalOrderDetail() : null}
        </ScrollView>

        {!isCompleted ? (
          <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 14) }]}>
          {isPending && !showAcceptPanel ? (
            <View style={styles.footerRow}>
              <TouchableOpacity
                style={[styles.primaryBtn, styles.footerBtn, isSubmitting && styles.btnDisabled]}
                activeOpacity={0.9}
                disabled={isSubmitting}
                onPress={() => setShowAcceptPanel(true)}
              >
                <View style={styles.btnContent}>
                  <MaterialCommunityIcons name="check-circle-outline" size={20} color="#fff" />
                  <Text style={styles.primaryBtnText}>Accept</Text>
                </View>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.outlineBtn, styles.footerBtn, isSubmitting && styles.btnDisabled]}
                activeOpacity={0.9}
                disabled={isSubmitting}
                onPress={() => setShowDeclineModal(true)}
              >
                <View style={styles.btnContent}>
                  <MaterialCommunityIcons name="close-circle-outline" size={20} color={deliveryTheme.danger} />
                  <Text style={styles.outlineBtnText}>Reject</Text>
                </View>
              </TouchableOpacity>
            </View>
          ) : null}

          {showAcceptPanel ? (
            <TouchableOpacity
              style={[styles.primaryBtn, styles.fullBtn, isSubmitting && styles.btnDisabled]}
              activeOpacity={0.9}
              disabled={isSubmitting}
              onPress={handleAccept}
            >
              {isSubmitting ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <View style={styles.btnContent}>
                  <MaterialCommunityIcons name="check-bold" size={20} color="#fff" />
                  <Text style={styles.primaryBtnText}>Confirm & Accept</Text>
                </View>
              )}
            </TouchableOpacity>
          ) : null}

          {isPreparing ? (
            <TouchableOpacity
              style={[styles.primaryBtn, styles.fullBtn, isSubmitting && styles.btnDisabled]}
              activeOpacity={0.9}
              disabled={isSubmitting}
              onPress={handleReadyForDelivery}
            >
              {isSubmitting ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <View style={styles.btnContent}>
                  <MaterialCommunityIcons name="truck-check-outline" size={20} color="#fff" />
                  <Text style={styles.primaryBtnText}>Ready for Delivery</Text>
                </View>
              )}
            </TouchableOpacity>
          ) : null}

          {isOutForDelivery ? (
            <TouchableOpacity
              style={[styles.primaryBtn, styles.fullBtn, isSubmitting && styles.btnDisabled]}
              activeOpacity={0.9}
              disabled={isSubmitting}
              onPress={handleMarkDelivered}
            >
              {isSubmitting ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <View style={styles.btnContent}>
                  <MaterialCommunityIcons name="check-decagram" size={20} color="#fff" />
                  <Text style={styles.primaryBtnText}>Mark as Delivered</Text>
                </View>
              )}
            </TouchableOpacity>
          ) : null}
          </View>
        ) : null}
      </KeyboardAvoidingView>

      <Modal visible={showDeclineModal} transparent animationType="fade" onRequestClose={() => setShowDeclineModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalIconWrap}>
              <MaterialCommunityIcons name="alert-circle-outline" size={32} color="#DC2626" />
            </View>
            <Text style={styles.modalTitle}>Decline Request</Text>
            <Text style={styles.modalSub}>Please provide a reason for declining this delivery request.</Text>
            <TextInput
              style={styles.declineInput}
              placeholder="Enter decline reason"
              placeholderTextColor="#94A3B8"
              value={declineReason}
              onChangeText={setDeclineReason}
              multiline
            />
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => {
                  setShowDeclineModal(false);
                  setDeclineReason('');
                }}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalConfirmBtn, isSubmitting && styles.btnDisabled]}
                disabled={isSubmitting}
                onPress={handleDecline}
              >
                {isSubmitting ? (
                  <ActivityIndicator color="#fff" size="small" />
                ) : (
                  <Text style={styles.modalConfirmText}>Decline</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </ScreenSafeArea>
  );
};

export default DeliveryOrderDetailScreen;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: deliveryTheme.bg },
  body: { flex: 1 },
  scroll: { flex: 1 },
  centerWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  emptyText: { fontSize: 14, color: deliveryTheme.textMuted },
  content: { padding: 14, paddingBottom: 24, gap: 12 },
  heroCard: {
    backgroundColor: deliveryTheme.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: deliveryTheme.border,
    overflow: 'hidden',
    gap: 12,
    ...deliveryTheme.shadow,
  },
  heroBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: deliveryTheme.warningLight,
    padding: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#FDE68A',
  },
  heroBannerIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: deliveryTheme.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroBannerTitle: { fontSize: 14, fontWeight: '800', color: '#92400E' },
  heroBannerSub: { fontSize: 12, color: '#B45309', marginTop: 2, fontWeight: '600' },
  statusBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderBottomWidth: 1,
  },
  statusBannerIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusBannerLabel: { fontSize: 11, color: deliveryTheme.textMuted, fontWeight: '700', textTransform: 'uppercase' },
  statusBannerValue: { fontSize: 16, fontWeight: '800', marginTop: 2 },
  statusBadgeInline: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 },
  statusBadgeInlineText: { fontSize: 11, fontWeight: '800' },
  placedAtRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  placedAtText: { fontSize: 12, color: deliveryTheme.textMuted, fontWeight: '600' },
  heroBody: { padding: 16, gap: 12 },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  orderBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: GREEN_LIGHT,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  orderBadgeText: { fontSize: 13, fontWeight: '800', color: GREEN_DARK },
  newBadge: { backgroundColor: '#FEF3C7', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 },
  newBadgeText: { fontSize: 11, fontWeight: '800', color: '#92400E' },
  callBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: deliveryTheme.primary,
    borderRadius: deliveryTheme.btnRadius,
    paddingVertical: 12,
  },
  callBtnText: { fontSize: 14, fontWeight: '800', color: '#fff' },
  card: {
    backgroundColor: deliveryTheme.surface,
    borderRadius: deliveryTheme.cardRadius,
    borderWidth: 1,
    borderColor: deliveryTheme.border,
    padding: 16,
    gap: 12,
    ...deliveryTheme.shadow,
  },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: deliveryTheme.text },
  infoRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  infoIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: deliveryTheme.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoTextWrap: { flex: 1, gap: 2 },
  infoLabel: { fontSize: 11, color: '#64748B', fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.3 },
  infoValue: { fontSize: 14, color: '#0F172A', fontWeight: '700', lineHeight: 20 },
  itemsSection: { gap: 8, paddingTop: 4 },
  itemsSectionTitle: { fontSize: 11, color: '#64748B', fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.3 },
  itemRow: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  itemIconWrap: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: GREEN_LIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemName: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
  itemDesc: { fontSize: 12, color: '#64748B', marginTop: 2 },
  itemPrice: { fontSize: 13, fontWeight: '700', color: GREEN_DARK, marginTop: 4 },
  mutedText: { fontSize: 13, color: '#94A3B8' },
  priceCard: {
    backgroundColor: deliveryTheme.surface,
    borderRadius: deliveryTheme.cardRadius,
    borderWidth: 1,
    borderColor: deliveryTheme.border,
    padding: 16,
    gap: 10,
    ...deliveryTheme.shadow,
  },
  priceRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  priceLabel: { fontSize: 13, color: '#64748B', fontWeight: '600' },
  priceValue: { fontSize: 14, color: '#0F172A', fontWeight: '700' },
  earningsValue: { color: GREEN_DARK },
  priceDivider: { height: 1, backgroundColor: '#E2E8F0', marginVertical: 4 },
  totalLabel: { fontSize: 15, color: '#0F172A', fontWeight: '800' },
  totalValue: { fontSize: 18, color: '#0F172A', fontWeight: '800' },
  paymentBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  paymentText: { fontSize: 12, color: '#64748B', fontWeight: '600', textTransform: 'capitalize' },
  earningsBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: GREEN_LIGHT,
    borderRadius: 14,
    padding: 14,
    marginTop: 4,
    borderWidth: 1,
    borderColor: '#BBF7D0',
  },
  earningsBannerLabel: { fontSize: 11, color: GREEN_DARK, fontWeight: '700', textTransform: 'uppercase' },
  earningsBannerValue: { fontSize: 20, fontWeight: '800', color: GREEN_DARK, marginTop: 2 },
  timeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  timeTile: {
    width: '30%',
    flexGrow: 1,
    minWidth: 90,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: deliveryTheme.border,
    backgroundColor: deliveryTheme.bg,
    gap: 2,
  },
  timeTileCustom: { flexDirection: 'row', gap: 6, paddingHorizontal: 8 },
  timeTileSelected: { borderColor: GREEN, backgroundColor: GREEN_LIGHT },
  timeTileValue: { fontSize: 22, fontWeight: '800', color: deliveryTheme.text },
  timeTileValueSelected: { color: GREEN_DARK },
  timeTileUnit: { fontSize: 11, fontWeight: '700', color: deliveryTheme.textMuted, textTransform: 'uppercase' },
  timeTileUnitSelected: { color: GREEN_DARK },
  customTimeWrap: { gap: 6 },
  customTimeInput: {
    borderWidth: 1.5,
    borderColor: GREEN,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
    backgroundColor: GREEN_LIGHT,
  },
  customTimeHint: { fontSize: 11, color: deliveryTheme.textMuted, fontWeight: '600' },
  giftSection: { marginTop: 12, marginBottom: 8, gap: 8 },
  giftSectionTitle: { fontSize: 14, fontWeight: '800', color: deliveryTheme.text },
  giftOptionalLabel: { fontSize: 12, fontWeight: '700', color: deliveryTheme.textMuted },
  giftSectionHint: { fontSize: 12, color: deliveryTheme.textMuted, fontWeight: '600', marginTop: -4 },
  giftPickerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#93C5FD',
    backgroundColor: deliveryTheme.primaryLight,
  },
  giftPickerIcon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  giftPickerLabel: { fontSize: 14, fontWeight: '800', color: deliveryTheme.text },
  giftPickerValue: { fontSize: 12, fontWeight: '600', color: deliveryTheme.textMuted, marginTop: 2 },
  giftSelectedCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: deliveryTheme.successBorder,
    backgroundColor: GREEN_LIGHT,
  },
  giftThumb: { width: 64, height: 64, borderRadius: 14, backgroundColor: '#E2E8F0' },
  giftThumbFallback: {
    width: 64,
    height: 64,
    borderRadius: 14,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  giftSelectedBody: { flex: 1, minWidth: 0 },
  giftBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#fff',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginBottom: 4,
  },
  giftBadgeText: { fontSize: 10, fontWeight: '800', color: GREEN_DARK },
  giftSelectedName: { fontSize: 15, fontWeight: '800', color: deliveryTheme.text },
  giftSelectedPrice: { fontSize: 13, fontWeight: '800', color: GREEN, marginTop: 4 },
  giftChangeBtn: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: deliveryTheme.successBorder,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  giftChangeBtnText: { fontSize: 12, fontWeight: '800', color: GREEN_DARK },
  giftSelectedActions: { alignItems: 'flex-end', gap: 8 },
  giftSkipBtn: { paddingHorizontal: 6, paddingVertical: 2 },
  giftSkipBtnText: { fontSize: 12, fontWeight: '700', color: deliveryTheme.textMuted },
  selfDeliveryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 4,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: deliveryTheme.border,
    backgroundColor: deliveryTheme.bg,
  },
  selfDeliveryRowActive: { borderColor: GREEN, backgroundColor: GREEN_LIGHT },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxChecked: { backgroundColor: GREEN, borderColor: GREEN },
  selfDeliveryText: { fontSize: 14, fontWeight: '800', color: deliveryTheme.text },
  selfDeliverySub: { fontSize: 11, color: deliveryTheme.textMuted, marginTop: 2, fontWeight: '600' },
  summaryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: deliveryTheme.surface,
    borderRadius: deliveryTheme.cardRadius,
    borderWidth: 1,
    borderColor: deliveryTheme.border,
    padding: 14,
    gap: 14,
    ...deliveryTheme.shadow,
  },
  summaryChipItem: { flex: 1, gap: 2 },
  summaryChipLabel: { fontSize: 11, color: '#64748B', fontWeight: '600' },
  summaryChipValue: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
  summaryDivider: { width: 1, height: 32, backgroundColor: '#E2E8F0' },
  illustrationCard: {
    backgroundColor: deliveryTheme.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: deliveryTheme.border,
    padding: 28,
    alignItems: 'center',
    gap: 10,
    ...deliveryTheme.shadow,
  },
  illustrationCircle: {
    width: 160,
    height: 160,
    borderRadius: 80,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  illustrationInner: {
    width: 120,
    height: 120,
    borderRadius: 60,
    alignItems: 'center',
    justifyContent: 'center',
  },
  illustrationTitle: { fontSize: 20, fontWeight: '800', color: '#0F172A' },
  illustrationSub: { fontSize: 14, color: '#64748B', textAlign: 'center', lineHeight: 20, paddingHorizontal: 12 },
  footer: {
    padding: 14,
    backgroundColor: deliveryTheme.surface,
    borderTopWidth: 1,
    borderTopColor: deliveryTheme.border,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 4,
  },
  footerRow: { flexDirection: 'row', gap: 10 },
  btnContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryBtn: {
    backgroundColor: deliveryTheme.success,
    borderRadius: deliveryTheme.btnRadius,
    paddingVertical: 16,
    paddingHorizontal: 16,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footerBtn: { flex: 1 },
  fullBtn: { alignSelf: 'stretch', width: '100%' },
  primaryBtnText: { fontSize: 15, fontWeight: '800', color: '#fff', flexShrink: 0 },
  outlineBtn: {
    borderRadius: deliveryTheme.btnRadius,
    paddingVertical: 16,
    paddingHorizontal: 16,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: deliveryTheme.danger,
    backgroundColor: deliveryTheme.surface,
  },
  outlineBtnText: { fontSize: 15, fontWeight: '800', color: deliveryTheme.danger, flexShrink: 0 },
  btnDisabled: { opacity: 0.6 },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    width: '100%',
    backgroundColor: deliveryTheme.surface,
    borderRadius: 20,
    padding: 20,
    gap: 12,
    alignItems: 'center',
    ...deliveryTheme.shadow,
  },
  modalIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: deliveryTheme.dangerLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalTitle: { fontSize: 17, fontWeight: '800', color: '#0F172A' },
  modalSub: { fontSize: 13, color: '#64748B', lineHeight: 18, textAlign: 'center' },
  declineInput: {
    width: '100%',
    minHeight: 90,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 12,
    fontSize: 14,
    color: '#0F172A',
    textAlignVertical: 'top',
  },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 4, width: '100%' },
  modalCancelBtn: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
  },
  modalCancelText: { fontSize: 14, fontWeight: '700', color: '#475569' },
  modalConfirmBtn: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    backgroundColor: '#DC2626',
  },
  modalConfirmText: { fontSize: 14, fontWeight: '800', color: '#fff' },
  reasonCard: {
    backgroundColor: deliveryTheme.dangerLight,
    borderRadius: deliveryTheme.cardRadius,
    borderWidth: 1,
    borderColor: '#FECACA',
    padding: 16,
    gap: 8,
  },
  reasonHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  reasonTitle: { fontSize: 14, fontWeight: '800', color: '#991B1B' },
  reasonBody: { fontSize: 14, color: '#7F1D1D', lineHeight: 21, fontWeight: '600' },
  reasonMeta: { fontSize: 11, color: '#B91C1C', fontWeight: '600', marginTop: 2 },
  deliveredMetaCard: {
    backgroundColor: deliveryTheme.successLight,
    borderRadius: deliveryTheme.cardRadius,
    borderWidth: 1,
    borderColor: deliveryTheme.successBorder,
    padding: 16,
    gap: 12,
  },
  deliveredMetaRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  deliveredMetaLabel: { fontSize: 11, color: deliveryTheme.successDark, fontWeight: '700', textTransform: 'uppercase' },
  deliveredMetaValue: { fontSize: 14, fontWeight: '800', color: deliveryTheme.text, marginTop: 2 },
  paymentStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: deliveryTheme.surface,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: deliveryTheme.border,
  },
  paymentStatusPillPaid: { borderColor: deliveryTheme.successBorder, backgroundColor: '#fff' },
  paymentStatusText: { fontSize: 13, fontWeight: '700', color: deliveryTheme.text, textTransform: 'capitalize' },
  noEarningsBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: deliveryTheme.bg,
    borderRadius: 14,
    padding: 14,
    marginTop: 4,
    borderWidth: 1,
    borderColor: deliveryTheme.border,
  },
  noEarningsText: { flex: 1, fontSize: 12, color: deliveryTheme.textMuted, fontWeight: '600', lineHeight: 18 },
});
