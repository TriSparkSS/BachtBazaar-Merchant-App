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

/** Open profile setup, then store setup, on top of the dashboard stack. */
export const resetToProfileSetup = (setupRoute = 'EditProfile') => {
  if (!navigationRef.isReady()) {
    return;
  }
  navigationRef.dispatch(
    CommonActions.reset({
      index: 0,
      routes: [
        {
          name: 'MainStack',
          state: {
            index: 1,
            routes: [
              { name: 'BottomStack' },
              { name: setupRoute },
            ],
          },
        },
      ],
    }),
  );
};
