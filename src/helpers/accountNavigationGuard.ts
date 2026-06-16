import { useEffect } from 'react';
import { useAppContext } from '../context/AppContext';
import { navigationRef } from '../navigation';

const STACK_ROOT = 'BottomStack';

/** Main-stack routes inactive merchants may open to update profile/documents. */
export const INACTIVE_ALLOWED_MAIN_ROUTES = new Set([
  STACK_ROOT,
  'MerchantOnBoarding',
  'EditProfile',
  'BusinessDocumentation',
  'ShopDetails',
  'FinalizingDetails',
  'MapPicker',
]);

const getMainStackActiveRoute = (state: any): string | null => {
  if (!state?.routes?.length) return null;
  const rootRoute = state.routes[state.index ?? 0];
  if (rootRoute?.name !== 'MainStack') return rootRoute?.name ?? null;
  const mainState = rootRoute.state;
  if (!mainState?.routes?.length) return STACK_ROOT;
  return mainState.routes[mainState.index ?? 0]?.name ?? null;
};

export const AccountNavigationGuard = () => {
  const { accountAccess } = useAppContext();

  useEffect(() => {
    if (!navigationRef.isReady()) return undefined;

    const enforceAllowedRoute = () => {
      if (accountAccess.isActive) return;
      const state = navigationRef.getState();
      const mainRoute = getMainStackActiveRoute(state);
      if (!mainRoute || INACTIVE_ALLOWED_MAIN_ROUTES.has(mainRoute)) {
        return;
      }
      navigationRef.navigate(STACK_ROOT as never);
    };

    enforceAllowedRoute();
    const unsubscribe = navigationRef.addListener('state', enforceAllowedRoute);
    return unsubscribe;
  }, [accountAccess.isActive]);

  return null;
};

export const runIfAccountActive = (
  isActive: boolean,
  action: () => void,
): boolean => {
  if (!isActive) return false;
  action();
  return true;
};
