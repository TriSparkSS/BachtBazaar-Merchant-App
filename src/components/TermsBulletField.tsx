import React from 'react';
import { StyleSheet, Text, TextInput, TextStyle, View, ViewStyle } from 'react-native';
import { formatTermsDraft, splitTermsLines } from '../helpers/termsBullets';

type FieldProps = {
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  maxLength?: number;
  editable?: boolean;
  style?: TextStyle;
};

export const TermsBulletField = ({
  value,
  onChangeText,
  placeholder = '• One offer per customer',
  maxLength,
  editable = true,
  style,
}: FieldProps) => {
  const shown = value ? formatTermsDraft(value) : '';

  return (
    <TextInput
      style={style}
      multiline
      editable={editable}
      value={shown}
      maxLength={maxLength}
      placeholder={placeholder}
      placeholderTextColor="#94A3B8"
      onChangeText={(text) => {
        let next = formatTermsDraft(text);
        if (maxLength && next.length > maxLength) {
          next = formatTermsDraft(next.slice(0, maxLength));
        }
        onChangeText(next);
      }}
    />
  );
};

type ListProps = {
  text?: string;
  textStyle?: TextStyle;
  style?: ViewStyle;
};

export const TermsBulletList = ({ text, textStyle, style }: ListProps) => {
  const lines = splitTermsLines(text || '');
  if (!lines.length) return null;
  return (
    <View style={style}>
      {lines.map((line) => (
        <Text key={line} style={[styles.bullet, textStyle]}>•  {line}</Text>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  bullet: { fontSize: 13, color: '#475569', lineHeight: 20 },
});
