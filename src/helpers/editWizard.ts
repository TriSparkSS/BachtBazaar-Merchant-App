import { ShopOpeningHours } from '../services/merchantApi';

export const EDIT_WIZARD_PARAMS = { wizard: true as const };

export const isEditWizardRoute = (route?: { params?: Record<string, any> } | null) =>
  route?.params?.wizard === true;

export type WizardPersonalDraft = {
  name: string;
  gender: string;
  city: string;
  phone: string;
  email: string;
  profileImage: any | null;
};

let wizardPersonalDraft: WizardPersonalDraft | null = null;
let wizardOpeningHours: ShopOpeningHours | null = null;

export const setWizardPersonalDraft = (draft: WizardPersonalDraft) => {
  wizardPersonalDraft = draft;
};

export const getWizardPersonalDraft = () => wizardPersonalDraft;

export const setWizardOpeningHours = (hours: ShopOpeningHours) => {
  wizardOpeningHours = hours;
};

export const getWizardOpeningHours = () => wizardOpeningHours;

export const clearEditWizard = () => {
  wizardPersonalDraft = null;
  wizardOpeningHours = null;
};
