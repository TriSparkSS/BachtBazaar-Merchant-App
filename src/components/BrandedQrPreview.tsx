import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import LinearGradient from 'react-native-linear-gradient';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { colors } from '../helpers/styles';
import { APP_LOGO, QrDesignStyle, getQrDesignConfig } from '../helpers/qrDesign';

type BrandedQrPreviewProps = {
  qrValue: string;
  qrColor: string;
  backgroundColor: string;
  designStyle: QrDesignStyle;
  title: string;
  subtitle?: string;
  hint?: string;
  badgeLabel?: string;
  badgeIcon?: string;
  qrSize?: number;
};

const BrandedQrPreview = ({
  qrValue,
  qrColor,
  backgroundColor,
  designStyle,
  title,
  subtitle,
  hint,
  badgeLabel,
  badgeIcon = 'qrcode',
  qrSize = 220,
}: BrandedQrPreviewProps) => {
  const designConfig = getQrDesignConfig(designStyle);
  const isDarkCard = designStyle === 'midnight';
  const titleColor = isDarkCard ? '#FFFFFF' : '#0F172A';
  const subtitleColor = isDarkCard ? '#CBD5E1' : '#64748B';
  const hintColor = isDarkCard ? '#94A3B8' : '#94A3B8';
  const qrFrameBackground = designConfig.qrFrameBg || '#FFFFFF';

  const cardContent = (
    <View
      style={[
        styles.previewCard,
        {
          backgroundColor,
          borderRadius: designConfig.cardRadius,
          borderWidth: designConfig.borderWidth,
          borderColor: designConfig.borderColor,
          padding: designConfig.padding,
        },
        designConfig.dashedBorder && styles.dashedBorder,
        designConfig.shadow && styles.previewCardShadow,
      ]}
    >
      {designConfig.headerBar ? (
        <View style={[styles.headerBar, { backgroundColor: designConfig.headerColor || colors.primary }]}>
          <MaterialCommunityIcons name="storefront-outline" size={16} color="#FFFFFF" />
          <Text style={styles.headerBarText}>{badgeLabel || 'BachatBazaar'}</Text>
        </View>
      ) : badgeLabel ? (
        <View style={[styles.previewBadge, isDarkCard && styles.previewBadgeDark]}>
          <MaterialCommunityIcons name={badgeIcon as any} size={14} color={isDarkCard ? '#FFFFFF' : colors.primaryDark} />
          <Text style={[styles.previewBadgeText, isDarkCard && styles.previewBadgeTextDark]}>{badgeLabel}</Text>
        </View>
      ) : null}

      <View style={[styles.qrFrame, { backgroundColor: qrFrameBackground }]}>
        {qrValue ? (
          <QRCode
            value={qrValue}
            size={qrSize}
            color={qrColor}
            backgroundColor={qrFrameBackground}
            logo={APP_LOGO}
            logoSize={Math.round(qrSize * 0.24)}
            logoBackgroundColor="#FFFFFF"
            logoMargin={4}
            logoBorderRadius={14}
            quietZone={8}
            ecl="H"
          />
        ) : (
          <View style={[styles.qrPlaceholder, { width: qrSize, height: qrSize }]}>
            <MaterialCommunityIcons name="qrcode" size={48} color="#94A3B8" />
          </View>
        )}
      </View>

      <Text style={[styles.title, { color: titleColor }]}>{title}</Text>
      {!!subtitle && <Text style={[styles.subtitle, { color: subtitleColor }]}>{subtitle}</Text>}
      {!!hint && <Text style={[styles.hint, { color: hintColor }]}>{hint}</Text>}

      {designStyle === 'marble' ? (
        <View style={styles.marbleFooter}>
          <Image source={APP_LOGO} style={styles.footerLogo} resizeMode="contain" />
          <Text style={styles.marbleFooterText}>Powered by BachatBazaar</Text>
        </View>
      ) : null}
    </View>
  );

  if (designConfig.showGradient) {
    return (
      <LinearGradient
        colors={designConfig.gradientColors}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.gradientShell, { borderRadius: designConfig.cardRadius + 4 }]}
      >
        <View style={[styles.gradientInner, { borderRadius: designConfig.cardRadius + 2 }]}>{cardContent}</View>
      </LinearGradient>
    );
  }

  return cardContent;
};

export default BrandedQrPreview;

const styles = StyleSheet.create({
  previewCard: {
    width: 320,
    alignItems: 'center',
    gap: 10,
  },
  previewCardShadow: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 4,
  },
  dashedBorder: {
    borderStyle: 'dashed',
  },
  gradientShell: {
    padding: 3,
  },
  gradientInner: {
    overflow: 'hidden',
  },
  headerBar: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 4,
  },
  headerBarText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  previewBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#EFF6FF',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  previewBadgeDark: {
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  previewBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.primaryDark,
  },
  previewBadgeTextDark: {
    color: '#FFFFFF',
  },
  qrFrame: {
    padding: 8,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  qrPlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F8FAFC',
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 13,
    fontWeight: '600',
  },
  hint: {
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 18,
    paddingHorizontal: 12,
  },
  marbleFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  footerLogo: {
    width: 22,
    height: 22,
  },
  marbleFooterText: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '700',
  },
});
