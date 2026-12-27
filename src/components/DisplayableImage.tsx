import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  ImageSourcePropType,
  ImageStyle,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { buildRasterDisplayUrl, resolveDisplayableImageUri } from '../helpers/resolveDisplayableImageUri';
import { colors } from '../helpers/styles';

type Props = {
  uri?: string;
  style?: StyleProp<ImageStyle>;
  containerStyle?: StyleProp<ViewStyle>;
  resizeMode?: 'cover' | 'contain' | 'stretch' | 'center';
  onDimensions?: (width: number, height: number) => void;
  fallbackSource?: ImageSourcePropType;
  fallbackCaption?: string;
  onError?: () => void;
};

const isLocalUri = (value: string) => /^(file:|content:)/i.test(value);

const DisplayableImage = ({
  uri,
  style,
  containerStyle,
  resizeMode = 'contain',
  onDimensions,
  fallbackSource,
  fallbackCaption,
  onError,
}: Props) => {
  const [displayUri, setDisplayUri] = useState('');
  const [isLoading, setIsLoading] = useState(Boolean(uri));
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      if (!uri) {
        setDisplayUri('');
        setIsLoading(false);
        setHasError(false);
        return;
      }

      setHasError(false);
      const quickUri = buildRasterDisplayUrl(uri);
      setDisplayUri(quickUri);

      if (!isLocalUri(uri)) {
        setIsLoading(false);
        return;
      }

      setIsLoading(true);
      try {
        const nextUri = await resolveDisplayableImageUri(uri);
        if (!cancelled) {
          setDisplayUri(nextUri);
        }
      } catch {
        if (!cancelled) {
          setDisplayUri(quickUri);
          setHasError(true);
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    };

    load();

    return () => {
      cancelled = true;
    };
  }, [uri]);

  const renderFallback = () => {
    if (fallbackSource) {
      return (
        <View style={[styles.placeholder, containerStyle, style]}>
          <Image source={fallbackSource} style={StyleSheet.absoluteFillObject} resizeMode={resizeMode} />
          {fallbackCaption ? (
            <View style={styles.fallbackCaptionPill}>
              <Text style={styles.fallbackCaptionText}>{fallbackCaption}</Text>
            </View>
          ) : null}
        </View>
      );
    }
    return (
      <View style={[styles.placeholder, containerStyle, style]}>
        <MaterialCommunityIcons name="image-outline" size={22} color="#94A3B8" />
      </View>
    );
  };

  if (!uri) {
    return renderFallback();
  }

  if (isLoading) {
    return (
      <View style={[styles.placeholder, containerStyle, style]}>
        <ActivityIndicator size="small" color={colors.primary} />
      </View>
    );
  }

  if (!displayUri || hasError) {
    return renderFallback();
  }

  return (
    <Image
      source={{ uri: displayUri }}
      style={style}
      resizeMode={resizeMode}
      onLoad={(event) => {
        const { width, height } = event.nativeEvent.source;
        if (width && height) {
          onDimensions?.(width, height);
        }
      }}
      onError={() => {
        const fallback = buildRasterDisplayUrl(uri);
        if (fallback && fallback !== displayUri) {
          setDisplayUri(fallback);
          setHasError(false);
          return;
        }
        if (onError) {
          onError();
          return;
        }
        setHasError(true);
      }}
    />
  );
};

export default DisplayableImage;

const styles = StyleSheet.create({
  placeholder: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#E2E8F0',
    overflow: 'hidden',
  },
  fallbackCaptionPill: {
    position: 'absolute',
    bottom: 8,
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  fallbackCaptionText: {
    color: '#F8FAFC',
    fontSize: 10,
    fontWeight: '700',
  },
});
