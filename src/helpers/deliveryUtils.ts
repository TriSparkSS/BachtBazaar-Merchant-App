import { DeliveryOrder, DeliveryOrderItem } from '../services/deliveryApi';
import { formatAddressValue, formatDisplayText } from './addressUtils';
import { formatRupee } from './currency';

export { formatAddressValue, formatDisplayText } from './addressUtils';

export const DELIVERY_TIME_OPTIONS = [15, 30, 45, 60];

export const resolveOrderCustomerName = (order: DeliveryOrder) =>
  formatDisplayText(order.customerName || order.user?.name || order.customer?.name, 'Customer');

export const resolveOrderCustomerPhone = (order: DeliveryOrder) =>
  formatDisplayText(order.contactPhone || order.customerPhone || order.user?.phone || order.customer?.phone);

export const resolveOrderAddress = (order: DeliveryOrder) => {
  const raw =
    order.deliveryAddress ||
    order.address ||
    order.items?.find((item) => item.address)?.address;

  return formatAddressValue(raw) || 'Address not available';
};

export const resolveOrderNumber = (order: DeliveryOrder) =>
  order.orderNumber || order.orderId || order._id.slice(-8);

export const resolveOrderDistance = (order: DeliveryOrder) => {
  const value = order.distanceKm ?? order.distance;
  if (value == null || Number.isNaN(Number(value))) return '';
  return `${Number(value).toFixed(1)} km`;
};

export const resolveOrderEarnings = (order: DeliveryOrder) =>
  formatRupee(order.deliveryFee ?? order.deliveryEarnings ?? order.earnings ?? 0);

export const resolveEstimatedMinutes = (order: DeliveryOrder) => {
  if (order.estimatedDeliveryMinutes != null) return order.estimatedDeliveryMinutes;
  if (order.estimatedDeliveryTime?.value != null) return Number(order.estimatedDeliveryTime.value);
  return undefined;
};

export const resolveOrderItems = (order: DeliveryOrder): DeliveryOrderItem[] => {
  if (order.items?.length) return order.items;
  if (order.productName) {
    return [{ name: order.productName, productName: order.productName, description: order.productDescription, quantity: 1 }];
  }
  return [];
};

export const resolveOrderItemsLabel = (order: DeliveryOrder) => {
  const items = resolveOrderItems(order);
  if (!items.length) return 'Delivery items';
  return items
    .map((item) => {
      const name = formatDisplayText(item.name || item.productName, 'Item');
      const qty = item.quantity ? ` (${item.quantity})` : '';
      const desc = item.description ? ` - ${formatDisplayText(item.description)}` : '';
      return `${name}${qty}${desc}`;
    })
    .join(', ');
};

export const normalizeOrderStatus = (status?: string) => String(status || 'pending').toLowerCase();

const CANCELLED_STATUSES = [
  'cancelled',
  'canceled',
  'canceled_by_user',
  'cancelled_by_user',
  'canceled_by_merchant',
  'cancelled_by_merchant',
];

const DECLINED_STATUSES = ['declined', 'rejected'];

const DELIVERED_STATUSES = ['delivered', 'completed'];

export const isCancelledDeliveryOrder = (order: DeliveryOrder) => {
  const status = normalizeOrderStatus(order.status);
  return CANCELLED_STATUSES.includes(status) || status.includes('cancel');
};

export const isDeclinedDeliveryOrder = (order: DeliveryOrder) => {
  const status = normalizeOrderStatus(order.status);
  return DECLINED_STATUSES.includes(status);
};

export const isDeliveredDeliveryOrder = (order: DeliveryOrder) => {
  const status = normalizeOrderStatus(order.status);
  return DELIVERED_STATUSES.includes(status);
};

export const isPendingDeliveryOrder = (order: DeliveryOrder) => {
  const status = normalizeOrderStatus(order.status);
  return ['pending', 'new', 'requested', 'awaiting_response'].includes(status);
};

export const isPreparingDeliveryOrder = (order: DeliveryOrder) => {
  const status = normalizeOrderStatus(order.status);
  return ['accepted', 'preparing', 'confirmed'].includes(status);
};

export const isOutForDeliveryOrder = (order: DeliveryOrder) => {
  const status = normalizeOrderStatus(order.status);
  return ['out_for_delivery', 'ready_for_delivery', 'dispatched', 'on_the_way'].includes(status);
};

export const isCompletedDeliveryOrder = (order: DeliveryOrder) =>
  isDeliveredDeliveryOrder(order) || isCancelledDeliveryOrder(order) || isDeclinedDeliveryOrder(order);

export const resolveOrderCancelReason = (order: DeliveryOrder) =>
  formatDisplayText(order.cancelReason || '', '');

export const resolveOrderDeclineReason = (order: DeliveryOrder) =>
  formatDisplayText(order.declineReason || '', '');

export const formatDeliveryTimestamp = (value?: string | null) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

export const getDeliveryStatusLabel = (status?: string) => {
  const normalized = normalizeOrderStatus(status);
  const labels: Record<string, string> = {
    pending: 'New Request',
    new: 'New Request',
    requested: 'New Request',
    accepted: 'Preparing',
    preparing: 'Preparing',
    confirmed: 'Preparing',
    out_for_delivery: 'Out for Delivery',
    ready_for_delivery: 'Out for Delivery',
    dispatched: 'Out for Delivery',
    on_the_way: 'Out for Delivery',
    delivered: 'Delivered',
    completed: 'Completed',
    declined: 'Declined',
    rejected: 'Rejected',
    cancelled: 'Cancelled',
    canceled: 'Cancelled',
    canceled_by_user: 'Cancelled by Customer',
    cancelled_by_user: 'Cancelled by Customer',
    canceled_by_merchant: 'Cancelled by Merchant',
    cancelled_by_merchant: 'Cancelled by Merchant',
  };
  return labels[normalized] || normalized.replace(/_/g, ' ');
};

export const getDeliveryStatusColor = (status?: string) => {
  const normalized = normalizeOrderStatus(status);
  if (isPendingDeliveryOrder({ _id: '', status: normalized })) return { bg: '#FEF3C7', text: '#92400E' };
  if (isPreparingDeliveryOrder({ _id: '', status: normalized })) return { bg: '#DBEAFE', text: '#1D4ED8' };
  if (isOutForDeliveryOrder({ _id: '', status: normalized })) return { bg: '#DCFCE7', text: '#15803D' };
  if (DELIVERED_STATUSES.includes(normalized)) return { bg: '#ECFDF5', text: '#047857' };
  if (CANCELLED_STATUSES.includes(normalized) || normalized.includes('cancel')) {
    return { bg: '#FEE2E2', text: '#B91C1C' };
  }
  if (DECLINED_STATUSES.includes(normalized)) return { bg: '#FEE2E2', text: '#B91C1C' };
  return { bg: '#F1F5F9', text: '#475569' };
};

export const parseDeliveryMinutes = (value: string, fallback = 30) => {
  const parsed = Number(value.replace(/[^0-9]/g, ''));
  if (!parsed || parsed < 5) return fallback;
  return Math.min(parsed, 180);
};
