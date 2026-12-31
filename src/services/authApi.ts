import Config from 'react-native-config';
import { apiRequest } from './apiClient';
import { API_BASE_URL, MERCHANTS_API_BASE } from '../config/env';

export type Merchant = {
  _id: string;
  phone: string;
  isVerified: boolean;
  isBlueTickEnabled?: boolean;
  isBlocked?: boolean;
  status?: string;
  role?: string;
  name?: string;
  gender?: string;
  city?: string;
  email?: string;
  profileImage?: string | Record<string, any>;
  kycStatus?: string;
  rejectedReason?: string | null;
  adminVerification?: { isVerified?: boolean; blueTickStatus?: string; blueTickReason?: string | null };
  blueTickStatus?: string;
  blueTickReason?: string | null;
  editRequestStatus?: string;
  editRequest?: {
    status?: string;
    requestId?: string;
    adminNotes?: string | null;
    createdAt?: string;
    reviewedAt?: string;
  };
};

export type AuthResponse = {
  success: boolean;
  token: string;
  merchant: Merchant;
};

export type SendOtpResponse = {
  success: boolean;
  reqType?: string;
  exists?: boolean;
  requestId?: string;
  message?: string;
};

export type VerifyOtpResponse = {
  success: boolean;
  message?: string;
  nextStep?: string;
  token?: string;
  merchant?: Merchant;
  user?: Record<string, any>;
  isNewUser?: boolean;
};

const normalizePhoneForApi = (phone: string) => phone.replace(/\D/g, '').slice(-10);

const getOtpProviderHeaders = (): Record<string, string> => {
  const headers: Record<string, string> = {};
  const accountId = Config.OTP_ACCOUNT_ID || Config.MSG91_ACCOUNT_ID;
  const authKey = Config.OTP_AUTH_KEY || Config.MSG91_AUTH_KEY;
  if (accountId) {
    headers['account-id'] = accountId;
  }
  if (authKey) {
    headers.authkey = authKey;
  }
  return headers;
};

const buildOtpFormBody = (phone: string, fields: Record<string, string> = {}) => {
  const body = new URLSearchParams();
  body.append('phone', normalizePhoneForApi(phone));
  Object.entries(fields).forEach(([key, value]) => {
    body.append(key, value);
  });
  return body.toString();
};

/** Matches Postman: `application/x-www-form-urlencoded` + optional MSG91 headers. */
const postOtpForm = <T>(path: string, phone: string, fields: Record<string, string> = {}) =>
  apiRequest<T>(path, {
    method: 'POST',
    isUrlEncoded: true,
    body: buildOtpFormBody(phone, fields),
    extraHeaders: getOtpProviderHeaders(),
  });

/** Sign-up: same `/send-otp` endpoint as login, plus `reqType=signup`. */
export const sendOtpRequest = (phone: string) =>
  postOtpForm<SendOtpResponse>('/send-otp', phone, { reqType: 'signup' });

/** Login / forgot password: `reqType` must not be sent. */
export const requestLoginOtp = (phone: string) => postOtpForm<SendOtpResponse>('/send-otp', phone);

export const resendOtpRequest = (phone: string) =>
  postOtpForm<{ success: boolean; message?: string; retryType?: string }>('/resend-otp', phone);

const mapVerifyResponseToAuth = (response: VerifyOtpResponse): AuthResponse => {
  const merchant = response.merchant || (response.user as Merchant | undefined);
  if (!response.token || !merchant?._id) {
    throw new Error(response.message || 'OTP verified but login session is incomplete.');
  }
  return {
    success: true,
    token: response.token,
    merchant,
  };
};

/**
 * Sign-up OTP is sent via `/send-otp` with `reqType=signup`, and phone+OTP is validated on
 * `/verify-otp` (`/register/verify-otp` expects a legacy Firebase ID token).
 */
export const verifyRegisterOtpRequest = async (phone: string, otp: string) => {
  const response = await postOtpForm<VerifyOtpResponse>('/verify-otp', phone, { otp: String(otp) });
  return mapVerifyResponseToAuth(response);
};

export const verifyLoginOtpRequest = async (phone: string, otp: string) => {
  const response = await postOtpForm<VerifyOtpResponse>('/verify-otp', phone, { otp: String(otp) });
  return mapVerifyResponseToAuth(response);
};

/** @deprecated Firebase token flow */
export const verifySignupOtpRequest = (token: string) =>
  apiRequest<AuthResponse>('/register/verify-otp', {
    method: 'POST',
    body: { token },
  });

/** @deprecated Firebase token flow */
export const loginOtpRequest = (token: string) =>
  apiRequest<AuthResponse>('/login-otp', {
    method: 'POST',
    body: { token },
  });

export const setPasswordRequest = (password: string, token: string) =>
  apiRequest<{ success: boolean; message?: string }>(`${MERCHANTS_API_BASE}/set-password`, {
    method: 'POST',
    body: { password },
    token,
  });

export const loginWithPasswordRequest = (phone: string, password: string) =>
  apiRequest<AuthResponse>('/login-password', {
    method: 'POST',
    body: { phone: normalizePhoneForApi(phone), password },
  });

export const updatePasswordRequest = (token: string, oldPassword: string, newPassword: string) =>
  apiRequest<{ success: boolean; message?: string }>(`${API_BASE_URL}/password`, {
    method: 'PUT',
    body: { oldPassword, newPassword },
    token,
  });

export const forgotPasswordRequest = (token: string, newPassword: string) => {
  const params = new URLSearchParams();
  params.append('newPassword', newPassword);

  return apiRequest<{ success: boolean; message?: string }>(
    `${API_BASE_URL}/forgot-password`,
    {
      method: 'POST',
      token,
      body: params.toString(),
      isUrlEncoded: true,
    },
  );
};

export const formatPhoneForDisplay = (phone: string) => {
  const digits = normalizePhoneForApi(phone);
  return digits ? `+91 ${digits}` : phone;
};
