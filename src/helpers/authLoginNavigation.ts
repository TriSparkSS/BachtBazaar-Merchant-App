import { CommonActions } from '@react-navigation/native';
import { navigationRef } from '../navigation';

export type LoginSessionStatus = {
  isComplete: boolean;
  isProfileComplete?: boolean;
  nextRoute?: string | null;
  isAccountActive: boolean;
  accountMessage?: string;
};

/** After login, open the app even when the profile is still incomplete. */
export const handleMerchantLoginSession = async ({
  sessionStatus: _sessionStatus,
}: {
  sessionStatus: LoginSessionStatus;
  clearSession?: () => Promise<void>;
  onIncompleteSetup?: () => void;
}) => {
  if (!navigationRef.isReady()) {
    return;
  }
  navigationRef.dispatch(
    CommonActions.reset({
      index: 0,
      routes: [{ name: 'MainStack' }],
    }),
  );
};
