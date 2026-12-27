import { apiRequest } from './apiClient';
import { API_ROOT } from '../config/env';

const COIN_API_BASE = `${API_ROOT}/coin`;

export type CoinWalletBatch = {
  _id: string;
  amount: number;
  remainingAmount: number;
  source: string;
  sourceId?: string;
  batchTag?: string;
  expiresAt?: string;
  isExpired?: boolean;
};

export type CoinWallet = {
  totalBalance: number;
  lifetimeEarned: number;
  lifetimeSpent: number;
  activeBatches: CoinWalletBatch[];
};

export type CoinHistorySummary = {
  currentBalance: number;
  lifetimeEarned: number;
  lifetimeSpent: number;
  totalExpired: number;
};

export type CoinTransaction = {
  _id: string;
  wallet?: string;
  merchant?: string;
  amount: number;
  type: string;
  source: string;
  description?: string;
  createdAt?: string;
  updatedAt?: string;
};

export type CoinHistoryPagination = {
  totalRecords: number;
  currentPage: number;
  totalPages: number;
  pageSize: number;
};

const normalizeWallet = (entry: Record<string, any>): CoinWallet => ({
  totalBalance: Number(entry.totalBalance ?? 0),
  lifetimeEarned: Number(entry.lifetimeEarned ?? 0),
  lifetimeSpent: Number(entry.lifetimeSpent ?? 0),
  activeBatches: Array.isArray(entry.activeBatches)
    ? entry.activeBatches.map((batch: Record<string, any>) => ({
        _id: String(batch._id || ''),
        amount: Number(batch.amount ?? 0),
        remainingAmount: Number(batch.remainingAmount ?? batch.amount ?? 0),
        source: String(batch.source || ''),
        sourceId: batch.sourceId,
        batchTag: batch.batchTag,
        expiresAt: batch.expiresAt,
        isExpired: Boolean(batch.isExpired),
      }))
    : [],
});

const normalizeTransaction = (entry: Record<string, any>): CoinTransaction => ({
  _id: String(entry._id || ''),
  wallet: entry.wallet,
  merchant: entry.merchant,
  amount: Number(entry.amount ?? 0),
  type: String(entry.type || ''),
  source: String(entry.source || ''),
  description: entry.description,
  createdAt: entry.createdAt,
  updatedAt: entry.updatedAt,
});

const extractHistory = (response: Record<string, any>) => {
  if (Array.isArray(response.data)) return response.data;
  if (Array.isArray(response.data?.data)) return response.data.data;
  if (Array.isArray(response.history)) return response.history;
  return [];
};

export const fetchCoinWalletRequest = (token: string) =>
  apiRequest<{ success: boolean; data?: CoinWallet; message?: string }>(`${COIN_API_BASE}/wallet`, {
    method: 'GET',
    token,
  }).then((response) => ({
    ...response,
    data: response.data ? normalizeWallet(response.data as Record<string, any>) : undefined,
  }));

export const fetchCoinHistorySummaryRequest = (token: string) =>
  apiRequest<{ success: boolean; data?: CoinHistorySummary; message?: string }>(
    `${COIN_API_BASE}/history/summary`,
    { method: 'GET', token },
  ).then((response) => ({
    ...response,
    data: response.data
      ? {
          currentBalance: Number(response.data.currentBalance ?? 0),
          lifetimeEarned: Number(response.data.lifetimeEarned ?? 0),
          lifetimeSpent: Number(response.data.lifetimeSpent ?? 0),
          totalExpired: Number(response.data.totalExpired ?? 0),
        }
      : undefined,
  }));

export const fetchCoinHistoryRequest = (token: string, page = 1, pageSize = 10) =>
  apiRequest<{
    success: boolean;
    data?: CoinTransaction[];
    pagination?: CoinHistoryPagination;
    message?: string;
  }>(`${COIN_API_BASE}/history?page=${page}&pageSize=${pageSize}`, {
    method: 'GET',
    token,
  }).then((response) => {
    const raw = extractHistory(response as Record<string, any>);
    return {
      ...response,
      data: raw.map((entry) => normalizeTransaction(entry as Record<string, any>)),
      pagination: response.pagination || (response as Record<string, any>).data?.pagination,
    };
  });

export const fetchCoinTransactionByIdRequest = (token: string, transactionId: string) =>
  apiRequest<{ success: boolean; data?: CoinTransaction; message?: string }>(
    `${COIN_API_BASE}/history/${transactionId}`,
    { method: 'GET', token },
  ).then((response) => ({
    ...response,
    data: response.data ? normalizeTransaction(response.data as Record<string, any>) : undefined,
  }));
