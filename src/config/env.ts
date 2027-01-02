/**
 * API + build environment
 *
 * Debug / local (`npx react-native run-android`):
 *   Change DEBUG_API_ENV only.
 *
 * Signed release APK / AAB (`assembleRelease`, `bundleRelease`):
 *   Change RELEASE_API_ENV.
 *   - 'development' → https://dev.bachatbazaar.tech/api  (tester APK)
 *   - 'production'  → https://bachatbazaar.tech/api     (Play Store)
 *
 * Set RELEASE_API_ENV back to 'production' before a Play Store upload.
 */
export type AppEnvironment = 'development' | 'production';

/** Local debug only. */
export const DEBUG_API_ENV: AppEnvironment = 'development';

/** Signed release APK/AAB. */
export const RELEASE_API_ENV: AppEnvironment = 'development';

export const APP_ENV: AppEnvironment = __DEV__ ? DEBUG_API_ENV : RELEASE_API_ENV;
export const IS_PLAY_STORE_BUILD = !__DEV__ && RELEASE_API_ENV === 'production';

export const ENV_HOSTS: Record<AppEnvironment, string> = {
  development: 'https://dev.bachatbazaar.tech',
  production: 'https://bachatbazaar.tech',
};

export const API_HOST = ENV_HOSTS[APP_ENV];
export const API_ROOT = `${API_HOST}/api`;
export const API_BASE_URL = `${API_ROOT}/merchant/auth`;
export const MERCHANT_API_BASE = `${API_ROOT}/merchant`;
export const MERCHANTS_API_BASE = `${API_ROOT}/merchants`;
export const UPLOAD_BASE_URL = API_HOST;

export const TRUSTED_MEDIA_HOSTS = new Set([
  'bachatbazaar.tech',
  'www.bachatbazaar.tech',
  'dev.bachatbazaar.tech',
]);

export const isDevelopmentApi = APP_ENV === 'development';
