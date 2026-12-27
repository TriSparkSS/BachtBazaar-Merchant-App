import { API_BASE_URL } from '../config/api';
import { assertAccountCanSubmit } from '../helpers/accountNavigationGuard';

type RequestOptions = {
  method?: string;
  body?: any;
  token?: string | null;
  isFormData?: boolean;
  isUrlEncoded?: boolean;
  extraHeaders?: Record<string, string>;
  /** When true, responses with `success: false` are returned instead of throwing (e.g. failed doc verification). */
  allowSuccessFalse?: boolean;
};

const API_DEBUG = __DEV__;

const buildUrl = (path: string) => {
  if (/^https?:\/\//i.test(path)) {
    return path;
  }
  return `${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`;
};

const getDebugBody = (body: any, isFormData: boolean) => {
  if (!body) {
    return null;
  }

  if (!isFormData) {
    return body;
  }

  if (typeof body?._parts?.map === 'function') {
    return body._parts.map(([key, value]: [string, any]) => ({
      key,
      value:
        value && typeof value === 'object' && 'uri' in value
          ? {
              uri: value.uri,
              name: value.name,
              type: value.type,
            }
          : value,
    }));
  }

  return '[form-data]';
};

export const apiRequest = async <T>(path: string, options: RequestOptions = {}): Promise<T> => {
  const {
    method = 'GET',
    body,
    token,
    isFormData = false,
    isUrlEncoded = false,
    extraHeaders,
    allowSuccessFalse = false,
  } = options;
  const url = buildUrl(path);
  assertAccountCanSubmit(url, method);

  const headers: Record<string, string> = {
    Accept: 'application/json',
  };

  if (!isFormData && !isUrlEncoded) {
    headers['Content-Type'] = 'application/json';
  }

  if (isUrlEncoded) {
    headers['Content-Type'] = 'application/x-www-form-urlencoded';
  }

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  if (extraHeaders) {
    Object.assign(headers, extraHeaders);
  }

  if (API_DEBUG) {
    console.log('[API REQUEST]', {
      url,
      method,
      headers,
      body: getDebugBody(body, isFormData),
      isFormData,
    });
  }

  try {
    const response = await fetch(url, {
      method,
      headers,
      body: body
        ? isFormData
          ? body
          : isUrlEncoded
            ? body
            : JSON.stringify(body)
        : undefined,
    });

    const rawText = await response.text();
    let data: any = {};

    try {
      data = rawText ? JSON.parse(rawText) : {};
    } catch (parseError) {
      if (rawText.trim().startsWith('<!')) {
        throw new Error('Unexpected server response. Please try again later.');
      }
      data = { rawText };
      if (API_DEBUG) {
        console.log('[API PARSE ERROR]', {
          url,
          method,
          parseError,
          rawText,
        });
      }
    }

    if (API_DEBUG) {
      console.log('[API RESPONSE]', {
        url,
        method,
        status: response.status,
        ok: response.ok,
        data,
      });
    }

    if (!response.ok || (data?.success === false && !allowSuccessFalse)) {
      const errorMessage = data?.message || `Request failed with status ${response.status}`;
      if (API_DEBUG) {
        console.log('[API ERROR RESPONSE]', {
          url,
          method,
          status: response.status,
          data,
          errorMessage,
        });
      }
      throw new Error(errorMessage);
    }

    return data as T;
  } catch (error: any) {
    if (API_DEBUG) {
      console.log('[API NETWORK ERROR]', {
        url,
        method,
        message: error?.message,
        error,
      });
    }
    throw error;
  }
};

const normalizeUploadUri = (file: any): string | undefined => {
  const rawUri = file?.fileCopyUri || file?.uri || file?.path;
  if (!rawUri || typeof rawUri !== 'string') {
    return undefined;
  }

  if (rawUri.startsWith('content://') || rawUri.startsWith('file://') || rawUri.startsWith('http')) {
    return rawUri;
  }

  if (rawUri.startsWith('/')) {
    return `file://${rawUri}`;
  }

  return rawUri;
};

export const createFilePart = (file: any, fallbackName: string) => ({
  uri: normalizeUploadUri(file),
  type: file?.type || 'application/octet-stream',
  name: file?.name || fallbackName,
});

/** True only for device-local files the user picked (not server URLs or base64 previews). */
export const isLocalUploadableFileUri = (uri?: string | null): boolean => {
  if (!uri?.trim()) {
    return false;
  }
  const trimmed = uri.trim();
  if (trimmed.startsWith('data:')) {
    return false;
  }
  if (/^https?:\/\//i.test(trimmed)) {
    return false;
  }
  return trimmed.startsWith('file:') || trimmed.startsWith('content:') || trimmed.startsWith('/');
};

/** Returns the file object only when it is a new local pick suitable for multipart upload. */
export const asLocalUploadImageFile = (file: any): any | undefined => {
  if (!file?.uri || !isLocalUploadableFileUri(file.uri)) {
    return undefined;
  }
  return file;
};
