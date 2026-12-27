import Config from 'react-native-config';
import { apiRequest } from './apiClient';
import { MERCHANT_API_BASE } from '../config/env';
import {
  BusinessDocVerificationKind,
  verificationKindLabel,
} from '../helpers/businessDocVerificationUtils';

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

export const fetchBusinessUdhyamTaskStatus = (token: string, requestId: string) =>
  apiRequest<BusinessDocTaskStatusResponse>(
    `${MERCHANT_API_BASE}/business-docs/udhyam/task-status/${requestId}`,
    {
      method: 'GET',
      token,
      allowSuccessFalse: true,
      extraHeaders: getBusinessDocVerificationHeaders(),
    },
  );

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const extractBusinessDocTaskId = (response: Record<string, any> | null | undefined): string => {
  if (!response) {
    return '';
  }
  const nested = response.data && typeof response.data === 'object' ? response.data : {};
  const direct = String(
    response.requestId ||
      response.taskId ||
      response.task_id ||
      nested.requestId ||
      nested.taskId ||
      nested.task_id ||
      '',
  ).trim();
  if (direct) {
    return direct;
  }
  const candidates = [...Object.values(response), ...Object.values(nested)];
  const uuid = candidates.find((value) => typeof value === 'string' && UUID_RE.test(value.trim()));
  return typeof uuid === 'string' ? uuid.trim() : '';
};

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
    if (status === 'verified' || status === 'completed' || status === 'success') {
      if (response.data?.isValid === false) {
        throw new Error(resolveFailureMessage(response));
      }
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
  pollPath?: 'default' | 'udhyam';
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

  if (kind === 'udhyam') {
    throw new Error('Udyam verification starts after the document image is uploaded.');
  }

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

export const pollUdhyamVerificationTask = async (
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
    const response = await fetchBusinessUdhyamTaskStatus(token, requestId);
    options?.onProgress?.(response, attempt);

    const status = resolveTaskStatus(response);
    if (status === 'verified' || status === 'completed' || status === 'success') {
      if (response.data?.isValid === false) {
        throw new Error(resolveFailureMessage(response));
      }
      return response;
    }
    if (status === 'failed') {
      throw new Error(resolveFailureMessage(response));
    }
    if (attempt < maxAttempts) {
      await sleep(intervalMs);
    }
  }

  throw new Error('Udyam verification is still in progress. Please wait a moment and try submitting again.');
};
