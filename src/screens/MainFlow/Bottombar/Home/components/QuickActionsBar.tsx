import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import {
    PanGestureHandler,
    PanGestureHandlerGestureEvent,
    PanGestureHandlerStateChangeEvent,
    ScrollView,
    State,
} from 'react-native-gesture-handler';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import type { SvgProps } from 'react-native-svg';
import AddOfferIcon from '../../../../../assets/icons/quick-add-offer.svg';
import AddItemsIcon from '../../../../../assets/icons/quick-add-items.svg';
import AddBannerIcon from '../../../../../assets/icons/quick-add-banner.svg';
import BulkUploadIcon from '../../../../../assets/icons/quick-bulk-upload.svg';
import CustomerJournalIcon from '../../../../../assets/icons/quick-customer-journal.svg';
import MyUnlocksIcon from '../../../../../assets/icons/quick-my-unlocks.svg';
import DeliveryIcon from '../../../../../assets/icons/quick-delivery.svg';
import UserRequestsIcon from '../../../../../assets/icons/quick-user-requests.svg';
import {
    DEFAULT_QUICK_ACTION_ORDER,
    loadQuickActionOrder,
    QuickActionId,
    saveQuickActionOrder,
} from '../../../../../helpers/quickActionsStorage';

const ITEM_WIDTH = 76;
const ITEM_GAP = 8;
const SLOT_WIDTH = ITEM_WIDTH + ITEM_GAP;
const LONG_PRESS_MS = 500;

type QuickActionMeta = {
    label: string;
    color: string;
    bg: string;
    border: string;
    Icon: React.FC<SvgProps>;
};

export const QUICK_ACTION_META: Record<QuickActionId, QuickActionMeta> = {
    add_offer: {
        label: 'Add Offer',
        color: '#2563EB',
        bg: '#EFF6FF',
        border: '#93C5FD',
        Icon: AddOfferIcon,
    },
    add_items: {
        label: 'Add Items',
        color: '#16A34A',
        bg: '#ECFDF3',
        border: '#86EFAC',
        Icon: AddItemsIcon,
    },
    add_banner: {
        label: 'Add Banner',
        color: '#2563EB',
        bg: '#EFF6FF',
        border: '#BFDBFE',
        Icon: AddBannerIcon,
    },
    bulk_upload: {
        label: 'Bulk Upload',
        color: '#7C3AED',
        bg: '#F5F3FF',
        border: '#DDD6FE',
        Icon: BulkUploadIcon,
    },
    home_delivery: {
        label: 'Delivery',
        color: '#0284C7',
        bg: '#F0F9FF',
        border: '#BAE6FD',
        Icon: DeliveryIcon,
    },
    user_requests: {
        label: 'Requests',
        color: '#9333EA',
        bg: '#FAF5FF',
        border: '#E9D5FF',
        Icon: UserRequestsIcon,
    },
    customer_journal: {
        label: 'Journal',
        color: '#0D9488',
        bg: '#F0FDFA',
        border: '#99F6E4',
        Icon: CustomerJournalIcon,
    },
    my_unlocks: {
        label: 'My Unlocks',
        color: '#EA580C',
        bg: '#FFF7ED',
        border: '#FED7AA',
        Icon: MyUnlocksIcon,
    },
};

type QuickActionContentProps = {
    label: string;
    color: string;
    bg: string;
    border: string;
    Icon: React.FC<SvgProps>;
    isCustomizeMode: boolean;
    index: number;
    isDragging?: boolean;
    anchorRef?: React.RefObject<View | null>;
};

