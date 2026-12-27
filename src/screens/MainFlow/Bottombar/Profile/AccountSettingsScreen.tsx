import React, { useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import Feather from 'react-native-vector-icons/Feather';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import ScreenSafeArea from '../../../../components/ScreenSafeArea';
import ScreenHeader from '../../../../components/ScreenHeader';
import MerchantBlueTick from '../../../../components/MerchantBlueTick';
import { colors } from '../../../../helpers/styles';
import { useAppContext } from '../../../../context/AppContext';
import { updatePasswordRequest } from '../../../../services/authApi';
import { deleteMerchantAccountRequest, submitMerchantEditRequest } from '../../../../services/merchantApi';
import { appAlert } from '../../../../services/dialogService';
import { performMerchantLogout } from '../../../../helpers/merchantLogout';
import {
  editRequestStatusLabel,
  editRequestStatusMessage,
  formatBlueTickStatus,
  runIfCanEditMerchant,
} from '../../../../helpers/editRequest';
import { clearEditWizard, EDIT_WIZARD_PARAMS } from '../../../../helpers/editWizard';

const AccountSettingsScreen = () => {
  const navigation = useNavigation<any>();
  const {
    merchant,
    authToken,
    clearSession,
    accountAccess,
    refreshMerchantProfile,
    updateMerchant,
  } = useAppContext();
  const [isRequestingEdit, setIsRequestingEdit] = useState(false);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showOldPassword, setShowOldPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);

  const profileName = merchant?.name || 'Merchant';
  const profileEmail = merchant?.email || '—';
  const profilePhone = merchant?.phone || '—';

  const hasMinLength = newPassword.length >= 8;
  const hasUpperCase = /[A-Z]/.test(newPassword);
  const hasSymbol = /[!@#$%^&*(),.?":{}|<>]/.test(newPassword);
  const isPasswordStrong = hasMinLength && hasUpperCase && hasSymbol;
  const isConfirmMatch = confirmNewPassword.length > 0 && newPassword === confirmNewPassword;
  const isDifferentFromOld = Boolean(oldPassword && newPassword && oldPassword !== newPassword);
  const canUpdatePassword = Boolean(
    authToken &&
    oldPassword &&
    newPassword &&
    confirmNewPassword &&
    isPasswordStrong &&
    isConfirmMatch &&
    isDifferentFromOld,
  );

  const resetPasswordFields = () => {
    setOldPassword('');
    setNewPassword('');
    setConfirmNewPassword('');
    setShowOldPassword(false);
    setShowNewPassword(false);
    setShowConfirmPassword(false);
  };

  const handleUpdatePassword = async () => {
    if (!authToken) {
      appAlert('Session expired', 'Please login again.');
      return;
    }
    if (!canUpdatePassword) {
      appAlert('Invalid password', 'Please complete all password requirements.');
      return;
    }

    try {
      setIsUpdatingPassword(true);
      await updatePasswordRequest(authToken, oldPassword, newPassword);
      setShowPasswordModal(false);
      resetPasswordFields();
      appAlert('Success', 'Password updated successfully.');
    } catch (error: any) {
      appAlert('Password update failed', error?.message || 'Unable to update password right now.');
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  const handleDeleteAccount = () => {
    appAlert(
      'Delete account',
      'This will deactivate your merchant account and associated data. This action cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete Account',
          style: 'destructive',
          onPress: async () => {
            if (!authToken) {
              appAlert('Session expired', 'Please login again.');
              return;
            }
            try {
              setIsDeletingAccount(true);
              await deleteMerchantAccountRequest(authToken);
              await performMerchantLogout(clearSession);
            } catch (error: any) {
              appAlert('Delete failed', error?.message || 'Unable to delete account right now.');
            } finally {
              setIsDeletingAccount(false);
            }
          },
        },
      ],
    );
  };

  useFocusEffect(
    React.useCallback(() => {
      if (!authToken) {
        return;
      }
      void refreshMerchantProfile();
    }, [authToken, refreshMerchantProfile]),
  );

  const handleSendEditRequest = async () => {
    if (!authToken) {
      appAlert('Session expired', 'Please login again.');
      return;
    }
    try {
      setIsRequestingEdit(true);
      await submitMerchantEditRequest(authToken);
      if (merchant) {
        await updateMerchant({
          ...merchant,
          editRequestStatus: 'pending',
          editRequest: { ...(merchant.editRequest || {}), status: 'pending' },
        });
      }
      await refreshMerchantProfile();
      appAlert(
        'Edit request sent',
        'Waiting for admin review. After it is allowed, you can edit personal details, store details, and documents.',
      );
    } catch (error: any) {
      appAlert('Request failed', error?.message || 'Unable to send edit request right now.');
    } finally {
      setIsRequestingEdit(false);
    }
  };

  const handleLogout = () => {
    appAlert('Logout', 'Are you sure you want to logout from your account?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Logout',
        style: 'destructive',
        onPress: () => {
          void performMerchantLogout(clearSession);
        },
      },
    ]);
  };

  const startEditWizard = () => {
    runIfCanEditMerchant(accountAccess, () => {
      clearEditWizard();
      navigation.navigate('EditProfile', EDIT_WIZARD_PARAMS);
    });
  };

  const profileMenuItems = accountAccess.isSetupComplete
    ? [
        {
          key: 'edit-details',
          label: 'Edit details',
          subtitle: 'Personal, store, branding, then optional documents — submitted together at the end',
          icon: 'pencil-box-outline',
          onPress: startEditWizard,
        },
      ]
    : [
        {
          key: 'edit-profile',
          label: 'Personal details',
          subtitle: 'Name, phone, city, gender and photo',
          icon: 'account-edit-outline',
          onPress: () => navigation.navigate('EditProfile'),
        },
        {
          key: 'store',
          label: 'Store details',
          subtitle: 'Shop info, address, photos and hours',
          icon: 'storefront-outline',
          onPress: () => navigation.navigate('ShopDetails'),
        },
        {
          key: 'personal-docs',
          label: 'Personal documents',
          subtitle: 'Aadhaar or PAN for verification tick',
          icon: 'card-account-details-outline',
          onPress: () => navigation.navigate('MerchantOnBoarding'),
        },
        {
          key: 'business-docs',
          label: 'Business documents',
          subtitle: 'GST, Udyam, license and related files',
          icon: 'file-document-outline',
          onPress: () => navigation.navigate('BusinessDocumentation'),
        },
      ];

  const accountMenuItems = [
    {
      key: 'change-password',
      label: 'Change Password',
      subtitle: 'Update your login password',
      icon: 'lock-outline',
      onPress: () => setShowPasswordModal(true),
    },
    {
      key: 'logout',
      label: 'Logout',
      subtitle: 'Sign out from this device',
      icon: 'logout',
      danger: true,
      onPress: handleLogout,
    },
    {
      key: 'delete-account',
      label: isDeletingAccount ? 'Deleting account...' : 'Delete Account',
      subtitle: 'Permanently deactivate your merchant account',
      icon: 'account-remove-outline',
      danger: true,
      onPress: handleDeleteAccount,
    },
  ];

  const blueTickEnabled = merchant?.isBlueTickEnabled === true;
  const blueTickStatusText = formatBlueTickStatus(merchant?.blueTickStatus);
  const blueTickReason = merchant?.blueTickReason || merchant?.adminVerification?.blueTickReason || merchant?.rejectedReason;
  const editLabel = editRequestStatusLabel(accountAccess.editRequestStatus);
  const editMessage = editRequestStatusMessage({
    status: accountAccess.editRequestStatus,
    adminNotes: merchant?.editRequest?.adminNotes,
  });
  const showSendRequest =
    accountAccess.isSetupComplete &&
    !accountAccess.canEditProfile &&
    !accountAccess.editRequestPending;

  return (
    <ScreenSafeArea style={styles.container}>
      <ScreenHeader title="Account" subtitle="Manage your merchant account" />

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.summaryCard}>
          <View style={styles.avatarFallback}>
            <MaterialCommunityIcons name="account" size={28} color={colors.primary} />
          </View>
          <View style={styles.summaryBody}>
            <View style={styles.nameRow}>
              <Text style={styles.summaryTitle}>{profileName}</Text>
              <MerchantBlueTick size={16} />
            </View>
            <Text style={styles.summarySub}>{profileEmail}</Text>
            <Text style={styles.summarySub}>{profilePhone}</Text>
            <Text style={styles.summarySub}>
              {accountAccess.isActive ? 'Account active' : accountAccess.statusLabel}
            </Text>
          </View>
        </View>

        <View style={[styles.statusCard, blueTickEnabled ? styles.statusCardOk : styles.statusCardMuted]}>
          <MaterialCommunityIcons
            name={blueTickEnabled ? 'check-decagram' : 'check-decagram-outline'}
            size={22}
            color={blueTickEnabled ? '#74B3F8' : '#64748B'}
          />
          <View style={styles.statusBody}>
            <Text style={styles.statusTitle}>Verification tick {blueTickEnabled ? 'enabled' : blueTickStatusText}</Text>
            <Text style={styles.statusText}>
              {blueTickReason
                ? blueTickReason
                : blueTickEnabled
                  ? 'Your verification tick is visible on your profile.'
                  : `Status: ${blueTickStatusText}. Add personal and business documents to apply.`}
            </Text>
          </View>
        </View>

        <View style={styles.statusCard}>
          <MaterialCommunityIcons name="pencil-box-outline" size={22} color="#9A3412" />
          <View style={styles.statusBody}>
            <Text style={styles.statusTitle}>{editLabel}</Text>
            <Text style={styles.statusText}>{editMessage}</Text>
            {showSendRequest ? (
              <TouchableOpacity
                style={styles.requestBtn}
                onPress={handleSendEditRequest}
                disabled={isRequestingEdit}
              >
                {isRequestingEdit ? (
                  <ActivityIndicator color="#fff" size="small" />
                ) : (
                  <Text style={styles.requestBtnText}>Send edit request</Text>
                )}
              </TouchableOpacity>
            ) : null}
            {accountAccess.editRequestPending ? (
              <Text style={styles.waitingText}>Waiting for administrator review.</Text>
            ) : null}
            {accountAccess.canEditProfile && accountAccess.isSetupComplete ? (
              <Text style={styles.waitingText}>
                Use Edit details to update every section, then all changes are submitted together.
              </Text>
            ) : null}
          </View>
        </View>

        <Text style={styles.sectionLabel}>Profile & documents</Text>
        <View style={styles.menuCard}>
          {profileMenuItems.map((item, index) => (
            <TouchableOpacity
              key={item.key}
              style={[styles.menuItem, index < profileMenuItems.length - 1 && styles.menuItemBorder]}
              activeOpacity={0.85}
              onPress={item.onPress}
            >
              <View style={styles.menuIconWrap}>
                <MaterialCommunityIcons name={item.icon as any} size={20} color={colors.primary} />
              </View>
              <View style={styles.menuBody}>
                <Text style={styles.menuLabel}>{item.label}</Text>
                <Text style={styles.menuSub}>{item.subtitle}</Text>
              </View>
              <MaterialCommunityIcons name="chevron-right" size={18} color="#94A3B8" />
            </TouchableOpacity>
          ))}
        </View>

        <Text style={styles.sectionLabel}>Account</Text>
        <View style={styles.menuCard}>
          {accountMenuItems.map((item, index) => (
            <TouchableOpacity
              key={item.key}
              style={[styles.menuItem, index < accountMenuItems.length - 1 && styles.menuItemBorder]}
              activeOpacity={0.85}
              onPress={item.onPress}
              disabled={item.key === 'delete-account' && isDeletingAccount}
            >
              <View style={[styles.menuIconWrap, item.danger && styles.dangerIconWrap]}>
                <MaterialCommunityIcons
                  name={item.icon as any}
                  size={20}
                  color={item.danger ? '#DC2626' : colors.primary}
                />
              </View>
              <View style={styles.menuBody}>
                <Text style={[styles.menuLabel, item.danger && styles.dangerLabel]}>{item.label}</Text>
                <Text style={styles.menuSub}>{item.subtitle}</Text>
              </View>
              <MaterialCommunityIcons name="chevron-right" size={18} color="#94A3B8" />
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>

      <Modal
        visible={showPasswordModal}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setShowPasswordModal(false);
          resetPasswordFields();
        }}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Update Password</Text>
            <Text style={styles.modalSub}>Use your old password and set a strong new password.</Text>

            {[
              { value: oldPassword, setValue: setOldPassword, placeholder: 'Old Password', show: showOldPassword, toggle: () => setShowOldPassword((p) => !p) },
              { value: newPassword, setValue: setNewPassword, placeholder: 'New Password', show: showNewPassword, toggle: () => setShowNewPassword((p) => !p) },
              { value: confirmNewPassword, setValue: setConfirmNewPassword, placeholder: 'Confirm New Password', show: showConfirmPassword, toggle: () => setShowConfirmPassword((p) => !p) },
            ].map((field) => (
              <View key={field.placeholder} style={styles.passwordInputWithIcon}>
                <TextInput
                  value={field.value}
                  onChangeText={field.setValue}
                  placeholder={field.placeholder}
                  secureTextEntry={!field.show}
                  style={styles.passwordInput}
                  placeholderTextColor={colors.lightGray}
                />
                <TouchableOpacity onPress={field.toggle}>
                  <Feather name={field.show ? 'eye' : 'eye-off'} size={18} color={colors.lightGray} />
                </TouchableOpacity>
              </View>
            ))}

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => {
                  setShowPasswordModal(false);
                  resetPasswordFields();
                }}
                disabled={isUpdatingPassword}
              >
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.saveBtn, !canUpdatePassword && styles.saveBtnDisabled]}
                onPress={handleUpdatePassword}
                disabled={!canUpdatePassword || isUpdatingPassword}
              >
                {isUpdatingPassword ? (
                  <ActivityIndicator color="#fff" size="small" />
                ) : (
                  <Text style={styles.saveBtnText}>Update</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </ScreenSafeArea>
  );
};

