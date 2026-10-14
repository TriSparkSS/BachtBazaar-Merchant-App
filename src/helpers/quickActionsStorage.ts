import AsyncStorage from '@react-native-async-storage/async-storage';

export type QuickActionId =
    | 'add_offer'
    | 'add_items'
    | 'add_banner'
    | 'bulk_upload'
    | 'customer_journal'
    | 'my_unlocks'
    | 'home_delivery'
    | 'user_requests';

export const DEFAULT_QUICK_ACTION_ORDER: QuickActionId[] = [
    'add_offer',
    'add_items',
    'add_banner',
    'bulk_upload',
    'home_delivery',
    'user_requests',
    'customer_journal',
    'my_unlocks',
];

const STORAGE_KEY = 'merchant_quick_actions_order_v1';

export const mergeQuickActionOrder = (
    saved: QuickActionId[] | null | undefined,
): QuickActionId[] => {
    if (!saved?.length) {
        return [...DEFAULT_QUICK_ACTION_ORDER];
    }

    const validSaved = saved.filter((id) => DEFAULT_QUICK_ACTION_ORDER.includes(id));
    const missing = DEFAULT_QUICK_ACTION_ORDER.filter((id) => !validSaved.includes(id));
    return [...validSaved, ...missing];
};

export const loadQuickActionOrder = async (): Promise<QuickActionId[]> => {
    try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (!raw) {
            return [...DEFAULT_QUICK_ACTION_ORDER];
        }
        const parsed = JSON.parse(raw) as QuickActionId[];
        return mergeQuickActionOrder(parsed);
    } catch {
        return [...DEFAULT_QUICK_ACTION_ORDER];
    }
};

export const saveQuickActionOrder = async (order: QuickActionId[]) => {
    try {
        await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(order));
    } catch (error) {
        console.log('Failed to save quick action order', error);
    }
};
