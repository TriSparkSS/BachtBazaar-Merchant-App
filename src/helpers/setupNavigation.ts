import { CommonActions } from '@react-navigation/native';
import { navigationRef } from '../navigation';

export const resetToMainStack = () => {
  if (!navigationRef.isReady()) {
    return;
  }
  navigationRef.dispatch(
    CommonActions.reset({
      index: 0,
      routes: [{ name: 'MainStack' }],
    }),
  );
};
