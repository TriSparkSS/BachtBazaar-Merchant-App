import React, { useState } from 'react';
import {
  ActivityIndicator,
  Dimensions,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import DisplayableImage from './DisplayableImage';
import { resolveDisplayableImageUri } from '../helpers/resolveDisplayableImageUri';
import { saveImageToGallery } from '../helpers/saveImageToGallery';
import { colors } from '../helpers/styles';
import { appAlert } from '../services/dialogService';

type Props = {
  visible: boolean;
  uri?: string;
  onClose: () => void;
};

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

const JournalImageViewer = ({ visible, uri, onClose }: Props) => {
  const [isSaving, setIsSaving] = useState(false);

  const handleSave = async () => {
    if (!uri || isSaving) return;

    try {
      setIsSaving(true);
      const localUri = await resolveDisplayableImageUri(uri);
      const extensionMatch = localUri.split('?')[0].match(/\.(jpe?g|png|webp|gif)$/i);
      const extension = extensionMatch?.[1]?.toLowerCase() || 'jpg';
      const fileName = `bachatbazaar_journal_${Date.now()}.${extension}`;
      await saveImageToGallery(localUri, fileName);
      appAlert('Saved to gallery', 'Photo saved to your gallery.');
    } catch (error: any) {
      appAlert('Save failed', error?.message || 'Could not save photo right now.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.topBar}>
          <TouchableOpacity style={styles.iconBtn} onPress={onClose} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
            <MaterialCommunityIcons name="close" size={24} color={colors.white} />
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.saveBtn, isSaving && styles.saveBtnDisabled]}
            activeOpacity={0.85}
            disabled={!uri || isSaving}
            onPress={handleSave}
          >
            {isSaving ? (
              <ActivityIndicator size="small" color={colors.white} />
            ) : (
              <>
                <MaterialCommunityIcons name="download" size={18} color={colors.white} />
                <Text style={styles.saveText}>Save</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
        <View style={styles.imageWrap}>
          {uri ? <DisplayableImage uri={uri} style={styles.image} resizeMode="contain" /> : null}
        </View>
      </View>
    </Modal>
  );
};

export default JournalImageViewer;

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.92)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  topBar: {
    position: 'absolute',
    top: 48,
    left: 16,
    right: 16,
    zIndex: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 10,
    minWidth: 92,
    justifyContent: 'center',
  },
  saveBtnDisabled: {
    opacity: 0.7,
  },
  saveText: {
    color: colors.white,
    fontSize: 14,
    fontWeight: '700',
  },
  imageWrap: {
    width: SCREEN_WIDTH,
    height: SCREEN_HEIGHT * 0.75,
    justifyContent: 'center',
    alignItems: 'center',
  },
  image: {
    width: SCREEN_WIDTH - 24,
    height: SCREEN_HEIGHT * 0.75,
  },
});
