import { resetNavigationToAuthFlow } from '../navigation/authNavigationSync';

/** Reset to login immediately, then clear stored session (AuthNavigationSync covers any missed reset). */
export const performMerchantLogout = async (clearSession: () => Promise<void>) => {
  resetNavigationToAuthFlow();
  await clearSession();
};
