import RNFetchBlob from 'react-native-blob-util';
import { PermissionsAndroid, Platform } from 'react-native';

const normalizePath = (uri: string) => uri.replace('file://', '');

const requestAndroidSavePermission = async () => {
  if (Platform.OS !== 'android' || Platform.Version >= 33) {
    return true;
  }

  const granted = await PermissionsAndroid.request(
    PermissionsAndroid.PERMISSIONS.WRITE_EXTERNAL_STORAGE,
    {
      title: 'Storage permission',
      message: 'Allow access to save your store QR code to the gallery.',
      buttonPositive: 'Allow',
      buttonNegative: 'Cancel',
    },
  );

  return granted === PermissionsAndroid.RESULTS.GRANTED;
};

export const saveImageToGallery = async (fileUri: string, fileName: string) => {
  const sourcePath = normalizePath(fileUri);

  if (Platform.OS === 'android') {
    const hasPermission = await requestAndroidSavePermission();
    if (!hasPermission) {
      throw new Error('Storage permission is required to save the QR code.');
    }

    try {
      return await RNFetchBlob.MediaCollection.copyToMediaStore(
        {
          name: fileName,
          parentFolder: 'BachatBazaar',
          mimeType: 'image/png',
        },
        'Image',
        sourcePath,
      );
    } catch {
      const folderPath = `${RNFetchBlob.fs.dirs.PictureDir}/BachatBazaar`;
      const destPath = `${folderPath}/${fileName}`;
      await RNFetchBlob.fs.mkdir(folderPath).catch(() => undefined);
      await RNFetchBlob.fs.cp(sourcePath, destPath);
      await RNFetchBlob.fs.scanFile([{ path: destPath, mime: 'image/png' }]);
      return destPath;
    }
  }

  try {
    return await RNFetchBlob.MediaCollection.copyToMediaStore(
      {
        name: fileName,
        mimeType: 'image/png',
      },
      'Image',
      sourcePath,
    );
  } catch (error: any) {
    throw new Error(error?.message || 'Could not save QR code to your photo library.');
  }
};
