import { Alert, AlertButton } from 'react-native';

export type AppDialogButton = {
  text: string;
  onPress?: () => void;
  style?: AlertButton['style'];
};

export type AppDialogPayload = {
  title: string;
  message?: string;
  buttons?: AppDialogButton[];
};

type DialogHandler = (payload: AppDialogPayload) => void;

let dialogHandler: DialogHandler | null = null;

export const setAppDialogHandler = (handler: DialogHandler | null) => {
  dialogHandler = handler;
};

let lastAlertMessage = '';
let lastAlertAt = 0;

export const appAlert = (title: string, message?: string, buttons?: AppDialogButton[]) => {
  const now = Date.now();
  if (message && message === lastAlertMessage && now - lastAlertAt < 1500) {
    return;
  }
  lastAlertMessage = message || '';
  lastAlertAt = now;

  if (dialogHandler) {
    dialogHandler({
      title,
      message,
      buttons: buttons?.length ? buttons : [{ text: 'OK' }],
    });
    return;
  }

  Alert.alert(title, message || '', buttons);
};
