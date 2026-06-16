import React, { useMemo, useState } from 'react';
import { Platform, StyleSheet, Text, View, TouchableOpacity } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';

const DEFAULT_VISIBLE_COUNT = 3;

interface RewardItemProps {
    icon: string;
    title: string;
    progress: string;
    count: string;
    daysLeft: string;
    color: string;
    iconBg: string;
    percent: number;
    completed?: boolean;
    isLast?: boolean;
}

type RewardData = Omit<RewardItemProps, 'isLast'>;

const REWARDS: RewardData[] = [
    {
        icon: 'eye-outline',
        title: 'Offer Views Progress',
        progress: '82%',
        count: '2,456/3,000',
        daysLeft: '12 days left',
        color: '#16A34A',
        iconBg: '#ECFDF3',
        percent: 82,
    },
    {
        icon: 'ticket-outline',
        title: 'Scratch Cards Given',
        progress: '65%',
        count: '195/300',
        daysLeft: '8 days left',
        color: '#FF6B00',
        iconBg: '#FFF4EC',
        percent: 65,
    },
    {
        icon: 'gift-outline',
        title: 'Reward Unlock Progress',
        progress: '45%',
        count: '45/100',
        daysLeft: '15 days left',
        color: '#2563EB',
        iconBg: '#EFF6FF',
        percent: 45,
    },
    {
        icon: 'qrcode-scan',
        title: 'Daily QR Scans Tracker',
        progress: '90%',
        count: '27/30',
        daysLeft: '3 days left',
        color: '#7C3AED',
        iconBg: '#F5F3FF',
        percent: 90,
    },
    {
        icon: 'walk',
        title: 'Customer Visits Counter',
        progress: '52%',
        count: '156/300',
        daysLeft: '10 days left',
        color: '#0D9488',
        iconBg: '#F0FDFA',
        percent: 52,
    },
    {
        icon: 'chart-bar',
        title: 'Offer Upload Master',
        progress: '75%',
        count: '15/20',
        daysLeft: '5 days left',
        color: '#EA580C',
        iconBg: '#FFF7ED',
        percent: 75,
    },
    {
        icon: 'image-outline',
        title: 'Smart Banner Uploader',
        progress: '60%',
        count: '12/20',
        daysLeft: '7 days left',
        color: '#3B82F6',
        iconBg: '#EFF6FF',
        percent: 60,
    },
    {
        icon: 'trending-up',
        title: 'Reports Dekhne Ka Ustaad',
        progress: '100%',
        count: 'Completed',
        daysLeft: '',
        color: '#16A34A',
        iconBg: '#ECFDF3',
        percent: 100,
        completed: true,
    },
];

const RewardItem = ({
    icon,
    title,
    progress,
    count,
    daysLeft,
    color,
    iconBg,
    percent,
    completed,
    isLast,
}: RewardItemProps) => (
    <View style={[styles.rewardRow, !isLast && styles.rewardRowBorder]}>
        <View style={[styles.iconWrap, { backgroundColor: iconBg }]}>
            <MaterialCommunityIcons name={icon as any} size={20} color={color} />
        </View>

        <View style={styles.rewardBody}>
            <View style={styles.rewardTop}>
                <Text style={styles.rewardTitle} numberOfLines={1}>
                    {title}
                </Text>
                {completed ? (
                    <View style={styles.unlockedBadge}>
                        <MaterialCommunityIcons name="check-circle" size={12} color="#16A34A" />
                        <Text style={styles.unlockedText}>Unlocked</Text>
                    </View>
                ) : (
                    <Text style={[styles.rewardPercent, { color }]}>{progress}</Text>
                )}
            </View>

            {!completed ? (
                <Text style={styles.rewardStats}>
                    {count}
                    {daysLeft ? ` · ${daysLeft}` : ''}
                </Text>
            ) : (
                <Text style={styles.rewardStats}>Goal completed successfully</Text>
            )}

            <View style={styles.progressBg}>
                <View
                    style={[
                        styles.progressFill,
                        {
                            width: `${Math.min(percent, 100)}%`,
                            backgroundColor: color,
                        },
                    ]}
                />
            </View>
        </View>
    </View>
);

