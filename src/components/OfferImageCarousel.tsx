import React, { useEffect, useMemo, useRef, useState } from 'react';
import { NativeScrollEvent, NativeSyntheticEvent, ScrollView, StyleSheet, View, ViewStyle } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import DisplayableImage from './DisplayableImage';
import { resolveDisplayableImageUri } from '../helpers/resolveDisplayableImageUri';

type Props = {
  uris: string[];
  style?: ViewStyle;
  resizeMode?: 'cover' | 'contain' | 'stretch';
  intervalMs?: number;
};

const OfferImageCarousel = ({ uris, style, resizeMode = 'cover', intervalMs = 3200 }: Props) => {
  const safeUris = useMemo(() => Array.from(new Set(uris.filter(Boolean))), [uris]);
  const uriKey = safeUris.join('|');
  const [resolvedUris, setResolvedUris] = useState<string[]>([]);
  const [failed, setFailed] = useState<string[]>([]);
  const [index, setIndex] = useState(0);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const scrollRef = useRef<ScrollView>(null);
  const indexRef = useRef(0);

  useEffect(() => {
    let cancelled = false;
    setFailed([]);
    indexRef.current = 0;
    setIndex(0);

    const resolveAll = async () => {
      const next = await Promise.all(
        safeUris.map(async (uri) => {
          try {
            return (await resolveDisplayableImageUri(uri)) || uri;
          } catch {
            return uri;
          }
        }),
      );
      if (!cancelled) {
        setResolvedUris(Array.from(new Set(next.filter(Boolean))));
      }
    };

    resolveAll();
    return () => {
      cancelled = true;
    };
  }, [uriKey]);

  const visibleUris = (resolvedUris.length ? resolvedUris : safeUris).filter((uri) => !failed.includes(uri));

  useEffect(() => {
    if (visibleUris.length < 2 || size.width <= 0) return undefined;
    const timer = setInterval(() => {
      const next = (indexRef.current + 1) % visibleUris.length;
      indexRef.current = next;
      setIndex(next);
      scrollRef.current?.scrollTo({ x: next * size.width, animated: true });
    }, intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs, visibleUris.length, size.width, uriKey]);

  const onSwipeEnd = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (size.width <= 0) return;
    const next = Math.round(event.nativeEvent.contentOffset.x / size.width);
    const clamped = Math.max(0, Math.min(next, visibleUris.length - 1));
    indexRef.current = clamped;
    setIndex(clamped);
  };

  if (!visibleUris.length) {
    return (
      <View style={[styles.fallback, style]}>
        <MaterialCommunityIcons name="image-outline" size={28} color="#94A3B8" />
      </View>
    );
  }

  return (
    <View
      style={[styles.frame, style]}
      onLayout={(event) => {
        const nextWidth = Math.round(event.nativeEvent.layout.width);
        const nextHeight = Math.round(event.nativeEvent.layout.height);
        if (nextWidth > 0 && nextHeight > 0 && (nextWidth !== size.width || nextHeight !== size.height)) {
          setSize({ width: nextWidth, height: nextHeight });
        }
      }}
    >
      {size.width > 0 && size.height > 0 ? (
        <ScrollView
          ref={scrollRef}
          horizontal
          pagingEnabled
          nestedScrollEnabled
          style={{ width: size.width, height: size.height }}
          showsHorizontalScrollIndicator={false}
          scrollEventThrottle={16}
          decelerationRate="fast"
          onMomentumScrollEnd={onSwipeEnd}
        >
          {visibleUris.map((uri) => (
            <View key={uri} style={{ width: size.width, height: size.height }}>
              <DisplayableImage
                uri={uri}
                style={styles.image}
                resizeMode={resizeMode}
                onError={() => setFailed((current) => (current.includes(uri) ? current : [...current, uri]))}
              />
            </View>
          ))}
        </ScrollView>
      ) : null}
      {visibleUris.length > 1 ? (
        <View style={styles.dots} pointerEvents="none">
          {visibleUris.map((uri, dotIndex) => (
            <View key={`${uri}-dot`} style={[styles.dot, dotIndex === index && styles.dotActive]} />
          ))}
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  frame: { overflow: 'hidden', backgroundColor: '#F8FAFC' },
  image: {
    width: '100%',
    height: '100%',
  },
  fallback: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#F8FAFC' },
  dots: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 6,
    zIndex: 2,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 4,
  },
  dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.75)' },
  dotActive: { width: 14, backgroundColor: '#fff' },
});

export default OfferImageCarousel;
