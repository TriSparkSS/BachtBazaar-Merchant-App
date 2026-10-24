import { NativeModules, Platform, Share } from 'react-native';
import RNFetchBlob from 'react-native-blob-util';

const stripFilePrefix = (uri: string) => uri.replace(/^file:\/\//, '');
const withFilePrefix = (uri: string) => (uri.startsWith('file://') ? uri : `file://${uri}`);

type NativeShare = {
  shareImage: (path: string, title: string) => Promise<boolean>;
};

const BachatShare = NativeModules.BachatShare as NativeShare | undefined;

export const shareImageFile = async (fileUri: string, title: string) => {
  const path = stripFilePrefix(fileUri);
  const exists = await RNFetchBlob.fs.exists(path);
  if (!exists) {
    throw new Error('QR image file was not created. Please try again.');
  }

  if (Platform.OS === 'ios') {
    await Share.share({ url: withFilePrefix(path) });
    return;
  }

  const safeName = `${title.replace(/[^\w\-]+/g, '_').slice(0, 32) || 'shop-qr'}.png`;
  const cachePath = `${RNFetchBlob.fs.dirs.CacheDir}/${safeName}`;
  await RNFetchBlob.fs.cp(path, cachePath);

  if (BachatShare?.shareImage) {
    await BachatShare.shareImage(cachePath, title);
    return;
  }

  throw new Error('Unable to share the QR image on this device.');
};
