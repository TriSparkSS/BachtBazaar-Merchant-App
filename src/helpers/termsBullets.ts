const BULLET_PREFIX = /^[•\-\*\u2022]\s*/;

export const stripTermBullet = (line: string) => line.replace(BULLET_PREFIX, '').trim();

export const splitTermsLines = (value: string) =>
  String(value || '')
    .split(/\r?\n/)
    .map(stripTermBullet)
    .filter(Boolean);

export const withTermBullets = (value: string) =>
  splitTermsLines(value).map((line) => `• ${line}`).join('\n');

/** Keeps a bullet on every line while the merchant is typing, including a fresh line after Enter. */
export const formatTermsDraft = (value: string) => {
  if (!value) return '';
  const endsWithNewline = /\n$/.test(value);
  const formatted = value.split(/\r?\n/).map((line) => {
    const body = stripTermBullet(line);
    return body ? `• ${body}` : '';
  });
  const cleaned = formatted.filter((line, index) => line || index === formatted.length - 1);
  if (endsWithNewline) cleaned.push('');
  const withPrefixes = cleaned.map((line, index) => {
    if (line) return line;
    const isLast = index === cleaned.length - 1;
    return isLast ? '• ' : '';
  }).filter((line, index, list) => line || index === list.length - 1);
  return withPrefixes.join('\n');
};
