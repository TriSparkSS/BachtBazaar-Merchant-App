import React from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Edge } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import ScreenSafeArea from '../../../components/ScreenSafeArea';

type AuthScreenShellProps = {
  children: React.ReactNode;
  bottomPadding: number;
};

const BottomWaves = () => {
  const { width } = useWindowDimensions();
  const height = 280;

  return (
    <Svg width={width} height={height} style={styles.waves} pointerEvents="none">
      <Path
        d={`M0 ${height * 0.42}
            C ${width * 0.22} ${height * 0.18}, ${width * 0.48} ${height * 0.62}, ${width * 0.72} ${height * 0.36}
            C ${width * 0.88} ${height * 0.2}, ${width * 0.96} ${height * 0.28}, ${width} ${height * 0.22}
            L ${width} ${height} L 0 ${height} Z`}
        fill="#E7E4F6"
      />
      <Path
        d={`M0 ${height * 0.62}
            C ${width * 0.28} ${height * 0.46}, ${width * 0.55} ${height * 0.82}, ${width * 0.78} ${height * 0.58}
            C ${width * 0.9} ${height * 0.46}, ${width} ${height * 0.52}, ${width} ${height * 0.5}
            L ${width} ${height} L 0 ${height} Z`}
        fill="#F3E9F4"
      />
      <Path
        d={`M0 ${height * 0.78}
            C ${width * 0.3} ${height * 0.66}, ${width * 0.62} ${height * 0.92}, ${width} ${height * 0.72}
            L ${width} ${height} L 0 ${height} Z`}
        fill="#E4EEF8"
      />
    </Svg>
  );
};

const AuthScreenShell = ({ children, bottomPadding }: AuthScreenShellProps) => (
  <View style={styles.root}>
    <BottomWaves />
    <ScreenSafeArea style={styles.safe} edges={['top'] as Edge[]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        style={styles.scroll}
        contentContainerStyle={[styles.content, { paddingBottom: bottomPadding }]}
      >
        {children}
      </ScrollView>
    </ScreenSafeArea>
  </View>
);

export default AuthScreenShell;

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#F7F5FB',
  },
  waves: {
    position: 'absolute',
    left: 0,
    bottom: 0,
  },
  safe: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  scroll: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  content: {
    flexGrow: 1,
    paddingHorizontal: 20,
    backgroundColor: 'transparent',
  },
});
