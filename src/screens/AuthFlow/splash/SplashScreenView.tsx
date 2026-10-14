import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, Image, ImageSourcePropType, StyleSheet, View } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';

const LOGO_SIZE = 112;
const RING_SIZE = LOGO_SIZE + 28;
const CAT_SIZE = 44;
const ORBIT_RADIUS = 104;
const ORBIT_DIAMETER = ORBIT_RADIUS * 2 + CAT_SIZE;
const CATEGORY_COUNT = 6;
const STATIC_DOTS_PER_SEGMENT = 3;
const TRAVEL_DOT_COUNT = 2;

const CATEGORY_IMAGES: ImageSourcePropType[] = [
  require('../../../assets/cat1.png'),
  require('../../../assets/cat2.png'),
  require('../../../assets/cat3.png'),
  require('../../../assets/cat4.png'),
  require('../../../assets/cat5.png'),
  require('../../../assets/cat6.png'),
];

const getOrbitPosition = (index: number, radius = ORBIT_RADIUS) => {
  const angle = (index * 2 * Math.PI) / CATEGORY_COUNT - Math.PI / 2;
  return {
    translateX: Math.cos(angle) * radius,
    translateY: Math.sin(angle) * radius,
  };
};

const SplashScreenView = () => {
  const logoScale = useRef(new Animated.Value(0.88)).current;
  const logoOpacity = useRef(new Animated.Value(0)).current;
  const ringPulse = useRef(new Animated.Value(0)).current;
  const orbitSpin = useRef(new Animated.Value(0)).current;
  const segmentTravel = useRef(new Animated.Value(0)).current;
  const glowPulse = useRef(new Animated.Value(0)).current;
  const categoryFade = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.spring(logoScale, {
        toValue: 1,
        friction: 8,
        tension: 65,
        useNativeDriver: true,
      }),
      Animated.timing(logoOpacity, {
        toValue: 1,
        duration: 900,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(categoryFade, {
        toValue: 1,
        duration: 1100,
        delay: 180,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();

    Animated.loop(
      Animated.sequence([
        Animated.timing(ringPulse, {
          toValue: 1,
          duration: 2800,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(ringPulse, {
          toValue: 0,
          duration: 0,
          useNativeDriver: true,
        }),
      ]),
    ).start();

    Animated.loop(
      Animated.timing(orbitSpin, {
        toValue: 1,
        duration: 20000,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    ).start();

    Animated.loop(
      Animated.timing(segmentTravel, {
        toValue: CATEGORY_COUNT,
        duration: 9000,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    ).start();

    Animated.loop(
      Animated.sequence([
        Animated.timing(glowPulse, {
          toValue: 1,
          duration: 2200,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(glowPulse, {
          toValue: 0,
          duration: 2200,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    ).start();
  }, [categoryFade, glowPulse, logoOpacity, logoScale, orbitSpin, ringPulse, segmentTravel]);

  const ringStyle = {
    opacity: ringPulse.interpolate({
      inputRange: [0, 0.35, 1],
      outputRange: [0.45, 0.22, 0],
    }),
    transform: [
      {
        scale: ringPulse.interpolate({
          inputRange: [0, 1],
          outputRange: [0.94, 1.35],
        }),
      },
    ],
  };

  const orbitRotation = orbitSpin.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  const counterOrbitRotation = orbitSpin.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '-360deg'],
  });

  const glowScale = glowPulse.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.05],
  });

  const glowOpacity = glowPulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.22, 0.38],
  });

  const categoryScale = categoryFade.interpolate({
    inputRange: [0, 1],
    outputRange: [0.92, 1],
  });

  const connectorDots = useMemo(() => {
    const dots: { key: string; translateX: number; translateY: number }[] = [];

    for (let segment = 0; segment < CATEGORY_COUNT; segment += 1) {
      for (let step = 1; step <= STATIC_DOTS_PER_SEGMENT; step += 1) {
        const t = step / (STATIC_DOTS_PER_SEGMENT + 1);
        const position = getOrbitPosition(segment + t);
        dots.push({
          key: `${segment}-${step}`,
          ...position,
        });
      }
    }

    return dots;
  }, []);

  const travelDotOffsets = useMemo(
    () => Array.from({ length: TRAVEL_DOT_COUNT }, (_, index) => (index * CATEGORY_COUNT) / TRAVEL_DOT_COUNT),
    [],
  );

  const getTravelRotation = (offset: number) =>
    segmentTravel.interpolate({
      inputRange: [0, CATEGORY_COUNT],
      outputRange: [
        `${-90 + (offset * 360) / CATEGORY_COUNT}deg`,
        `${270 + (offset * 360) / CATEGORY_COUNT}deg`,
      ],
    });

  return (
    <View style={styles.container}>
      <Image
        source={require('../../../assets/splash.png')}
        style={styles.background}
        resizeMode="cover"
      />

      <LinearGradient
        colors={['rgba(255,255,255,0.08)', 'rgba(255,255,255,0.22)', 'rgba(255,255,255,0.1)']}
        locations={[0, 0.45, 1]}
        style={styles.overlay}
      />

      <View style={styles.logoWrap}>
        <Animated.View
          style={[
            styles.orbitLayer,
            {
              opacity: categoryFade,
              transform: [{ rotate: orbitRotation }, { scale: categoryScale }],
            },
          ]}
          pointerEvents="none"
        >
          <View style={styles.trackRing} />
          <View style={styles.trackRingInner} />

          {connectorDots.map((dot) => (
            <View
              key={dot.key}
              style={[
                styles.connectorDot,
                {
                  transform: [{ translateX: dot.translateX }, { translateY: dot.translateY }],
                },
              ]}
            />
          ))}

          {travelDotOffsets.map((offset, index) => (
            <Animated.View
              key={`travel-${index}`}
              style={[styles.travelDotArm, { transform: [{ rotate: getTravelRotation(offset) }] }]}
            >
              <View style={[styles.travelDot, index === 0 ? styles.travelDotLead : styles.travelDotTrail]} />
            </Animated.View>
          ))}

          {CATEGORY_IMAGES.map((source, index) => {
            const { translateX, translateY } = getOrbitPosition(index);

            return (
              <Animated.View
                key={index}
                style={[
                  styles.categorySlot,
                  {
                    transform: [
                      { translateX },
                      { translateY },
                      { rotate: counterOrbitRotation },
                    ],
                  },
                ]}
              >
                <Image source={source} style={styles.categoryImage} resizeMode="contain" />
              </Animated.View>
            );
          })}
        </Animated.View>

        <Animated.View style={[styles.glow, { opacity: glowOpacity, transform: [{ scale: glowScale }] }]} />
        <Animated.View style={[styles.pulseRing, ringStyle]} />

        <Animated.Image
          source={require('../../../assets/logo.png')}
          style={[
            styles.logo,
            {
              opacity: logoOpacity,
              transform: [{ scale: logoScale }],
            },
          ]}
          resizeMode="contain"
        />
      </View>
    </View>
  );
};

export default SplashScreenView;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  background: {
    ...StyleSheet.absoluteFillObject,
    width: '100%',
    height: '100%',
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
  },
  logoWrap: {
    position: 'absolute',
    top: '30%',
    left: 0,
    right: 0,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -ORBIT_DIAMETER / 2,
    height: ORBIT_DIAMETER,
  },
  glow: {
    position: 'absolute',
    width: LOGO_SIZE + 64,
    height: LOGO_SIZE + 64,
    borderRadius: (LOGO_SIZE + 64) / 2,
    backgroundColor: 'rgba(255, 255, 255, 0.72)',
  },
  pulseRing: {
    position: 'absolute',
    width: RING_SIZE,
    height: RING_SIZE,
    borderRadius: RING_SIZE / 2,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.7)',
  },
  orbitLayer: {
    position: 'absolute',
    width: ORBIT_DIAMETER,
    height: ORBIT_DIAMETER,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trackRing: {
    position: 'absolute',
    width: ORBIT_RADIUS * 2 + 8,
    height: ORBIT_RADIUS * 2 + 8,
    borderRadius: ORBIT_RADIUS + 4,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.28)',
  },
  trackRingInner: {
    position: 'absolute',
    width: ORBIT_RADIUS * 2 - 10,
    height: ORBIT_RADIUS * 2 - 10,
    borderRadius: ORBIT_RADIUS - 5,
    borderWidth: 1,
    borderColor: 'rgba(37, 99, 235, 0.08)',
  },
  connectorDot: {
    position: 'absolute',
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.55)',
  },
  travelDotArm: {
    position: 'absolute',
    width: 0,
    height: 0,
    alignItems: 'center',
    justifyContent: 'flex-start',
  },
  travelDot: {
    marginTop: -ORBIT_RADIUS,
  },
  travelDotLead: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#2563EB',
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.35,
    shadowRadius: 4,
    elevation: 3,
  },
  travelDotTrail: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    marginTop: -ORBIT_RADIUS - 1,
    backgroundColor: 'rgba(37, 99, 235, 0.55)',
  },
  categorySlot: {
    position: 'absolute',
    width: CAT_SIZE,
    height: CAT_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  categoryImage: {
    width: CAT_SIZE,
    height: CAT_SIZE,
    backgroundColor: 'transparent',
  },
  logo: {
    width: LOGO_SIZE,
    height: LOGO_SIZE,
    zIndex: 2,
  },
});
