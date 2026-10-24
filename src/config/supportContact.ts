import { Linking } from 'react-native';

export const MERCHANT_SUPPORT = {
  email: 'support@bachatbazaar.tech',
  phone: '+919876543210',
  whatsapp: '919876543210',
};

export const openSupportEmail = async () => {
  const url = `mailto:${MERCHANT_SUPPORT.email}?subject=${encodeURIComponent('Merchant Support Request')}`;
  const canOpen = await Linking.canOpenURL(url);
  if (!canOpen) throw new Error('Unable to open email app.');
  await Linking.openURL(url);
};

export const openSupportCall = async () => {
  const url = `tel:${MERCHANT_SUPPORT.phone}`;
  const canOpen = await Linking.canOpenURL(url);
  if (!canOpen) throw new Error('Unable to open phone dialer.');
  await Linking.openURL(url);
};

export const openSupportWhatsApp = async () => {
  const url = `https://wa.me/${MERCHANT_SUPPORT.whatsapp}?text=${encodeURIComponent('Hi, I need merchant support from BachatBazaar app.')}`;
  const canOpen = await Linking.canOpenURL(url);
  if (!canOpen) throw new Error('Unable to open WhatsApp.');
  await Linking.openURL(url);
};
