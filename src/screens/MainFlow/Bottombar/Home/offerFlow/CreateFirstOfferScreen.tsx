import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import ScreenSafeArea from '../../../../../components/ScreenSafeArea';
import OfferPublishResultModal from '../../../../../components/OfferPublishResultModal';
import { colors } from '../../../../../helpers/styles';
import { formatRupee } from '../../../../../helpers/currency';
import { pickOfferSquareImageOrNull, squareOfferImageFromUri } from '../../../../../helpers/pickOfferSquareImage';
import { openOfferCamera } from '../../../../../helpers/offerCameraSession';
import { resolveStoreCoordinates } from '../../../../../helpers/deviceLocation';
import { toAbsoluteMediaUrl } from '../../../../../helpers/mediaUrl';
import { useAppContext } from '../../../../../context/AppContext';
import { useCatalogWording } from '../../../../../helpers/useCatalogWording';
import { appAlert } from '../../../../../services/dialogService';
import { createMerchantOfferRequest, MerchantOfferType } from '../../../../../services/merchantApi';
import { TermsBulletField, TermsBulletList } from '../../../../../components/TermsBulletField';
import { withTermBullets } from '../../../../../helpers/termsBullets';
import { formatDateLabel, getMonthGrid, normalizeDate, toApiDate } from '../bannerFlow/bannerFlowUtils';
import type { CatalogPickerResult } from './OfferCatalogPickerScreen';

const DEFAULT_TERMS = 'One offer per customer\nTill stock lasts';
const MAX_OFFER_DAYS = 7;

const addDays = (date: Date, days: number) => {
  const next = normalizeDate(date);
  next.setDate(next.getDate() + days);
  return next;
};

type DateTarget = 'start' | 'end';

const parseAmount = (value: string) => Number(value.replace(/[^0-9.]/g, ''));

