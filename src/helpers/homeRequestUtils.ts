import { DeliveryOrder } from '../services/deliveryApi';
import { UserRequestRecord } from '../services/merchantApi';
import { isPendingDeliveryOrder, resolveOrderCustomerName, resolveOrderItems } from './deliveryUtils';

export type HomeRequestKind = 'delivery' | 'user_request';

export type HomeIncomingRequest = {
  id: string;
  kind: HomeRequestKind;
  title: string;
  subtitle: string;
  itemLabel: string;
  createdAt?: string;
  deliveryOrder?: DeliveryOrder;
  userRequest?: UserRequestRecord;
};

export const HOME_REQUEST_WIDGET_HEIGHT = 58;

const ACTIVE_USER_REQUEST_STATUSES = ['active', 'open', 'pending'];

export const isActiveUserRequest = (request: UserRequestRecord) => {
  const status = String(request.status || 'active').toLowerCase();
  return ACTIVE_USER_REQUEST_STATUSES.includes(status);
};

export const mapDeliveryOrderToHomeRequest = (order: DeliveryOrder): HomeIncomingRequest => {
  const items = resolveOrderItems(order);
  const itemCount = items.reduce((sum, item) => sum + (item.quantity || 1), 0) || items.length || 1;

  return {
    id: order._id,
    kind: 'delivery',
    title: order.productName || items[0]?.name || items[0]?.productName || 'New delivery order',
    subtitle: resolveOrderCustomerName(order),
    itemLabel: itemCount === 1 ? '1 item' : `${itemCount} items`,
    createdAt: order.createdAt,
    deliveryOrder: order,
  };
};

export const mapUserRequestToHomeRequest = (request: UserRequestRecord): HomeIncomingRequest => ({
  id: request._id,
  kind: 'user_request',
  title: request.productName,
  subtitle: request.customerName
    ? `${request.customerName}${request.city ? ` • ${request.city}` : ''}`
    : request.formattedAddress || request.location || 'Customer request nearby',
  itemLabel: 'New request',
  createdAt:
    (request.raw?.createdAt as string | undefined) ||
    (request.raw?.created_at as string | undefined) ||
    request.expiresAt ||
    undefined,
  userRequest: request,
});

export const buildHomeIncomingRequests = (
  deliveryOrders: DeliveryOrder[],
  userRequests: UserRequestRecord[],
  dismissed: { delivery: string[]; userRequest: string[] },
): HomeIncomingRequest[] => {
  const deliveryItems = deliveryOrders
    .filter(isPendingDeliveryOrder)
    .filter((order) => !dismissed.delivery.includes(order._id))
    .map(mapDeliveryOrderToHomeRequest);

  const userItems = userRequests
    .filter(isActiveUserRequest)
    .filter((request) => !dismissed.userRequest.includes(request._id))
    .map(mapUserRequestToHomeRequest);

  return [...deliveryItems, ...userItems].sort((a, b) => {
    const aTime = new Date(a.createdAt || 0).getTime();
    const bTime = new Date(b.createdAt || 0).getTime();
    return bTime - aTime;
  });
};

export const getHomeRequestCtaLabel = (kind: HomeRequestKind) =>
  kind === 'delivery' ? 'View Order' : 'View Request';

export const getHomeRequestKindLabel = (kind: HomeRequestKind) =>
  kind === 'delivery' ? 'Delivery' : 'User Request';