const QuickActionContent = ({
    label,
    color,
    bg,
    border,
    Icon,
    isCustomizeMode,
    index,
    isDragging,
    anchorRef,
}: QuickActionContentProps) => (
    <>
        <View
            ref={anchorRef}
            collapsable={false}
            style={[
                styles.iconWrap,
                { backgroundColor: bg, borderColor: border },
                isDragging && styles.iconWrapDragging,
                isCustomizeMode && styles.iconWrapCustomize,
            ]}
        >
            <Icon width={28} height={28} color={color} />
            {isCustomizeMode ? (
                <View style={styles.gripBadge}>
                    <MaterialCommunityIcons name="drag" size={10} color="#64748B" />
                </View>
            ) : null}
        </View>
        <Text style={styles.label} numberOfLines={2}>
            {label}
        </Text>
        {isCustomizeMode ? <Text style={styles.positionLabel}>#{index + 1}</Text> : null}
    </>
);

type QuickActionItemProps = {
    id: QuickActionId;
    index: number;
    label: string;
    color: string;
    bg: string;
    border: string;
    Icon: React.FC<SvgProps>;
    isCustomizeMode: boolean;
    isDragging: boolean;
    dragX: Animated.Value;
    dragScale: Animated.Value;
    onPress: (id: QuickActionId) => void;
    onEnterCustomize: () => void;
    onDragStart: (id: QuickActionId, index: number) => void;
    onDragMove: (translationX: number) => void;
    onDragEnd: () => void;
    anchorRef?: React.RefObject<View | null>;
};

const QuickActionItem = ({
    id,
    index,
    label,
    color,
    bg,
    border,
    Icon,
    isCustomizeMode,
    isDragging,
    dragX,
    dragScale,
    onPress,
    onEnterCustomize,
    onDragStart,
    onDragMove,
    onDragEnd,
    anchorRef,
}: QuickActionItemProps) => {
    const didDragRef = useRef(false);

    const handleGestureEvent = (event: PanGestureHandlerGestureEvent) => {
        if (!didDragRef.current) return;
        onDragMove(event.nativeEvent.translationX);
    };

    const handleStateChange = (event: PanGestureHandlerStateChangeEvent) => {
        const { state } = event.nativeEvent;

        if (state === State.ACTIVE) {
            didDragRef.current = true;
            onDragStart(id, index);
            return;
        }

        if (state === State.END || state === State.CANCELLED || state === State.FAILED) {
            if (didDragRef.current) {
                onDragEnd();
            }
            didDragRef.current = false;
        }
    };

    if (!isCustomizeMode) {
        return (
            <Pressable
                style={({ pressed }) => [styles.item, pressed && styles.itemPressed]}
                onPress={() => onPress(id)}
                onLongPress={onEnterCustomize}
                delayLongPress={LONG_PRESS_MS}
            >
                <QuickActionContent
                    label={label}
                    color={color}
                    bg={bg}
                    border={border}
                    Icon={Icon}
                    isCustomizeMode={false}
                    index={index}
                    anchorRef={anchorRef}
                />
            </Pressable>
        );
    }

    return (
        <PanGestureHandler
            enabled={isCustomizeMode}
            minPointers={1}
            activeOffsetX={[-8, 8]}
            failOffsetY={[-12, 12]}
            onGestureEvent={handleGestureEvent}
            onHandlerStateChange={handleStateChange}
        >
            <Animated.View
                style={[
                    styles.item,
                    {
                        transform: [
                            { scale: isDragging ? dragScale : 1 },
                            ...(isDragging ? [{ translateX: dragX }] : []),
                        ],
                        zIndex: isDragging ? 30 : 1,
                        elevation: isDragging ? 12 : 0,
                    },
                ]}
            >
                <QuickActionContent
                    label={label}
                    color={color}
                    bg={bg}
                    border={border}
                    Icon={Icon}
                    isCustomizeMode
                    index={index}
                    isDragging={isDragging}
                    anchorRef={anchorRef}
                />
            </Animated.View>
        </PanGestureHandler>
    );
};

type QuickActionsBarProps = {
    onActionPress: (id: QuickActionId) => void;
    onInteractionChange?: (isActive: boolean) => void;
    tourAnchorRef?: React.RefObject<View | null>;
};

const QuickActionsBar = ({ onActionPress, onInteractionChange, tourAnchorRef }: QuickActionsBarProps) => {
    const [orderedIds, setOrderedIds] = useState<QuickActionId[]>([...DEFAULT_QUICK_ACTION_ORDER]);
    const [isCustomizeMode, setIsCustomizeMode] = useState(false);
    const [draggingId, setDraggingId] = useState<QuickActionId | null>(null);

    const dragX = useRef(new Animated.Value(0)).current;
    const dragScale = useRef(new Animated.Value(1)).current;
    const orderedIdsRef = useRef(orderedIds);
    const draggingIndexRef = useRef(-1);
    const dragBaseTranslationRef = useRef(0);

    orderedIdsRef.current = orderedIds;

    useEffect(() => {
        onInteractionChange?.(isCustomizeMode || Boolean(draggingId));
    }, [draggingId, isCustomizeMode, onInteractionChange]);

    useEffect(() => {
        loadQuickActionOrder().then(setOrderedIds);
    }, []);

    const orderedActions = useMemo(
        () => orderedIds.map((id) => ({ id, ...QUICK_ACTION_META[id] })),
        [orderedIds],
    );

    const persistOrder = useCallback((nextOrder: QuickActionId[]) => {
        setOrderedIds(nextOrder);
        saveQuickActionOrder(nextOrder);
    }, []);

    const swapItems = useCallback(
        (fromIndex: number, toIndex: number) => {
            if (fromIndex === toIndex) return toIndex;
            const next = [...orderedIdsRef.current];
            const [moved] = next.splice(fromIndex, 1);
            next.splice(toIndex, 0, moved);
            persistOrder(next);
            return toIndex;
        },
        [persistOrder],
    );

    const enterCustomizeMode = useCallback(() => {
        setIsCustomizeMode(true);
    }, []);

    const handleDragStart = useCallback(
        (id: QuickActionId, index: number) => {
            const currentIndex = orderedIdsRef.current.indexOf(id);
            const resolvedIndex = currentIndex >= 0 ? currentIndex : index;

            setDraggingId(id);
            draggingIndexRef.current = resolvedIndex;
            dragBaseTranslationRef.current = 0;
            dragX.setValue(0);

            Animated.spring(dragScale, {
                toValue: 1.08,
                useNativeDriver: true,
                friction: 7,
            }).start();
        },
        [dragScale, dragX],
    );

    const handleDragMove = useCallback(
        (translationX: number) => {
            if (draggingIndexRef.current < 0) return;

            const adjustedTranslation = translationX - dragBaseTranslationRef.current;
            dragX.setValue(adjustedTranslation);

            const offsetSlots = Math.round(adjustedTranslation / SLOT_WIDTH);
            const targetIndex = Math.max(
                0,
                Math.min(orderedIdsRef.current.length - 1, draggingIndexRef.current + offsetSlots),
            );

            if (targetIndex !== draggingIndexRef.current) {
                const nextIndex = swapItems(draggingIndexRef.current, targetIndex);
                draggingIndexRef.current = nextIndex;
                dragBaseTranslationRef.current += offsetSlots * SLOT_WIDTH;
                dragX.setValue(adjustedTranslation - offsetSlots * SLOT_WIDTH);
            }
        },
        [dragX, swapItems],
    );

    const handleDragEnd = useCallback(() => {
        Animated.parallel([
            Animated.spring(dragX, {
                toValue: 0,
                useNativeDriver: true,
                friction: 8,
            }),
            Animated.spring(dragScale, {
                toValue: 1,
                useNativeDriver: true,
                friction: 8,
            }),
        ]).start(() => {
            setDraggingId(null);
            draggingIndexRef.current = -1;
        });
    }, [dragScale, dragX]);

    const handlePress = (id: QuickActionId) => {
        if (isCustomizeMode || draggingId) return;
        onActionPress(id);
    };

    const exitCustomizeMode = async () => {
        handleDragEnd();
        await saveQuickActionOrder(orderedIdsRef.current);
        setIsCustomizeMode(false);
    };

    return (
        <View style={styles.wrap}>
            {isCustomizeMode ? (
                <View style={styles.customizeHeader}>
                    <Text style={styles.customizeTitle}>Reorder Quick Actions</Text>
                    <TouchableOpacity style={styles.doneBtn} onPress={exitCustomizeMode} activeOpacity={0.85}>
                        <Text style={styles.doneBtnText}>Done</Text>
                    </TouchableOpacity>
                </View>
            ) : (
                <Text style={styles.hintText}></Text>
            )}

            {isCustomizeMode ? (
                <View style={styles.customizeBanner}>
                    <MaterialCommunityIcons name="drag-horizontal-variant" size={14} color="#2563EB" />
                    <Text style={styles.customizeText}>Drag left or right to reorder</Text>
                </View>
            ) : null}

            <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                scrollEnabled={!draggingId}
                style={styles.scroll}
                contentContainerStyle={styles.content}
                keyboardShouldPersistTaps="handled"
                nestedScrollEnabled
            >
                {orderedActions.map((action, index) => (
                    <QuickActionItem
                        key={action.id}
                        id={action.id}
                        index={index}
                        label={action.label}
                        color={action.color}
                        bg={action.bg}
                        border={action.border}
                        Icon={action.Icon}
                        isCustomizeMode={isCustomizeMode}
                        isDragging={draggingId === action.id}
                        dragX={dragX}
                        dragScale={dragScale}
                        onPress={handlePress}
                        onEnterCustomize={enterCustomizeMode}
                        onDragStart={handleDragStart}
                        onDragMove={handleDragMove}
                        onDragEnd={handleDragEnd}
                        anchorRef={index === 0 ? tourAnchorRef : undefined}
                    />
                ))}
            </ScrollView>
        </View>
    );
};

export default QuickActionsBar;

const styles = StyleSheet.create({
    wrap: {
        marginTop: 14,
        marginBottom: 4,
    },
    hintText: {
        fontSize: 1,
        fontWeight: '200',
        color: '#94A3B8',
        textAlign: 'center',
        marginBottom: 0,
        paddingHorizontal: 0,
    },
    customizeHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 8,
        paddingHorizontal: 16,
    },
    customizeTitle: {
        fontSize: 13,
        fontWeight: '700',
        color: '#1E293B',
    },
    doneBtn: {
        paddingHorizontal: 12,
        paddingVertical: 5,
        borderRadius: 999,
        backgroundColor: '#EFF6FF',
    },
    doneBtnText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#2563EB',
    },
    customizeBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginBottom: 8,
        marginHorizontal: 16,
        paddingHorizontal: 10,
        paddingVertical: 7,
        borderRadius: 10,
        backgroundColor: '#EFF6FF',
    },
    customizeText: {
        flex: 1,
        fontSize: 11,
        fontWeight: '600',
        color: '#2563EB',
    },
    scroll: {
        flexGrow: 0,
    },
    content: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: ITEM_GAP,
        paddingHorizontal: 16,
        paddingVertical: 2,
    },
    item: {
        width: ITEM_WIDTH,
        alignItems: 'center',
        gap: 8,
    },
    itemPressed: {
        opacity: 0.88,
        transform: [{ scale: 0.97 }],
    },
    iconWrap: {
        width: 56,
        height: 56,
        borderRadius: 18,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
    },
    iconWrapDragging: {
        shadowColor: '#2563EB',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.18,
        shadowRadius: 8,
    },
    iconWrapCustomize: {
        borderStyle: 'dashed',
        borderWidth: 1,
        borderColor: '#93C5FD',
    },
    gripBadge: {
        position: 'absolute',
        top: 4,
        right: 4,
        width: 14,
        height: 14,
        borderRadius: 7,
        backgroundColor: '#fff',
        alignItems: 'center',
        justifyContent: 'center',
    },
    label: {
        fontSize: 11,
        fontWeight: '600',
        color: '#475569',
        textAlign: 'center',
        lineHeight: 14,
    },
    positionLabel: {
        fontSize: 8,
        fontWeight: '700',
        color: '#2563EB',
    },
});
