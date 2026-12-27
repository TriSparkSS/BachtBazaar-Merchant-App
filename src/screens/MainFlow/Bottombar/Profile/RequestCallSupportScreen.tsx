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
import { useNavigation } from '@react-navigation/native';
import ScreenSafeArea from '../../../../components/ScreenSafeArea';
import ScreenHeader from '../../../../components/ScreenHeader';
import ScreenFooter from '../../../../components/ScreenFooter';
import { useStickyFooterScrollPadding } from '../../../../helpers/safeArea';
import { colors } from '../../../../helpers/styles';
import { useAppContext } from '../../../../context/AppContext';
import { appAlert } from '../../../../services/dialogService';
import { submitMerchantCallbackRequest } from '../../../../services/supportApi';
import {
  clearFieldError,
  formatMissingFieldsAlert,
  FORM_VALIDATION_COLORS,
  validateFieldChecks,
} from '../../../../helpers/formValidationUtils';
import { MERCHANT_SUPPORT, openSupportCall } from '../../../../config/supportContact';

const PREFERRED_TIME_SLOTS = [
  '9:00 AM - 11:00 AM',
  '11:00 AM - 1:00 PM',
  '1:00 PM - 3:00 PM',
  '3:00 PM - 5:00 PM',
  '5:00 PM - 7:00 PM',
];

const INDIAN_PHONE_REGEX = /^[6-9]\d{9}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type FieldProps = {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  keyboardType?: 'default' | 'email-address' | 'phone-pad';
  multiline?: boolean;
  hasError?: boolean;
  errorMessage?: string;
};

const Field = ({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType = 'default',
  multiline,
  hasError,
  errorMessage,
}: FieldProps) => (
  <View style={styles.fieldWrap}>
    <Text style={styles.fieldLabel}>{label}</Text>
    <TextInput
      style={[
        styles.input,
        multiline && styles.inputMultiline,
        hasError && { borderColor: FORM_VALIDATION_COLORS.errorBorder },
      ]}
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor="#94A3B8"
      keyboardType={keyboardType}
      multiline={multiline}
      textAlignVertical={multiline ? 'top' : 'center'}
      autoCapitalize={keyboardType === 'email-address' ? 'none' : 'sentences'}
    />
    {hasError && errorMessage ? <Text style={styles.errorText}>{errorMessage}</Text> : null}
  </View>
);

