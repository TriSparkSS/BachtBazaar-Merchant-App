import React, { useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import ViewShot from 'react-native-view-shot';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import ScreenSafeArea from '../../../../components/ScreenSafeArea';
import ScreenHeader from '../../../../components/ScreenHeader';
import BrandedQrPreview from '../../../../components/BrandedQrPreview';
import { colors } from '../../../../helpers/styles';
import { useAppContext } from '../../../../context/AppContext';
import { appAlert } from '../../../../services/dialogService';
import { saveImageToGallery } from '../../../../helpers/saveImageToGallery';
import {
  QR_BACKGROUND_PRESETS,
  QR_COLOR_PRESETS,
  QR_DESIGN_STYLES,
  QrDesignStyle,
  getQrDesignConfig,
} from '../../../../helpers/qrDesign';
import { encodeStoreQrValue } from '../../../../helpers/storeQrCode';

const StoreQrCodeScreen = () => {
  const { merchant, shopDraft } = useAppContext();
  const previewRef = useRef<ViewShot>(null);
  const [qrColor, setQrColor] = useState(QR_COLOR_PRESETS[1].value);
  const [backgroundColor, setBackgroundColor] = useState(QR_BACKGROUND_PRESETS[0].value);
  const [designStyle, setDesignStyle] = useState<QrDesignStyle>('classic');
  const [isSaving, setIsSaving] = useState(false);

  const merchantId = merchant?._id || '';
  const shopName = shopDraft.shopName || merchant?.name || 'My Store';
  const city = shopDraft.city || merchant?.city || '';

  const qrValue = useMemo(() => {
    if (!merchantId) {
      return '';
    }
    return encodeStoreQrValue({
      merchantId,
      shopName,
      city,
    });
  }, [merchantId, shopName, city]);

  const handleDesignChange = (style: QrDesignStyle) => {
    setDesignStyle(style);
    const config = getQrDesignConfig(style);
    if (config.defaultBackground) {
      setBackgroundColor(config.defaultBackground);
    }
    if (config.defaultQrColor) {
      setQrColor(config.defaultQrColor);
    }
  };

  const handleDownload = async () => {
    if (!merchantId) {
      appAlert('Store unavailable', 'Complete your merchant profile before creating a store QR code.');
      return;
    }
    if (!previewRef.current?.capture) {
      appAlert('Download failed', 'QR preview is not ready yet. Please try again.');
      return;
    }

    try {
      setIsSaving(true);
      const uri = await previewRef.current.capture();
      const safeShopName = shopName.replace(/[^\w\-]+/g, '_').slice(0, 24) || 'store';
      const fileName = `bachatbazaar_store_qr_${safeShopName}_${Date.now()}.png`;
      await saveImageToGallery(uri, fileName);
      appAlert('Saved to gallery', 'Your store QR code has been saved to your photo gallery.');
    } catch (error: any) {
      appAlert('Download failed', error?.message || 'Unable to save QR code right now.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <ScreenSafeArea style={styles.container}>
      <ScreenHeader title="Store QR Code" subtitle="Customize and download your store QR" />

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <ViewShot ref={previewRef} options={{ format: 'png', quality: 1 }} style={styles.previewShot}>
          <BrandedQrPreview
            qrValue={qrValue}
            qrColor={qrColor}
            backgroundColor={backgroundColor}
            designStyle={designStyle}
            title={shopName}
            subtitle={city}
            hint="Scan to open our store in BachatBazaar"
            badgeLabel="Store QR"
            badgeIcon="storefront-outline"
          />
        </ViewShot>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>QR Color</Text>
          <View style={styles.optionRow}>
            {QR_COLOR_PRESETS.map((preset) => {
              const isSelected = qrColor === preset.value;
              return (
                <TouchableOpacity
                  key={preset.id}
                  style={[styles.colorSwatch, { backgroundColor: preset.value }, isSelected && styles.colorSwatchSelected]}
                  onPress={() => setQrColor(preset.value)}
                >
                  {isSelected ? <MaterialCommunityIcons name="check" size={16} color="#FFFFFF" /> : null}
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Background</Text>
          <View style={styles.optionRow}>
            {QR_BACKGROUND_PRESETS.map((preset) => {
              const isSelected = backgroundColor === preset.value;
              return (
                <TouchableOpacity
                  key={preset.id}
                  style={[
                    styles.backgroundSwatch,
                    { backgroundColor: preset.value },
                    isSelected && styles.backgroundSwatchSelected,
                  ]}
                  onPress={() => setBackgroundColor(preset.value)}
                >
                  {isSelected ? <MaterialCommunityIcons name="check" size={16} color={colors.primaryDark} /> : null}
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Design Style</Text>
          <View style={styles.designList}>
            {QR_DESIGN_STYLES.map((style) => {
              const isSelected = designStyle === style.id;
              return (
                <TouchableOpacity
                  key={style.id}
                  style={[styles.designChip, isSelected && styles.designChipSelected]}
                  onPress={() => handleDesignChange(style.id)}
                >
                  <Text style={[styles.designChipLabel, isSelected && styles.designChipLabelSelected]}>
                    {style.label}
                  </Text>
                  <Text style={styles.designChipDescription}>{style.description}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        <TouchableOpacity
          style={[styles.downloadBtn, (!merchantId || isSaving) && styles.downloadBtnDisabled]}
          onPress={handleDownload}
          disabled={!merchantId || isSaving}
        >
          {isSaving ? (
            <ActivityIndicator color={colors.white} />
          ) : (
            <>
              <MaterialCommunityIcons name="download" size={18} color={colors.white} />
              <Text style={styles.downloadBtnText}>Download to Gallery</Text>
            </>
          )}
        </TouchableOpacity>
      </ScrollView>
    </ScreenSafeArea>
  );
};

export default StoreQrCodeScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F4F6FA',
  },
  content: {
    padding: 16,
    paddingBottom: 32,
    gap: 18,
  },
  previewShot: {
    alignSelf: 'center',
  },
  section: {
    backgroundColor: colors.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E8EDF4',
    padding: 14,
    gap: 12,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#1B202D',
  },
  optionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  colorSwatch: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  colorSwatchSelected: {
    borderColor: '#FFFFFF',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.18,
    shadowRadius: 4,
    elevation: 3,
  },
  backgroundSwatch: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  backgroundSwatchSelected: {
    borderColor: colors.primary,
    borderWidth: 2,
  },
  designList: {
    gap: 10,
  },
  designChip: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    padding: 12,
    backgroundColor: '#F8FAFC',
  },
  designChipSelected: {
    borderColor: colors.primary,
    backgroundColor: '#EFF6FF',
  },
  designChipLabel: {
    fontSize: 14,
    fontWeight: '800',
    color: '#1B202D',
    marginBottom: 2,
  },
  designChipLabelSelected: {
    color: colors.primaryDark,
  },
  designChipDescription: {
    fontSize: 12,
    color: '#64748B',
    lineHeight: 17,
  },
  downloadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.primary,
    borderRadius: 14,
    paddingVertical: 15,
  },
  downloadBtnDisabled: {
    opacity: 0.55,
  },
  downloadBtnText: {
    color: colors.white,
    fontSize: 15,
    fontWeight: '800',
  },
});