export default AccountSettingsScreen;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  content: { padding: 14, paddingBottom: 28, gap: 12 },
  summaryCard: {
    flexDirection: 'row',
    gap: 12,
    backgroundColor: '#fff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
    alignItems: 'center',
  },
  avatarFallback: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryBody: { flex: 1, gap: 2 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  summaryTitle: { flexShrink: 1, fontSize: 16, fontWeight: '800', color: '#0F172A' },
  summarySub: { fontSize: 13, color: '#64748B' },
  statusCard: {
    flexDirection: 'row',
    gap: 10,
    backgroundColor: '#FFF7ED',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#FED7AA',
    padding: 14,
    alignItems: 'flex-start',
  },
  statusCardOk: {
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
  },
  statusCardMuted: {
    backgroundColor: '#F8FAFC',
    borderColor: '#E2E8F0',
  },
  statusBody: { flex: 1, gap: 6 },
  statusTitle: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
  statusText: { fontSize: 12, color: '#475569', lineHeight: 17 },
  waitingText: { fontSize: 12, fontWeight: '700', color: '#9A3412' },
  requestBtn: {
    alignSelf: 'flex-start',
    backgroundColor: colors.primary,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginTop: 4,
  },
  requestBtnText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  sectionLabel: {
    marginTop: 4,
    marginLeft: 4,
    fontSize: 12,
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  menuCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  menuItemBorder: {
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  menuIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dangerIconWrap: { backgroundColor: '#FEF2F2' },
  menuBody: { flex: 1, gap: 2 },
  menuLabel: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
  dangerLabel: { color: '#DC2626' },
  menuSub: { fontSize: 12, color: '#64748B' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 18,
    gap: 12,
  },
  modalTitle: { fontSize: 18, fontWeight: '800', color: '#0F172A' },
  modalSub: { fontSize: 13, color: '#64748B', lineHeight: 18 },
  passwordInputWithIcon: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 48,
    gap: 8,
  },
  passwordInput: { flex: 1, fontSize: 14, color: '#0F172A' },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 4 },
  cancelBtn: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: { fontSize: 14, fontWeight: '700', color: '#475569' },
  saveBtn: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtnDisabled: { opacity: 0.5 },
  saveBtnText: { fontSize: 14, fontWeight: '800', color: '#fff' },
});
