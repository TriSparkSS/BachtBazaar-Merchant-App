export const parseCommaTags = (text: string): string[] =>
  text
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

export const appendCommaTag = (text: string, tag: string): string => {
  const next = tag.trim();
  if (!next) {
    return text;
  }
  const existing = parseCommaTags(text);
  if (existing.some((item) => item.toLowerCase() === next.toLowerCase())) {
    return text;
  }
  return existing.length ? `${existing.join(', ')}, ${next}` : next;
};

export const removeCommaTag = (text: string, tag: string): string =>
  parseCommaTags(text)
    .filter((item) => item.toLowerCase() !== tag.toLowerCase())
    .join(', ');
