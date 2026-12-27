import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Image, StyleSheet, Text, View } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';

const BAR_WIDTH = 168;

const GradientLoader = ({ progress }: { progress: Animated.Value }) => {
  const width = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [18, BAR_WIDTH],
  });

  return (
    <View style={styles.loaderTrack}>
      <Animated.View style={[styles.loaderFill, { width }]}>
        <LinearGradient
          colors={['#1D4ED8', '#38BDF8', '#34D399', '#FBBF24']}
          locations={[0, 0.42, 0.72, 1]}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={styles.loaderGradient}
        />
      </Animated.View>
    </View>
  );
};

const SplashScreenView = () => {
  const fade = useRef(new Animated.Value(0)).current;
  const rise = useRef(new Animated.Value(12)).current;
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fade, {
        toValue: 1,
        duration: 700,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(rise, {
        toValue: 0,
        duration: 700,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();

    Animated.loop(
      Animated.timing(progress, {
        toValue: 1,
        duration: 1400,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: false,
      }),
    ).start();
  }, [fade, progress, rise]);

  return (
    <View style={styles.container}>
      <Image
        source={require('../../../assets/splash-doodles.jpg')}
        style={styles.background}
        resizeMode="cover"
      />
      <Animated.View style={[styles.center, { opacity: fade, transform: [{ translateY: rise }] }]}>
        <Image
          source={require('../../../assets/logo.png')}
          style={styles.logo}
          resizeMode="contain"
        />
        <Text style={styles.tagline}>Create Offers. Attract Customers.</Text>
        <GradientLoader progress={progress} />
      </Animated.View>
    </View>
  );
};

export default SplashScreenView;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F4F9FF',
  },
  background: {
    ...StyleSheet.absoluteFillObject,
    width: '100%',
    height: '100%',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  logo: {
    width: 250,
    height: 92,
  },
  tagline: {
    marginTop: 16,
    fontSize: 16,
    fontWeight: '600',
    color: '#1E3A5F',
  },
  loaderTrack: {
    marginTop: 22,
    width: BAR_WIDTH,
    height: 5,
    borderRadius: 3,
    overflow: 'hidden',
  },
  loaderFill: {
    height: 5,
    borderRadius: 3,
    overflow: 'hidden',
  },
  loaderGradient: {
    width: BAR_WIDTH,
    height: 5,
  },
});