const RequestCallSupportScreen = () => {
  const navigation = useNavigation<any>();
  const { authToken, merchant } = useAppContext();
  const scrollBottomPadding = useStickyFooterScrollPadding();

  const initialContact = useMemo(
    () => ({
      name: String(merchant?.name || '').trim(),
      phone: String(merchant?.phone || '')
        .replace(/\D/g, '')
        .slice(-10),
      email: String(merchant?.email || '').trim(),
    }),
    [merchant?.email, merchant?.name, merchant?.phone],
  );

  const [contactName, setContactName] = useState(initialContact.name);
  const [contactPhone, setContactPhone] = useState(initialContact.phone);
  const [contactEmail, setContactEmail] = useState(initialContact.email);
  const [topic, setTopic] = useState('');
  const [message, setMessage] = useState('');
  const [preferredCallTime, setPreferredCallTime] = useState(PREFERRED_TIME_SLOTS[1]);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const submit = async () => {
    if (!authToken) {
      appAlert('Session expired', 'Please login again to request a callback.');
      return;
    }

    const phoneDigits = contactPhone.replace(/\D/g, '').slice(-10);
    const validation = validateFieldChecks([
      { key: 'contactName', label: 'Contact name', valid: Boolean(contactName.trim()) },
      {
        key: 'contactPhone',
        label: 'Contact phone',
        valid: INDIAN_PHONE_REGEX.test(phoneDigits),
        message: 'Enter a valid 10-digit mobile number',
      },
      {
        key: 'contactEmail',
        label: 'Contact email',
        valid: EMAIL_REGEX.test(contactEmail.trim()),
        message: 'Enter a valid email address',
      },
      { key: 'topic', label: 'Topic', valid: Boolean(topic.trim()) },
      { key: 'message', label: 'Message', valid: Boolean(message.trim()) },
      { key: 'preferredCallTime', label: 'Preferred call time', valid: Boolean(preferredCallTime.trim()) },
    ]);

    if (!validation.isValid) {
      setFieldErrors(validation.errors);
      appAlert('Missing details', formatMissingFieldsAlert(validation.missingLabels));
      return;
    }

    setFieldErrors({});

    try {
      setIsSubmitting(true);
      const response = await submitMerchantCallbackRequest(authToken, {
        contactName: contactName.trim(),
        contactPhone: phoneDigits,
        contactEmail: contactEmail.trim(),
        topic: topic.trim(),
        message: message.trim(),
        preferredCallTime: preferredCallTime.trim(),
      });

      appAlert(
        'Request sent',
        response.message || 'Our support team will call you during your preferred time.',
        [{ text: 'OK', onPress: () => navigation.goBack() }],
      );
    } catch (error: any) {
      appAlert('Request failed', error?.message || 'Unable to submit your callback request. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <ScreenSafeArea style={styles.container} edges={['top']}>
      <ScreenHeader title="Request a call" subtitle="Share your details and we will call you back" />

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: scrollBottomPadding }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.heroCard}>
            <MaterialCommunityIcons name="phone-in-talk-outline" size={26} color={colors.primary} />
            <View style={styles.heroBody}>
              <Text style={styles.heroTitle}>Callback support</Text>
              <Text style={styles.heroSub}>
                Describe what you need help with. A NearEt Merchant specialist will reach you at the time you choose.
              </Text>
            </View>
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Your contact details</Text>
            <Field
              label="Contact name *"
              value={contactName}
              onChangeText={(text) => {
                setContactName(text);
                setFieldErrors((prev) => clearFieldError(prev, 'contactName'));
              }}
              placeholder="Harman Deep"
              hasError={Boolean(fieldErrors.contactName)}
              errorMessage={fieldErrors.contactName}
            />
            <Field
              label="Contact phone *"
              value={contactPhone}
              onChangeText={(text) => {
                setContactPhone(text.replace(/\D/g, '').slice(0, 10));
                setFieldErrors((prev) => clearFieldError(prev, 'contactPhone'));
              }}
              placeholder="9812345678"
              keyboardType="phone-pad"
              hasError={Boolean(fieldErrors.contactPhone)}
              errorMessage={fieldErrors.contactPhone}
            />
            <Field
              label="Contact email *"
              value={contactEmail}
              onChangeText={(text) => {
                setContactEmail(text);
                setFieldErrors((prev) => clearFieldError(prev, 'contactEmail'));
              }}
              placeholder="harman@storetech.com"
              keyboardType="email-address"
              hasError={Boolean(fieldErrors.contactEmail)}
              errorMessage={fieldErrors.contactEmail}
            />
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>What do you need help with?</Text>
            <Field
              label="Topic *"
              value={topic}
              onChangeText={(text) => {
                setTopic(text);
                setFieldErrors((prev) => clearFieldError(prev, 'topic'));
              }}
              placeholder="Weekly payout reconciliation and GST invoicing"
              hasError={Boolean(fieldErrors.topic)}
              errorMessage={fieldErrors.topic}
            />
            <Field
              label="Message *"
              value={message}
              onChangeText={(text) => {
                setMessage(text);
                setFieldErrors((prev) => clearFieldError(prev, 'message'));
              }}
              placeholder="Need clarification on settlement cycle and TDS calculation."
              multiline
              hasError={Boolean(fieldErrors.message)}
              errorMessage={fieldErrors.message}
            />
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Preferred call time *</Text>
            <View style={styles.slotGrid}>
              {PREFERRED_TIME_SLOTS.map((slot) => {
                const active = preferredCallTime === slot;
                return (
                  <TouchableOpacity
                    key={slot}
                    style={[styles.slotChip, active && styles.slotChipActive]}
                    onPress={() => {
                      setPreferredCallTime(slot);
                      setFieldErrors((prev) => clearFieldError(prev, 'preferredCallTime'));
                    }}
                  >
                    <Text style={[styles.slotChipText, active && styles.slotChipTextActive]}>{slot}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <Field
              label="Or enter a custom window"
              value={preferredCallTime}
              onChangeText={(text) => {
                setPreferredCallTime(text);
                setFieldErrors((prev) => clearFieldError(prev, 'preferredCallTime'));
              }}
              placeholder="11:00 AM - 1:00 PM"
              hasError={Boolean(fieldErrors.preferredCallTime)}
              errorMessage={fieldErrors.preferredCallTime}
            />
          </View>

       
        </ScrollView>

        <ScreenFooter>
          <TouchableOpacity
            style={[styles.submitBtn, isSubmitting && styles.submitBtnDisabled]}
            onPress={submit}
            disabled={isSubmitting}
          >
            {isSubmitting ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <>
                <MaterialCommunityIcons name="phone-forward-outline" size={20} color="#fff" />
                <Text style={styles.submitBtnText}>Send call request</Text>
              </>
            )}
          </TouchableOpacity>
        </ScreenFooter>
      </KeyboardAvoidingView>
    </ScreenSafeArea>
  );
};

export default RequestCallSupportScreen;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  flex: { flex: 1 },
  content: { padding: 14, gap: 12 },
  heroCard: {
    flexDirection: 'row',
    gap: 12,
    backgroundColor: '#fff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
    alignItems: 'center',
  },
  heroBody: { flex: 1, gap: 4 },
  heroTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
  heroSub: { fontSize: 13, color: '#64748B', lineHeight: 18 },
  card: {
    backgroundColor: '#fff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
    gap: 4,
  },
  sectionTitle: { fontSize: 14, fontWeight: '800', color: '#0F172A', marginBottom: 8 },
  fieldWrap: { marginBottom: 12 },
  fieldLabel: { fontSize: 12, fontWeight: '700', color: '#475569', marginBottom: 6 },
  input: {
    minHeight: 46,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 14,
    color: '#0F172A',
    backgroundColor: '#F8FAFC',
  },
  inputMultiline: { minHeight: 100, paddingTop: 12, paddingBottom: 12 },
  errorText: { marginTop: 4, fontSize: 12, color: FORM_VALIDATION_COLORS.errorText, fontWeight: '600' },
  slotGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  slotChip: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
  },
  slotChipActive: { borderColor: colors.primary, backgroundColor: '#EFF6FF' },
  slotChipText: { fontSize: 12, fontWeight: '600', color: '#64748B' },
  slotChipTextActive: { color: colors.primary },
  instantCallRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  instantCallText: { flex: 1, fontSize: 13, fontWeight: '600', color: '#1D4ED8' },
  submitBtn: {
    height: 50,
    borderRadius: 12,
    backgroundColor: colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  submitBtnDisabled: { opacity: 0.7 },
  submitBtnText: { color: '#fff', fontSize: 15, fontWeight: '800' },
});
