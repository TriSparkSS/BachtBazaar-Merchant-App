import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View, ViewStyle } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useNavigation } from '@react-navigation/native';
import { colors } from '../helpers/styles';

type BackIconName = 'arrow-left' | 'close';

type ScreenBackButtonProps = {
  onPress?: () => void;
  iconName?: BackIconName;
  style?: ViewStyle;
};

export const ScreenBackButton = ({ onPress, iconName = 'arrow-left', style }: ScreenBackButtonProps) => {
  const navigation = useNavigation<any>();

  return (
    <TouchableOpacity
      style={[styles.backBtn, style]}
      onPress={onPress || (() => navigation.goBack())}
      activeOpacity={0.85}
      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
    >
      <MaterialCommunityIcons name={iconName} size={22} color="#0F172A" />
    </TouchableOpacity>
  );
};

type ScreenHeaderProps = {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  showBack?: boolean;
  backIcon?: BackIconName;
  rightElement?: React.ReactNode;
  centerTitle?: boolean;
  style?: ViewStyle;
};

const ScreenHeader = ({
  title,
  subtitle,
  onBack,
  showBack = true,
  backIcon = 'arrow-left',
  rightElement,
  centerTitle = false,
  style,
}: ScreenHeaderProps) => (
  <View style={[styles.header, style]}>
    {showBack ? <ScreenBackButton onPress={onBack} iconName={backIcon} /> : <View style={styles.sideSpacer} />}
    <View style={[styles.headerCenter, centerTitle && styles.headerCenterAligned]}>
      <Text style={styles.headerTitle} numberOfLines={1}>
        {title}
      </Text>
      {subtitle ? (
        <Text style={styles.headerSubtitle} numberOfLines={1}>
          {subtitle}
        </Text>
      ) : null}
    </View>
    {rightElement ? <View style={styles.rightWrap}>{rightElement}</View> : <View style={styles.sideSpacer} />}
  </View>
);

export default ScreenHeader;

const styles = StyleSheet.create({
  header: {
    minHeight: 56,
    paddingHorizontal: 16,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.white,
    borderBottomWidth: 1,
    borderBottomColor: '#E8EDF4',
  },
  backBtn: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  headerCenter: {
    flex: 1,
  },
  headerCenterAligned: {
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  headerSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
    fontWeight: '500',
  },
  sideSpacer: {
    width: 42,
    height: 42,
  },
  rightWrap: {
    minWidth: 42,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
});
