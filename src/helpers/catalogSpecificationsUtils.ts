export type CatalogSpecification = {
  key: string;
  value: string;
};

export const normalizeCatalogSpecifications = (
  entries: CatalogSpecification[] | undefined | null,
): CatalogSpecification[] => {
  if (!Array.isArray(entries)) {
    return [];
  }
  return entries
    .map((entry) => ({
      key: String(entry?.key || '').trim(),
      value: String(entry?.value || '').trim(),
    }))
    .filter((entry) => entry.key && entry.value);
};

export const parseSpecificationsFromProduct = (raw: unknown): CatalogSpecification[] => {
  if (!Array.isArray(raw)) {
    return [];
  }
  return normalizeCatalogSpecifications(
    raw.map((item: any) => ({
      key: item?.key,
      value: item?.value,
    })),
  );
};

/** Returns an error message if draft row or saved rows are incomplete. */
export const validateSpecificationInput = (
  saved: CatalogSpecification[],
  draftKey: string,
  draftValue: string,
): string | null => {
  const key = draftKey.trim();
  const value = draftValue.trim();
  if ((key && !value) || (!key && value)) {
    return 'Please fill both specification name and value before adding.';
  }
  return null;
};

export const resolveSpecificationsForSubmit = (
  saved: CatalogSpecification[],
  draftKey: string,
  draftValue: string,
): { specs: CatalogSpecification[]; error: string | null } => {
  const draftErr = validateSpecificationInput(saved, draftKey, draftValue);
  if (draftErr) {
    return { specs: saved, error: draftErr };
  }
  if (!draftKey.trim() && !draftValue.trim()) {
    return { specs: normalizeCatalogSpecifications(saved), error: null };
  }
  return mergeDraftSpecification(saved, draftKey, draftValue);
};

export const mergeDraftSpecification = (
  saved: CatalogSpecification[],
  draftKey: string,
  draftValue: string,
): { specs: CatalogSpecification[]; error: string | null } => {
  const key = draftKey.trim();
  const value = draftValue.trim();
  if (!key && !value) {
    return { specs: saved, error: 'Enter specification name and value.' };
  }
  if (!key || !value) {
    return { specs: saved, error: 'Please fill both specification name and value.' };
  }
  return {
    specs: [...saved, { key, value }],
    error: null,
  };
};
