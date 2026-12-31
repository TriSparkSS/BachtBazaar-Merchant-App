import { useCallback } from 'react';
import { useAppContext } from '../context/AppContext';
import {
  resolveCatalogKind,
  toCatalogWording,
} from '../screens/MainFlow/Bottombar/Home/offerFlow/merchantItemMode';

export const useCatalogWording = () => {
  const { shopDraft } = useAppContext();
  const catalogKind = resolveCatalogKind(shopDraft);
  const w = useCallback((text: string) => toCatalogWording(text, catalogKind), [catalogKind]);
  return { catalogKind, isService: catalogKind === 'service', w };
};
