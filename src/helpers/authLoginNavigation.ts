import { CommonActions } from '@react-navigation/native';
import { navigationRef } from '../navigation';
import { appAlert } from '../services/dialogService';

export type LoginSessionStatus = {
  isComplete: boolean;
  nextRoute?: string | null;
  isAccountActive: boolean;
  accountMessage?: string;
};

/** Pending/disabled merchants with finished setup are sent back to login (session cleared). */
export const handleMerchantLoginSession = async ({
  sessionStatus,
  clearSession,
  onIncompleteSetup,
}: {
  sessionStatus: LoginSessionStatus;
  clearSession: () => Promise<void>;
  onIncompleteSetup?: () => void;
}) => {
  const inactiveAfterSetup = !sessionStatus.isAccountActive && sessionStatus.isComplete;
  if (inactiveAfterSetup) {
    await clearSession();
    appAlert(
      'Account not active',
      sessionStatus.accountMessage || 'Your account is not active yet. Please contact support or try again later.',
    );
    if (navigationRef.isReady()) {
      navigationRef.dispatch(
        CommonActions.reset({
          index: 0,
          routes: [{ name: 'AuthFlow' }],
        }),
      );
    }
    return;
  }

  /** Verified merchants enter the app even if optional onboarding sections are incomplete. */
  const shouldEnterMainApp = sessionStatus.isComplete || sessionStatus.isAccountActive;

  if (shouldEnterMainApp) {
    if (!navigationRef.isReady()) {
      return;
    }
    navigationRef.dispatch(
      CommonActions.reset({
        index: 0,
        routes: [{ name: 'MainStack' }],
      }),
    );
    return;
  }

  onIncompleteSetup?.();
};
