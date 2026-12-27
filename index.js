/**
 * @format
 */

import { AppRegistry } from 'react-native';
import messaging from '@react-native-firebase/messaging';
import { applyAppFont } from './src/helpers/applyAppFont';
import App from './App';
import { name as appName } from './app.json';

applyAppFont();

messaging().setBackgroundMessageHandler(async (remoteMessage) => {
  if (__DEV__) {
    console.log('[FCM BACKGROUND]', remoteMessage?.messageId || remoteMessage?.notification?.title || 'message');
  }
});

if (!__DEV__) {
  const noop = () => {};
  console.log = noop;
  console.info = noop;
  console.debug = noop;
  console.warn = noop;
}

AppRegistry.registerComponent(appName, () => App);
