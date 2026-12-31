import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useNavigation, useRoute } from '@react-navigation/native';
import ScreenSafeArea from '../../../../components/ScreenSafeArea';
import ScreenHeader from '../../../../components/ScreenHeader';
import { colors } from '../../../../helpers/styles';
import { useAppContext } from '../../../../context/AppContext';
import { useCatalogWording } from '../../../../helpers/useCatalogWording';
import { appAlert } from '../../../../services/dialogService';
import { createUserMilestoneRequest, MilestoneEligibleUser } from '../../../../services/milestoneApi';
import { MILESTONE_ACTION_OPTIONS } from '../../../../helpers/milestoneUtils';
import SelectDropdown from './offerFlow/SelectDropdown';
import type { CatalogPickerResult } from './offerFlow/OfferCatalogPickerScreen';

type RouteParams = {
  user: MilestoneEligibleUser;
};

const CreateUserMilestoneScreen = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { authToken } = useAppContext();
  const { catalogKind, isService, w } = useCatalogWording();
  const user = (route.params as RouteParams)?.user;

  const [title, setTitle] = useState('');
  const [actionLabel, setActionLabel] = useState(MILESTONE_ACTION_OPTIONS[0].label);
  const [targetCount, setTargetCount] = useState('');
  const [rewardDescription, setRewardDescription] = useState('');
  const [expiryDays, setExpiryDays] = useState('10');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [productId, setProductId] = useState('');
  const [productName, setProductName] = useState('');

  const selectedAction = useMemo(
    () => MILESTONE_ACTION_OPTIONS.find((option) => option.label === actionLabel) || MILESTONE_ACTION_OPTIONS[0],
    [actionLabel],
  );

  const handleCreate = async () => {
    if (!authToken || !user?.userId || isSubmitting) return;

    const trimmedTitle = title.trim();
    const trimmedReward = rewardDescription.trim();
    const parsedTarget = Number(targetCount.replace(/[^0-9]/g, ''));
    const parsedExpiryDays = Number(expiryDays.replace(/[^0-9]/g, ''));

    if (!trimmedTitle) {
      appAlert('Title required', 'Please enter a task title.');
      return;
    }
    if (!parsedTarget || parsedTarget < 1) {
      appAlert('Target required', 'Please enter a target count of at least 1.');
      return;
    }
    if (!trimmedReward) {
      appAlert('Reward required', 'Please describe the reward for completing this task.');
      return;
    }
    if (!parsedExpiryDays || parsedExpiryDays < 1) {
      appAlert('Expiry required', 'Please enter expiry days of at least 1.');
      return;
    }

    try {
      setIsSubmitting(true);
      await createUserMilestoneRequest(authToken, {
        userIds: [user.userId],
        title: trimmedTitle,
        targetCount: parsedTarget,
        rewardDescription: trimmedReward,
        expiryDays: parsedExpiryDays,
        actionType: selectedAction.value,
        product_id: productId ? [productId] : undefined,
      });
      appAlert('Task assigned', `Milestone task created for ${user.name || 'this customer'}.`, [
        { text: 'OK', onPress: () => navigation.navigate('UserMilestonesScreen') },
      ]);
    } catch (error: any) {
      appAlert('Create failed', error?.message || 'Unable to create this user task.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!user) {
    return (
      <ScreenSafeArea style={styles.container}>
        <ScreenHeader title="Create User Task" />
        <View style={styles.centerWrap}>
          <Text style={styles.emptyText}>Customer not selected.</Text>
        </View>
      </ScreenSafeArea>
    );
  }

  return (
    <ScreenSafeArea style={styles.container}>
      <ScreenHeader title="Create User Task" subtitle={`Assign a milestone to ${user.name || 'customer'}`} />

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 8 : 0}
      >
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.userCard}>
            <View style={styles.avatar}>
              <MaterialCommunityIcons name="account" size={22} color={colors.primaryDark} />
            </View>
            <View style={styles.userBody}>
              <Text style={styles.userName}>{user.name || 'Customer'}</Text>
              <Text style={styles.userPhone}>{user.phone || 'No phone'}</Text>
              <Text style={styles.userMeta}>
                {user.totalClaims} claims · {user.totalRedemptions} redeems
              </Text>
            </View>
          </View>

          <View style={styles.card}>
            <Text style={styles.fieldLabel}>TASK TITLE *</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. Do 10 offer redeems"
              placeholderTextColor="#94A3B8"
              value={title}
              onChangeText={setTitle}
              maxLength={80}
            />
          </View>

          <SelectDropdown
            label="ACTION TYPE *"
            value={actionLabel}
            options={MILESTONE_ACTION_OPTIONS.map((option) => option.label)}
            onSelect={setActionLabel}
          />

          <Text style={styles.hintText}>{selectedAction.hint}</Text>

          <View style={styles.card}>
            <Text style={styles.fieldLabel}>{w('ADD PRODUCT')}</Text>
            <Text style={styles.productHint}>
              {w('Create this goal for one of your added products. Progress is counted for that product.')}
            </Text>
            {productId ? (
              <View style={styles.productRow}>
                <View style={styles.productIcon}>
                  <MaterialCommunityIcons name={isService ? 'briefcase-outline' : 'package-variant'} size={18} color="#2563EB" />
                </View>
                <Text style={styles.productName} numberOfLines={1}>{productName || w('Selected product')}</Text>
                <TouchableOpacity
                  onPress={() => {
                    setProductId('');
                    setProductName('');
                  }}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <MaterialCommunityIcons name="close" size={18} color="#64748B" />
                </TouchableOpacity>
              </View>
            ) : null}
            <TouchableOpacity
              style={styles.addProductBtn}
              activeOpacity={0.85}
              onPress={() =>
                navigation.navigate('OfferCatalogPickerScreen', {
                  catalogType: catalogKind,
                  title: w('Select product'),
                  selectedId: productId,
                  onSelect: (result: CatalogPickerResult) => {
                    const id = String(result?.id || '').trim();
                    if (!id || result.kind !== catalogKind) return;
                    setProductId(id);
                    setProductName(result.name || w('Product'));
                  },
                })
              }
            >
              <MaterialCommunityIcons name="plus" size={18} color={colors.primary} />
              <Text style={styles.addProductText}>{productId ? w('Change product') : w('Add product')}</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.row}>
            <View style={styles.halfField}>
              <Text style={styles.fieldLabel}>TARGET COUNT *</Text>
              <TextInput
                style={styles.input}
                placeholder="10"
                placeholderTextColor="#94A3B8"
                keyboardType="number-pad"
                value={targetCount}
                onChangeText={setTargetCount}
                maxLength={4}
              />
            </View>
            <View style={styles.halfField}>
              <Text style={styles.fieldLabel}>EXPIRY (DAYS) *</Text>
              <TextInput
                style={styles.input}
                placeholder="10"
                placeholderTextColor="#94A3B8"
                keyboardType="number-pad"
                value={expiryDays}
                onChangeText={setExpiryDays}
                maxLength={3}
              />
            </View>
          </View>

          <View style={styles.card}>
            <Text style={styles.fieldLabel}>REWARD DESCRIPTION *</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              placeholder="e.g. Free dessert on next visit"
              placeholderTextColor="#94A3B8"
              value={rewardDescription}
              onChangeText={setRewardDescription}
              multiline
              maxLength={160}
            />
          </View>

          <View style={styles.previewCard}>
            <Text style={styles.previewLabel}>Preview</Text>
            <Text style={styles.previewTitle}>{title.trim() || 'Your task title'}</Text>
            <Text style={styles.previewSub}>
              {selectedAction.label} · Target {targetCount || '0'} · Expires in {expiryDays || '0'} days
            </Text>
            <Text style={styles.previewReward}>
              Reward: {rewardDescription.trim() || 'Describe the reward'}
            </Text>
            {productName ? <Text style={styles.previewReward}>{w('Product')}: {productName}</Text> : null}
          </View>
        </ScrollView>

        <View style={styles.footer}>
          <TouchableOpacity
            style={[styles.primaryBtn, isSubmitting && styles.btnDisabled]}
            activeOpacity={0.9}
            disabled={isSubmitting}
            onPress={handleCreate}
          >
            {isSubmitting ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <>
                <MaterialCommunityIcons name="account-star-outline" size={20} color="#fff" />
                <Text style={styles.primaryBtnText}>Assign User Task</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </ScreenSafeArea>
  );
};