const CreateFirstOfferScreen = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { authToken, shopDraft } = useAppContext();
  const { w } = useCatalogWording();
  const offerType = route.params?.offerType as MerchantOfferType | undefined;

  const [step, setStep] = useState<1 | 2>(1);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [normalPrice, setNormalPrice] = useState('');
  const [offerPrice, setOfferPrice] = useState('');
  const [product, setProduct] = useState<CatalogPickerResult | null>(null);
  const [customImage, setCustomImage] = useState<{ uri: string; name?: string; type?: string } | null>(null);
  const [catalogImage, setCatalogImage] = useState<{ uri: string; name?: string; type?: string } | null>(null);
  const customImageRef = useRef(false);
  const [termsEnabled, setTermsEnabled] = useState(true);
  const [terms, setTerms] = useState(() => withTermBullets(DEFAULT_TERMS));
  const [startDate, setStartDate] = useState<Date | null>(() => normalizeDate(new Date()));
  const [endDate, setEndDate] = useState<Date | null>(() => addDays(new Date(), MAX_OFFER_DAYS));
  const [dateTarget, setDateTarget] = useState<DateTarget>('start');
  const [showDateModal, setShowDateModal] = useState(false);
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [publishVisible, setPublishVisible] = useState(false);
  const [publishPending, setPublishPending] = useState(false);

  const today = useMemo(() => normalizeDate(new Date()), []);
  const calendarCells = useMemo(() => getMonthGrid(calendarMonth), [calendarMonth]);

  const amounts = useMemo(() => {
    const normal = parseAmount(normalPrice);
    const offer = parseAmount(offerPrice);
    if (!Number.isFinite(normal) || !Number.isFinite(offer) || normal <= 0 || offer < 0 || offer >= normal) {
      return null;
    }
    const saved = Math.round((normal - offer) * 100) / 100;
    const percent = Math.round((saved / normal) * 100);
    return { normal, offer, saved, percent };
  }, [normalPrice, offerPrice]);

  const imageUri =
    customImage?.uri ||
    catalogImage?.uri ||
    (product?.thumbnail ? toAbsoluteMediaUrl(product.thumbnail) || product.thumbnail : '');
  const isCustomImage = Boolean(customImage?.uri);
  const dayCount = startDate && endDate
    ? Math.max(1, Math.round((normalizeDate(endDate).getTime() - normalizeDate(startDate).getTime()) / 86400000) + 1)
    : 0;

  const openDatePicker = (target: DateTarget) => {
    setDateTarget(target);
    const anchor = target === 'end' ? endDate : startDate;
    const base = anchor ?? today;
    setCalendarMonth(new Date(base.getFullYear(), base.getMonth(), 1));
    setShowDateModal(true);
  };

  const selectDate = (date: Date) => {
    const picked = normalizeDate(date);
    if (picked < today) {
      appAlert('Invalid date', 'Please choose today or a future date.');
      return;
    }
    if (dateTarget === 'start') {
      setStartDate(picked);
      const maxEnd = addDays(picked, MAX_OFFER_DAYS);
      setEndDate((current) => {
        if (!current || normalizeDate(current) < picked) return maxEnd;
        if (normalizeDate(current) > maxEnd) return maxEnd;
        return current;
      });
    } else {
      const start = normalizeDate(startDate || today);
      if (picked < start) {
        appAlert('Invalid end date', 'End date cannot be earlier than the start date.');
        return;
      }
      if (picked > addDays(start, MAX_OFFER_DAYS)) {
        appAlert('7 days only', 'This offer can run for 7 days only. Choose an end date within 7 days of the start date.');
        return;
      }
      setEndDate(picked);
    }
    setShowDateModal(false);
  };

  const pickPhoto = async (source: 'camera' | 'gallery') => {
    try {
      const file = source === 'camera'
        ? await openOfferCamera(navigation, 'offer-thumbnail.jpg')
        : await pickOfferSquareImageOrNull(source, 'offer-thumbnail.jpg');
      if (!file?.uri) return;
      customImageRef.current = true;
      setCustomImage(file);
      setCatalogImage(null);
    } catch (error: any) {
      appAlert('Photo failed', error?.message || 'Unable to use this photo.');
    }
  };

  const choosePhoto = () => {
    appAlert(w('Take product photo'), 'Camera and gallery photos are cropped to 1:1 and reviewed before the offer goes live.', [
      { text: 'Camera', onPress: () => pickPhoto('camera') },
      { text: 'Gallery', onPress: () => pickPhoto('gallery') },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const openCatalog = () => {
    navigation.navigate('OfferCatalogPickerScreen', {
      title: 'Select Item',
      selectedId: product?.id,
      onSelect: async (result: CatalogPickerResult) => {
        const id = String(result?.id || '').trim();
        if (!id) return;
        const selling = Number(result.sellingPrice ?? result.price);
        const offer = Number(result.offerPrice ?? result.sellingPrice ?? result.price);
        if (Number.isFinite(selling) && selling >= 0) setNormalPrice(String(selling));
        if (Number.isFinite(offer) && offer >= 0) setOfferPrice(String(offer));
        let thumbnail = result.thumbnail;
        if (!customImageRef.current) {
          setCustomImage(null);
          if (result.thumbnail) {
            try {
              const source = toAbsoluteMediaUrl(result.thumbnail) || result.thumbnail;
              const square = await squareOfferImageFromUri(source, 'offer-thumbnail.jpg');
              if (square?.uri) {
                thumbnail = square.uri;
                setCatalogImage(square);
              } else {
                thumbnail = undefined;
                setCatalogImage(null);
              }
            } catch {
              thumbnail = undefined;
              setCatalogImage(null);
            }
          } else {
            setCatalogImage(null);
          }
        }
        setProduct({ ...result, id, kind: result.kind || 'product', thumbnail });
      },
    });
  };

  const goPreview = () => {
    if (!title.trim()) {
      appAlert('Title required', 'Please enter an offer title.');
      return;
    }
    if (!amounts) {
      appAlert('Price required', 'Enter a normal price and a lower offer price.');
      return;
    }
    if (!startDate || !endDate) {
      appAlert('Validity required', 'Select a start date and an end date.');
      return;
    }
    if (!imageUri) {
      appAlert('Photo required', 'Add a 1:1 photo, or select an item that already has a photo.');
      return;
    }
    setStep(2);
  };

  const publish = async () => {
    if (!authToken || !offerType?._id || !amounts || !startDate || !endDate || !imageUri || isSubmitting) {
      return;
    }
    const coords = resolveStoreCoordinates({
      latitude: shopDraft.latitude,
      longitude: shopDraft.longitude,
    });
    if (!coords) {
      appAlert('Shop location required', 'Update your shop location in profile before publishing this offer.');
      return;
    }

    const detail = description.trim() || `Get ${formatRupee(amounts.saved)} off${product?.name ? ` on ${product.name}` : ''}.`;
    try {
      setIsSubmitting(true);
      const response = await createMerchantOfferRequest({
        token: authToken,
        thumbnail: customImage || catalogImage || { uri: imageUri, name: 'offer-thumbnail.jpg', type: 'image/jpeg' },
        displayType: 'all',
        offerTypeId: offerType._id,
        title: title.trim(),
        description: detail,
        startDate: toApiDate(startDate),
        endDate: toApiDate(endDate),
        minimumPurchaseAmount: 0,
        discountPercentage: amounts.percent,
        discountValue: amounts.saved,
        numberOfWinners: 100,
        termsAndConditions: termsEnabled ? withTermBullets(terms) : undefined,
        latitude: coords.latitude,
        longitude: coords.longitude,
        productId: product?.id,
        productIds: product?.id ? [product.id] : undefined,
        categoryId: shopDraft.categoryId || undefined,
        isCustomImage,
        claimLimit: 100,
      });
      const approval = String(response.approval_status || response.data?.approval_status || '').toLowerCase();
      setPublishPending(isCustomImage || approval.includes('pend'));
      setPublishVisible(true);
    } catch (error: any) {
      appAlert('Publish failed', error?.message || 'Unable to create this offer.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const leaveScreen = () => {
    if (showDateModal) {
      setShowDateModal(false);
      return;
    }
    if (step === 2) {
      setStep(1);
      return;
    }
    navigation.goBack();
  };

  useFocusEffect(
    useCallback(() => {
      const onHardwareBackPress = () => {
        if (showDateModal) {
          setShowDateModal(false);
          return true;
        }
        if (step === 2) {
          setStep(1);
          return true;
        }
        return false;
      };
      const subscription = BackHandler.addEventListener('hardwareBackPress', onHardwareBackPress);
      return () => subscription.remove();
    }, [showDateModal, step]),
  );

  const resetForm = () => {
    setPublishVisible(false);
    setStep(1);
    setTitle('');
    setDescription('');
    setNormalPrice('');
    setOfferPrice('');
    setProduct(null);
    setCustomImage(null);
    setTerms(withTermBullets(DEFAULT_TERMS));
    const nextStart = normalizeDate(new Date());
    setStartDate(nextStart);
    setEndDate(addDays(nextStart, MAX_OFFER_DAYS));
  };

  return (
    <ScreenSafeArea style={styles.screen}>
      <View style={styles.blobLeft} />
      <View style={styles.blobRight} />
      <View style={styles.header}>
        <TouchableOpacity style={styles.iconBtn} onPress={leaveScreen}>
          <MaterialCommunityIcons name="arrow-left" size={22} color="#1E3A5F" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{step === 1 ? 'Create Offer' : 'Preview Offer'}</Text>
        <TouchableOpacity style={styles.helpBtn} onPress={() => navigation.navigate('HelpCenterScreen')}>
          <MaterialCommunityIcons name="help-circle-outline" size={16} color="#2563EB" />
          <Text style={styles.helpText}>Help</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.steps}>
        <View style={styles.stepItem}>
          <View style={[styles.stepDot, step === 1 && styles.stepDotOn]}>
            <Text style={[styles.stepNum, step === 1 && styles.stepNumOn]}>1</Text>
          </View>
          <Text style={[styles.stepLabel, step === 1 && styles.stepLabelOn]}>Details</Text>
        </View>
        <View style={styles.stepLine} />
        <View style={styles.stepItem}>
          <View style={[styles.stepDot, step === 2 && styles.stepDotOn]}>
            <Text style={[styles.stepNum, step === 2 && styles.stepNumOn]}>2</Text>
          </View>
          <Text style={[styles.stepLabel, step === 2 && styles.stepLabelOn]}>Preview</Text>
        </View>
      </View>

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {step === 1 ? (
            <>
              <Text style={styles.label}>Offer Title</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g., Special Weekend Deal"
                placeholderTextColor="#94A3B8"
                value={title}
                onChangeText={setTitle}
                maxLength={80}
              />

              <Text style={styles.label}>Select Item / Service (Optional)</Text>
              <View style={styles.itemRow}>
                <TouchableOpacity style={styles.itemPicker} onPress={openCatalog}>
                  <MaterialCommunityIcons name="format-list-bulleted" size={18} color="#64748B" />
                  <Text style={[styles.itemPickerText, product && styles.itemPickerTextOn]} numberOfLines={1}>
                    {product?.name || "Choose from 'Add Item' list"}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.cameraBtn} onPress={choosePhoto}>
                  <MaterialCommunityIcons name="camera-outline" size={18} color="#2563EB" />
                  <Text style={styles.cameraText}>Add Photo</Text>
                </TouchableOpacity>
              </View>
              {imageUri ? (
                <View style={styles.photoCard}>
                  <Image source={{ uri: imageUri }} style={styles.photoPreview} resizeMode="cover" />
                  <TouchableOpacity style={styles.changePhotoBtn} onPress={choosePhoto}>
                    <MaterialCommunityIcons name="camera-outline" size={14} color="#fff" />
                    <Text style={styles.changePhotoText}>Change photo</Text>
                  </TouchableOpacity>
                  <Text style={styles.photoHint}>
                    {isCustomImage ? '1:1 photo. You can change it anytime.' : 'Using the selected item photo in 1:1. You can change it.'}
                  </Text>
                </View>
              ) : null}

              <Text style={styles.label}>Description (Optional)</Text>
              <TextInput
                style={[styles.input, styles.area]}
                placeholder={w('e.g., Short details about terms or product features')}
                placeholderTextColor="#94A3B8"
                value={description}
                onChangeText={setDescription}
                multiline
                maxLength={240}
              />

              <View style={styles.priceRow}>
                <View style={styles.priceCol}>
                  <Text style={styles.label}>Normal Selling Price</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="e.g., ₹400"
                    placeholderTextColor="#94A3B8"
                    keyboardType="decimal-pad"
                    value={normalPrice}
                    onChangeText={setNormalPrice}
                  />
                </View>
                <View style={styles.priceCol}>
                  <Text style={styles.label}>Offer Selling Price</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="e.g., ₹200"
                    placeholderTextColor="#94A3B8"
                    keyboardType="decimal-pad"
                    value={offerPrice}
                    onChangeText={setOfferPrice}
                  />
                </View>
              </View>
              {amounts ? (
                <View style={styles.savePill}>
                  <MaterialCommunityIcons name="tag-outline" size={14} color="#15803D" />
                  <Text style={styles.saveText}>
                    Customer Saves {formatRupee(amounts.saved)} ({amounts.percent}% OFF)
                  </Text>
                </View>
              ) : null}

              <View style={styles.termsRow}>
                <Text style={styles.termsLabel}>Add Terms & Conditions</Text>
                <Switch
                  value={termsEnabled}
                  onValueChange={setTermsEnabled}
                  trackColor={{ false: '#CBD5E1', true: '#93C5FD' }}
                  thumbColor={termsEnabled ? '#2563EB' : '#F8FAFC'}
                />
              </View>
              {termsEnabled ? (
                <TermsBulletField
                  style={[styles.input, styles.area]}
                  value={terms}
                  onChangeText={setTerms}
                  placeholder="• One offer per customer"
                />
              ) : null}

              <Text style={styles.label}>Offer Validity</Text>
              <View style={styles.priceRow}>
                <TouchableOpacity style={styles.dateBtn} onPress={() => openDatePicker('start')}>
                  <MaterialCommunityIcons name="calendar-month-outline" size={16} color="#64748B" />
                  <Text style={startDate ? styles.dateValue : styles.datePlaceholder}>
                    {startDate ? formatDateLabel(startDate) : 'Start Date'}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.dateBtn} onPress={() => openDatePicker('end')}>
                  <MaterialCommunityIcons name="calendar-month-outline" size={16} color="#64748B" />
                  <Text style={endDate ? styles.dateValue : styles.datePlaceholder}>
                    {endDate ? formatDateLabel(endDate) : 'Select date'}
                  </Text>
                </TouchableOpacity>
              </View>
              <Text style={styles.dateHint}>Starts today and ends in 7 days. You can change both dates. The offer cannot run longer than 7 days.</Text>
            </>
          ) : (
            <>
              {isCustomImage ? (
                <View style={styles.reviewBanner}>
                  <MaterialCommunityIcons name="alert" size={16} color="#B45309" />
                  <Text style={styles.reviewText}>Photo under review. Goes live once approved.</Text>
                </View>
              ) : null}
              <View style={styles.previewCard}>
                <View style={styles.previewTop}>
                  {imageUri ? <Image source={{ uri: imageUri }} style={styles.previewImage} /> : <View style={styles.previewImage} />}
                  <View style={styles.previewBody}>
                    {amounts ? (
                      <View style={styles.offBadge}>
                        <Text style={styles.offBadgeText}>{formatRupee(amounts.saved)} OFF</Text>
                      </View>
                    ) : null}
                    <Text style={styles.previewTitle}>{title.trim()}</Text>
                    {amounts ? (
                      <Text style={styles.previewPrice}>
                        {formatRupee(amounts.offer)}{'  '}
                        <Text style={styles.mrp}>MRP: {formatRupee(amounts.normal)}</Text>
                      </Text>
                    ) : null}
                    {amounts ? (
                      <Text style={styles.previewSave}>
                        Customer Saves {formatRupee(amounts.saved)} ({amounts.percent}% OFF)
                      </Text>
                    ) : null}
                  </View>
                </View>
                <View style={styles.shopRow}>
                  <View style={styles.shopAvatar}>
                    <MaterialCommunityIcons name="store" size={16} color="#2563EB" />
                  </View>
                  <View>
                    <Text style={styles.shopName}>{shopDraft.shopName || 'Your store'}</Text>
                    <Text style={styles.shopCategory}>{shopDraft.category || 'Store'}</Text>
                  </View>
                </View>
                <Text style={styles.sectionTitle}>Offer Details</Text>
                <Text style={styles.sectionBody}>
                  {description.trim() || (amounts ? `Get ${formatRupee(amounts.saved)} off on ${product?.name || 'this item'}.` : '')}
                </Text>
                {termsEnabled ? (
                  <>
                    <Text style={styles.sectionTitle}>Terms & Conditions</Text>
                    <TermsBulletList text={terms} textStyle={styles.bullet} />
                  </>
                ) : null}
                <Text style={styles.validText}>
                  Valid Till: {startDate ? formatDateLabel(startDate) : ''} – {endDate ? formatDateLabel(endDate) : ''}
                  {dayCount ? ` · ${dayCount} Days` : ''}
                </Text>
              </View>
            </>
          )}
        </ScrollView>

        <View style={styles.footer}>
          {step === 1 ? (
            <TouchableOpacity style={styles.primaryBtn} onPress={goPreview}>
              <Text style={styles.primaryText}>Next: Preview Offer</Text>
              <MaterialCommunityIcons name="arrow-right" size={18} color="#fff" />
            </TouchableOpacity>
          ) : (
            <>
              <TouchableOpacity style={styles.primaryBtn} disabled={isSubmitting} onPress={publish}>
                {isSubmitting ? <ActivityIndicator color="#fff" /> : (
                  <>
                    <Text style={styles.primaryText}>{isCustomImage ? 'Submit for Review' : 'Publish Offer'}</Text>
                    <MaterialCommunityIcons name={isCustomImage ? 'check' : 'check-circle-outline'} size={18} color="#fff" />
                  </>
                )}
              </TouchableOpacity>
              <TouchableOpacity style={styles.editBtn} onPress={() => setStep(1)}>
                <MaterialCommunityIcons name="pencil-outline" size={16} color="#2563EB" />
                <Text style={styles.editText}>Edit Details</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </KeyboardAvoidingView>

      <Modal visible={showDateModal} transparent animationType="fade" onRequestClose={() => setShowDateModal(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.calendarCard}>
            <View style={styles.calendarHead}>
              <TouchableOpacity onPress={() => setCalendarMonth(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1, 1))}>
                <MaterialCommunityIcons name="chevron-left" size={24} color="#1E3A5F" />
              </TouchableOpacity>
              <Text style={styles.calendarTitle}>
                {calendarMonth.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}
              </Text>
              <TouchableOpacity onPress={() => setCalendarMonth(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 1))}>
                <MaterialCommunityIcons name="chevron-right" size={24} color="#1E3A5F" />
              </TouchableOpacity>
            </View>
            <View style={styles.weekRow}>
              {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((day, index) => (
                <Text key={`${day}-${index}`} style={styles.weekDay}>{day}</Text>
              ))}
            </View>
            <View style={styles.grid}>
              {calendarCells.map((cell, index) => {
                const selected = cell && (
                  (dateTarget === 'start' && startDate && normalizeDate(startDate).getTime() === cell.getTime()) ||
                  (dateTarget === 'end' && endDate && normalizeDate(endDate).getTime() === cell.getTime())
                );
                const startLimit = normalizeDate(startDate || today);
                const endLimit = addDays(startLimit, MAX_OFFER_DAYS);
                const disabled = !cell || cell < today || (dateTarget === 'end' && (cell < startLimit || cell > endLimit));
                return (
                  <TouchableOpacity
                    key={index}
                    style={[styles.dayCell, selected && styles.dayCellOn]}
                    disabled={!cell || disabled}
                    onPress={() => cell && selectDate(cell)}
                  >
                    <Text style={[styles.dayText, disabled && styles.dayTextOff, selected && styles.dayTextOn]}>
                      {cell ? cell.getDate() : ''}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <TouchableOpacity onPress={() => setShowDateModal(false)}>
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <OfferPublishResultModal
        visible={publishVisible}
        pending={publishPending}
        offerTitle={title.trim()}
        onViewOffers={() => {
          setPublishVisible(false);
          navigation.navigate('BottomStack', { screen: 'BannerScreen' });
        }}
        onCreateAnother={resetForm}
        onClose={() => {
          setPublishVisible(false);
          navigation.navigate('BottomStack', { screen: 'BannerScreen' });
        }}
      />
    </ScreenSafeArea>
  );
};

export default CreateFirstOfferScreen;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F3F8FF' },
  flex: { flex: 1 },
  blobLeft: {
    position: 'absolute', width: 180, height: 180, borderRadius: 90,
    backgroundColor: '#DBEAFE', top: -40, left: -70, opacity: 0.7,
  },
  blobRight: {
    position: 'absolute', width: 160, height: 160, borderRadius: 80,
    backgroundColor: '#E0F2FE', top: 80, right: -60, opacity: 0.8,
  },
  header: {
    flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingTop: 6, paddingBottom: 8,
  },
  iconBtn: {
    width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff',
  },
  headerTitle: { flex: 1, textAlign: 'center', fontSize: 18, fontWeight: '800', color: '#1E3A5F' },
  helpBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#fff',
    borderRadius: 16, paddingHorizontal: 10, height: 32,
  },
  helpText: { color: '#2563EB', fontWeight: '700', fontSize: 13 },
  steps: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, marginBottom: 8 },
  stepItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  stepDot: {
    width: 22, height: 22, borderRadius: 11, backgroundColor: '#E2E8F0', alignItems: 'center', justifyContent: 'center',
  },
  stepDotOn: { backgroundColor: '#2563EB' },
  stepNum: { fontSize: 12, fontWeight: '800', color: '#64748B' },
  stepNumOn: { color: '#fff' },
  stepLabel: { fontSize: 13, fontWeight: '700', color: '#94A3B8' },
  stepLabelOn: { color: '#1E3A5F' },
  stepLine: { width: 36, height: 2, backgroundColor: '#DBEAFE' },
  content: { padding: 16, paddingBottom: 24, gap: 8 },
  label: { fontSize: 13, fontWeight: '700', color: '#334155', marginTop: 6 },
  input: {
    minHeight: 48, borderRadius: 14, backgroundColor: '#fff', borderWidth: 1, borderColor: '#E2E8F0',
    paddingHorizontal: 14, fontSize: 14, color: '#0F172A', fontWeight: '600',
  },
  area: { minHeight: 84, paddingTop: 12, textAlignVertical: 'top' },
  itemRow: { flexDirection: 'row', gap: 8 },
  itemPicker: {
    flex: 1, minHeight: 48, borderRadius: 14, backgroundColor: '#fff', borderWidth: 1, borderColor: '#E2E8F0',
    paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 8,
  },
  itemPickerText: { flex: 1, color: '#94A3B8', fontWeight: '600', fontSize: 13 },
  itemPickerTextOn: { color: '#0F172A' },
  cameraBtn: {
    width: 78, borderRadius: 14, backgroundColor: '#EFF6FF', borderWidth: 1, borderColor: '#BFDBFE',
    alignItems: 'center', justifyContent: 'center', gap: 2,
  },
  cameraText: { color: '#2563EB', fontSize: 11, fontWeight: '800' },
  photoCard: { marginTop: 8, gap: 8, position: 'relative' },
  photoPreview: { width: '100%', aspectRatio: 1, borderRadius: 16, backgroundColor: '#E2E8F0' },
  changePhotoBtn: {
    position: 'absolute', top: 12, right: 12, flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: 'rgba(15,23,42,0.72)', borderRadius: 14, paddingHorizontal: 10, paddingVertical: 6,
  },
  changePhotoText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  photoHint: { fontSize: 12, color: '#64748B', fontWeight: '600' },
  dateHint: { fontSize: 12, color: '#64748B', lineHeight: 18 },
  priceRow: { flexDirection: 'row', gap: 10 },
  priceCol: { flex: 1 },
  savePill: {
    alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: '#DCFCE7', borderRadius: 16, paddingHorizontal: 10, paddingVertical: 6, marginTop: 4,
  },
  saveText: { color: '#15803D', fontSize: 12, fontWeight: '800' },
  termsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 },
  termsLabel: { fontSize: 14, fontWeight: '800', color: '#1E3A5F' },
  dateBtn: {
    flex: 1, minHeight: 48, borderRadius: 14, backgroundColor: '#fff', borderWidth: 1, borderColor: '#E2E8F0',
    paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 8,
  },
  datePlaceholder: { color: '#94A3B8', fontWeight: '600', fontSize: 13 },
  dateValue: { color: '#0F172A', fontWeight: '700', fontSize: 13 },
  reviewBanner: {
    flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#FEF3C7',
    borderRadius: 12, padding: 10,
  },
  reviewText: { flex: 1, color: '#92400E', fontWeight: '700', fontSize: 12 },
  previewCard: {
    backgroundColor: '#fff', borderRadius: 18, padding: 12, borderWidth: 1, borderColor: '#E2E8F0', gap: 8,
  },
  previewTop: { flexDirection: 'row', gap: 10 },
  previewImage: { width: 92, height: 92, borderRadius: 12, backgroundColor: '#F1F5F9' },
  previewBody: { flex: 1, gap: 3 },
  offBadge: { alignSelf: 'flex-start', backgroundColor: '#FEE2E2', borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2 },
  offBadgeText: { color: '#DC2626', fontSize: 11, fontWeight: '800' },
  previewTitle: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
  previewPrice: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
  mrp: { fontSize: 12, color: '#94A3B8', fontWeight: '600', textDecorationLine: 'line-through' },
  previewSave: { fontSize: 12, color: '#16A34A', fontWeight: '700' },
  shopRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  shopAvatar: {
    width: 32, height: 32, borderRadius: 16, backgroundColor: '#EFF6FF', alignItems: 'center', justifyContent: 'center',
  },
  shopName: { fontSize: 13, fontWeight: '800', color: '#0F172A' },
  shopCategory: { fontSize: 11, color: '#64748B', fontWeight: '600' },
  sectionTitle: { fontSize: 13, fontWeight: '800', color: '#0F172A', marginTop: 4 },
  sectionBody: { fontSize: 12, color: '#475569', lineHeight: 18 },
  bullet: { fontSize: 12, color: '#475569', lineHeight: 18 },
  validText: { fontSize: 12, color: '#2563EB', fontWeight: '700', marginTop: 4 },
  footer: {
    padding: 16, paddingBottom: Platform.OS === 'ios' ? 24 : 16, gap: 8, backgroundColor: 'transparent',
  },
  primaryBtn: {
    minHeight: 52, borderRadius: 16, backgroundColor: colors.primary,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
  },
  primaryText: { color: '#fff', fontSize: 16, fontWeight: '800' },
  editBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 8 },
  editText: { color: '#2563EB', fontWeight: '800', fontSize: 14 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.35)', justifyContent: 'center', padding: 24 },
  calendarCard: { backgroundColor: '#fff', borderRadius: 18, padding: 14 },
  calendarHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  calendarTitle: { fontSize: 15, fontWeight: '800', color: '#1E3A5F' },
  weekRow: { flexDirection: 'row' },
  weekDay: { flex: 1, textAlign: 'center', color: '#94A3B8', fontWeight: '700', fontSize: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  dayCell: { width: '14.28%', aspectRatio: 1, alignItems: 'center', justifyContent: 'center' },
  dayCellOn: { backgroundColor: '#2563EB', borderRadius: 16 },
  dayText: { color: '#0F172A', fontWeight: '700' },
  dayTextOff: { color: '#CBD5E1' },
  dayTextOn: { color: '#fff' },
  cancelText: { textAlign: 'center', color: '#64748B', fontWeight: '700', marginTop: 8 },
});
