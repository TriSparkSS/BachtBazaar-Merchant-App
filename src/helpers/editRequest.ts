import { appAlert } from '../services/dialogService';

type EditAccess = {
  isSetupComplete: boolean;
  canEditProfile: boolean;
  editRequestPending: boolean;
  message: string;
  editRequestStatus: string;
};

export type EditRequestInfo = {
  status: string;
  requestId?: string;
  adminNotes?: string | null;
  createdAt?: string;
  reviewedAt?: string;
};

const normalize = (value?: string | null) => String(value || '').trim().toLowerCase().replace(/\s+/g, '_');

export const parseEditRequestInfo = (value: unknown): EditRequestInfo => {
  if (!value) {
    return { status: 'not_applied' };
  }
  if (typeof value === 'string') {
    return { status: normalize(value) || 'not_applied' };
  }
  if (typeof value === 'object') {
    const record = value as Record<string, any>;
    return {
      status: normalize(record.status) || 'not_applied',
      requestId: String(record.requestId || record._id || '').trim() || undefined,
      adminNotes: record.adminNotes ?? null,
      createdAt: record.createdAt,
      reviewedAt: record.reviewedAt,
    };
  }
  return { status: 'not_applied' };
};

export const isEditAllowedStatus = (status?: string | null) => {
  const normalized = normalize(status);
  return normalized === 'allowed' || normalized === 'approved' || normalized === 'enabled' || normalized === 'granted';
};

export const editRequestStatusLabel = (status?: string | null) => {
  const normalized = normalize(status);
  switch (normalized) {
    case 'allowed':
    case 'approved':
    case 'enabled':
    case 'granted':
      return 'Editing allowed';
    case 'pending':
    case 'requested':
      return 'Waiting for admin';
    case 'rejected':
    case 'denied':
      return 'Edit request rejected';
    case 'not_applied':
    default:
      return 'Send request to edit';
  }
};

export const editRequestStatusMessage = (info: EditRequestInfo) => {
  if (isEditAllowedStatus(info.status)) {
    return 'Admin has allowed editing. You can update personal details, store details, and documents.';
  }
  if (info.status === 'pending' || info.status === 'requested') {
    return 'Your edit request was sent. Wait for admin approval, then you can edit every profile section.';
  }
  if (info.status === 'rejected' || info.status === 'denied') {
    return info.adminNotes?.trim() || 'Your edit request was rejected. Send a new request from Account.';
  }
  return 'To edit your profile, store, or documents, send an edit request. Admin will allow editing after review.';
};

export const formatBlueTickStatus = (status?: string | null) => {
  const raw = String(status || 'not applied').trim();
  if (!raw) {
    return 'Not applied';
  }
  return raw
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
};

export const runIfCanEditMerchant = (accountAccess: EditAccess, action: () => void): boolean => {
  if (!accountAccess.isSetupComplete || accountAccess.canEditProfile) {
    action();
    return true;
  }
  appAlert(
    accountAccess.editRequestPending ? 'Waiting for admin' : 'Editing locked',
    accountAccess.message || editRequestStatusMessage({ status: accountAccess.editRequestStatus }),
  );
  return false;
};
