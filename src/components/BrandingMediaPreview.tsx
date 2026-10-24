import React from 'react';
import { Image, ImageSourcePropType, ImageStyle, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import DisplayableImage from './DisplayableImage';
import { toAbsoluteMediaUrl } from '../helpers/mediaUrl';

type Props = {
  uri?: string | null;
  demoSource: ImageSourcePropType;
  containerStyle?: StyleProp<ViewStyle>;
  imageStyle?: StyleProp<ImageStyle>;
  demoCaption?: string;
  resizeMode?: 'cover' | 'contain';
};

const BrandingMediaPreview = ({
  uri,
  demoSource,
  containerStyle,
  imageStyle,
  demoCaption = 'Sample preview',
  resizeMode = 'contain',
}: Props) => {
  const normalizedUri = uri ? toAbsoluteMediaUrl(uri) : '';

  if (!normalizedUri) {
    return (
      <View style={[styles.box, containerStyle]}>
        <Image source={demoSource} style={[styles.image, imageStyle]} resizeMode={resizeMode} />
        <View style={styles.captionPill}>
          <Text style={styles.captionText}>{demoCaption}</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.box, containerStyle]}>
      <DisplayableImage
        uri={normalizedUri}
        style={[styles.image, imageStyle]}
        containerStyle={styles.image}
        resizeMode={resizeMode}
        fallbackSource={demoSource}
        fallbackCaption={demoCaption}
      />
    </View>
  );
};

export default BrandingMediaPreview;

const styles = StyleSheet.create({
  box: {
    width: '100%',
    height: 120,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#F1F5F9',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  captionPill: {
    position: 'absolute',
    bottom: 8,
    alignSelf: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  captionText: {
    color: '#F8FAFC',
    fontSize: 10,
    fontWeight: '700',
  },
});