export default CreateUserMilestoneScreen;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  flex: { flex: 1 },
  centerWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  emptyText: { fontSize: 14, color: '#64748B', fontWeight: '600' },
  content: { padding: 14, paddingBottom: 24, gap: 12 },
  userCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#EFF6FF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    padding: 14,
  },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  userBody: { flex: 1, gap: 2 },
  userName: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
  userPhone: { fontSize: 12, color: '#64748B', fontWeight: '600' },
  userMeta: { fontSize: 11, color: '#2563EB', fontWeight: '700', marginTop: 2 },
  card: {
    backgroundColor: '#fff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
  },
  fieldLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
    marginBottom: 8,
    letterSpacing: 0.3,
  },
  input: {
    minHeight: 52,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    backgroundColor: '#FAFAFA',
    paddingHorizontal: 14,
    fontSize: 14,
    color: '#111827',
    fontWeight: '600',
  },
  textArea: {
    minHeight: 96,
    paddingTop: 12,
    textAlignVertical: 'top',
  },
  hintText: {
    marginTop: -4,
    fontSize: 12,
    color: '#64748B',
    lineHeight: 18,
    paddingHorizontal: 2,
  },
  productHint: {
    fontSize: 12,
    color: '#64748B',
    lineHeight: 18,
    marginBottom: 10,
  },
  productRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#EFF6FF',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 10,
  },
  productIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  productName: { flex: 1, fontSize: 14, fontWeight: '700', color: '#0F172A' },
  addProductBtn: {
    minHeight: 46,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    backgroundColor: '#F8FAFC',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  addProductText: { fontSize: 14, fontWeight: '800', color: colors.primary },
  row: { flexDirection: 'row', gap: 10 },
  halfField: { flex: 1 },
  previewCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
    gap: 4,
  },
  previewLabel: { fontSize: 11, fontWeight: '700', color: '#64748B' },
  previewTitle: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
  previewSub: { fontSize: 12, color: '#64748B', lineHeight: 18 },
  previewReward: { fontSize: 12, color: '#2563EB', fontWeight: '700', marginTop: 2 },
  footer: {
    padding: 14,
    paddingBottom: Platform.OS === 'ios' ? 24 : 16,
    backgroundColor: '#fff',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  primaryBtn: {
    backgroundColor: colors.primary,
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  primaryBtnText: { fontSize: 15, fontWeight: '800', color: '#fff' },
  btnDisabled: { opacity: 0.6 },
});
