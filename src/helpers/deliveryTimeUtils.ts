/** Backend expects 24-hour HH:mm (e.g. 22:00). */
export const API_TIME_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

export const isValidApiTime = (value?: string | null): boolean =>
  API_TIME_REGEX.test(String(value ?? '').trim());

export const formatApiTime = (value?: string | null, fallback = '00:00'): string => {
  const trimmed = String(value ?? '').trim();
  if (isValidApiTime(trimmed)) {
    return trimmed;
  }

  const match = trimmed.match(/^(\d{1,2}):(\d{1,2})(?::\d{1,2})?$/);
  if (match) {
    const hour = Number(match[1]);
    const minute = Number(match[2]);
    if (hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59) {
      return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
    }
  }

  if (isValidApiTime(fallback)) {
    return fallback;
  }
  return '00:00';
};

export const timeStringToDate = (value?: string | null): Date => {
  const normalized = formatApiTime(value, '12:00');
  const [hourText, minuteText] = normalized.split(':');
  const date = new Date();
  date.setHours(Number(hourText), Number(minuteText), 0, 0);
  return date;
};

export const dateToApiTime = (date: Date): string =>
  formatApiTime(
    `${date.getHours()}:${String(date.getMinutes()).padStart(2, '0')}`,
    '00:00',
  );

export const formatDisplayTime12h = (value?: string | null): string => {
  if (!String(value ?? '').trim()) {
    return 'Select time';
  }
  const normalized = formatApiTime(value, '');
  if (!isValidApiTime(normalized)) {
    return 'Select time';
  }
  const [hourText, minuteText] = normalized.split(':');
  const hour = Number(hourText);
  const minute = Number(minuteText);
  if (Number.isNaN(hour) || Number.isNaN(minute)) {
    return normalized;
  }
  const suffix = hour >= 12 ? 'PM' : 'AM';
  const hour12 = hour % 12 || 12;
  return `${hour12}:${String(minute).padStart(2, '0')} ${suffix}`;
};
