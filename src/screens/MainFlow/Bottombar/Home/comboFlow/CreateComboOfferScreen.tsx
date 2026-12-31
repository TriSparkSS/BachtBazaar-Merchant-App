import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  Image,
  KeyboardAvoidingView,
  Modal,
  PanResponder,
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
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import ScreenSafeArea from '../../../../../components/ScreenSafeArea';
import { TermsBulletField, TermsBulletList } from '../../../../../components/TermsBulletField';
import { ScreenBackButton } from '../../../../../components/ScreenHeader';
import { useAppContext } from '../../../../../context/AppContext';
import { useCatalogWording } from '../../../../../helpers/useCatalogWording';
import { appAlert } from '../../../../../services/dialogService';
import { pickOfferSquareImageOrNull, squareOfferImageFromUri } from '../../../../../helpers/pickOfferSquareImage';
import { openOfferCamera } from '../../../../../helpers/offerCameraSession';
import OfferImageCarousel from '../../../../../components/OfferImageCarousel';
import { createComboOfferRequest, ComboOfferProductInput } from '../../../../../services/comboOfferApi';
import OfferPublishResultModal from '../../../../../components/OfferPublishResultModal';
import { openFreshScratchOffer, resetToDashboard } from '../../../../../navigation/dashboardNavigation';
import { toAbsoluteMediaUrl } from '../../../../../helpers/mediaUrl';
import { formatDateLabel, getMonthGrid, normalizeDate, toApiDate } from '../bannerFlow/bannerFlowUtils';
import type { CatalogPickerResult } from '../offerFlow/OfferCatalogPickerScreen';

type ComboLine = ComboOfferProductInput & {
  localKey: string;
  imageUri?: string;
  originalPriceText: string;
  comboPriceText: string;
  quantityText: string;
};

const WEEKDAYS = [
  { key: 'sun', label: 'S' },
  { key: 'mon', label: 'M' },
  { key: 'tue', label: 'T' },
  { key: 'wed', label: 'W' },
  { key: 'thu', label: 'T' },
  { key: 'fri', label: 'F' },
  { key: 'sat', label: 'S' },
];

const STEP_TABS = ['Basic Details', 'Add Items', 'Offer Details'] as const;
const MAX_COMBO_DAYS = 7;

const addDays = (date: Date, days: number) => {
  const next = normalizeDate(date);
  next.setDate(next.getDate() + days);
  return next;
};

const QuantityStepper = ({
  value,
  onChange,
  min = 1,
}: {
  value: number;
  onChange: (next: number) => void;
  min?: number;
}) => (
  <View style={styles.stepper}>
    <TouchableOpacity style={styles.stepperBtn} onPress={() => onChange(Math.max(min, value - 1))}>
      <MaterialCommunityIcons name="minus" size={16} color="#2563EB" />
    </TouchableOpacity>
    <Text style={styles.stepperValue}>{value}</Text>
    <TouchableOpacity style={styles.stepperBtn} onPress={() => onChange(value + 1)}>
      <MaterialCommunityIcons name="plus" size={16} color="#2563EB" />
    </TouchableOpacity>
  </View>
);

