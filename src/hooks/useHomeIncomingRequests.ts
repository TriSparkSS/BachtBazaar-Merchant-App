import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchDeliveryOrdersRequest } from '../services/deliveryApi';
import { fetchUserRequestsRequest } from '../services/merchantApi';
import {
  dismissDeliveryOrderId,
  dismissUserRequestId,
  loadDismissedRequestIds,
} from '../helpers/dismissedRequestStorage';
import {
  buildHomeIncomingRequests,
  HomeIncomingRequest,
} from '../helpers/homeRequestUtils';

const POLL_INTERVAL_MS = 45000;

export const useHomeIncomingRequests = (authToken: string | null, enabled: boolean) => {
  const [requests, setRequests] = useState<HomeIncomingRequest[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const dismissedRef = useRef<{ delivery: string[]; userRequest: string[] }>({
    delivery: [],
    userRequest: [],
  });
  const requestsRef = useRef<HomeIncomingRequest[]>([]);
  requestsRef.current = requests;

  const loadDismissed = useCallback(async () => {
    const dismissed = await loadDismissedRequestIds();
    dismissedRef.current = dismissed;
    return dismissed;
  }, []);

  const refresh = useCallback(async (silent = false) => {
    if (!authToken || !enabled) {
      setRequests([]);
      return;
    }

    const shouldShowLoading = !silent && requestsRef.current.length === 0;

    try {
      if (shouldShowLoading) setIsLoading(true);
      const dismissed = await loadDismissed();
      const [deliveryRes, userRes] = await Promise.all([
        fetchDeliveryOrdersRequest(authToken).catch(() => ({ data: [] })),
        fetchUserRequestsRequest(authToken).catch(() => ({ requests: [] })),
      ]);

      const next = buildHomeIncomingRequests(
        deliveryRes.data || [],
        userRes.requests || [],
        dismissed,
      );
      setRequests(next);
    } catch {
      setRequests([]);
    } finally {
      if (shouldShowLoading) setIsLoading(false);
    }
  }, [authToken, enabled, loadDismissed]);

  const dismissRequest = useCallback(async (item: HomeIncomingRequest) => {
    if (item.kind === 'delivery') {
      await dismissDeliveryOrderId(item.id);
      dismissedRef.current = {
        ...dismissedRef.current,
        delivery: [...dismissedRef.current.delivery, item.id],
      };
    } else {
      await dismissUserRequestId(item.id);
      dismissedRef.current = {
        ...dismissedRef.current,
        userRequest: [...dismissedRef.current.userRequest, item.id],
      };
    }
    setRequests((current) => current.filter((entry) => entry.id !== item.id));
  }, []);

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
