import { Merchant } from '../services/authApi';
import {
  editRequestStatusMessage,
  isEditAllowedStatus,
  parseEditRequestInfo,
} from './editRequest';

export type AccountGate =
  | 'none'
  | 'complete_profile'
  | 'waiting_approval'
  | 'edit_locked'
  | 'rejected'
  | 'blocked';

export type AccountAccessState = {
  isActive: boolean;
  isVerified: boolean;
  isBlocked: boolean;
  isSetupComplete: boolean;
  canEditProfile: boolean;
  editRequestPending: boolean;
  editRequestStatus: string;
  gate: AccountGate;
  status: string;
  message: string;
  statusLabel: string;
};

const BLOCKED_STATUSES = new Set(['rejected', 'banned', 'blocked', 'suspended']);

const defaultAccess: AccountAccessState = {
  isActive: false,
  isVerified: false,
  isBlocked: false,
  isSetupComplete: false,
  canEditProfile: true,
  editRequestPending: false,
  editRequestStatus: 'not_applied',
  gate: 'complete_profile',
  status: '',
  message: 'Complete your profile to use merchant features.',
  statusLabel: 'Complete profile',
};

const normalizeStatus = (status?: string | null) => String(status || '').trim().toLowerCase();

export const isInactiveMerchantStatus = (status?: string | null) =>
  BLOCKED_STATUSES.has(normalizeStatus(status));

export const resolveAccountAccess = ({
  merchant,
  adminVerified,
  isSetupComplete = false,
}: {
  merchant: Merchant | null;
  adminVerified?: boolean | null;
  isSetupComplete?: boolean;
}): AccountAccessState => {
  if (!merchant) {
    return defaultAccess;
  }

  const status = normalizeStatus(merchant.status);
  const isComplete = Boolean(isSetupComplete);
  const editInfo = parseEditRequestInfo(merchant.editRequest || merchant.editRequestStatus);
  const editRequestPending = editInfo.status === 'pending' || editInfo.status === 'requested';
  const canEditProfile = !isComplete || isEditAllowedStatus(editInfo.status);
  const isBlockedFlag = merchant.isBlocked === true || status === 'banned' || status === 'blocked';

  const withEdit = (access: Omit<AccountAccessState, 'canEditProfile' | 'editRequestPending' | 'editRequestStatus'>): AccountAccessState => ({
    ...access,
    canEditProfile,
    editRequestPending,
    editRequestStatus: editInfo.status,
  });

  if (status === 'rejected') {
    return withEdit({
      isActive: false,
      isVerified: false,
      isBlocked: true,
      isSetupComplete: isComplete,
      gate: 'rejected',
      status,
      statusLabel: 'Rejected',
      message:
        merchant.rejectedReason?.trim() ||
        'Your account has been rejected. Please contact support.',
    });
  }

  if (isBlockedFlag) {
    return withEdit({
      isActive: false,
      isVerified: false,
      isBlocked: true,
      isSetupComplete: isComplete,
      gate: 'blocked',
      status,
      statusLabel: 'Blocked',
      message: 'Your account has been blocked. Please contact support.',
    });
  }

  if (status === 'suspended') {
    return withEdit({
      isActive: false,
      isVerified: false,
      isBlocked: true,
      isSetupComplete: isComplete,
      gate: 'blocked',
      status,
      statusLabel: 'Inactive',
      message: 'Your account is not active. Please contact support.',
    });
  }

  if (!isComplete) {
    return {
      isActive: false,
      isVerified: false,
      isBlocked: false,
      isSetupComplete: false,
      canEditProfile: true,
      editRequestPending,
      editRequestStatus: editInfo.status,
      gate: 'complete_profile',
      status,
      statusLabel: 'Complete profile',
      message: 'Complete your profile to use merchant features.',
    };
  }

  const isVerified =
    status === 'verified' &&
    merchant.isVerified === true &&
    adminVerified !== false;

  if (!isVerified) {
    return withEdit({
      isActive: false,
      isVerified: false,
      isBlocked: false,
      isSetupComplete: isComplete,
      gate: 'waiting_approval',
      status,
      statusLabel: 'Waiting for admin approval',
      message: 'Your profile is complete. Waiting for admin approval before merchant features are enabled.',
    });
  }

  return withEdit({
    isActive: true,
    isVerified: true,
    isBlocked: false,
    isSetupComplete: isComplete,
    gate: 'none',
    status,
    statusLabel: 'Active',
    message: canEditProfile ? '' : editRequestStatusMessage(editInfo),
  });
};
