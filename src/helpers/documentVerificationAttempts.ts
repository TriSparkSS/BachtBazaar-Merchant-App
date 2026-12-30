import AsyncStorage from '@react-native-async-storage/async-storage';
import { appAlert } from '../services/dialogService';
import { BusinessDocVerificationKind } from './businessDocVerificationUtils';

export const MAX_PAID_VERIFICATION_ATTEMPTS = 3;
export const PAID_VERIFICATION_COOLDOWN_MS = 4 * 60 * 60 * 1000;

const STORAGE_PREFIX = 'paid_doc_verify_attempts_v1';

type AttemptRecord = {
  count: number;
  lockedAt: number | null;
};

type AttemptStore = Partial<Record<BusinessDocVerificationKind, AttemptRecord>>;

export type PaidVerificationAttemptState = {
  kind: BusinessDocVerificationKind;
  used: number;
  remaining: number;
  locked: boolean;
  lockedUntil: number | null;
};

const buildKey = (merchantId: string) => `${STORAGE_PREFIX}_${merchantId}`;

export const resolveVerificationMerchantId = (merchant?: { _id?: string; phone?: string } | null): string => {
  const id = String(merchant?._id || '').trim();
  if (id) {
    return id;
  }
  return String(merchant?.phone || '').replace(/\D/g, '').slice(-10);
};

const emptyRecord = (): AttemptRecord => ({ count: 0, lockedAt: null });

const normalizeRecord = (record: AttemptRecord | undefined, now: number): AttemptRecord => {
  const current = record || emptyRecord();
  if (current.lockedAt && now - current.lockedAt >= PAID_VERIFICATION_COOLDOWN_MS) {
    return emptyRecord();
  }
  if (current.count >= MAX_PAID_VERIFICATION_ATTEMPTS && !current.lockedAt) {
    return { count: MAX_PAID_VERIFICATION_ATTEMPTS, lockedAt: now };
  }
  return {
    count: Math.max(0, Math.min(current.count, MAX_PAID_VERIFICATION_ATTEMPTS)),
    lockedAt: current.lockedAt,
  };
};

const readStore = async (merchantId: string): Promise<AttemptStore> => {
  if (!merchantId) {
    return {};
  }
  try {
    const raw = await AsyncStorage.getItem(buildKey(merchantId));
    if (!raw) {
      return {};
    }
    const parsed = JSON.parse(raw) as AttemptStore;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
};

const writeStore = async (merchantId: string, store: AttemptStore) => {
  if (!merchantId) {
    return;
  }
  await AsyncStorage.setItem(buildKey(merchantId), JSON.stringify(store));
};

const toState = (
  kind: BusinessDocVerificationKind,
  record: AttemptRecord,
): PaidVerificationAttemptState => {
  const locked = Boolean(record.lockedAt) || record.count >= MAX_PAID_VERIFICATION_ATTEMPTS;
  return {
    kind,
    used: record.count,
    remaining: Math.max(0, MAX_PAID_VERIFICATION_ATTEMPTS - record.count),
    locked,
    lockedUntil: record.lockedAt ? record.lockedAt + PAID_VERIFICATION_COOLDOWN_MS : null,
  };
};

export const formatAttemptWaitTime = (lockedUntil: number | null, now = Date.now()): string => {
  if (!lockedUntil) {
    return '4 hours';
  }
  const remainingMs = Math.max(0, lockedUntil - now);
  const totalMinutes = Math.max(1, Math.ceil(remainingMs / 60000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours <= 0) {
    return `${minutes} minute${minutes === 1 ? '' : 's'}`;
  }
  if (minutes === 0) {
    return `${hours} hour${hours === 1 ? '' : 's'}`;
  }
  return `${hours} hour${hours === 1 ? '' : 's'} ${minutes} minute${minutes === 1 ? '' : 's'}`;
};

export const getPaidVerificationAttemptState = async (
  merchantId: string,
  kind: BusinessDocVerificationKind,
): Promise<PaidVerificationAttemptState> => {
  const now = Date.now();
  const store = await readStore(merchantId);
  const record = normalizeRecord(store[kind], now);
  if (store[kind] && (store[kind]?.count !== record.count || store[kind]?.lockedAt !== record.lockedAt)) {
    store[kind] = record;
    await writeStore(merchantId, store);
  }
  return toState(kind, record);
};

export const beginPaidVerificationAttempt = async (
  merchantId: string,
  kind: BusinessDocVerificationKind,
): Promise<{ allowed: boolean; state: PaidVerificationAttemptState }> => {
  const current = await getPaidVerificationAttemptState(merchantId, kind);
  if (current.locked) {
    return { allowed: false, state: current };
  }

  const now = Date.now();
  const store = await readStore(merchantId);
  const nextCount = current.used + 1;
  const nextRecord: AttemptRecord = {
    count: nextCount,
    lockedAt: nextCount >= MAX_PAID_VERIFICATION_ATTEMPTS ? now : null,
  };
  store[kind] = nextRecord;
  await writeStore(merchantId, store);
  return { allowed: true, state: toState(kind, nextRecord) };
};

export const lockedAttemptMessage = (state: PaidVerificationAttemptState): string =>
  `You have used all 3 verification attempts. You can try again in ${formatAttemptWaitTime(state.lockedUntil)}.`;

export const remainingAttemptMessage = (state: PaidVerificationAttemptState): string => {
  if (state.locked || state.remaining <= 0) {
    return lockedAttemptMessage(state);
  }
  return `${state.remaining} verification attempt${state.remaining === 1 ? '' : 's'} remaining.`;
};

export const attemptBannerMessage = (state: PaidVerificationAttemptState): string => {
  if (state.locked || state.remaining <= 0) {
    return `Verification limit reached. Try again in ${formatAttemptWaitTime(state.lockedUntil)}.`;
  }
  return `${state.remaining} of 3 verification attempts remaining.`;
};

export const alertIfPaidVerificationLocked = async (
  merchantId: string,
  kind: BusinessDocVerificationKind | null | undefined,
): Promise<boolean> => {
  if (!kind) {
    return false;
  }
  const state = await getPaidVerificationAttemptState(merchantId, kind);
  if (!state.locked) {
    return false;
  }
  appAlert('Verification limit reached', lockedAttemptMessage(state));
  return true;
};

export const showPaidVerificationAttemptAlert = (
  state: PaidVerificationAttemptState | null | undefined,
  onDone?: () => void,
) => {
  if (!state) {
    onDone?.();
    return;
  }
  if (state.locked || state.remaining <= 0) {
    appAlert('Verification limit reached', lockedAttemptMessage(state), [{ text: 'OK', onPress: onDone }]);
    return;
  }
  onDone?.();
};
