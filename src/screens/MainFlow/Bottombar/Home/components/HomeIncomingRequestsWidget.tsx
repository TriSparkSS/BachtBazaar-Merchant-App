import React, { useEffect, useState } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../../../../../helpers/styles';
import {
  getHomeRequestCtaLabel,
  getHomeRequestKindLabel,
  HOME_REQUEST_WIDGET_HEIGHT,
  HomeIncomingRequest,
} from '../../../../../helpers/homeRequestUtils';

type Props = {
  requests: HomeIncomingRequest[];
  onDismiss: (item: HomeIncomingRequest) => void;
};

const WIDGET_BOTTOM_GAP = 6;

const RequestThumb = ({ kind, size = 'md' }: { kind: HomeIncomingRequest['kind']; size?: 'md' | 'sm' }) => {
  const compact = size === 'sm';
  return (
    <View
      style={[
        styles.thumb,
        compact && styles.thumbSm,
        kind === 'delivery' ? styles.thumbDelivery : styles.thumbUser,
      ]}
    >
      <MaterialCommunityIcons
        name={kind === 'delivery' ? 'moped' : 'account-question-outline'}
        size={compact ? 16 : 18}
        color={kind === 'delivery' ? '#EA580C' : colors.primary}
      />
    </View>
  );
};

const RequestRow = ({
  item,
  onOpen,
  onDismiss,
}: {
  item: HomeIncomingRequest;
  onOpen: () => void;
  onDismiss: () => void;
}) => (
  <View style={styles.rowCard}>
    <RequestThumb kind={item.kind} size="sm" />
    <View style={styles.rowBody}>
      <Text style={styles.rowTitle} numberOfLines={1}>
        {item.title}
      </Text>
      <Text style={styles.rowLink} numberOfLines={1}>
        {item.subtitle}
      </Text>
    </View>
    <TouchableOpacity style={styles.ctaBtnSm} activeOpacity={0.9} onPress={onOpen}>
      <Text style={styles.ctaBtnTextSm}>{getHomeRequestCtaLabel(item.kind)}</Text>
    </TouchableOpacity>
    <TouchableOpacity style={styles.dismissBtn} activeOpacity={0.85} onPress={onDismiss} hitSlop={8}>
      <MaterialCommunityIcons name="close" size={16} color="#94A3B8" />
    </TouchableOpacity>
  </View>
);

