import { colors } from './styles';
import {
  CustomerJournalEntry,
  JournalFinancialSummary,
  JournalPaymentStatus,
} from '../services/customerJournalApi';

export const JOURNAL_BG = '#FFFDF0';
export const JOURNAL_ACCENT = colors.orange;
export const JOURNAL_CARD_BORDER = '#FFD93D';

const UPLOAD_BASE_URL = 'https://bachatbazaar.tech';

export const resolveJournalMediaUrl = (value?: string | null) => {
  if (!value) return '';
  if (/^(https?:|file:|content:)/i.test(value)) {
    return value;
  }
  if (value.startsWith('/')) {
    return `${UPLOAD_BASE_URL}${value}`;
  }
  return `${UPLOAD_BASE_URL}/${value}`;
};

export const formatJournalDate = (value?: string) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value.slice(0, 10);
  }
  return date.toISOString().slice(0, 10);
};

export const formatJournalVisitDateInput = (value?: string) => {
  if (!value) {
    return new Date().toISOString().slice(0, 10);
  }
  return formatJournalDate(value);
};

export const getJournalPrimaryService = (entry: CustomerJournalEntry) => {
  if (entry.service?.trim()) {
    return entry.service.trim();
  }
  const titles = (entry.items || []).map((item) => item.title).filter(Boolean);
  if (!titles.length) return 'Service';
  if (titles.length === 1) return titles[0];
  return `${titles[0]} +${titles.length - 1}`;
};

export const getJournalCustomerKey = (entry: CustomerJournalEntry) => {
  const phone = entry.phoneNumber?.trim();
  if (phone) return phone.toLowerCase();
  return entry.customerName.trim().toLowerCase();
};

export const countRepeatCustomers = (entries: CustomerJournalEntry[]) => {
  const counts = new Map<string, number>();
  entries.forEach((entry) => {
    const key = getJournalCustomerKey(entry);
    counts.set(key, (counts.get(key) || 0) + 1);
  });
  return Array.from(counts.values()).filter((count) => count > 1).length;
};

export const countUniqueCustomers = (entries: CustomerJournalEntry[]) => {
  return new Set(entries.map(getJournalCustomerKey)).size;
};

export const getPaymentStatusLabel = (status: JournalPaymentStatus) => {
  switch (status) {
    case 'PAID':
      return 'Paid';
    case 'DUE':
      return 'Due';
    case 'UPI':
      return 'UPI';
    case 'CASH':
      return 'Cash';
    default:
      return status;
  }
};

export const getPaymentStatusStyle = (status: JournalPaymentStatus) => {
  switch (status) {
    case 'PAID':
      return { bg: '#DCFCE7', text: '#15803D', border: '#86EFAC' };
    case 'DUE':
      return { bg: '#FEE2E2', text: '#B91C1C', border: '#FCA5A5' };
    case 'UPI':
      return { bg: '#DBEAFE', text: '#1D4ED8', border: '#93C5FD' };
    case 'CASH':
      return { bg: '#FEF3C7', text: '#B45309', border: '#FCD34D' };
    default:
      return { bg: '#F1F5F9', text: '#475569', border: '#CBD5E1' };
  }
};

export const buildJournalListStats = (
  entries: CustomerJournalEntry[],
  summary?: JournalFinancialSummary,
) => ({
  totalCustomers: countUniqueCustomers(entries),
  totalEarnings: summary?.totalOverall ?? entries.reduce((sum, item) => sum + Number(item.amountCharged || 0), 0),
  dueAmount: summary?.totalDue ?? entries.filter((item) => item.paymentStatus === 'DUE').reduce((sum, item) => sum + Number(item.amountCharged || 0), 0),
  repeatCustomers: countRepeatCustomers(entries),
});

export const isRepeatCustomer = (entry: CustomerJournalEntry, entries: CustomerJournalEntry[]) => {
  const key = getJournalCustomerKey(entry);
  return entries.filter((item) => getJournalCustomerKey(item) === key).length > 1;
};

export const getJournalInitials = (name?: string) => {
  const parts = (name || '?').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0].slice(0, 1).toUpperCase();
  return `${parts[0].slice(0, 1)}${parts[1].slice(0, 1)}`.toUpperCase();
};

export const resolveJournalShopId = (profile?: Record<string, any> | null, merchant?: Record<string, any> | null) => {
  const shop = profile?.shop || profile?.merchantShop || {};
  return String(shop?._id || shop?.id || profile?.shopId || merchant?.shopId || merchant?.shop_id || '').trim();
};
