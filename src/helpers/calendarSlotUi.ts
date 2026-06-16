import { CalendarSlotStatus } from './offerCalendarRules';

export type CalendarSlotTone = 'grey' | 'green' | 'red';

export type CalendarBlockReason = CalendarSlotStatus['blockReason'];

export const getCalendarSlotTone = (params: {
    canCreate: boolean;
    hasCalendarOffer?: boolean;
    blockReason?: CalendarBlockReason;
}): CalendarSlotTone => {
    if (params.hasCalendarOffer || params.blockReason === 'has_offer') return 'red';
    if (params.canCreate) return 'green';
    return 'grey';
};

export const shouldShowCalendarLock = (blockReason?: CalendarBlockReason) =>
    blockReason === 'past' || blockReason === 'window';

export const CALENDAR_TONE_STYLES = {
    grey: {
        bg: '#ECEEF2',
        border: '#D5DAE3',
        bgActive: '#9CA3AF',
        borderActive: '#9CA3AF',
        dayLabel: '#9CA3AF',
        dayLabelActive: '#F9FAFB',
        dayNumber: '#6B7280',
        dayNumberActive: '#FFFFFF',
    },
    green: {
        bg: '#E5F9ED',
        border: '#A7EBC3',
        bgActive: '#22C55E',
        borderActive: '#22C55E',
        dayLabel: '#22C55E',
        dayLabelActive: '#F0FDF4',
        dayNumber: '#16A34A',
        dayNumberActive: '#FFFFFF',
    },
    red: {
        bg: '#FFF5F5',
        border: '#FAD4D4',
        bgActive: '#F87171',
        borderActive: '#F87171',
        dayLabel: '#EF8888',
        dayLabelActive: '#FFF5F5',
        dayNumber: '#EF8888',
        dayNumberActive: '#FFFFFF',
    },
} as const;

export const slotStatusToToneParams = (status: Pick<
    CalendarSlotStatus,
    'canCreate' | 'hasCalendarOffer' | 'blockReason'
>) => ({
    canCreate: status.canCreate,
    hasCalendarOffer: status.hasCalendarOffer,
    blockReason: status.blockReason,
});