const HomeIncomingRequestsWidget = ({ requests, onDismiss }: Props) => {
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const [sheetVisible, setSheetVisible] = useState(false);

  const primaryRequest = requests[0];
  const extraCount = Math.max(requests.length - 1, 0);

  useEffect(() => {
    if (requests.length === 0) {
      setSheetVisible(false);
    }
  }, [requests.length]);

  if (!primaryRequest) {
    return null;
  }

  const openRequest = (item: HomeIncomingRequest) => {
    setSheetVisible(false);
    if (item.kind === 'delivery' && item.deliveryOrder) {
      navigation.navigate('DeliveryOrderDetailScreen', { order: item.deliveryOrder });
      return;
    }
    if (item.userRequest) {
      navigation.navigate('SubmitUserRequestOfferScreen', { request: item.userRequest });
    }
  };

  const handleBarPress = () => {
    if (requests.length > 1) {
      setSheetVisible(true);
      return;
    }
    openRequest(primaryRequest);
  };

  return (
    <>
      <View pointerEvents="box-none" style={[styles.wrap, { bottom: WIDGET_BOTTOM_GAP }]}>
        <Pressable style={styles.widget} onPress={handleBarPress}>
          <RequestThumb kind={primaryRequest.kind} />
          <View style={styles.widgetBody}>
            <Text style={styles.widgetTitle} numberOfLines={1}>
              {primaryRequest.title}
            </Text>
            <Text style={styles.widgetSubtitle} numberOfLines={1}>
              {getHomeRequestKindLabel(primaryRequest.kind)}
              {extraCount > 0 ? ` · +${extraCount} more` : ''}
            </Text>
          </View>
          <TouchableOpacity
            style={styles.ctaBtn}
            activeOpacity={0.9}
            onPress={() => (requests.length > 1 ? setSheetVisible(true) : openRequest(primaryRequest))}
          >
            <Text style={styles.ctaBtnText}>{getHomeRequestCtaLabel(primaryRequest.kind)}</Text>
            <Text style={styles.ctaBtnSub}>
              {requests.length > 1 ? `${requests.length} new` : primaryRequest.itemLabel}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.dismissBtn}
            activeOpacity={0.85}
            onPress={() => onDismiss(primaryRequest)}
            hitSlop={8}
          >
            <MaterialCommunityIcons name="close" size={16} color="#94A3B8" />
          </TouchableOpacity>
        </Pressable>
      </View>

      <Modal visible={sheetVisible} transparent animationType="slide" onRequestClose={() => setSheetVisible(false)}>
        <View style={styles.sheetBackdrop}>
          <Pressable style={styles.sheetBackdropTap} onPress={() => setSheetVisible(false)} />
          <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 12) }]}>
            <TouchableOpacity style={styles.sheetCloseFab} onPress={() => setSheetVisible(false)}>
              <MaterialCommunityIcons name="close" size={18} color="#fff" />
            </TouchableOpacity>

            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Your Requests</Text>
              <Text style={styles.sheetCount}>{requests.length} new</Text>
            </View>

            <View style={styles.sheetList}>
              {requests.map((item) => (
                <RequestRow
                  key={`${item.kind}-${item.id}`}
                  item={item}
                  onOpen={() => openRequest(item)}
                  onDismiss={() => onDismiss(item)}
                />
              ))}
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
};

export { HOME_REQUEST_WIDGET_HEIGHT };
export default HomeIncomingRequestsWidget;

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 10,
    right: 10,
    zIndex: 30,
    elevation: 30,
  },
  widget: {
    height: HOME_REQUEST_WIDGET_HEIGHT,
    backgroundColor: '#fff',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E8ECF2',
    paddingHorizontal: 8,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 8,
  },
  thumb: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbSm: {
    width: 30,
    height: 30,
    borderRadius: 15,
  },
  thumbDelivery: {
    backgroundColor: '#FFF7ED',
  },
  thumbUser: {
    backgroundColor: '#EFF6FF',
  },
  widgetBody: {
    flex: 1,
    justifyContent: 'center',
    gap: 1,
  },
  widgetTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0F172A',
  },
  widgetSubtitle: {
    fontSize: 10,
    fontWeight: '600',
    color: '#64748B',
  },
  rowCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#EEF2F7',
    paddingHorizontal: 10,
    paddingVertical: 9,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  rowBody: {
    flex: 1,
    gap: 1,
  },
  rowTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0F172A',
  },
  rowLink: {
    fontSize: 10,
    fontWeight: '600',
    color: colors.redOrange,
  },
  ctaBtn: {
    backgroundColor: colors.redOrange,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    alignItems: 'center',
    minWidth: 76,
  },
  ctaBtnText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#fff',
  },
  ctaBtnSub: {
    fontSize: 8,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.92)',
    marginTop: 1,
  },
  ctaBtnSm: {
    backgroundColor: colors.redOrange,
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 7,
    alignItems: 'center',
  },
  ctaBtnTextSm: {
    fontSize: 10,
    fontWeight: '800',
    color: '#fff',
  },
  dismissBtn: {
    width: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'flex-end',
  },
  sheetBackdropTap: {
    flex: 1,
  },
  sheet: {
    backgroundColor: '#FFF9F8',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingTop: 14,
    paddingHorizontal: 14,
  },
  sheetCloseFab: {
    position: 'absolute',
    top: -18,
    alignSelf: 'center',
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#7C2D12',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
    marginTop: 4,
  },
  sheetTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
  },
  sheetCount: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.redOrange,
    backgroundColor: '#FFE4E6',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  sheetList: {
    paddingBottom: 4,
  },
});
