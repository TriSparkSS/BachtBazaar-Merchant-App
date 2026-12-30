import { Linking } from 'react-native';

export const MERCHANT_SUPPORT = {
  email: 'support@bachatbazaar.tech',
  phone: '+9198897 71193',
  whatsapp: '9198897 71193',
};

const openFirstAvailable = async (urls: string[], failureMessage: string) => {
  let lastError: unknown;
  for (const url of urls) {
    try {
      await Linking.openURL(url);
      return;
    } catch (error) {
      lastError = error;
    }
  }
  if (lastError instanceof Error && lastError.message) {
    throw lastError;
  }
  throw new Error(failureMessage);
};

export const openSupportEmail = async () => {
  const subject = encodeURIComponent('Merchant Support Request');
  const mailto = `mailto:${MERCHANT_SUPPORT.email}?subject=${subject}`;
  const gmailWeb = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(MERCHANT_SUPPORT.email)}&su=${subject}`;
  await openFirstAvailable([mailto, gmailWeb], 'Unable to open email app.');
};

export const openSupportCall = async () => {
  await openFirstAvailable([`tel:${MERCHANT_SUPPORT.phone}`], 'Unable to open phone dialer.');
};

export const openSupportWhatsApp = async () => {
  const text = encodeURIComponent('Hi, I need merchant support from NearEt Merchant app.');
  const phone = MERCHANT_SUPPORT.whatsapp;
  await openFirstAvailable(
    [
      `whatsapp://send?phone=${phone}&text=${text}`,
      `https://wa.me/${phone}?text=${text}`,
      `https://api.whatsapp.com/send?phone=${phone}&text=${text}`,
    ],
    'Unable to open WhatsApp.',
  );
};
