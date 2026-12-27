import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import Svg, { Circle } from 'react-native-svg';
import { MERCHANT_PLANS, MerchantPlanId } from '../../../../../helpers/merchantPlanStorage';

type Props = {
  plan: MerchantPlanId;
  menuOpen: boolean;
  coins: number;
  coinsReady: boolean;
  onToggleMenu: () => void;
  onSelectPlan: (plan: MerchantPlanId) => void;
  onOpenWallet: () => void;
};

const RING = 34;
const STROKE = 2.5;

const CoinRing = ({ coins, ready, onPress }: { coins: number; ready: boolean; onPress: () => void }) => {
  const goal = Math.max(1000, Math.ceil(Math.max(coins, 1) / 1000) * 1000);
  const progress = Math.min(coins / goal, 1);
  const radius = (RING - STROKE) / 2;
  const circumference = 2 * Math.PI * radius;
  const dash = circumference * progress;

  return (
    <TouchableOpacity activeOpacity={0.85} onPress={onPress} style={styles.ringHit}>
      <Svg width={RING} height={RING}>
        <Circle cx={RING / 2} cy={RING / 2} r={radius} stroke="#EEF2F6" strokeWidth={STROKE} fill="#FFFFFF" />
        <Circle
          cx={RING / 2}
          cy={RING / 2}
          r={radius}
          stroke="#F5B942"
          strokeWidth={STROKE}
          fill="none"
          strokeDasharray={`${dash} ${circumference - dash}`}
          strokeLinecap="round"
          rotation={-90}
          originX={RING / 2}
          originY={RING / 2}
        />
      </Svg>
      <View style={styles.ringCenter} pointerEvents="none">
        <MaterialCommunityIcons name="trophy" size={9} color="#E0A100" />
        <Text style={styles.coinValue} numberOfLines={1}>{ready ? coins : '—'}</Text>
      </View>
    </TouchableOpacity>
  );
};

const HomePlanMenu = ({
  plan,
  menuOpen,
  coins,
  coinsReady,
  onToggleMenu,
  onSelectPlan,
  onOpenWallet,
}: Props) => {
  const selected = MERCHANT_PLANS.find((item) => item.id === plan) || MERCHANT_PLANS[2];

  return (
    <View style={styles.wrap}>
      <View>
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={onToggleMenu}
          style={[styles.planCard, { borderColor: selected.color }]}
        >
          <MaterialCommunityIcons name={selected.icon as any} size={12} color={selected.color} />
          <Text style={[styles.planLabel, { color: selected.color }]}>{selected.shortLabel}</Text>
        </TouchableOpacity>
        {menuOpen ? (
          <View style={styles.menu}>
            {MERCHANT_PLANS.map((item) => {
              const active = item.id === plan;
              return (
                <TouchableOpacity
                  key={item.id}
                  style={styles.menuRow}
                  activeOpacity={0.8}
                  onPress={() => onSelectPlan(item.id)}
                >
                  <MaterialCommunityIcons name={item.icon as any} size={18} color={item.color} />
                  <Text style={styles.menuLabel}>{item.label}</Text>
                  {active ? <MaterialCommunityIcons name="check" size={18} color="#111827" /> : <View style={styles.checkSpacer} />}
                </TouchableOpacity>
              );
            })}
          </View>
        ) : null}
      </View>
      <CoinRing coins={coins} ready={coinsReady} onPress={onOpenWallet} />
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  planCard: {
    minWidth: 44,
    height: 32,
    borderRadius: 10,
    borderWidth: 1.5,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  planLabel: {
    marginTop: -1,
    fontSize: 8,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  menu: {
    position: 'absolute',
    top: 36,
    left: 0,
    width: 168,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: '#EEF2F6',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.12,
    shadowRadius: 16,
    elevation: 8,
    zIndex: 40,
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  menuLabel: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
  },
  checkSpacer: {
    width: 18,
  },
  ringHit: {
    width: RING,
    height: RING,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringCenter: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 1,
    maxWidth: RING - 8,
  },
  coinValue: {
    fontSize: 9,
    lineHeight: 11,
    fontWeight: '800',
    color: '#111827',
  },
});

export default HomePlanMenu;
