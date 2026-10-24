import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useNavigation } from '@react-navigation/native';
import ScreenSafeArea from '../../../../components/ScreenSafeArea';
import ScreenHeader from '../../../../components/ScreenHeader';
import { colors } from '../../../../helpers/styles';
import { useAppContext } from '../../../../context/AppContext';
import { appAlert } from '../../../../services/dialogService';
import {
  fetchEligibleMilestoneUsersRequest,
  MilestoneEligibleUser,
} from '../../../../services/milestoneApi';
import { formatMilestoneDate } from '../../../../helpers/milestoneUtils';

const formatPhoneLabel = (phone?: string) => {
  if (!phone) return 'No phone';
  return phone;
};

const UserRow = ({
  item,
  onPress,
}: {
  item: MilestoneEligibleUser;
  onPress: () => void;
}) => (
  <TouchableOpacity style={styles.userCard} activeOpacity={0.88} onPress={onPress}>
    <View style={styles.avatar}>
      <MaterialCommunityIcons name="account" size={22} color={colors.primaryDark} />
    </View>
    <View style={styles.userBody}>
      <Text style={styles.userName} numberOfLines={1}>
        {item.name || 'Customer'}
      </Text>
      <Text style={styles.userPhone}>{formatPhoneLabel(item.phone)}</Text>
      <View style={styles.statsRow}>
        <View style={styles.statPill}>
          <MaterialCommunityIcons name="ticket-confirmation-outline" size={12} color="#2563EB" />
          <Text style={styles.statText}>{item.totalClaims} claims</Text>
        </View>
        <View style={styles.statPill}>
          <MaterialCommunityIcons name="account-check-outline" size={12} color="#059669" />
          <Text style={styles.statText}>{item.totalRedemptions} redeems</Text>
        </View>
      </View>
      {item.lastInteractionAt ? (
        <Text style={styles.lastSeen}>Last active {formatMilestoneDate(item.lastInteractionAt)}</Text>
      ) : null}
    </View>
    <MaterialCommunityIcons name="chevron-right" size={22} color="#94A3B8" />
  </TouchableOpacity>
);

const SelectMilestoneUserScreen = () => {
  const navigation = useNavigation<any>();
  const { authToken } = useAppContext();
  const [users, setUsers] = useState<MilestoneEligibleUser[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const loadUsers = useCallback(
    async (silent = false) => {
      if (!authToken) {
        setUsers([]);
        setIsLoading(false);
        return;
      }

      try {
        if (!silent) setIsLoading(true);
        const response = await fetchEligibleMilestoneUsersRequest(authToken);
        setUsers(response.data || []);
      } catch (error: any) {
        appAlert('Unable to load users', error?.message || 'Please try again.');
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [authToken],
  );

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const filteredUsers = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return users;
    return users.filter((user) => {
      const name = (user.name || '').toLowerCase();
      const phone = (user.phone || '').toLowerCase();
      return name.includes(query) || phone.includes(query);
    });
  }, [searchQuery, users]);

  const handleSelectUser = (user: MilestoneEligibleUser) => {
    navigation.navigate('CreateUserMilestoneScreen', { user });
  };

  return (
    <ScreenSafeArea style={styles.container}>
      <ScreenHeader title="Select Customer" subtitle="Choose a user for this milestone task" />

      <View style={styles.searchWrap}>
        <MaterialCommunityIcons name="magnify" size={20} color="#94A3B8" />
        <TextInput
          style={styles.searchInput}
          placeholder="Search by name or phone"
          placeholderTextColor="#94A3B8"
          value={searchQuery}
          onChangeText={setSearchQuery}
          autoCapitalize="none"
          autoCorrect={false}
        />
        {searchQuery.length > 0 ? (
          <TouchableOpacity onPress={() => setSearchQuery('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <MaterialCommunityIcons name="close-circle" size={18} color="#CBD5E1" />
          </TouchableOpacity>
        ) : null}
      </View>

      {isLoading ? (
        <View style={styles.centerWrap}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.loadingText}>Loading customers...</Text>
        </View>
      ) : (
        <FlatList
          data={filteredUsers}
          keyExtractor={(item) => item.userId}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={() => {
                setIsRefreshing(true);
                loadUsers(true);
              }}
              colors={[colors.primary]}
              tintColor={colors.primary}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyWrap}>
              <MaterialCommunityIcons name="account-search-outline" size={34} color="#94A3B8" />
              <Text style={styles.emptyTitle}>
                {searchQuery.trim() ? 'No matching customers' : 'No eligible customers yet'}
              </Text>
              <Text style={styles.emptySub}>
                {searchQuery.trim()
                  ? 'Try a different name or phone number.'
                  : 'Customers who interact with your offers will appear here.'}
              </Text>
            </View>
          }
          renderItem={({ item }) => <UserRow item={item} onPress={() => handleSelectUser(item)} />}
        />
      )}
    </ScreenSafeArea>
  );
};

export default SelectMilestoneUserScreen;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 14,
    marginTop: 10,
    marginBottom: 8,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    paddingHorizontal: 12,
    minHeight: 48,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: '#0F172A',
    fontWeight: '600',
    paddingVertical: 10,
  },
  listContent: { padding: 14, paddingTop: 4, paddingBottom: 24, gap: 10 },
  userCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#fff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
  },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  userBody: { flex: 1, gap: 4 },
  userName: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
  userPhone: { fontSize: 12, color: '#64748B', fontWeight: '600' },
  statsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 },
  statPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F8FAFC',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  statText: { fontSize: 11, color: '#475569', fontWeight: '700' },
  lastSeen: { fontSize: 11, color: '#94A3B8', fontWeight: '600', marginTop: 2 },
  centerWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  loadingText: { fontSize: 13, color: '#64748B', fontWeight: '600' },
  emptyWrap: { alignItems: 'center', justifyContent: 'center', paddingVertical: 48, gap: 8, paddingHorizontal: 24 },
  emptyTitle: { fontSize: 15, fontWeight: '800', color: '#334155', textAlign: 'center' },
  emptySub: { fontSize: 13, color: '#64748B', textAlign: 'center', lineHeight: 19 },
});
