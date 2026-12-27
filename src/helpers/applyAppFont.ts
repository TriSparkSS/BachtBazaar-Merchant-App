import { StyleSheet, Text, TextInput } from 'react-native';
import { fonts } from './styles';

const weightValue = (weight: unknown) => {
  if (weight === 'bold') return 700;
  if (typeof weight === 'number') return weight;
  if (typeof weight === 'string' && /^\d+$/.test(weight)) return Number(weight);
  return 400;
};

const familyForStyle = (style: Record<string, unknown>) => {
  const italic = style.fontStyle === 'italic';
  const weight = weightValue(style.fontWeight);
  if (italic && weight >= 600) return fonts.BOLD_ITALIC;
  if (italic) return fonts.ITALIC;
  if (weight >= 600) return fonts.BOLD;
  if (weight >= 500) return fonts.MEDIUM;
  return fonts.REGULAR;
};

const mergeFontStyle = (style: unknown) => {
  const flattened = (StyleSheet.flatten(style as object) ?? {}) as Record<string, unknown>;
  if (typeof flattened.fontFamily === 'string' && flattened.fontFamily.startsWith('Poppins')) {
    return style;
  }
  return [
    style,
    {
      fontFamily: familyForStyle(flattened),
      fontWeight: 'normal' as const,
      fontStyle: 'normal' as const,
    },
  ];
};

const patchComponent = (Component: typeof Text | typeof TextInput) => {
  const patched = Component as typeof Component & {
    render?: (props: { style?: unknown }, ref?: unknown) => unknown;
    defaultProps?: { style?: unknown };
    __appFontPatched?: boolean;
  };

  if (patched.__appFontPatched) {
    return;
  }
  patched.__appFontPatched = true;

  if (typeof patched.render === 'function') {
    const originalRender = patched.render.bind(patched);
    patched.render = (props, ref) =>
      originalRender({ ...props, style: mergeFontStyle(props?.style) }, ref);
  }

  patched.defaultProps = {
    ...patched.defaultProps,
    style: mergeFontStyle(patched.defaultProps?.style),
  };
};

export const applyAppFont = () => {
  patchComponent(Text);
  patchComponent(TextInput);
};
