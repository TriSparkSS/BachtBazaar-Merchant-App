import { appAlert } from '../services/dialogService';
import { navigationRef } from '../navigation/navigationRef';

type AccountSubmitBlock = {
  title: string;
  message: string;
  gate?: string;
};

const SETUP_OR_EDIT_ROUTES = new Set([
  'EditProfile',
  'ShopDetails',
  'FinalizingDetails',
  'StoreFrontPhoto',
  'BusinessAddress',
  'MapPicker',
  'MerchantOnBoarding',
  'BusinessDocumentation',
]);

let submitBlock: AccountSubmitBlock | null = null;

export const setAccountSubmitGuard = (next: AccountSubmitBlock | null) => {
  submitBlock = next;
};

const isProfileOrSessionWrite = (path: string) => {
  const clean = path.split('?')[0];
  return (
    /\/merchant\/shop$/.test(clean) ||
    clean.includes('/merchant/profile') ||
    clean.includes('/personal-docs') ||
    clean.includes('/business-docs') ||
    clean.includes('/edit-requests') ||
    clean.includes('/bottom-navbar') ||
    clean.includes('/fcm-token') ||
    clean.includes('/password') ||
    clean.includes('set-password') ||
    clean.includes('/forgot-password') ||
    clean.includes('/login') ||
    clean.includes('/otp') ||
    clean.includes('send-otp') ||
    clean.includes('verify-otp') ||
    clean.includes('resend-otp') ||
    clean.includes('/register') ||
    clean.includes('/callback/merchant') ||
    clean.includes('/profile/merchant')
  );
};

const isAuthScreen = () => {
  if (!navigationRef.isReady()) {
    return false;
  }
  const state = navigationRef.getRootState();
  const routeName = state?.routes[state.index]?.name;
  return routeName === 'AuthFlow' || routeName === 'Splash';
};

const isSetupOrEditScreen = () => {
  if (!navigationRef.isReady()) {
    return false;
  }
  const routeName = navigationRef.getCurrentRoute()?.name;
  return Boolean(routeName && SETUP_OR_EDIT_ROUTES.has(routeName));
};

/** Block create/update calls while the account is inactive. Profile setup still saves. */
export const assertAccountCanSubmit = (path: string, method = 'GET') => {
  const verb = method.toUpperCase();
  if (verb === 'GET' || verb === 'HEAD' || verb === 'OPTIONS') {
    return;
  }
  // Signup, login, and profile/store setup stay available without a complete-profile alert.
  if (
    !submitBlock ||
    submitBlock.gate === 'complete_profile' ||
    isAuthScreen() ||
    isSetupOrEditScreen() ||
    isProfileOrSessionWrite(path)
  ) {
    return;
  }
  appAlert(submitBlock.title, submitBlock.message);
  const error = new Error(submitBlock.message);
  error.name = 'AccountInactiveError';
  throw error;
};

/** Inactive merchants can open every screen. Submit is blocked separately. */
export const runIfAccountActive = (_access: unknown, action: () => void): boolean => {
  action();
  return true;
};

export const AccountNavigationGuard = () => null;
