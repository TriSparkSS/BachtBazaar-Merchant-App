import { appAlert } from '../services/dialogService';
import { navigationRef } from '../navigation/navigationRef';

type AccountSubmitBlock = {
  title: string;
  message: string;
};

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

/** Block create/update calls while the account is incomplete or inactive. Profile setup still saves. */
export const assertAccountCanSubmit = (path: string, method = 'GET') => {
  const verb = method.toUpperCase();
  if (verb === 'GET' || verb === 'HEAD' || verb === 'OPTIONS') {
    return;
  }
  // Login, OTP, and set-password stay available. The complete-profile alert is for features after login.
  if (!submitBlock || isAuthScreen() || isProfileOrSessionWrite(path)) {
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
