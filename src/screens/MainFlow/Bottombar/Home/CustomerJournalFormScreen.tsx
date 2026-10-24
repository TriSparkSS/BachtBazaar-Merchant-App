import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { launchImageLibrary } from 'react-native-image-picker';
import { compressPickedImageAssets, pickCompressedImage } from '../../../../helpers/imageCompression';
import { pick, types, isErrorWithCode, errorCodes } from '@react-native-documents/picker';
import { useNavigation, useRoute } from '@react-navigation/native';
import ScreenSafeArea from '../../../../components/ScreenSafeArea';
import DisplayableImage from '../../../../components/DisplayableImage';
import JournalImageViewer from '../../../../components/JournalImageViewer';
import JournalVoicePlayer from '../../../../components/JournalVoicePlayer';
import { colors } from '../../../../helpers/styles';
import { useAppContext } from '../../../../context/AppContext';
import { appAlert } from '../../../../services/dialogService';
import { fetchSubcategoriesRequest } from '../../../../services/merchantApi';
import { filterSubcategoriesForShop } from '../../../../helpers/shopCategoryUtils';
import { parseYmdDate, toLocalYmd } from '../../../../helpers/offerCalendarRules';
import {
  createCustomerJournalEntryRequest,
  fetchCustomerJournalEntryRequest,
  JournalPaymentStatus,
  updateCustomerJournalEntryRequest,
} from '../../../../services/customerJournalApi';
import {
  formatJournalVisitDateInput,
  JOURNAL_ACCENT,
  JOURNAL_BG,
  resolveJournalMediaUrl,
  resolveJournalShopId,
} from '../../../../helpers/customerJournalUtils';
import {
  formatDateLabel,
  getMonthGrid,
  normalizeDate,
} from './bannerFlow/bannerFlowUtils';
import { useJournalVoicePlayer } from '../../../../hooks/useJournalVoicePlayer';
import {
  cancelJournalVoiceRecording,
  ensureMicPermission,
  startJournalVoiceRecording,
  stopJournalVoicePlayback,
  stopJournalVoiceRecording,
} from '../../../../helpers/journalVoiceRecorder';

const PAYMENT_OPTIONS: JournalPaymentStatus[] = ['PAID', 'DUE', 'UPI', 'CASH'];
type PickMode = 'camera' | 'gallery';
type ServiceMode = 'category' | 'custom';

type RouteParams = {
  entryId?: string;
};