const ProgressRewards = () => {
    const [expanded, setExpanded] = useState(false);

    const visibleRewards = useMemo(
        () => (expanded ? REWARDS : REWARDS.slice(0, DEFAULT_VISIBLE_COUNT)),
        [expanded],
    );

    const canToggle = REWARDS.length > DEFAULT_VISIBLE_COUNT;

    return (
        <View style={styles.container}>
            <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>Reward Progress</Text>
                <Text style={styles.sectionSub}>
                    {REWARDS.filter((r) => r.completed).length}/{REWARDS.length} unlocked
                </Text>
            </View>

            <View style={styles.card}>
                {visibleRewards.map((reward, index) => (
                    <RewardItem
                        key={`${reward.title}-${index}`}
                        {...reward}
                        isLast={index === visibleRewards.length - 1}
                    />
                ))}

                {canToggle ? (
                    <TouchableOpacity
                        style={styles.toggleBtn}
                        activeOpacity={0.75}
                        onPress={() => setExpanded((prev) => !prev)}
                    >
                        <Text style={styles.toggleBtnText}>
                            {expanded ? 'Hide Rewards' : 'Show All Rewards'}
                        </Text>
                        <MaterialCommunityIcons
                            name={expanded ? 'chevron-up' : 'chevron-down'}
                            size={18}
                            color="#2563EB"
                        />
                    </TouchableOpacity>
                ) : null}

                <View style={styles.tipBox}>
                    <MaterialCommunityIcons name="lightbulb-on-outline" size={16} color="#D97706" />
                    <Text style={styles.tipText}>
                        Complete 3 more milestones to unlock a surprise reward
                    </Text>
                </View>
            </View>
        </View>
    );
};

export default ProgressRewards;

const styles = StyleSheet.create({
    container: {
        marginBottom: 8,
    },
    sectionHeader: {
        flexDirection: 'row',
        alignItems: 'baseline',
        justifyContent: 'space-between',
        marginBottom: 10,
        paddingHorizontal: 2,
    },
    sectionTitle: {
        fontSize: 15,
        fontWeight: '700',
        color: '#1E293B',
    },
    sectionSub: {
        fontSize: 12,
        fontWeight: '600',
        color: '#64748B',
    },
    card: {
        backgroundColor: '#FFFFFF',
        borderRadius: 20,
        paddingHorizontal: 14,
        paddingTop: 4,
        paddingBottom: 14,
        ...Platform.select({
            ios: {
                shadowColor: '#000',
                shadowOffset: { width: 0, height: 3 },
                shadowOpacity: 0.06,
                shadowRadius: 10,
            },
            android: {
                elevation: 3,
            },
        }),
    },
    rewardRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 12,
        paddingVertical: 14,
    },
    rewardRowBorder: {
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: '#EEF2F7',
    },
    iconWrap: {
        width: 42,
        height: 42,
        borderRadius: 14,
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 1,
    },
    rewardBody: {
        flex: 1,
    },
    rewardTop: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
        marginBottom: 3,
    },
    rewardTitle: {
        flex: 1,
        fontSize: 13,
        fontWeight: '700',
        color: '#1E293B',
    },
    rewardPercent: {
        fontSize: 13,
        fontWeight: '800',
    },
    rewardStats: {
        fontSize: 11,
        color: '#94A3B8',
        fontWeight: '500',
        marginBottom: 8,
    },
    progressBg: {
        height: 5,
        backgroundColor: '#F1F5F9',
        borderRadius: 999,
        overflow: 'hidden',
    },
    progressFill: {
        height: '100%',
        borderRadius: 999,
    },
    unlockedBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: '#ECFDF3',
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 999,
    },
    unlockedText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#16A34A',
    },
    toggleBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 4,
        marginTop: 2,
        marginBottom: 12,
        paddingVertical: 10,
        borderRadius: 12,
        backgroundColor: '#F8FAFC',
    },
    toggleBtnText: {
        fontSize: 13,
        fontWeight: '700',
        color: '#2563EB',
    },
    tipBox: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#FFFBEB',
        paddingHorizontal: 12,
        paddingVertical: 11,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#FEF3C7',
    },
    tipText: {
        flex: 1,
        fontSize: 12,
        color: '#92400E',
        fontWeight: '500',
        lineHeight: 17,
    },
});
