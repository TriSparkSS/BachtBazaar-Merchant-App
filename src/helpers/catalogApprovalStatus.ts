export const formatCatalogApprovalStatus = (status?: string) => {
  const raw = String(status || '').trim();
  if (!raw) return '';
  return raw.replace(/_/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase());
};

export const getCatalogApprovalDotColor = (status?: string, isActive?: boolean) => {
  const token = String(status || '').trim().toLowerCase();
  if (token.includes('reject')) return '#EF4444';
  if (token.includes('pending') || token.includes('review')) return '#2563EB';
  if (isActive === false) return '#EF4444';
  return '#22C55E';
};

export const getCatalogApprovalBannerColors = (status?: string) => {
  const token = String(status || '').trim().toLowerCase();
  if (token.includes('reject')) {
    return { bg: '#FEF2F2', border: '#FECACA', color: '#B91C1C', icon: '#B91C1C' };
  }
  if (token.includes('pending') || token.includes('review')) {
    return { bg: '#EFF6FF', border: '#BFDBFE', color: '#1D4ED8', icon: '#2563EB' };
  }
  if (token === 'approved') {
    return { bg: '#ECFDF5', border: '#A7F3D0', color: '#047857', icon: '#047857' };
  }
  return { bg: '#F8FAFC', border: '#E2E8F0', color: '#475569', icon: '#64748B' };
};
