import Config from 'react-native-config';
import { apiRequest } from './apiClient';
import {
  BusinessDocVerificationKind,
  verificationKindLabel,
} from '../helpers/businessDocVerificationUtils';

const MERCHANT_API_BASE = 'https://bachatbazaar.tech/api/merchant';

export type BusinessDocVerifyRequestResponse = {
  success: boolean;
  message?: string;
  requestId?: string;
};

export type BusinessDocTaskStatusResponse = {
  success: boolean;
  status?: string;
  type?: string;
  message?: string;
  data?: {
    status?: string;
    failureReason?: string | null;
    isValid?: boolean;
    [key: string]: unknown;
  };
};

const getBusinessDocVerificationHeaders = (): Record<string, string> => {
  const headers: Record<string, string> = {};
  const accountId = Config.OTP_ACCOUNT_ID || Config.MSG91_ACCOUNT_ID;
  if (accountId) {
    headers['account-id'] = accountId;
  }
  return headers;
};

const buildUrlEncodedBody = (fields: Record<string, string>) => {
  const body = new URLSearchParams();
  Object.entries(fields).forEach(([key, value]) => {
    body.append(key, value);
  });
  return body.toString();
};

const postVerificationRequest = (path: string, token: string, fields: Record<string, string>) =>
  apiRequest<BusinessDocVerifyRequestResponse>(`${MERCHANT_API_BASE}${path}`, {
    method: 'POST',
    token,
    isUrlEncoded: true,
    body: buildUrlEncodedBody(fields),
    extraHeaders: getBusinessDocVerificationHeaders(),
  });

export const requestBusinessPanVerification = (
  token: string,
  params: { panNumber: string; dob: string; fullName: string },
) =>
  postVerificationRequest('/business-docs/pan/request', token, {
    panNumber: params.panNumber.trim().toUpperCase(),
    dob: params.dob.trim(),
    fullName: params.fullName.trim(),
  });

export const requestBusinessFssaiVerification = (token: string, fssaiNumber: string) =>
  postVerificationRequest('/business-docs/fssai/request', token, {
    fssaiNumber: fssaiNumber.trim(),
  });

export const requestBusinessGstVerification = (token: string, gstin: string) =>
  postVerificationRequest('/business-docs/gst/request', token, {
    gstin: gstin.trim().toUpperCase(),
  });

export const fetchBusinessDocTaskStatus = (token: string, requestId: string) =>
  apiRequest<BusinessDocTaskStatusResponse>(`${MERCHANT_API_BASE}/business-docs/task-status/${requestId}`, {
    method: 'GET',
    token,
    allowSuccessFalse: true,
    extraHeaders: getBusinessDocVerificationHeaders(),
  });

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const resolveTaskStatus = (response: BusinessDocTaskStatusResponse): string =>
  String(response.status || response.data?.status || '').toLowerCase();

const resolveFailureMessage = (response: BusinessDocTaskStatusResponse): string => {
  const fromData = response.data?.failureReason;
  if (typeof fromData === 'string' && fromData.trim()) {
    return fromData.trim();
  }
  if (response.message?.trim()) {
    return response.message.trim();
  }
  return 'We could not verify this document with the official registry. Please check the details and try again.';
};

export const pollBusinessDocVerificationTask = async (
  token: string,
  requestId: string,
  options?: {
    onProgress?: (response: BusinessDocTaskStatusResponse, attempt: number) => void;
    maxAttempts?: number;
    intervalMs?: number;
  },
): Promise<BusinessDocTaskStatusResponse> => {
  const maxAttempts = options?.maxAttempts ?? 30;
  const intervalMs = options?.intervalMs ?? 2000;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const response = await fetchBusinessDocTaskStatus(token, requestId);
    options?.onProgress?.(response, attempt);

    const status = resolveTaskStatus(response);
    if (status === 'verified') {
      return response;
    }
    if (status === 'failed') {
      throw new Error(resolveFailureMessage(response));
    }

    if (attempt < maxAttempts) {
      await sleep(intervalMs);
    }
  }

  throw new Error(
    'Verification is still in progress. Please wait a moment and try submitting again.',
  );
};

export type VerifyBusinessDocumentParams = {
  token: string;
  kind: BusinessDocVerificationKind;
  documentNumber: string;
  panFullName?: string;
  panDob?: string;
  onPhaseChange?: (message: string) => void;
};

/** Submit registry verification and poll until verified or failed. */
export const verifyBusinessDocumentWithRegistry = async ({
  token,
  kind,
  documentNumber,
  panFullName,
  panDob,
  onPhaseChange,
}: VerifyBusinessDocumentParams): Promise<BusinessDocTaskStatusResponse> => {
  const label = verificationKindLabel(kind);
  onPhaseChange?.(`Submitting ${label} verification…`);

  let requestResponse: BusinessDocVerifyRequestResponse;
  if (kind === 'pan') {
    requestResponse = await requestBusinessPanVerification(token, {
      panNumber: documentNumber,
      dob: panDob || '',
      fullName: panFullName || '',
    });
  } else if (kind === 'fssai') {
    requestResponse = await requestBusinessFssaiVerification(token, documentNumber);
  } else {
    requestResponse = await requestBusinessGstVerification(token, documentNumber);
  }

  const requestId = requestResponse.requestId;
  if (!requestId) {
    throw new Error(requestResponse.message || 'Verification could not be started. Please try again.');
  }

  onPhaseChange?.(`Checking ${label} with official registry…`);

  return pollBusinessDocVerificationTask(token, requestId, {
    onProgress: (_response, attempt) => {
      if (attempt > 1) {
        onPhaseChange?.(`Still verifying ${label}… (${attempt})`);
      }
    },
  });
};