const CustomerJournalFormScreen = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { authToken, shopDraft, merchantProfileSnapshot, merchant, refreshMerchantProfile } = useAppContext();
  const entryId = (route.params as RouteParams | undefined)?.entryId;
  const isEdit = Boolean(entryId);

  const [customerName, setCustomerName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [serviceMode, setServiceMode] = useState<ServiceMode>('category');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [customService, setCustomService] = useState('');
  const [amountCharged, setAmountCharged] = useState('0');
  const [paymentStatus, setPaymentStatus] = useState<JournalPaymentStatus>('PAID');
  const [notes, setNotes] = useState('');
  const [visitDateValue, setVisitDateValue] = useState(() => normalizeDate(new Date()));
  const [showDateModal, setShowDateModal] = useState(false);
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const today = new Date();
    return new Date(today.getFullYear(), today.getMonth(), 1);
  });
  const [subcategoryOptions, setSubcategoryOptions] = useState<Array<{ id: string; label: string }>>([]);
  const [existingImages, setExistingImages] = useState<string[]>([]);
  const [newImageUris, setNewImageUris] = useState<string[]>([]);
  const [existingVoiceNote, setExistingVoiceNote] = useState('');
  const [newVoiceNoteUri, setNewVoiceNoteUri] = useState('');
  const [newVoiceNoteName, setNewVoiceNoteName] = useState('');
  const [isLoadingEntry, setIsLoadingEntry] = useState(Boolean(entryId));
  const [isSaving, setIsSaving] = useState(false);
  const [showRecordModal, setShowRecordModal] = useState(false);
  const [recordingMillis, setRecordingMillis] = useState(0);
  const [isRecording, setIsRecording] = useState(false);
  const [isStartingRecording, setIsStartingRecording] = useState(false);
  const [isStoppingRecording, setIsStoppingRecording] = useState(false);
  const [recordPreviewUri, setRecordPreviewUri] = useState('');
  const [viewerUri, setViewerUri] = useState('');
  const recordingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const previewVoice = useJournalVoicePlayer();

  const visitDate = useMemo(() => toLocalYmd(visitDateValue), [visitDateValue]);
  const calendarCells = useMemo(() => getMonthGrid(calendarMonth), [calendarMonth]);

  const [resolvedShopId, setResolvedShopId] = useState('');

  const shopId = useMemo(
    () => resolvedShopId || resolveJournalShopId(merchantProfileSnapshot, merchant),
    [resolvedShopId, merchantProfileSnapshot, merchant],
  );

  const recordingSeconds = Math.floor(recordingMillis / 1000);

  const clearRecordingTimer = () => {
    if (recordingTimerRef.current) {
      clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
  };

  useEffect(() => {
    if (!isRecording) {
      return undefined;
    }

    const startedAt = Date.now();
    const timer = setInterval(() => {
      setRecordingMillis(Date.now() - startedAt);
    }, 200);

    return () => clearInterval(timer);
  }, [isRecording]);

  useEffect(() => {
    return () => {
      clearRecordingTimer();
      stopJournalVoicePlayback().catch(() => {});
      cancelJournalVoiceRecording().catch(() => {});
    };
  }, []);

  const loadSubcategories = useCallback(async () => {
    if (!authToken || !shopDraft.categoryId) return;
    try {
      const response = await fetchSubcategoriesRequest(authToken, shopDraft.categoryId);
      const list = filterSubcategoriesForShop(response?.subcategories || [], shopDraft);
      setSubcategoryOptions(
        list.map((item) => ({
          id: item._id || '',
          label: item.label || item.name || item.value || 'Service',
        })),
      );
    } catch {
      setSubcategoryOptions([]);
    }
  }, [authToken, shopDraft]);

  const loadEntry = useCallback(async () => {
    if (!authToken || !entryId) return;
    setIsLoadingEntry(true);
    try {
      const response = await fetchCustomerJournalEntryRequest(authToken, entryId);
      const entry = response.data;
      const serviceLabel = entry.service?.trim() || (entry.items || [])[0]?.title || '';
      setCustomerName(entry.customerName || '');
      setPhoneNumber(entry.phoneNumber || '');
      if (serviceLabel && subcategoryOptions.some((option) => option.label === serviceLabel)) {
        setServiceMode('category');
        setSelectedCategory(serviceLabel);
        setCustomService('');
      } else if (serviceLabel) {
        setServiceMode('custom');
        setCustomService(serviceLabel);
        setSelectedCategory('');
      } else {
        setServiceMode('category');
        setSelectedCategory('');
        setCustomService('');
      }
      setAmountCharged(String(entry.amountCharged ?? 0));
      setPaymentStatus(entry.paymentStatus || 'PAID');
      setNotes(entry.notes || '');
      const parsedDate = parseYmdDate(formatJournalVisitDateInput(entry.visitDate)) || normalizeDate(new Date());
      setVisitDateValue(parsedDate);
      setCalendarMonth(new Date(parsedDate.getFullYear(), parsedDate.getMonth(), 1));
      setExistingImages(entry.images || []);
      setExistingVoiceNote(entry.voiceNote || '');
    } catch (error: any) {
      appAlert('Could not load entry', error?.message || 'Please try again.');
      navigation.goBack();
    } finally {
      setIsLoadingEntry(false);
    }
  }, [authToken, entryId, navigation, subcategoryOptions]);

  useEffect(() => {
    loadSubcategories();
  }, [loadSubcategories]);

  useEffect(() => {
    if (shopId || !authToken) return;
    refreshMerchantProfile().then((result) => {
      const profile = result?.response?.profile || result?.response?.data?.profile;
      const nextShopId = resolveJournalShopId(profile ? { shop: profile.shop } : null, merchant);
      if (nextShopId) {
        setResolvedShopId(nextShopId);
      }
    }).catch(() => {});
  }, [authToken, merchant, refreshMerchantProfile, shopId]);

  useEffect(() => {
    if (entryId) {
      loadEntry();
    }
  }, [entryId, loadEntry]);

  const switchServiceMode = (mode: ServiceMode) => {
    setServiceMode(mode);
    if (mode === 'category') {
      setCustomService('');
    } else {
      setSelectedCategory('');
    }
  };

  const selectCategory = (label: string) => {
    setSelectedCategory((prev) => (prev === label ? '' : label));
  };

  const openDatePicker = () => {
    setCalendarMonth(new Date(visitDateValue.getFullYear(), visitDateValue.getMonth(), 1));
    setShowDateModal(true);
  };

  const selectVisitDate = (date: Date) => {
    setVisitDateValue(normalizeDate(date));
    setShowDateModal(false);
  };

  const pickImage = async (mode: PickMode) => {
    if (mode === 'camera') {
      const picked = await pickCompressedImage('camera', `journal-${Date.now()}.jpg`);
      if (picked?.uri) {
        setNewImageUris((prev) => [...prev, picked.uri]);
      }
      return;
    }
    const result = await launchImageLibrary({
      mediaType: 'photo',
      selectionLimit: 5,
      quality: 0.9,
      saveToPhotos: false,
    });
    if (result.didCancel || !result.assets?.length) return;
    const compressed = await compressPickedImageAssets(result.assets, 'journal');
    const uris = compressed.map((item) => item.uri).filter(Boolean);
    setNewImageUris((prev) => [...prev, ...uris]);
  };

  const showPhotoOptions = () => {
    Alert.alert('Add Photo', 'Choose how you want to add a photo', [
      { text: 'Camera', onPress: () => pickImage('camera') },
      { text: 'Gallery', onPress: () => pickImage('gallery') },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const pickVoiceFromGallery = async () => {
    try {
      const [file] = await pick({
        type: [types.audio],
        allowMultiSelection: false,
      });
      if (file?.uri) {
        setNewVoiceNoteUri(file.uri);
        setNewVoiceNoteName(file.name || 'Voice note');
        setExistingVoiceNote('');
      }
    } catch (error) {
      if (isErrorWithCode(error) && error.code === errorCodes.OPERATION_CANCELED) {
        return;
      }
      appAlert('Voice note', 'Could not pick audio file.');
    }
  };

  const openRecordModal = async () => {
    const allowed = await ensureMicPermission();
    if (!allowed) {
      appAlert('Microphone permission', 'Allow microphone access to record voice notes.');
      return;
    }
    setShowRecordModal(true);
  };

  const showVoiceOptions = () => {
    Alert.alert('Voice Note', 'Record a new note or choose an existing audio file', [
      { text: 'Record Voice', onPress: () => openRecordModal() },
      { text: 'Choose from Gallery', onPress: () => pickVoiceFromGallery() },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const startRecording = async () => {
    if (isStartingRecording || isRecording) return;

    try {
      setIsStartingRecording(true);
      await previewVoice.stop();
      setRecordPreviewUri('');
      setRecordingMillis(0);
      await startJournalVoiceRecording((positionMs) => {
        setRecordingMillis(Math.max(positionMs, 0));
      });
      setIsRecording(true);
    } catch (error: any) {
      setIsRecording(false);
      setRecordingMillis(0);
      appAlert('Recording failed', error?.message || 'Could not start recording.');
    } finally {
      setIsStartingRecording(false);
    }
  };

  const stopRecording = async () => {
    if (isStoppingRecording) return;

    if (recordingMillis < 800) {
      appAlert('Keep recording', 'Please speak for at least 1 second, then stop.');
      return;
    }

    clearRecordingTimer();
    setIsRecording(false);
    setIsStoppingRecording(true);
    try {
      const uri = await stopJournalVoiceRecording();
      if (uri) {
        setRecordPreviewUri(uri);
      } else {
        appAlert('Recording failed', 'No audio was captured. Please try again.');
      }
    } catch (error: any) {
      appAlert('Recording failed', error?.message || 'Could not save recording.');
    } finally {
      setIsStoppingRecording(false);
    }
  };

  const confirmRecording = () => {
    if (!recordPreviewUri) return;
    setNewVoiceNoteUri(recordPreviewUri);
    setNewVoiceNoteName(`Recorded note (${formatRecordingTime(recordingSeconds)})`);
    setExistingVoiceNote('');
    setRecordPreviewUri('');
    setRecordingMillis(0);
    setShowRecordModal(false);
    previewVoice.stop();
  };

  const resetRecordingPreview = async () => {
    await previewVoice.stop();
    setRecordPreviewUri('');
    setRecordingMillis(0);
  };

  const cancelRecordingModal = async () => {
    clearRecordingTimer();
    setIsRecording(false);
    setRecordingMillis(0);
    setRecordPreviewUri('');
    await previewVoice.stop();
    await cancelJournalVoiceRecording();
    setShowRecordModal(false);
  };

  const removeExistingImage = (uri: string) => {
    setExistingImages((prev) => prev.filter((item) => item !== uri));
  };

  const removeNewImage = (uri: string) => {
    setNewImageUris((prev) => prev.filter((item) => item !== uri));
  };

  const validate = () => {
    if (!customerName.trim()) {
      appAlert('Missing info', 'Customer name is required.');
      return false;
    }
    const serviceValue = serviceMode === 'category' ? selectedCategory.trim() : customService.trim();
    if (!serviceValue) {
      appAlert('Missing info', serviceMode === 'category' ? 'Please select a category service.' : 'Please enter a custom service.');
      return false;
    }
    if (!shopId) {
      appAlert('Shop not found', 'Could not resolve your shop. Please reopen the app and try again.');
      return false;
    }
    const amount = Number(amountCharged);
    if (!Number.isFinite(amount) || amount < 0) {
      appAlert('Invalid amount', 'Please enter a valid amount.');
      return false;
    }
    return true;
  };

  const handleSave = async () => {
    if (!authToken || !validate()) return;
    setIsSaving(true);
    const serviceValue = serviceMode === 'category' ? selectedCategory.trim() : customService.trim();
    const payload = {
      customerName: customerName.trim(),
      phoneNumber: phoneNumber.trim(),
      amountCharged: Number(amountCharged),
      paymentStatus,
      notes,
      visitDate,
      shopId,
      service: serviceValue,
      items: serviceMode === 'category' ? serviceValue : undefined,
      imageUris: newImageUris,
      keepExistingImages: existingImages,
      voiceNoteUri: newVoiceNoteUri || null,
    };

    try {
      if (isEdit && entryId) {
        await updateCustomerJournalEntryRequest(authToken, entryId, payload);
      } else {
        await createCustomerJournalEntryRequest(authToken, payload);
      }
      navigation.goBack();
    } catch (error: any) {
      appAlert('Save failed', error?.message || 'Could not save journal entry.');
    } finally {
      setIsSaving(false);
    }
  };

  const formatRecordingTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${`${secs}`.padStart(2, '0')}`;
  };

  if (isLoadingEntry) {
    return (
      <ScreenSafeArea style={styles.safeArea}>
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color={JOURNAL_ACCENT} />
        </View>
      </ScreenSafeArea>
    );
  }

  return (
    <ScreenSafeArea style={styles.safeArea}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
          <Text style={styles.cancelText}>Cancel</Text>
        </TouchableOpacity>
        <Text style={styles.topTitle}>{isEdit ? 'Edit Entry' : 'Add New Entry'}</Text>
        <TouchableOpacity onPress={handleSave} disabled={isSaving} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
          {isSaving ? (
            <ActivityIndicator size="small" color={JOURNAL_ACCENT} />
          ) : (
            <Text style={styles.saveText}>Save</Text>
          )}
        </TouchableOpacity>
      </View>

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Text style={styles.label}>
            Customer Name <Text style={styles.required}>*</Text>
          </Text>
          <TextInput
            value={customerName}
            onChangeText={setCustomerName}
            placeholder="Enter customer name"
            placeholderTextColor="#94A3B8"
            style={styles.input}
          />

          <Text style={styles.label}>Phone Number</Text>
          <TextInput
            value={phoneNumber}
            onChangeText={setPhoneNumber}
            placeholder="Optional"
            placeholderTextColor="#94A3B8"
            keyboardType="phone-pad"
            style={styles.input}
          />

          <Text style={styles.label}>Service Taken</Text>
          <View style={styles.modeRow}>
            <TouchableOpacity
              style={[styles.modeBtn, serviceMode === 'category' && styles.modeBtnActive]}
              onPress={() => switchServiceMode('category')}
            >
              <Text style={[styles.modeBtnText, serviceMode === 'category' && styles.modeBtnTextActive]}>Category</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.modeBtn, serviceMode === 'custom' && styles.modeBtnActive]}
              onPress={() => switchServiceMode('custom')}
            >
              <Text style={[styles.modeBtnText, serviceMode === 'custom' && styles.modeBtnTextActive]}>Custom</Text>
            </TouchableOpacity>
          </View>

          {serviceMode === 'category' ? (
            <View style={styles.chipWrap}>
              {subcategoryOptions.length ? (
                subcategoryOptions.map((option) => {
                  const active = selectedCategory === option.label;
                  return (
                    <TouchableOpacity
                      key={option.id}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() => selectCategory(option.label)}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>{option.label}</Text>
                    </TouchableOpacity>
                  );
                })
              ) : (
                <Text style={styles.helperText}>No shop categories found. Use Custom instead.</Text>
              )}
            </View>
          ) : (
            <TextInput
              value={customService}
              onChangeText={setCustomService}
              placeholder="Type custom service"
              placeholderTextColor="#94A3B8"
              style={styles.input}
            />
          )}

          <Text style={styles.label}>
            Amount Charged <Text style={styles.required}>*</Text>
          </Text>
          <View style={styles.amountRow}>
            <Text style={styles.currencyPrefix}>₹</Text>
            <TextInput
              value={amountCharged}
              onChangeText={setAmountCharged}
              keyboardType="numeric"
              style={[styles.input, styles.amountInput]}
            />
          </View>

          <Text style={styles.label}>Payment Status</Text>
          <View style={styles.chipWrap}>
            {PAYMENT_OPTIONS.map((option) => {
              const active = paymentStatus === option;
              return (
                <TouchableOpacity
                  key={option}
                  style={[styles.chip, active && styles.chipActive, active && option === 'PAID' && styles.chipPaid]}
                  onPress={() => setPaymentStatus(option)}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>
                    {option === 'UPI' ? 'UPI' : option.charAt(0) + option.slice(1).toLowerCase()}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={styles.label}>Notes</Text>
          <TextInput
            value={notes}
            onChangeText={setNotes}
            placeholder="e.g. ₹20 baaki, bola agle baar facial free dena."
            placeholderTextColor="#94A3B8"
            style={[styles.input, styles.notesInput]}
            multiline
            textAlignVertical="top"
          />

          <Text style={styles.label}>Visit Date</Text>
          <TouchableOpacity style={styles.datePickBtn} activeOpacity={0.85} onPress={openDatePicker}>
            <MaterialCommunityIcons name="calendar-month-outline" size={20} color={JOURNAL_ACCENT} />
            <Text style={styles.datePickText}>{formatDateLabel(visitDateValue)}</Text>
            <MaterialCommunityIcons name="chevron-down" size={20} color="#94A3B8" />
          </TouchableOpacity>

          <View style={styles.mediaRow}>
            <TouchableOpacity style={[styles.mediaBtn, styles.mediaBtnHalf]} activeOpacity={0.85} onPress={showVoiceOptions}>
              <MaterialCommunityIcons name="microphone" size={20} color={JOURNAL_ACCENT} />
              <Text style={styles.mediaBtnText}>Voice Note</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.mediaBtn, styles.mediaBtnHalf]} activeOpacity={0.85} onPress={showPhotoOptions}>
              <MaterialCommunityIcons name="camera" size={20} color={JOURNAL_ACCENT} />
              <Text style={styles.mediaBtnText}>Add Photo</Text>
            </TouchableOpacity>
          </View>

          {(existingVoiceNote || newVoiceNoteUri) && (
            <JournalVoicePlayer
              uri={newVoiceNoteUri || resolveJournalMediaUrl(existingVoiceNote)}
              label={newVoiceNoteName || 'Existing voice note'}
              onRemove={() => {
                setExistingVoiceNote('');
                setNewVoiceNoteUri('');
                setNewVoiceNoteName('');
              }}
            />
          )}

          {(existingImages.length > 0 || newImageUris.length > 0) && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.imagePreviewRow}>
              {existingImages.map((uri) => {
                const displayUri = resolveJournalMediaUrl(uri);
                return (
                  <View key={uri} style={styles.imagePreviewWrap}>
                    <TouchableOpacity activeOpacity={0.9} onPress={() => setViewerUri(displayUri)}>
                      <DisplayableImage uri={displayUri} style={styles.imagePreview} />
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.removeImageBtn} onPress={() => removeExistingImage(uri)}>
                      <MaterialCommunityIcons name="close" size={14} color={colors.white} />
                    </TouchableOpacity>
                  </View>
                );
              })}
              {newImageUris.map((uri) => (
                <View key={uri} style={styles.imagePreviewWrap}>
                  <TouchableOpacity activeOpacity={0.9} onPress={() => setViewerUri(uri)}>
                    <DisplayableImage uri={uri} style={styles.imagePreview} />
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.removeImageBtn} onPress={() => removeNewImage(uri)}>
                    <MaterialCommunityIcons name="close" size={14} color={colors.white} />
                  </TouchableOpacity>
                </View>
              ))}
            </ScrollView>
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      <Modal visible={showDateModal} transparent animationType="fade" onRequestClose={() => setShowDateModal(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.calendarHeader}>
              <TouchableOpacity
                style={styles.calendarNavBtn}
                onPress={() => setCalendarMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1))}
              >
                <MaterialCommunityIcons name="chevron-left" size={20} color="#334155" />
              </TouchableOpacity>
              <Text style={styles.calendarTitle}>
                {calendarMonth.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}
              </Text>
              <TouchableOpacity
                style={styles.calendarNavBtn}
                onPress={() => setCalendarMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1))}
              >
                <MaterialCommunityIcons name="chevron-right" size={20} color="#334155" />
              </TouchableOpacity>
            </View>

            <View style={styles.weekRow}>
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => (
                <Text key={day} style={styles.weekText}>{day}</Text>
              ))}
            </View>

            <View style={styles.calendarGrid}>
              {calendarCells.map((cell, index) => {
                if (!cell) {
                  return <View style={styles.calendarCellEmpty} key={`empty-${index}`} />;
                }
                const selected = normalizeDate(cell).getTime() === visitDateValue.getTime();
                return (
                  <TouchableOpacity
                    key={cell.toISOString()}
                    style={[styles.calendarCell, selected && styles.calendarCellSelected]}
                    onPress={() => selectVisitDate(cell)}
                  >
                    <Text style={[styles.calendarCellText, selected && styles.calendarCellTextSelected]}>
                      {cell.getDate()}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={showRecordModal} transparent animationType="fade" onRequestClose={cancelRecordingModal}>
        <View style={styles.modalBackdrop}>
          <View style={styles.recordCard}>
            <Text style={styles.recordTitle}>
              {isStartingRecording
                ? 'Starting...'
                : isRecording
                  ? 'Recording...'
                  : recordPreviewUri
                    ? 'Preview Voice Note'
                    : 'Record Voice Note'}
            </Text>
            <Text style={styles.recordTimer}>
              {recordPreviewUri && previewVoice.isPlayingUri(recordPreviewUri)
                ? previewVoice.progressLabel
                : formatRecordingTime(recordingSeconds)}
            </Text>
            {isRecording ? (
              <Text style={styles.recordHint}>Speak for 1+ seconds, then tap Stop.</Text>
            ) : null}

            {recordPreviewUri ? (
              <TouchableOpacity
                style={styles.previewPlayBtn}
                activeOpacity={0.85}
                onPress={() => previewVoice.play(recordPreviewUri)}
              >
                <MaterialCommunityIcons
                  name={previewVoice.isPlayingUri(recordPreviewUri) ? 'pause-circle' : 'play-circle'}
                  size={42}
                  color={JOURNAL_ACCENT}
                />
                <Text style={styles.previewPlayText}>
                  {previewVoice.isPlayingUri(recordPreviewUri) ? 'Pause preview' : 'Play preview'}
                </Text>
              </TouchableOpacity>
            ) : null}

            <View style={styles.recordActions}>
              {!isRecording && !recordPreviewUri ? (
                <TouchableOpacity
                  style={[styles.recordStartBtn, isStartingRecording && styles.recordStartBtnDisabled]}
                  activeOpacity={0.85}
                  disabled={isStartingRecording}
                  onPress={startRecording}
                >
                  {isStartingRecording ? (
                    <ActivityIndicator size="small" color={colors.white} />
                  ) : (
                    <MaterialCommunityIcons name="microphone" size={22} color={colors.white} />
                  )}
                  <Text style={styles.recordStartText}>
                    {isStartingRecording ? 'Starting...' : 'Start Recording'}
                  </Text>
                </TouchableOpacity>
              ) : null}

              {isRecording ? (
                <TouchableOpacity
                  style={[styles.recordStopBtn, (recordingMillis < 800 || isStoppingRecording) && styles.recordStopBtnDisabled]}
                  activeOpacity={0.85}
                  disabled={recordingMillis < 800 || isStoppingRecording}
                  onPress={stopRecording}
                >
                  {isStoppingRecording ? (
                    <ActivityIndicator size="small" color={colors.white} />
                  ) : (
                    <MaterialCommunityIcons name="stop-circle-outline" size={22} color={colors.white} />
                  )}
                  <Text style={styles.recordStartText}>
                    {isStoppingRecording ? 'Saving...' : 'Stop Recording'}
                  </Text>
                </TouchableOpacity>
              ) : null}

              {recordPreviewUri ? (
                <>
                  <TouchableOpacity style={styles.recordStartBtn} onPress={confirmRecording}>
                    <MaterialCommunityIcons name="check-circle-outline" size={22} color={colors.white} />
                    <Text style={styles.recordStartText}>Use This Recording</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.recordAgainBtn} onPress={resetRecordingPreview}>
                    <Text style={styles.recordAgainText}>Record Again</Text>
                  </TouchableOpacity>
                </>
              ) : null}

              <TouchableOpacity style={styles.recordCancelBtn} onPress={cancelRecordingModal}>
                <Text style={styles.recordCancelText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <JournalImageViewer visible={Boolean(viewerUri)} uri={viewerUri} onClose={() => setViewerUri('')} />
    </ScreenSafeArea>
  );
};

export default CustomerJournalFormScreen;

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: JOURNAL_BG,
  },
  flex: {
    flex: 1,
  },
  loadingWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1E7C8',
    backgroundColor: JOURNAL_BG,
  },
  cancelText: {
    fontSize: 15,
    color: '#64748B',
  },
  topTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  saveText: {
    fontSize: 15,
    fontWeight: '700',
    color: JOURNAL_ACCENT,
  },
  content: {
    padding: 16,
    paddingBottom: 32,
  },
  label: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 8,
    marginTop: 4,
  },
  required: {
    color: colors.red,
  },
  input: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    color: '#0F172A',
    marginBottom: 12,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 10,
  },
  chip: {
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  chipActive: {
    backgroundColor: '#FFF7ED',
    borderColor: JOURNAL_ACCENT,
  },
  chipPaid: {
    backgroundColor: '#DCFCE7',
    borderColor: '#86EFAC',
  },
  chipText: {
    fontSize: 13,
    color: '#475569',
    fontWeight: '600',
  },
  chipTextActive: {
    color: JOURNAL_ACCENT,
  },
  modeRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  modeBtn: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  modeBtnActive: {
    backgroundColor: '#FFF7ED',
    borderColor: JOURNAL_ACCENT,
  },
  modeBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#64748B',
  },
  modeBtnTextActive: {
    color: JOURNAL_ACCENT,
  },
  helperText: {
    fontSize: 13,
    color: '#64748B',
    marginBottom: 8,
  },
  customServiceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  customServiceInput: {
    flex: 1,
    marginBottom: 0,
  },
  addServiceBtn: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: JOURNAL_ACCENT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  amountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  currencyPrefix: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
    marginRight: 8,
  },
  amountInput: {
    flex: 1,
    marginBottom: 0,
  },
  notesInput: {
    minHeight: 96,
  },
  datePickBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
    marginBottom: 12,
  },
  datePickText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
    color: '#0F172A',
  },
  mediaRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
    marginBottom: 10,
  },
  mediaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: '#F1E7C8',
    borderRadius: 14,
    paddingVertical: 14,
  },
  mediaBtnHalf: {
    flex: 1,
  },
  mediaBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#334155',
  },
  attachmentChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFF7ED',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 10,
  },
  attachmentText: {
    flex: 1,
    fontSize: 13,
    color: '#334155',
  },
  imagePreviewRow: {
    gap: 10,
    paddingBottom: 8,
  },
  imagePreviewWrap: {
    position: 'relative',
  },
  imagePreview: {
    width: 88,
    height: 88,
    borderRadius: 12,
    backgroundColor: '#E2E8F0',
  },
  removeImageBtn: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.35)',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  modalCard: {
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: 16,
  },
  calendarHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  calendarNavBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F8FAFC',
  },
  calendarTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  weekRow: {
    flexDirection: 'row',
    marginBottom: 8,
  },
  weekText: {
    flex: 1,
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '700',
    color: '#94A3B8',
  },
  calendarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  calendarCellEmpty: {
    width: `${100 / 7}%`,
    aspectRatio: 1,
  },
  calendarCell: {
    width: `${100 / 7}%`,
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
  },
  calendarCellSelected: {
    backgroundColor: JOURNAL_ACCENT,
  },
  calendarCellText: {
    fontSize: 14,
    color: '#334155',
    fontWeight: '600',
  },
  calendarCellTextSelected: {
    color: colors.white,
  },
  recordCard: {
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
  },
  recordTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
  },
  recordTimer: {
    marginTop: 16,
    fontSize: 32,
    fontWeight: '800',
    color: JOURNAL_ACCENT,
  },
  recordHint: {
    marginTop: 8,
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
  },
  previewPlayBtn: {
    marginTop: 18,
    alignItems: 'center',
    gap: 8,
  },
  previewPlayText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#334155',
  },
  recordActions: {
    width: '100%',
    marginTop: 20,
    gap: 10,
  },
  recordStartBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: JOURNAL_ACCENT,
    borderRadius: 12,
    paddingVertical: 14,
  },
  recordStartBtnDisabled: {
    opacity: 0.7,
  },
  recordStopBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.red,
    borderRadius: 12,
    paddingVertical: 14,
  },
  recordStopBtnDisabled: {
    opacity: 0.45,
  },
  recordAgainBtn: {
    alignItems: 'center',
    paddingVertical: 10,
  },
  recordAgainText: {
    color: JOURNAL_ACCENT,
    fontSize: 14,
    fontWeight: '700',
  },
  recordStartText: {
    color: colors.white,
    fontSize: 15,
    fontWeight: '700',
  },
  recordCancelBtn: {
    alignItems: 'center',
    paddingVertical: 10,
  },
  recordCancelText: {
    color: '#64748B',
    fontSize: 14,
    fontWeight: '600',
  },
});
