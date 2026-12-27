import React, { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';

export type HomeStatusSlide = {
  key: string;
  label: string;
  count: number;
  color: string;
  soft: string;
  badge: string;
  icon: string;
  urgent?: boolean;
};

type Props = {
  slides: HomeStatusSlide[];
  onPress: (key: string) => void;
};

const NORMAL_MS = 4500;
const URGENT_MS = 6500;
const MOVE_MS = 300;

const HomeOfferStatusChip = ({ slides, onPress }: Props) => {
  const [index, setIndex] = useState(0);
  const indexRef = useRef(0);
  const opacity = useRef(new Animated.Value(1)).current;
  const shift = useRef(new Animated.Value(0)).current;
  const slideKey = slides.map((slide) => `${slide.key}:${slide.count}`).join('|');

  useEffect(() => {
    indexRef.current = 0;
    setIndex(0);
    opacity.setValue(1);
    shift.setValue(0);
  }, [slideKey, opacity, shift]);

  useEffect(() => {
    if (slides.length < 2) return undefined;
    const current = slides[index] || slides[0];
    const timer = setTimeout(() => {
      Animated.parallel([
        Animated.timing(opacity, { toValue: 0, duration: MOVE_MS, useNativeDriver: true }),
        Animated.timing(shift, { toValue: -14, duration: MOVE_MS, useNativeDriver: true }),
      ]).start(({ finished }) => {
        if (!finished) return;
        const next = (indexRef.current + 1) % slides.length;
        indexRef.current = next;
        setIndex(next);
        shift.setValue(14);
        Animated.parallel([
          Animated.timing(opacity, { toValue: 1, duration: MOVE_MS, useNativeDriver: true }),
          Animated.timing(shift, { toValue: 0, duration: MOVE_MS, useNativeDriver: true }),
        ]).start();
      });
    }, current?.urgent ? URGENT_MS : NORMAL_MS);
    return () => clearTimeout(timer);
  }, [index, opacity, shift, slides]);

  const slide = slides[index] || slides[0];
  if (!slide) return null;

  return (
    <TouchableOpacity
      activeOpacity={0.8}
      onPress={() => onPress(slide.key)}
      style={[styles.chip, { backgroundColor: slide.soft }]}
    >
      <Animated.View style={[styles.row, { opacity, transform: [{ translateX: shift }] }]}>
        <View style={[styles.dot, { backgroundColor: slide.color }]} />
        <MaterialCommunityIcons name={slide.icon as any} size={14} color={slide.color} />
        <Text style={[styles.label, { color: slide.color }]} numberOfLines={1}>
          {slide.label}
        </Text>
        <View style={[styles.countBadge, { backgroundColor: slide.badge }]}>
          <Text style={[styles.countText, { color: slide.color }]}>{slide.count}</Text>
        </View>
      </Animated.View>
      <MaterialCommunityIcons name="chevron-right" size={16} color={slide.color} />
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  chip: {
    maxWidth: '68%',
    borderRadius: 999,
    paddingLeft: 8,
    paddingRight: 6,
    paddingVertical: 5,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flexShrink: 1,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    flexShrink: 1,
  },
  countBadge: {
    minWidth: 22,
    height: 20,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 5,
  },
  countText: {
    fontSize: 12,
    fontWeight: '800',
  },
});

export default HomeOfferStatusChip;
