import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { launchImageLibrary } from 'react-native-image-picker';
import { compressPickedImageAssets } from '../helpers/imageCompression';
import { colors } from '../helpers/styles';
import { submitOfferReviewRequest } from '../services/offerReviewApi';
import { appAlert } from '../services/dialogService';

type Props = {
  visible: boolean;
  offerId: string;
  offerTitle?: string;
  authToken: string;
  onClose: () => void;
  onComplete: () => void;
};

const OfferFeedbackModal = ({
  visible,
  offerId,
  offerTitle,
  authToken,
  onClose,
  onComplete,
}: Props) => {
  const [rating, setRating] = useState(0);
  const [description, setDescription] = useState('');
  const [images, setImages] = useState<string[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const scale = useRef(new Animated.Value(0.92)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const slide = useRef(new Animated.Value(24)).current;

  useEffect(() => {
    if (!visible) {
      setRating(0);
      setDescription('');
      setImages([]);
      return;
    }

    scale.setValue(0.92);
    opacity.setValue(0);
    slide.setValue(24);
    Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 220, useNativeDriver: true }),
      Animated.spring(scale, { toValue: 1, friction: 7, tension: 90, useNativeDriver: true }),
      Animated.timing(slide, {
        toValue: 0,
        duration: 260,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, [visible, opacity, scale, slide]);

  const pickImages = async () => {
    const result = await launchImageLibrary({
      mediaType: 'photo',
      selectionLimit: Math.max(1, 5 - images.length),
      quality: 0.85,
    });
    if (result.didCancel || !result.assets?.length) return;
    const compressed = await compressPickedImageAssets(result.assets, 'review');
    const uris = compressed.map((item) => item.uri).filter(Boolean);
    setImages((prev) => [...prev, ...uris].slice(0, 5));
  };

  const handleSubmit = async () => {
    if (!authToken || !offerId) return;
    if (rating < 1) {
      appAlert('Rating required', 'Please select a star rating before submitting.');
      return;
    }
    if (!description.trim()) {
      appAlert('Description required', 'Please share a short note about this offer.');
      return;
    }

    try {
      setIsSubmitting(true);
      await submitOfferReviewRequest(authToken, {
        offerId,
        rating,
        description,
        imageUris: images,
      });
      appAlert('Thank you!', 'Your feedback was submitted successfully.');
      onComplete();
    } catch (error: any) {
      appAlert('Could not submit feedback', error?.message || 'Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose}>
      <Animated.View style={[styles.backdrop, { opacity }]}>
        <TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={onClose} />
        <Animated.View style={[styles.card, { transform: [{ scale }, { translateY: slide }] }]}>
          <TouchableOpacity style={styles.closeBtn} onPress={onClose} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
            <MaterialCommunityIcons name="close" size={22} color="#64748B" />
          </TouchableOpacity>

          <View style={styles.heroIconWrap}>
            <MaterialCommunityIcons name="party-popper" size={28} color="#EA580C" />
          </View>
          <Text style={styles.title}>Offer Published!</Text>
          <Text style={styles.subtitle}>
            {offerTitle ? `"${offerTitle}" is live.` : 'Your offer is live.'} Share quick feedback to help us improve.
          </Text>

          <Text style={styles.sectionLabel}>How was your experience?</Text>
          <View style={styles.starsRow}>
            {[1, 2, 3, 4, 5].map((value) => (
              <TouchableOpacity key={value} activeOpacity={0.85} onPress={() => setRating(value)}>
                <MaterialCommunityIcons
                  name={value <= rating ? 'star' : 'star-outline'}
                  size={34}
                  color={value <= rating ? '#F59E0B' : '#CBD5E1'}
                />
              </TouchableOpacity>
            ))}
          </View>

          <TextInput
            value={description}
            onChangeText={setDescription}
            placeholder="Tell us what went well or what we can improve..."
            placeholderTextColor="#94A3B8"
            style={styles.input}
            multiline
            maxLength={500}
          />

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.imageRow}>
            {images.map((uri) => (
              <View key={uri} style={styles.imageWrap}>
                <Image source={{ uri }} style={styles.imagePreview} resizeMode="contain" />
                <TouchableOpacity style={styles.removeImageBtn} onPress={() => setImages((prev) => prev.filter((item) => item !== uri))}>
                  <MaterialCommunityIcons name="close-circle" size={18} color="#fff" />
                </TouchableOpacity>
              </View>
            ))}
            {images.length < 5 ? (
              <TouchableOpacity style={styles.addPhotoBtn} activeOpacity={0.85} onPress={pickImages}>
                <MaterialCommunityIcons name="camera-plus-outline" size={24} color="#EA580C" />
                <Text style={styles.addPhotoText}>Add Photo</Text>
              </TouchableOpacity>
            ) : null}
          </ScrollView>

          <TouchableOpacity
            style={[styles.submitBtn, (isSubmitting || rating < 1) && styles.submitBtnDisabled]}
            activeOpacity={0.85}
            disabled={isSubmitting || rating < 1}
            onPress={handleSubmit}
          >
            {isSubmitting ? (
              <ActivityIndicator color="#fff" size="small" />
            ) : (
              <Text style={styles.submitBtnText}>Submit Feedback</Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity style={styles.skipBtn} activeOpacity={0.85} disabled={isSubmitting} onPress={onComplete}>
            <Text style={styles.skipBtnText}>Skip for now</Text>
          </TouchableOpacity>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
};

export default OfferFeedbackModal;

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    padding: 18,
  },
  card: {
    backgroundColor: '#FFFDF8',
    borderRadius: 24,
    padding: 20,
    borderWidth: 1,
    borderColor: '#FED7AA',
  },
  closeBtn: {
    position: 'absolute',
    top: 14,
    right: 14,
    zIndex: 2,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroIconWrap: {
    alignSelf: 'center',
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: '#FFEDD5',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  title: {
    textAlign: 'center',
    fontSize: 22,
    fontWeight: '800',
    color: '#0F172A',
  },
  subtitle: {
    marginTop: 6,
    textAlign: 'center',
    fontSize: 13,
    lineHeight: 19,
    color: '#64748B',
  },
  sectionLabel: {
    marginTop: 18,
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
  },
  starsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
    marginTop: 10,
    marginBottom: 12,
  },
  input: {
    minHeight: 88,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    color: '#0F172A',
    backgroundColor: '#fff',
    textAlignVertical: 'top',
  },
  imageRow: {
    gap: 10,
    paddingVertical: 12,
  },
  imageWrap: {
    position: 'relative',
  },
  imagePreview: {
    width: 72,
    height: 72,
    borderRadius: 12,
    backgroundColor: '#E2E8F0',
  },
  removeImageBtn: {
    position: 'absolute',
    top: -6,
    right: -6,
  },
  addPhotoBtn: {
    width: 72,
    height: 72,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#FDBA74',
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFF7ED',
    gap: 4,
  },
  addPhotoText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#EA580C',
  },
  submitBtn: {
    marginTop: 4,
    height: 48,
    borderRadius: 14,
    backgroundColor: colors.orange,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitBtnDisabled: {
    opacity: 0.55,
  },
  submitBtnText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '800',
  },
  skipBtn: {
    marginTop: 10,
    alignItems: 'center',
    paddingVertical: 8,
  },
  skipBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#64748B',
  },
});