const CreateComboOfferScreen = () => {
  const navigation = useNavigation<any>();
  const { authToken, merchant, merchantProfileSnapshot, shopDraft } = useAppContext();

  const today = useMemo(() => normalizeDate(new Date()), []);
  const defaultEnd = useMemo(() => addDays(new Date(), MAX_COMBO_DAYS), []);

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [tagDraft, setTagDraft] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [items, setItems] = useState<ComboLine[]>([]);
  const [startDateValue, setStartDateValue] = useState<Date>(today);
  const [endDateValue, setEndDateValue] = useState<Date>(defaultEnd);
  const [offerDays, setOfferDays] = useState<string[]>(WEEKDAYS.map((day) => day.key));
  const [offerQuantity, setOfferQuantity] = useState(50);
  const [terms, setTerms] = useState('');
  const [scheduleLater, setScheduleLater] = useState(false);
  const [banner, setBanner] = useState<{ uri: string; name?: string; type?: string } | null>(null);
  const [isPublishing, setIsPublishing] = useState(false);
  const [publishVisible, setPublishVisible] = useState(false);
  const [publishPending, setPublishPending] = useState(false);
  const [itemSource, setItemSource] = useState<'products' | 'new' | null>(null);
  const [itemName, setItemName] = useState('');
  const [itemOriginal, setItemOriginal] = useState('');
  const [itemCombo, setItemCombo] = useState('');
  const [itemQty, setItemQty] = useState(1);
  const [itemWeight, setItemWeight] = useState('');
  const [itemDesc, setItemDesc] = useState('');
  const [itemImage, setItemImage] = useState<{ uri: string; name?: string; type?: string } | null>(null);
  const [addToCatalog, setAddToCatalog] = useState(false);
  const [dateTarget, setDateTarget] = useState<'start' | 'end' | null>(null);
  const [listScrollEnabled, setListScrollEnabled] = useState(true);
  const [draggingKey, setDraggingKey] = useState<string | null>(null);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const itemHeights = useRef<Record<string, number>>({});
  const dragResponders = useRef(new Map<string, ReturnType<typeof PanResponder.create>>());
  const [calendarMonth, setCalendarMonth] = useState(new Date(today.getFullYear(), today.getMonth(), 1));

  const { catalogKind, isService, w } = useCatalogWording();
  const catalogPickerTitle = catalogKind === 'service' ? 'Select Service' : 'Select Product';

  const shopId = String(
    (merchantProfileSnapshot as any)?.shop?._id ||
      (merchantProfileSnapshot as any)?.merchantShop?._id ||
      (merchant as any)?.shop?._id ||
      (merchant as any)?.shopId ||
      '',
  );

  const originalTotal = useMemo(
    () => items.reduce((sum, item) => sum + (Number(item.original_price) || 0) * (Number(item.quantity) || 1), 0),
    [items],
  );
  const comboTotal = useMemo(
    () => items.reduce((sum, item) => sum + (Number(item.combo_price) || 0) * (Number(item.quantity) || 1), 0),
    [items],
  );
  const savings = Math.max(0, originalTotal - comboTotal);
  const calendarCells = useMemo(() => getMonthGrid(calendarMonth), [calendarMonth]);
  const canGoPrevMonth = useMemo(() => {
    const monthStart = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), 1);
    const todayMonth = new Date(today.getFullYear(), today.getMonth(), 1);
    return monthStart > todayMonth;
  }, [calendarMonth, today]);

  const commitTag = (raw = tagDraft) => {
    const next = raw.trim().replace(/^#/, '');
    if (!next) return;
    setTags((prev) => (prev.some((tag) => tag.toLowerCase() === next.toLowerCase()) ? prev : [...prev, next]));
    setTagDraft('');
  };

  const pickBanner = async (source: 'camera' | 'gallery') => {
    const file = source === 'camera'
      ? await openOfferCamera(navigation, 'combo-banner.jpg')
      : await pickOfferSquareImageOrNull(source, 'combo-banner.jpg');
    if (file?.uri) setBanner(file);
  };

  const pickItemImage = async (source: 'camera' | 'gallery') => {
    const file = source === 'camera'
      ? await openOfferCamera(navigation, 'combo-item.jpg')
      : await pickOfferSquareImageOrNull(source, 'combo-item.jpg');
    if (file?.uri) setItemImage(file);
  };

  const resetItemModal = () => {
    setItemName('');
    setItemOriginal('');
    setItemCombo('');
    setItemQty(1);
    setItemWeight('');
    setItemDesc('');
    setItemImage(null);
    setAddToCatalog(false);
  };

  const squareCatalogImage = async (thumbnail?: string) => {
    if (!thumbnail) return null;
    const source = toAbsoluteMediaUrl(thumbnail) || thumbnail;
    return squareOfferImageFromUri(source, 'combo-item.jpg');
  };

  const lineFromCatalog = (result: CatalogPickerResult, imageUri?: string): ComboLine => {
    const selling = Number(result.sellingPrice ?? result.price) || 0;
    const offer = Number(result.offerPrice ?? result.sellingPrice ?? result.price) || selling;
    const catalogImageUrl = toAbsoluteMediaUrl(result.thumbnail) || result.thumbnail;
    return {
      localKey: `${Date.now()}-${result.id}`,
      productId: result.id,
      serviceId: result.kind === 'service' ? result.id : undefined,
      masterServiceId: result.kind === 'service' ? result.masterServiceId : undefined,
      name: result.name || w('Product'),
      original_price: selling,
      combo_price: offer,
      quantity: 1,
      weight_size: '',
      description: result.description || '',
      imageUri: imageUri || catalogImageUrl,
      catalogImageUrl,
      originalPriceText: selling ? String(selling) : '',
      comboPriceText: offer ? String(offer) : '',
      quantityText: '1',
    };
  };

  const openSelectProduct = () => {
    setItemSource('products');
    navigation.navigate('OfferCatalogPickerScreen', {
      catalogType: catalogKind,
      title: catalogPickerTitle,
      allowMultiple: true,
      selectedIds: items.map((item) => item.productId).filter(Boolean),
      onSelectMany: async (results: CatalogPickerResult[]) => {
        const existing = new Set(items.map((item) => item.productId).filter(Boolean));
        for (const [index, result] of results.entries()) {
          if (!result.id || existing.has(result.id)) continue;
          existing.add(result.id);
          let imageUri: string | undefined;
          try {
            const square = await squareCatalogImage(result.thumbnail);
            imageUri = square?.uri;
          } catch {
            imageUri = undefined;
          }
          const line = { ...lineFromCatalog(result, imageUri), localKey: `${Date.now()}-${index}-${result.id}` };
          setItems((prev) => (prev.some((item) => item.productId === result.id) ? prev : [...prev, line]));
        }
      },
      onSelect: async (result: CatalogPickerResult) => {
        if (items.some((item) => item.productId === result.id)) return;
        let imageUri: string | undefined;
        try {
          const square = await squareCatalogImage(result.thumbnail);
          imageUri = square?.uri;
        } catch {
          imageUri = undefined;
        }
        setItems((prev) => [...prev, lineFromCatalog(result, imageUri)]);
      },
    });
  };

  const saveNewItem = () => {
    const trimmedName = itemName.trim();
    const original = Number(itemOriginal);
    const combo = Number(itemCombo);
    if (!trimmedName) {
      appAlert('Item name required', 'Enter a name for this combo item.');
      return;
    }
    if (!Number.isFinite(original) || original <= 0) {
      appAlert('Original price required', 'Enter a valid original price.');
      return;
    }
    if (!Number.isFinite(combo) || combo <= 0) {
      appAlert('Combo price required', 'Enter a valid combo price.');
      return;
    }
    setItemSource(null);
    setItems((prev) => [
      ...prev,
      {
        localKey: `${Date.now()}-custom`,
        name: trimmedName,
        original_price: original,
        combo_price: combo,
        quantity: itemQty,
        weight_size: itemWeight.trim(),
        description: itemDesc.trim(),
        imageFile: itemImage,
        imageUri: itemImage?.uri,
        originalPriceText: String(original),
        comboPriceText: String(combo),
        quantityText: String(itemQty),
      },
    ]);
    resetItemModal();
  };

  const updateItem = (key: string, patch: Partial<ComboLine>) => {
    setItems((prev) => prev.map((item) => (item.localKey === key ? { ...item, ...patch } : item)));
  };

  const moveItem = (from: number, to: number) => {
    setItems((prev) => {
      if (from === to || from < 0 || to < 0 || from >= prev.length || to >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });
  };

  const dragHandle = (key: string) => {
    const cached = dragResponders.current.get(key);
    if (cached) return cached;
    const responder = PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        const index = itemsRef.current.findIndex((item) => item.localKey === key);
        (responder as { startIndex?: number; lastIndex?: number }).startIndex = index;
        (responder as { startIndex?: number; lastIndex?: number }).lastIndex = index;
        setDraggingKey(key);
        setListScrollEnabled(false);
      },
      onPanResponderMove: (_, gesture) => {
        const meta = responder as { startIndex?: number; lastIndex?: number };
        if (meta.startIndex == null || meta.lastIndex == null) return;
        const height = itemHeights.current[key] || 88;
        const next = Math.max(0, Math.min(itemsRef.current.length - 1, meta.startIndex + Math.round(gesture.dy / height)));
        if (next !== meta.lastIndex) {
          moveItem(meta.lastIndex, next);
          meta.lastIndex = next;
        }
      },
      onPanResponderRelease: () => {
        setDraggingKey(null);
        setListScrollEnabled(true);
      },
      onPanResponderTerminate: () => {
        setDraggingKey(null);
        setListScrollEnabled(true);
      },
    });
    dragResponders.current.set(key, responder);
    return responder;
  };

  const toggleDay = (key: string) => {
    setOfferDays((prev) => {
      if (prev.includes(key)) {
        if (prev.length === 1) return prev;
        return prev.filter((day) => day !== key);
      }
      return [...prev, key];
    });
  };

  const openDatePicker = (target: 'start' | 'end') => {
    setDateTarget(target);
    const anchor = target === 'end' ? endDateValue : startDateValue;
    setCalendarMonth(new Date(anchor.getFullYear(), anchor.getMonth(), 1));
  };

  const selectCalendarDate = (date: Date) => {
    const picked = normalizeDate(date);
    if (picked < today) {
      appAlert('Invalid date', 'Past dates cannot be selected.');
      return;
    }
    if (dateTarget === 'start') {
      setStartDateValue(picked);
      const maxEnd = addDays(picked, MAX_COMBO_DAYS);
      setEndDateValue((current) => (current < picked || current > maxEnd ? maxEnd : current));
    } else {
      if (picked < startDateValue) {
        appAlert('Invalid end date', 'End date cannot be earlier than start date.');
        return;
      }
      if (picked > addDays(startDateValue, MAX_COMBO_DAYS)) {
        appAlert('7 days only', 'A combo offer can run for 7 days only. Choose an end date within 7 days of the start date.');
        return;
      }
      setEndDateValue(picked);
    }
    setDateTarget(null);
  };

  const handleNext = () => {
    if (step === 1) {
      if (!name.trim()) {
        appAlert('Combo name required', 'Give this combo a name.');
        return;
      }
      setStep(2);
      return;
    }
    if (step === 2) {
      if (items.length < 2) {
        appAlert('Add combo items', w('Select at least two products for a combo.'));
        return;
      }
      setStep(3);
    }
  };

  const handlePublish = async () => {
    if (!authToken) {
      appAlert('Session expired', 'Please login again.');
      return;
    }
    if (!shopId) {
      appAlert('Shop required', 'Shop details are missing. Complete shop setup and try again.');
      return;
    }
    try {
      setIsPublishing(true);
      const isCustomImage =
        Boolean(banner?.uri) || items.some((item) => Boolean(item.imageFile?.uri));
      const response = await createComboOfferRequest({
        token: authToken,
        shopId,
        name: name.trim(),
        description: description.trim(),
        tags,
        startDate: toApiDate(startDateValue),
        endDate: toApiDate(endDateValue),
        offerDays,
        offerQuantity,
        termsAndConditions: terms.trim(),
        products: items,
        banner,
        isCustomImage,
      });
      const status = String(response.data?.approval_status || '').toLowerCase();
      const pending = isCustomImage || status.includes('pend');
      setPublishPending(pending);
      setPublishVisible(true);
    } catch (error: any) {
      appAlert('Publish failed', error?.message || 'Unable to create this combo offer.');
    } finally {
      setIsPublishing(false);
    }
  };

  const previewImages = [banner?.uri, ...items.map((item) => item.imageUri)].filter(
    (uri): uri is string => Boolean(uri),
  );

  const leaveScreen = () => {
    if (dateTarget) {
      setDateTarget(null);
      return;
    }
    if (step === 1) {
      navigation.goBack();
      return;
    }
    setStep((step - 1) as 1 | 2 | 3);
  };

  useFocusEffect(
    useCallback(() => {
      const onHardwareBackPress = () => {
        if (dateTarget) {
          setDateTarget(null);
          return true;
        }
        if (step > 1) {
          setStep((current) => (current - 1) as 1 | 2 | 3);
          return true;
        }
        return false;
      };
      const subscription = BackHandler.addEventListener('hardwareBackPress', onHardwareBackPress);
      return () => subscription.remove();
    }, [dateTarget, step]),
  );

  return (
    <ScreenSafeArea style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <ScreenBackButton onPress={leaveScreen} />
        <View style={styles.headerCenter}>
          <Text style={styles.headerTitle}>Create Combo Offer</Text>
          <Text style={styles.headerSub}>Step {step} of 3  •  {STEP_TABS[step - 1]}</Text>
        </View>
        <View style={{ width: 36 }} />
      </View>

      <View style={styles.tabs}>
        {STEP_TABS.map((label, index) => {
          const active = step === index + 1;
          return (
            <View key={label} style={[styles.tab, active && styles.tabActive]}>
              <Text style={[styles.tabText, active && styles.tabTextActive]} numberOfLines={1}>
                {label}
              </Text>
            </View>
          );
        })}
      </View>

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} scrollEnabled={listScrollEnabled}>
          {step === 1 ? (
            <>
              <Text style={styles.label}>Combo Offer Name *</Text>
              <View style={styles.inputWrap}>
                <MaterialCommunityIcons name="pizza" size={18} color="#94A3B8" />
                <TextInput
                  style={styles.inputFlex}
                  value={name}
                  onChangeText={setName}
                  placeholder="e.g. Pizza Party Combo"
                  placeholderTextColor="#94A3B8"
                  maxLength={80}
                />
              </View>

              <Text style={styles.label}>Description</Text>
              <View style={[styles.inputWrap, styles.multilineWrap]}>
                <TextInput
                  style={[styles.inputFlex, styles.multiline]}
                  value={description}
                  onChangeText={(text) => setDescription(text.slice(0, 300))}
                  placeholder="Write a short description about this combo offer..."
                  placeholderTextColor="#94A3B8"
                  multiline
                  maxLength={300}
                />
              </View>
              <Text style={styles.counter}>{description.length}/300</Text>

              <Text style={styles.label}>Tags (Optional)</Text>
              <View style={styles.tagRow}>
                <View style={[styles.inputWrap, styles.flex]}>
                  <MaterialCommunityIcons name="pound" size={18} color="#94A3B8" />
                  <TextInput
                    style={styles.inputFlex}
                    value={tagDraft}
                    onChangeText={setTagDraft}
                    onSubmitEditing={() => commitTag()}
                    placeholder="Add tags (e.g. Pizza, Party, Family)"
                    placeholderTextColor="#94A3B8"
                    returnKeyType="done"
                  />
                </View>
                <TouchableOpacity style={styles.tagAddBtn} onPress={() => commitTag()}>
                  <Text style={styles.tagAddText}>Add</Text>
                </TouchableOpacity>
              </View>
              <View style={styles.chipRow}>
                {tags.map((tag) => (
                  <TouchableOpacity key={tag} style={styles.chip} onPress={() => setTags((prev) => prev.filter((item) => item !== tag))}>
                    <Text style={styles.chipText}>#{tag}</Text>
                    <MaterialCommunityIcons name="close" size={12} color="#2563EB" />
                  </TouchableOpacity>
                ))}
              </View>

              <View style={styles.hintBox}>
                <MaterialCommunityIcons name="lightbulb-on-outline" size={18} color="#2563EB" />
                <Text style={styles.hintText}>
                  {isService
                    ? 'Add at least 2 services in the next step. You can also add extra services later for extra sale.'
                    : 'Add at least 2 items in the next step. You can also add extra or expired products later for extra sale.'}
                </Text>
              </View>
            </>
          ) : null}

          {step === 2 ? (
            <>
              <Text style={styles.pickHint}>Choose how you want to add combo items.</Text>
              <View style={styles.actionRow}>
                <TouchableOpacity
                  style={[styles.sourceBtn, itemSource === 'products' && styles.sourceBtnOn]}
                  onPress={openSelectProduct}
                  activeOpacity={0.9}
                >
                  <MaterialCommunityIcons name={isService ? 'briefcase-outline' : 'package-variant-closed'} size={18} color={itemSource === 'products' ? '#fff' : '#2563EB'} />
                  <Text style={[styles.sourceBtnText, itemSource === 'products' && styles.sourceBtnTextOn]}>{catalogPickerTitle}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.sourceBtn, itemSource === 'new' && styles.sourceBtnOn]}
                  onPress={() => {
                    resetItemModal();
                    setItemSource('new');
                  }}
                  activeOpacity={0.9}
                >
                  <MaterialCommunityIcons name="plus" size={18} color={itemSource === 'new' ? '#fff' : '#2563EB'} />
                  <Text style={[styles.sourceBtnText, itemSource === 'new' && styles.sourceBtnTextOn]}>Add New Item</Text>
                </TouchableOpacity>
              </View>

              {itemSource === 'new' ? (
                <View style={styles.newItemCard}>
                  <Text style={styles.sectionTitle}>New combo item</Text>
               

                  <Text style={itemStyles.label}>{w('Product Image')}</Text>
                  <View style={itemStyles.imageCard}>
                    {itemImage?.uri ? (
                      <Image source={{ uri: itemImage.uri }} style={itemStyles.hero} />
                    ) : (
                      <View style={itemStyles.heroEmpty}>
                        <MaterialCommunityIcons name="camera-plus-outline" size={32} color="#94A3B8" />
                        <Text style={itemStyles.heroHint}>{w('Add a clear product photo')}</Text>
                      </View>
                    )}
                    <View style={itemStyles.imageActions}>
                      <TouchableOpacity style={itemStyles.imageAction} onPress={() => pickItemImage('camera')}>
                        <MaterialCommunityIcons name="camera-outline" size={16} color="#2563EB" />
                        <Text style={itemStyles.imageActionText}>Camera</Text>
                      </TouchableOpacity>
                      <TouchableOpacity style={itemStyles.imageAction} onPress={() => pickItemImage('gallery')}>
                        <MaterialCommunityIcons name="image-outline" size={16} color="#2563EB" />
                        <Text style={itemStyles.imageActionText}>Gallery</Text>
                      </TouchableOpacity>
                    </View>
                  </View>

                  <Text style={itemStyles.label}>{w('Product Name *')}</Text>
                  <TextInput
                    style={itemStyles.field}
                    value={itemName}
                    onChangeText={setItemName}
                    placeholder={isService ? 'Haircut' : 'Veg Burger'}
                    placeholderTextColor="#94A3B8"
                  />

                  <View style={itemStyles.twoCol}>
                    <View style={itemStyles.col}>
                      <Text style={itemStyles.label}>Original Price *</Text>
                      <View style={itemStyles.priceField}>
                        <Text style={itemStyles.rupee}>₹</Text>
                        <TextInput
                          style={itemStyles.priceInput}
                          value={itemOriginal}
                          onChangeText={setItemOriginal}
                          keyboardType="numeric"
                          placeholder="120"
                          placeholderTextColor="#94A3B8"
                        />
                      </View>
                    </View>
                    <View style={itemStyles.col}>
                      <Text style={itemStyles.label}>Combo Price *</Text>
                      <View style={itemStyles.priceField}>
                        <Text style={itemStyles.rupee}>₹</Text>
                        <TextInput
                          style={itemStyles.priceInput}
                          value={itemCombo}
                          onChangeText={setItemCombo}
                          keyboardType="numeric"
                          placeholder="90"
                          placeholderTextColor="#94A3B8"
                        />
                      </View>
                    </View>
                  </View>

                  <View style={itemStyles.twoCol}>
                    <View style={itemStyles.col}>
                      <Text style={itemStyles.label}>Quantity *</Text>
                      <View style={itemStyles.qtyField}>
                        <TouchableOpacity style={itemStyles.qtyBtn} onPress={() => setItemQty(Math.max(1, itemQty - 1))}>
                          <MaterialCommunityIcons name="minus" size={16} color="#2563EB" />
                        </TouchableOpacity>
                        <Text style={itemStyles.qtyValue}>{itemQty}</Text>
                        <TouchableOpacity style={itemStyles.qtyBtn} onPress={() => setItemQty(itemQty + 1)}>
                          <MaterialCommunityIcons name="plus" size={16} color="#2563EB" />
                        </TouchableOpacity>
                      </View>
                    </View>
                    <View style={itemStyles.col}>
                      <Text style={itemStyles.label}>Weight / Size</Text>
                      <TextInput
                        style={itemStyles.field}
                        value={itemWeight}
                        onChangeText={setItemWeight}
                        placeholder="150 grams"
                        placeholderTextColor="#94A3B8"
                      />
                    </View>
                  </View>

                  <Text style={itemStyles.label}>Short Description</Text>
                  <TextInput
                    style={[itemStyles.field, itemStyles.area]}
                    value={itemDesc}
                    onChangeText={setItemDesc}
                    placeholder={isService ? 'Haircut with wash and styling' : 'Fresh and tasty burger with fresh veggies and cheese'}
                    placeholderTextColor="#94A3B8"
                    multiline
                    textAlignVertical="top"
                  />

                  <TouchableOpacity style={styles.addItemBtn} onPress={saveNewItem}>
                    <MaterialCommunityIcons name="check" size={18} color="#fff" />
                    <Text style={styles.addItemBtnText}>Add this item</Text>
                  </TouchableOpacity>
                </View>
              ) : null}

              <Text style={styles.sectionTitle}>Combo Items ({items.length})</Text>
              {items.length > 1 ? (
                <Text style={styles.reorderHint}>Hold the handle and slide an item up or down to change its place.</Text>
              ) : null}
              {items.length === 0 ? (
                <View style={styles.emptyItems}>
                  <MaterialCommunityIcons name="basket-plus-outline" size={28} color="#93C5FD" />
                  <Text style={styles.emptyItemsText}>{w('No items yet. Select a product or add a new item.')}</Text>
                </View>
              ) : null}
              {items.map((item) => {
                const itemSave = Math.max(0, (Number(item.original_price) || 0) - (Number(item.combo_price) || 0));
                return (
                  <View
                    key={item.localKey}
                    style={[styles.itemCard, draggingKey === item.localKey && styles.itemCardDragging]}
                    onLayout={(event) => {
                      itemHeights.current[item.localKey] = event.nativeEvent.layout.height;
                    }}
                  >
                    <View style={styles.itemTop}>
                      <View style={styles.dragHandle} {...dragHandle(item.localKey).panHandlers}>
                        <MaterialCommunityIcons name="drag-vertical" size={18} color={draggingKey === item.localKey ? '#2563EB' : '#94A3B8'} />
                      </View>
                      {item.imageUri ? (
                        <Image source={{ uri: item.imageUri }} style={styles.itemThumb} />
                      ) : (
                        <View style={[styles.itemThumb, styles.itemThumbFallback]}>
                          <MaterialCommunityIcons name="image-outline" size={16} color="#94A3B8" />
                        </View>
                      )}
                      <View style={styles.flex}>
                        <Text style={styles.itemName} numberOfLines={2}>{item.name}</Text>
                        <Text style={styles.itemMeta}>{item.weight_size || 'Combo item'}</Text>
                      </View>
                      <TouchableOpacity
                        style={styles.removeBtn}
                        onPress={() => setItems((prev) => prev.filter((entry) => entry.localKey !== item.localKey))}
                      >
                        <MaterialCommunityIcons name="close" size={13} color="#64748B" />
                      </TouchableOpacity>
                    </View>

                    <View style={styles.qtyRow}>
                      <Text style={styles.priceLabel}>Quantity</Text>
                      <View style={styles.miniStepper}>
                        <TouchableOpacity
                          style={styles.miniStepBtn}
                          onPress={() => updateItem(item.localKey, { quantity: Math.max(1, item.quantity - 1), quantityText: String(Math.max(1, item.quantity - 1)) })}
                        >
                          <MaterialCommunityIcons name="minus" size={12} color="#2563EB" />
                        </TouchableOpacity>
                        <Text style={styles.miniStepValue}>{item.quantity}</Text>
                        <TouchableOpacity
                          style={styles.miniStepBtn}
                          onPress={() => updateItem(item.localKey, { quantity: item.quantity + 1, quantityText: String(item.quantity + 1) })}
                        >
                          <MaterialCommunityIcons name="plus" size={12} color="#2563EB" />
                        </TouchableOpacity>
                      </View>
                    </View>

                    <View style={styles.priceGrid}>
                      <View style={styles.priceBox}>
                        <Text style={styles.priceLabel}>Original price</Text>
                        <Text style={styles.originalValue}>₹{item.original_price}</Text>
                      </View>
                      <View style={[styles.priceBox, styles.priceBoxEdit]}>
                        <Text style={styles.priceLabel}>Combo price</Text>
                        <View style={styles.comboInputRow}>
                          <Text style={styles.comboRupee}>₹</Text>
                          <TextInput
                            style={styles.comboPriceInput}
                            keyboardType="numeric"
                            value={item.comboPriceText}
                            onChangeText={(text) => {
                              const cleaned = text.replace(/[^0-9.]/g, '');
                              updateItem(item.localKey, { comboPriceText: cleaned, combo_price: Number(cleaned) || 0 });
                            }}
                          />
                        </View>
                      </View>
                    </View>
                    {itemSave > 0 ? (
                      <View style={styles.savePill}>
                        <MaterialCommunityIcons name="tag-outline" size={12} color="#15803D" />
                        <Text style={styles.savePillText}>Customer saves ₹{itemSave}</Text>
                      </View>
                    ) : (
                      <Text style={styles.editHint}>{w('You can change the combo price. Original price stays from the product.')}</Text>
                    )}
                  </View>
                );
              })}

              <View style={styles.summaryCard}>
                <Text style={styles.summaryTitle}>Combo offer price</Text>
                <Text style={styles.summarySub}>Updates when you change an item’s combo price.</Text>
                <View style={styles.summaryRow}>
                  <Text style={styles.muted}>Original total</Text>
                  <Text style={styles.strike}>₹{originalTotal}</Text>
                </View>
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryStrong}>Combo price</Text>
                  <Text style={styles.totalValue}>₹{comboTotal}</Text>
                </View>
                <View style={styles.totalRow}>
                  <Text style={styles.saveText}>Customer saves</Text>
                  <Text style={styles.saveText}>₹{savings}</Text>
                </View>
              </View>
            </>
          ) : null}

          {step === 3 ? (
            <>
              <Text style={styles.label}>Offer Validity</Text>
              <View style={styles.row}>
                <View style={styles.flex}>
                  <Text style={styles.miniLabel}>Start Date *</Text>
                  <TouchableOpacity style={styles.dateField} onPress={() => openDatePicker('start')} activeOpacity={0.85}>
                    <MaterialCommunityIcons name="calendar-month-outline" size={18} color="#2563EB" />
                    <Text style={styles.dateText}>{formatDateLabel(startDateValue)}</Text>
                  </TouchableOpacity>
                </View>
                <View style={styles.flex}>
                  <Text style={styles.miniLabel}>End Date *</Text>
                  <TouchableOpacity style={styles.dateField} onPress={() => openDatePicker('end')} activeOpacity={0.85}>
                    <MaterialCommunityIcons name="calendar-month-outline" size={18} color="#2563EB" />
                    <Text style={styles.dateText}>{formatDateLabel(endDateValue)}</Text>
                  </TouchableOpacity>
                </View>
              </View>
              <Text style={styles.dateHint}>A combo offer can run for 7 days only. You can change both dates.</Text>

              <Text style={styles.label}>Offer Days</Text>
              <View style={styles.dayRow}>
                {WEEKDAYS.map((day) => {
                  const active = offerDays.includes(day.key);
                  return (
                    <TouchableOpacity
                      key={day.key}
                      style={[styles.dayChip, active && styles.dayChipActive]}
                      onPress={() => toggleDay(day.key)}
                    >
                      <Text style={[styles.dayText, active && styles.dayTextActive]}>{day.label}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={styles.label}>Total Quantity</Text>
              <QuantityStepper value={offerQuantity} onChange={setOfferQuantity} />

              <Text style={styles.label}>Terms & Conditions</Text>
              <View style={[styles.inputWrap, styles.multilineWrap]}>
                <TermsBulletField
                  style={[styles.inputFlex, styles.multiline]}
                  value={terms}
                  onChangeText={setTerms}
                  placeholder="• Write any terms for this combo"
                />
              </View>

             

              <Text style={styles.label}>Combo Banner (optional)</Text>
              <View style={styles.imageSourceRow}>
                <TouchableOpacity style={styles.imageSourceBtn} onPress={() => pickBanner('camera')}>
                  <MaterialCommunityIcons name="camera-outline" size={16} color="#fff" />
                  <Text style={styles.imageSourceText}>Camera</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.imageSourceBtn} onPress={() => pickBanner('gallery')}>
                  <MaterialCommunityIcons name="image-outline" size={16} color="#fff" />
                  <Text style={styles.imageSourceText}>Gallery</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.livePreview}>
                <View style={styles.previewHead}>
                  <Text style={styles.previewKicker}>Customer view</Text>
                  {savings > 0 ? (
                    <View style={styles.offBadge}>
                      <Text style={styles.offBadgeText}>Save ₹{savings}</Text>
                    </View>
                  ) : null}
                </View>
                <OfferImageCarousel uris={previewImages} style={styles.previewCarousel} resizeMode="contain" intervalMs={2600} />
                <Text style={styles.liveTitle}>{name.trim() || 'Combo Offer'}</Text>
                {description.trim() ? (
                  <Text style={styles.previewDesc} numberOfLines={3}>{description.trim()}</Text>
                ) : null}
                {tags.length ? (
                  <View style={styles.chipRow}>
                    {tags.slice(0, 3).map((tag) => (
                      <View key={tag} style={styles.previewTag}>
                        <Text style={styles.previewTagText}>#{tag}</Text>
                      </View>
                    ))}
                  </View>
                ) : null}

                <View style={styles.previewPriceCard}>
                  <View>
                    <Text style={styles.priceCaption}>Combo price</Text>
                    <View style={styles.previewPriceRow}>
                      <Text style={styles.previewCombo}>₹{comboTotal}</Text>
                      {originalTotal > comboTotal ? <Text style={styles.strike}>₹{originalTotal}</Text> : null}
                    </View>
                  </View>
                  <Text style={styles.previewShop}>{shopDraft.shopName || 'Your store'}</Text>
                </View>

                <Text style={styles.previewSection}>Included items</Text>
                {items.map((item) => (
                  <View key={item.localKey} style={styles.previewItem}>
                    {item.imageUri ? (
                      <Image source={{ uri: item.imageUri }} style={styles.previewItemThumb} />
                    ) : (
                      <View style={[styles.previewItemThumb, styles.itemThumbFallback]}>
                        <MaterialCommunityIcons name="image-outline" size={16} color="#94A3B8" />
                      </View>
                    )}
                    <View style={styles.flex}>
                      <Text style={styles.previewItemName} numberOfLines={1}>{item.name}</Text>
                      <Text style={styles.itemMeta}>Qty {item.quantity}{item.weight_size ? ` · ${item.weight_size}` : ''}</Text>
                    </View>
                    <View style={styles.previewItemPrices}>
                      <Text style={styles.previewItemCombo}>₹{item.combo_price}</Text>
                      {item.original_price > item.combo_price ? (
                        <Text style={styles.previewItemOriginal}>₹{item.original_price}</Text>
                      ) : null}
                    </View>
                  </View>
                ))}

                <View style={styles.previewMeta}>
                  <MaterialCommunityIcons name="calendar-range" size={16} color="#2563EB" />
                  <Text style={styles.previewMetaText}>
                    Valid {formatDateLabel(startDateValue)} – {formatDateLabel(endDateValue)}
                  </Text>
                </View>
                {terms.trim() ? (
                  <View style={styles.previewTerms}>
                    <Text style={styles.previewSection}>Terms & Conditions</Text>
                    <TermsBulletList text={terms} />
                  </View>
                ) : null}
              </View>
            </>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>

      <View style={styles.footer}>
        {step > 1 ? (
          <TouchableOpacity style={styles.ghostBtn} onPress={() => appAlert('Draft kept', 'Your combo details stay on this screen until you publish.')}>
            <Text style={styles.ghostBtnText}>Save Draft</Text>
          </TouchableOpacity>
        ) : null}
        <TouchableOpacity
          style={[styles.nextBtn, step === 1 && styles.nextBtnFull]}
          onPress={step === 3 ? handlePublish : handleNext}
          disabled={isPublishing}
        >
          {isPublishing ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.nextBtnText}>{step === 3 ? 'Publish Offer' : 'Next'}</Text>
          )}
        </TouchableOpacity>
      </View>


      <Modal visible={Boolean(dateTarget)} transparent animationType="fade" onRequestClose={() => setDateTarget(null)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.calendarCard}>
            <Text style={styles.calendarHeading}>{dateTarget === 'end' ? 'Select end date' : 'Select start date'}</Text>
            <View style={styles.calendarHeader}>
              <TouchableOpacity
                disabled={!canGoPrevMonth}
                onPress={() => setCalendarMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1))}
                style={[styles.calendarNavBtn, !canGoPrevMonth && styles.calendarNavBtnDisabled]}
              >
                <MaterialCommunityIcons name="chevron-left" size={20} color={canGoPrevMonth ? '#334155' : '#CBD5E1'} />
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
            <Text style={styles.calendarHint}>
              {dateTarget === 'end' ? 'Only dates within 7 days of the start date can be selected.' : 'Gray dates are in the past and cannot be selected.'}
            </Text>
            <View style={styles.weekRow}>
              {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, idx) => (
                <Text key={`${d}-${idx}`} style={styles.weekDay}>{d}</Text>
              ))}
            </View>
            <View style={styles.calendarGrid}>
              {calendarCells.map((d, idx) => {
                const isBlank = !d;
                const picked = d ? normalizeDate(d) : null;
                const isPast = picked ? picked < today : false;
                const maxEnd = addDays(startDateValue, MAX_COMBO_DAYS);
                const isBeforeStart = dateTarget === 'end' && picked ? picked < startDateValue : false;
                const isAfterLimit = dateTarget === 'end' && picked ? picked > maxEnd : false;
                const selected =
                  picked &&
                  ((dateTarget === 'start' && picked.getTime() === startDateValue.getTime()) ||
                    (dateTarget === 'end' && picked.getTime() === endDateValue.getTime()));
                const disabled = isBlank || isPast || isBeforeStart || isAfterLimit;
                return (
                  <TouchableOpacity
                    key={`${idx}-${d ? d.toISOString() : 'blank'}`}
                    disabled={disabled}
                    style={[
                      styles.calendarCell,
                      isBlank && styles.calendarCellBlank,
                      (isPast || isAfterLimit) && styles.calendarCellPast,
                      selected && styles.calendarCellSelected,
                    ]}
                    onPress={() => d && selectCalendarDate(d)}
                  >
                    <Text
                      style={[
                        styles.calendarCellText,
                        (isPast || isBeforeStart || isAfterLimit) && styles.calendarCellTextPast,
                        selected && styles.calendarCellTextSelected,
                      ]}
                    >
                      {d ? d.getDate() : ''}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <TouchableOpacity style={styles.calendarCancel} onPress={() => setDateTarget(null)}>
              <Text style={styles.ghostBtnText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <OfferPublishResultModal
        visible={publishVisible}
        pending={publishPending}
        offerTitle={name}
        onClose={() => resetToDashboard(navigation, 'HomeScreen')}
        onViewOffers={() => resetToDashboard(navigation, 'BannerScreen', 'offer')}
        onCreateAnother={() => openFreshScratchOffer(navigation)}
      />
    </ScreenSafeArea>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FBFF' },
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 8 },
  headerCenter: { flex: 1, alignItems: 'center' },
  headerTitle: { fontSize: 17, fontWeight: '800', color: '#0F172A' },
  headerSub: { fontSize: 11, color: '#64748B', marginTop: 2 },
  tabs: { flexDirection: 'row', marginHorizontal: 14, backgroundColor: '#E8F0FE', borderRadius: 16, padding: 4, gap: 4 },
  tab: { flex: 1, minHeight: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  tabActive: { backgroundColor: '#2563EB' },
  tabText: { fontSize: 11, fontWeight: '700', color: '#64748B' },
  tabTextActive: { color: '#fff' },
  content: { padding: 16, paddingBottom: 28, gap: 8 },
  label: { fontSize: 13, fontWeight: '800', color: '#0F172A', marginTop: 8 },
  miniLabel: { fontSize: 12, fontWeight: '700', color: '#64748B', marginBottom: 6 },
  inputWrap: {
    minHeight: 50,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    backgroundColor: '#fff',
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  multilineWrap: { alignItems: 'flex-start', minHeight: 96, paddingVertical: 8 },
  inputFlex: { flex: 1, color: '#0F172A', fontSize: 14, paddingVertical: 10 },
  multiline: { minHeight: 76, textAlignVertical: 'top' },
  counter: { alignSelf: 'flex-end', fontSize: 11, color: '#94A3B8' },
  tagRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  tagAddBtn: { minHeight: 50, paddingHorizontal: 16, borderRadius: 14, backgroundColor: '#2563EB', alignItems: 'center', justifyContent: 'center' },
  tagAddText: { color: '#fff', fontWeight: '800' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#EFF6FF', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 },
  chipText: { color: '#2563EB', fontWeight: '700', fontSize: 12 },
  hintBox: { flexDirection: 'row', gap: 8, backgroundColor: '#EFF6FF', borderRadius: 16, padding: 12, marginTop: 10 },
  hintText: { flex: 1, color: '#1E3A8A', fontSize: 12, lineHeight: 18 },
  pickHint: { fontSize: 12, color: '#64748B', fontWeight: '600', marginBottom: 2 },
  actionRow: { flexDirection: 'row', gap: 8 },
  sourceBtn: {
    flex: 1, minHeight: 52, borderRadius: 16, backgroundColor: '#fff', borderWidth: 1.5, borderColor: '#BFDBFE',
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 8,
  },
  sourceBtnOn: { backgroundColor: '#2563EB', borderColor: '#2563EB' },
  sourceBtnText: { color: '#2563EB', fontWeight: '800', fontSize: 13 },
  sourceBtnTextOn: { color: '#fff' },
  newItemCard: {
    backgroundColor: '#fff', borderRadius: 18, borderWidth: 1, borderColor: '#E2E8F0', padding: 12, marginTop: 8,
  },
  addItemBtn: {
    marginTop: 14, minHeight: 48, borderRadius: 14, backgroundColor: '#2563EB',
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
  },
  addItemBtnText: { color: '#fff', fontWeight: '800', fontSize: 15 },
  sectionTitle: { fontSize: 14, fontWeight: '800', color: '#0F172A', marginTop: 10 },
  emptyItems: {
    alignItems: 'center', gap: 6, backgroundColor: '#fff', borderRadius: 16, borderWidth: 1, borderColor: '#E2E8F0', padding: 18,
  },
  emptyItemsText: { color: '#64748B', fontSize: 13, textAlign: 'center', lineHeight: 18 },
  reorderHint: { fontSize: 11, color: '#64748B', marginTop: -2 },
  itemCard: { backgroundColor: '#fff', borderRadius: 14, padding: 8, borderWidth: 1, borderColor: '#E2E8F0', gap: 6 },
  itemCardDragging: { borderColor: '#93C5FD', backgroundColor: '#F8FBFF' },
  dragHandle: { width: 22, alignItems: 'center', justifyContent: 'center' },
  itemTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  itemThumb: { width: 40, height: 40, borderRadius: 10, backgroundColor: '#E2E8F0' },
  itemThumbFallback: { alignItems: 'center', justifyContent: 'center' },
  itemName: { fontSize: 13, fontWeight: '800', color: '#0F172A' },
  itemMeta: { fontSize: 11, color: '#64748B', marginTop: 1 },
  removeBtn: { width: 22, height: 22, borderRadius: 11, backgroundColor: '#F1F5F9', alignItems: 'center', justifyContent: 'center' },
  qtyRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  miniStepper: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#F8FAFC', borderRadius: 10, paddingHorizontal: 4, paddingVertical: 2 },
  miniStepBtn: { width: 22, height: 22, borderRadius: 11, backgroundColor: '#EFF6FF', alignItems: 'center', justifyContent: 'center' },
  miniStepValue: { minWidth: 14, textAlign: 'center', fontWeight: '800', fontSize: 12, color: '#0F172A' },
  priceGrid: { flexDirection: 'row', gap: 6 },
  priceBox: { flex: 1, backgroundColor: '#F8FAFC', borderRadius: 10, paddingHorizontal: 8, paddingVertical: 6, borderWidth: 1, borderColor: '#E2E8F0' },
  priceBoxEdit: { backgroundColor: '#FFF7ED', borderColor: '#FDBA74' },
  priceLabel: { fontSize: 10, fontWeight: '700', color: '#64748B', marginBottom: 1 },
  originalValue: { fontSize: 13, fontWeight: '800', color: '#94A3B8', textDecorationLine: 'line-through' },
  comboInputRow: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  comboRupee: { color: '#EA580C', fontWeight: '800', fontSize: 13 },
  comboPriceInput: { flex: 1, height: 20, padding: 0, color: '#EA580C', fontWeight: '800', fontSize: 14 },
  savePill: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: '#DCFCE7', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  savePillText: { color: '#15803D', fontSize: 11, fontWeight: '800' },
  editHint: { fontSize: 11, color: '#64748B', lineHeight: 16 },
  strike: { textDecorationLine: 'line-through', color: '#94A3B8', fontWeight: '700' },
  summaryCard: { backgroundColor: '#fff', borderRadius: 14, padding: 10, gap: 6, marginTop: 8, borderWidth: 1, borderColor: '#FDBA74' },
  summaryTitle: { fontWeight: '800', color: '#9A3412', fontSize: 13 },
  summarySub: { fontSize: 12, color: '#9A3412', marginTop: -4 },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between' },
  summaryStrong: { fontWeight: '700', color: '#0F172A' },
  saveText: { color: '#16A34A', fontWeight: '800' },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: '#FFF7ED', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8 },
  totalValue: { fontWeight: '800', color: '#EA580C', fontSize: 16 },
  muted: { color: '#64748B', fontSize: 12 },
  row: { flexDirection: 'row', gap: 10 },
  dateField: {
    minHeight: 50,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 14,
    backgroundColor: '#fff',
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dateText: { color: '#0F172A', fontWeight: '700' },
  dateHint: { fontSize: 11, color: '#64748B', marginTop: 2 },
  dayRow: { flexDirection: 'row', justifyContent: 'space-between' },
  dayChip: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#E2E8F0', alignItems: 'center', justifyContent: 'center' },
  dayChipActive: { backgroundColor: '#2563EB' },
  dayText: { color: '#64748B', fontWeight: '800' },
  dayTextActive: { color: '#fff' },
  stepper: {
    minHeight: 50,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    backgroundColor: '#fff',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
  },
  stepperBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#EFF6FF', alignItems: 'center', justifyContent: 'center' },
  stepperValue: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
  scheduleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#fff', borderRadius: 16, padding: 14, marginTop: 8, borderWidth: 1, borderColor: '#E2E8F0', gap: 10 },
  scheduleTitle: { fontWeight: '800', color: '#0F172A' },
  imageSourceRow: { flexDirection: 'row', gap: 8, marginTop: 8 },
  imageSourceBtn: { flex: 1, minHeight: 42, borderRadius: 12, backgroundColor: '#2563EB', alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6 },
  imageSourceText: { color: '#fff', fontWeight: '800' },
  livePreview: {
    backgroundColor: '#fff', borderRadius: 22, padding: 14, borderWidth: 1, borderColor: '#E2E8F0', gap: 10, marginTop: 12,
  },
  previewHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  previewKicker: { fontWeight: '800', color: '#64748B', fontSize: 12, letterSpacing: 0.2 },
  offBadge: { backgroundColor: '#DCFCE7', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  offBadgeText: { color: '#15803D', fontSize: 12, fontWeight: '800' },
  previewCarousel: { width: '100%', aspectRatio: 1, borderRadius: 16, backgroundColor: '#F8FAFC' },
  liveTitle: { fontWeight: '800', fontSize: 20, color: '#0F172A' },
  previewDesc: { fontSize: 13, color: '#475569', lineHeight: 19 },
  previewTag: { backgroundColor: '#EFF6FF', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  previewTagText: { color: '#2563EB', fontWeight: '700', fontSize: 12 },
  previewPriceCard: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: '#FFF7ED', borderRadius: 16, padding: 12,
  },
  priceCaption: { fontSize: 11, fontWeight: '700', color: '#9A3412', marginBottom: 2 },
  previewPriceRow: { flexDirection: 'row', gap: 8, alignItems: 'flex-end' },
  previewCombo: { fontSize: 24, fontWeight: '800', color: '#EA580C' },
  previewShop: { fontSize: 12, fontWeight: '700', color: '#9A3412', maxWidth: 110, textAlign: 'right' },
  previewSection: { fontSize: 13, fontWeight: '800', color: '#0F172A' },
  previewItem: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 },
  previewItemThumb: { width: 44, height: 44, borderRadius: 12, backgroundColor: '#F1F5F9' },
  previewItemName: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
  previewItemPrices: { alignItems: 'flex-end' },
  previewItemCombo: { fontSize: 14, fontWeight: '800', color: '#EA580C' },
  previewItemOriginal: { fontSize: 11, color: '#94A3B8', fontWeight: '700', textDecorationLine: 'line-through' },
  previewMeta: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#EFF6FF', borderRadius: 12, padding: 10 },
  previewMetaText: { flex: 1, color: '#1E3A8A', fontWeight: '700', fontSize: 12 },
  previewTerms: { gap: 4 },
  footer: { flexDirection: 'row', gap: 10, padding: 14, backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: '#E2E8F0' },
  ghostBtn: { flex: 1, minHeight: 50, borderRadius: 16, borderWidth: 1, borderColor: '#BFDBFE', alignItems: 'center', justifyContent: 'center' },
  ghostBtnText: { color: '#2563EB', fontWeight: '800' },
  nextBtn: { flex: 1.4, minHeight: 50, borderRadius: 16, backgroundColor: '#2563EB', alignItems: 'center', justifyContent: 'center' },
  nextBtnFull: { flex: 1 },
  nextBtnText: { color: '#fff', fontWeight: '800', fontSize: 15 },
  uploadBox: { borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#CBD5E1', borderRadius: 18, padding: 14, alignItems: 'center', backgroundColor: '#fff', gap: 8 },
  itemHero: { width: '100%', height: 150, borderRadius: 14, backgroundColor: '#E2E8F0' },
  rupee: { color: '#64748B', fontWeight: '800' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.45)', justifyContent: 'center', padding: 18 },
  calendarCard: { backgroundColor: '#fff', borderRadius: 20, padding: 16 },
  calendarHeading: { fontSize: 16, fontWeight: '800', color: '#0F172A', marginBottom: 8, textAlign: 'center' },
  calendarHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  calendarNavBtn: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F8FAFC' },
  calendarNavBtnDisabled: { backgroundColor: '#F1F5F9' },
  calendarTitle: { fontSize: 15, fontWeight: '800', color: '#111827' },
  calendarHint: { fontSize: 11, color: '#94A3B8', textAlign: 'center', marginBottom: 8 },
  weekRow: { flexDirection: 'row', marginBottom: 4 },
  weekDay: { flex: 1, textAlign: 'center', fontSize: 11, fontWeight: '800', color: '#94A3B8' },
  calendarGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  calendarCell: { width: '14.28%', height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 20 },
  calendarCellBlank: { opacity: 0 },
  calendarCellPast: { opacity: 0.4 },
  calendarCellSelected: { backgroundColor: '#2563EB' },
  calendarCellText: { fontSize: 13, fontWeight: '700', color: '#0F172A' },
  calendarCellTextPast: { color: '#94A3B8' },
  calendarCellTextSelected: { color: '#fff' },
  calendarCancel: { marginTop: 12, minHeight: 44, borderRadius: 14, borderWidth: 1, borderColor: '#BFDBFE', alignItems: 'center', justifyContent: 'center' },
});

const itemStyles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F8FBFF' },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 8 },
  headerTitle: { flex: 1, textAlign: 'center', fontSize: 18, fontWeight: '800', color: '#0F172A' },
  body: { paddingHorizontal: 18, paddingBottom: 24 },
  label: { fontSize: 13, fontWeight: '800', color: '#0F172A', marginTop: 14, marginBottom: 8 },
  imageCard: {
    backgroundColor: '#fff',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
  },
  hero: { width: '100%', height: 180, backgroundColor: '#F1F5F9' },
  heroEmpty: { height: 180, alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: '#F8FAFC' },
  heroHint: { color: '#64748B', fontSize: 13, fontWeight: '600' },
  imageActions: {
    flexDirection: 'row',
    gap: 8,
    padding: 10,
    backgroundColor: '#fff',
  },
  imageAction: {
    flex: 1,
    minHeight: 40,
    borderRadius: 12,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  imageActionText: { color: '#2563EB', fontWeight: '800', fontSize: 13 },
  field: {
    minHeight: 50,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    backgroundColor: '#fff',
    paddingHorizontal: 14,
    color: '#0F172A',
    fontSize: 15,
  },
  area: { minHeight: 92, paddingTop: 12 },
  twoCol: { flexDirection: 'row', gap: 12 },
  col: { flex: 1, minWidth: 0 },
  priceField: {
    minHeight: 50,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    backgroundColor: '#fff',
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  rupee: { color: '#64748B', fontWeight: '800', fontSize: 16 },
  priceInput: { flex: 1, color: '#0F172A', fontSize: 15, paddingVertical: 10 },
  qtyField: {
    minHeight: 50,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    backgroundColor: '#fff',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
  },
  qtyBtn: { width: 34, height: 34, borderRadius: 17, backgroundColor: '#EFF6FF', alignItems: 'center', justifyContent: 'center' },
  qtyValue: { fontSize: 16, fontWeight: '800', color: '#0F172A', minWidth: 20, textAlign: 'center' },
  toggleCard: {
    marginTop: 16,
    backgroundColor: '#fff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  toggleCopy: { flex: 1, minWidth: 0, paddingRight: 4 },
  toggleTitle: { fontSize: 14, fontWeight: '800', color: '#0F172A', lineHeight: 20 },
  toggleSub: { fontSize: 12, color: '#64748B', marginTop: 4, lineHeight: 17 },
  footer: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#fff',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  cancelBtn: {
    flex: 1,
    minHeight: 50,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: '#BFDBFE',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
  },
  cancelText: { color: '#2563EB', fontWeight: '800', fontSize: 15 },
  saveBtn: {
    flex: 1.2,
    minHeight: 50,
    borderRadius: 16,
    backgroundColor: '#2563EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveText: { color: '#fff', fontWeight: '800', fontSize: 15 },
});

export default CreateComboOfferScreen;
