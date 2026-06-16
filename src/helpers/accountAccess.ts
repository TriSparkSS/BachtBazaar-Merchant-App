import { Merchant } from '../services/authApi';

export type AccountAccessState = {
  isActive: boolean;
  isVerified: boolean;
  isBlocked: boolean;
  isSetupComplete: boolean;
  status: string;
  message: string;
  statusLabel: string;
};

const INACTIVE_STATUSES = new Set(['rejected', 'banned', 'blocked', 'suspended', 'inactive']);

const defaultAccess: AccountAccessState = {
  isActive: false,
  isVerified: false,
  isBlocked: false,
  isSetupComplete: false,
  status: '',
  message: 'Your account is not active. Please wait for verification.',
  statusLabel: 'Not active',
};

const normalizeStatus = (status?: string | null) => String(status || '').trim().toLowerCase();

export const isInactiveMerchantStatus = (status?: string | null) =>
  INACTIVE_STATUSES.has(normalizeStatus(status));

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
  const isStatusInactive = isInactiveMerchantStatus(status);
  const isBlocked = merchant.isBlocked === true || isStatusInactive;
  const isComplete = Boolean(isSetupComplete);

  const isVerified =
    !isStatusInactive &&
    status === 'verified' &&
    merchant.isVerified === true;

  const isActive = isVerified && !isBlocked;

  if (status === 'rejected') {
    return {
      isActive: false,
      isVerified: false,
      isBlocked: true,
      isSetupComplete: isComplete,
      status,
      statusLabel: 'Rejected',
      message:
        merchant.rejectedReason?.trim() ||
        'Your account has been rejected. Please contact support.',
    };
  }

  if (merchant.isBlocked === true || status === 'banned' || status === 'blocked') {
    return {
      isActive: false,
      isVerified: false,
      isBlocked: true,
      isSetupComplete: isComplete,
      status,
      statusLabel: 'Blocked',
      message: 'Your account has been blocked. Please contact support.',
    };
  }

  if (status === 'suspended' || status === 'inactive') {
    return {
      isActive: false,
      isVerified: false,
      isBlocked: true,
      isSetupComplete: isComplete,
      status,
      statusLabel: 'Inactive',
      message: 'Your account is not active. Please contact support.',
    };
  }

  if (!isVerified) {
    const pendingAdmin = adminVerified === true && status !== 'verified';
    return {
      isActive: false,
      isVerified: false,
      isBlocked: false,
      isSetupComplete: isComplete,
      status,
      statusLabel: pendingAdmin ? 'Pending review' : 'Not verified',
      message:
        status === 'pending'
          ? 'Your account is pending admin verification.'
          : 'Your account is not active. Please wait for admin verification.',
    };
  }

  return {
    isActive: true,
    isVerified: true,
    isBlocked: false,
    isSetupComplete: isComplete,
    status,
    statusLabel: 'Active',
    message: '',
  };
};
