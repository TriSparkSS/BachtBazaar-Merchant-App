import React from 'react';
import { StyleProp, ViewStyle } from 'react-native';
import { Edge, SafeAreaView } from 'react-native-safe-area-context';
import { colors } from '../helpers/styles';

type ScreenSafeAreaProps = {
  children: React.ReactNode;
  edges?: Edge[];
  style?: StyleProp<ViewStyle>;
};

const ScreenSafeArea = ({ children, edges = ['top', 'bottom'], style }: ScreenSafeAreaProps) => (
  <SafeAreaView style={[{ flex: 1, backgroundColor: colors.bg }, style]} edges={edges}>
    {children}
  </SafeAreaView>
);

export default ScreenSafeArea;
