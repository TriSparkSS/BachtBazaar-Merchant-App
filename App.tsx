/**
 * Sample React Native App
 * https://github.com/facebook/react-native
 *
 * @format
 */

import React, { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { AppNavigation } from './src/navigation';
import { AppProvider } from './src/context/AppContext';
import AppDialogProvider from './src/components/AppDialogProvider';
import PushNotificationBootstrap from './src/components/PushNotificationBootstrap';
import { initFirebaseAppCheck } from './src/services/firebaseAppCheck';

function App(): React.JSX.Element {
  useEffect(() => {
    initFirebaseAppCheck();
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <AppDialogProvider>
        <AppProvider>
          <PushNotificationBootstrap />
          <AppNavigation />
        </AppProvider>
      </AppDialogProvider>
    </GestureHandlerRootView>
  );
}

export default App;