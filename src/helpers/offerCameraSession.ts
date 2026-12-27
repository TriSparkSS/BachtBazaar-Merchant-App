import { CroppedImageFile } from './cropImageToAspectRatio';

type OfferCameraResult = CroppedImageFile | null;

let pending: ((result: OfferCameraResult) => void) | null = null;

export const waitForOfferCamera = () =>
  new Promise<OfferCameraResult>((resolve) => {
    if (pending) {
      pending(null);
    }
    pending = resolve;
  });

export const finishOfferCamera = (result: OfferCameraResult) => {
  const resolve = pending;
  pending = null;
  resolve?.(result);
};

export const openOfferCamera = (
  navigation: { navigate: (name: string, params?: { fileName?: string }) => void },
  fileName = 'offer-banner.jpg',
) => {
  const result = waitForOfferCamera();
  navigation.navigate('OfferCameraScreen', { fileName });
  return result;
};
