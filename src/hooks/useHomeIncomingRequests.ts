import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchDeliveryOrdersRequest, DeliveryOrder } from '../services/deliveryApi';
import { fetchUserRequestsRequest, UserRequestRecord } from '../services/merchantApi';
import {
  BottomNavbarFeature,
  BottomNavbarState,
  closeBottomNavbarRequest,
  fetchBottomNavbarRequest,
  upsertBottomNavbarRequest,
} from '../services/bottomNavbarApi';
import {
  buildHomeIncomingRequests,
  HomeIncomingRequest,
  isActiveUserRequest,
} from '../helpers/homeRequestUtils';
import { isPendingDeliveryOrder } from '../helpers/deliveryUtils';

const POLL_INTERVAL_MS = 45000;

const newestFirst = <T extends { createdAt?: string; _id: string }>(items: T[]) =>
  [...items].sort((a, b) => {
    const aTime = new Date(a.createdAt || 0).getTime();
    const bTime = new Date(b.createdAt || 0).getTime();
    return bTime - aTime;
  });

const syncNavbarSlot = async (
  token: string,
  navbar: BottomNavbarState,
  feature: BottomNavbarFeature,
  entityId?: string,
  createdAt?: string,
  closedIds?: Set<string>,
) => {
  if (!entityId || closedIds?.has(entityId) || navbar[feature].entityId === entityId) {
    return navbar;
  }

  const slot = navbar[feature];
  if (slot.isClosed) {
    const createdTime = createdAt ? new Date(createdAt).getTime() : 0;
    const closedTime = slot.updatedAt ? new Date(slot.updatedAt).getTime() : 0;
    if (!createdTime || !closedTime || createdTime <= closedTime) {
      return navbar;
    }
  }

  try {
    return await upsertBottomNavbarRequest(token, entityId, feature);
  } catch {
    return navbar;
  }
};

export const useHomeIncomingRequests = (authToken: string | null, enabled: boolean) => {
  const [requests, setRequests] = useState<HomeIncomingRequest[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const requestsRef = useRef<HomeIncomingRequest[]>([]);
  const closedIdsRef = useRef<Set<string>>(new Set());
  requestsRef.current = requests;

  const refresh = useCallback(async (silent = false) => {
    if (!authToken || !enabled) {
      setRequests([]);
      return;
    }

    const shouldShowLoading = !silent && requestsRef.current.length === 0;

    try {
      if (shouldShowLoading) setIsLoading(true);
      const [deliveryRes, userRes, navbarRes] = await Promise.all([
        fetchDeliveryOrdersRequest(authToken).catch(() => ({ data: [] as DeliveryOrder[] })),
        fetchUserRequestsRequest(authToken).catch(() => ({ requests: [] as UserRequestRecord[] })),
        fetchBottomNavbarRequest(authToken).catch(() => null),
      ]);

      const deliveryOrders = deliveryRes.data || [];
      const userRequests = userRes.requests || [];
      let navbar = navbarRes;
      if (!navbar) {
        setRequests([]);
        return;
      }

      const latestDelivery = newestFirst(deliveryOrders.filter(isPendingDeliveryOrder))[0];
      const latestRequest = newestFirst(
        userRequests.filter(isActiveUserRequest).map((request) => ({
          ...request,
          createdAt:
            (request.raw?.createdAt as string | undefined) ||
            (request.raw?.created_at as string | undefined) ||
            request.expiresAt,
        })),
      )[0];

      navbar = await syncNavbarSlot(
        authToken,
        navbar,
        'delivery',
        latestDelivery?._id,
        latestDelivery?.createdAt,
        closedIdsRef.current,
      );
      navbar = await syncNavbarSlot(
        authToken,
        navbar,
        'bestPriceRequest',
        latestRequest?._id,
        latestRequest?.createdAt,
        closedIdsRef.current,
      );

      setRequests(buildHomeIncomingRequests(deliveryOrders, userRequests, navbar));
    } catch {
      setRequests([]);
    } finally {
      if (shouldShowLoading) setIsLoading(false);
    }
  }, [authToken, enabled]);

  const dismissRequest = useCallback(async (item: HomeIncomingRequest) => {
    if (!authToken) return;
    const feature: BottomNavbarFeature = item.kind === 'delivery' ? 'delivery' : 'bestPriceRequest';
    closedIdsRef.current.add(item.id);
    setRequests((current) => current.filter((entry) => entry.id !== item.id));
    try {
      await closeBottomNavbarRequest(authToken, item.id, feature);
      await refresh(true);
    } catch {
      await refresh(true);
    }
  }, [authToken, refresh]);

  useEffect(() => {
    if (!enabled) return undefined;
    refresh(false);
    const interval = setInterval(() => refresh(true), POLL_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [enabled, refresh]);

  return {
    requests,
    isLoading,
    refresh,
    dismissRequest,
    hasRequests: requests.length > 0,
  };
};
