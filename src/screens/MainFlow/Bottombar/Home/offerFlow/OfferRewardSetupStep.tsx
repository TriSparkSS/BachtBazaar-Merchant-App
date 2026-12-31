import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  LayoutAnimation,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  UIManager,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useNavigation } from '@react-navigation/native';
import type { CatalogPickerResult } from './OfferCatalogPickerScreen';
import { colors } from '../../../../../helpers/styles';
import {
  MerchantOfferType,
  MerchantProduct,
  MerchantService,
  MerchantSubOfferType,
} from '../../../../../services/merchantApi';
import {
  formatRupee,
  getCategoryTheme,
  getFlatDiscountScopeFromSubtype,
  getMinimumUptoDiscountCap,
  getRewardCategory,
  getSubtypeExpandDetails,
  isFlatPercentageSubtype,
  isUptoPercentageMode,
  isUptoPercentageSubtype,
  isDifferentProductSubtype,
  isNoMinPurchaseSubtype,
  isSameProductSubtype,
  isWithPurchaseSubtype,
  RewardCategory,
  subtypeToken,
} from './rewardTypeUtils';
import { getItemThumbnailUri, MerchantItemMode, toCatalogWording } from './merchantItemMode';
import SelectDropdown from './SelectDropdown';
import type { OfferFieldErrors } from './offerFlowValidation';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

const animateInfoExpand = () => {
  LayoutAnimation.configureNext(LayoutAnimation.create(220, 'easeInEaseOut', 'opacity'));
};

export type RewardSetupState = {
  selectedSubOfferTypeId: string;
  discountPercent: string;
  minimumPurchase: string;
  maximumDiscountCap: string;
  bogoMode: 'same' | 'different';
  freeItemConditionMode: 'with_purchase' | 'no_min_purchase';
  selectedProductId: string;
  selectedServiceId: string;
  freeProductId: string;
  freeServiceId: string;
  bogoMinQty: string;
  bogoFreeQty: string;
  bogoMaxFreeQty: string;
  freeItemQty: string;
  maxFreeQtyPerOrder: string;
  offerValidOn: string;
  percentageMode: 'flat' | 'upto';
  flatDiscountScope: 'cart' | 'product';
  customRewardName: string;
  extraProductIds: string[];
};

type Props = {
  selectedRewardType: MerchantOfferType | null;
  subOfferTypes: MerchantSubOfferType[];
  isLoadingSubOfferTypes: boolean;
  state: RewardSetupState;
  onChange: (patch: Partial<RewardSetupState>) => void;
  selectableProducts: MerchantProduct[];
  selectableServices: MerchantService[];
  isLoadingTargetData: boolean;
  resolveAssetUrl: (url?: string) => string;
  productImages?: Record<string, string>;
  onOfferLabelChange?: (label: string) => void;
  merchantItemMode: MerchantItemMode;
  fieldErrors?: OfferFieldErrors;
};

const OfferRewardSetupStep = ({
  selectedRewardType,
  subOfferTypes,
  isLoadingSubOfferTypes,
  state,
  onChange,
  selectableProducts,
  selectableServices,
  isLoadingTargetData,
  resolveAssetUrl,
  productImages = {},
  onOfferLabelChange,
  merchantItemMode,
  fieldErrors = {},
}: Props) => {
  const navigation = useNavigation<any>();
  const [expandedSubtypeId, setExpandedSubtypeId] = useState<string | null>(null);
  const [previewInfoOpen, setPreviewInfoOpen] = useState(false);
  const category = getRewardCategory(selectedRewardType);
  const theme = getCategoryTheme(category);

  const imageForItem = (item: { _id: string }) =>
    productImages[item._id] || getItemThumbnailUri(item as any, resolveAssetUrl);

  const selectedSubOfferType = useMemo(
    () => subOfferTypes.find((item) => item._id === state.selectedSubOfferTypeId) || null,
    [subOfferTypes, state.selectedSubOfferTypeId],
  );

  const needsDiscountValue = category === 'percentage' || category === 'flat_discount' || category === 'flat_amount';
  const showMaxCap = category === 'percentage' || category === 'flat_amount';
  const showMinPurchase =
    category !== 'free_item' ||
    state.freeItemConditionMode === 'with_purchase' ||
    isWithPurchaseSubtype(selectedSubOfferType);

  const hideMinPurchaseFreeItem =
    category === 'free_item' &&
    (state.freeItemConditionMode === 'no_min_purchase' || isNoMinPurchaseSubtype(selectedSubOfferType));

  const minUptoDiscountCap = useMemo(() => {
    if (category !== 'percentage' || !isUptoPercentageMode(state.percentageMode, selectedSubOfferType)) {
      return null;
    }
    return getMinimumUptoDiscountCap(state.discountPercent, state.minimumPurchase);
  }, [
    category,
    selectedSubOfferType,
    state.discountPercent,
    state.minimumPurchase,
    state.percentageMode,
  ]);

  const isUptoPercentageSelected = isUptoPercentageMode(state.percentageMode, selectedSubOfferType);

  const maxCapInfoText = useMemo(() => {
    if (isUptoPercentageSelected) {
      if (minUptoDiscountCap !== null && state.discountPercent.trim() && state.minimumPurchase.trim()) {
        return `Maximum discount cap cannot be less than the calculated discount from percentage and minimum purchase.\n\n${state.discountPercent}% on ${formatRupee(Number(state.minimumPurchase))} minimum purchase = at least ${formatRupee(minUptoDiscountCap)} cap required.\n\nExample: 10% discount + Minimum Purchase ₹1000 = ₹100 minimum cap.`;
      }
      return 'Maximum discount cap must be at least the discount on your minimum purchase amount.\n\nExample: 10% discount + Minimum Purchase ₹1000 = ₹100 minimum cap. Values below this will show a validation error.';
    }
    return "Set a maximum discount limit if you don't want discount to exceed a value. Leave empty if you don't want any limit.";
  }, [
    isUptoPercentageSelected,
    minUptoDiscountCap,
    state.discountPercent,
    state.minimumPurchase,
  ]);

  const bogoMode = useMemo(() => {
    if (isSameProductSubtype(selectedSubOfferType)) return 'same' as const;
    if (isDifferentProductSubtype(selectedSubOfferType)) return 'different' as const;
    return state.bogoMode;
  }, [selectedSubOfferType, state.bogoMode]);

  useEffect(() => {
    if (isSameProductSubtype(selectedSubOfferType) && state.bogoMode !== 'same') {
      onChange({ bogoMode: 'same' });
    }
    if (isDifferentProductSubtype(selectedSubOfferType) && state.bogoMode !== 'different') {
      onChange({ bogoMode: 'different' });
    }
  }, [selectedSubOfferType, state.bogoMode, onChange]);

  useEffect(() => {
    if (isWithPurchaseSubtype(selectedSubOfferType)) {
      onChange({ freeItemConditionMode: 'with_purchase' });
    }
    if (isNoMinPurchaseSubtype(selectedSubOfferType)) {
      onChange({ freeItemConditionMode: 'no_min_purchase' });
    }
  }, [selectedSubOfferType, onChange]);

  useEffect(() => {
    if (category !== 'flat_discount' || !selectedSubOfferType) return;
    const scope = getFlatDiscountScopeFromSubtype(selectedSubOfferType);
    if (state.flatDiscountScope !== scope) {
      onChange({ flatDiscountScope: scope });
    }
  }, [category, selectedSubOfferType, state.flatDiscountScope, onChange]);

  useEffect(() => {
    if (bogoMode === 'same' && state.selectedProductId) {
      onChange({ freeProductId: state.selectedProductId, freeServiceId: '' });
    }
    if (bogoMode === 'same' && state.selectedServiceId) {
      onChange({ freeServiceId: state.selectedServiceId, freeProductId: '' });
    }
  }, [bogoMode, state.selectedProductId, state.selectedServiceId, onChange]);

  const paidProduct = selectableProducts.find((p) => p._id === state.selectedProductId);
  const paidService = selectableServices.find((s) => s._id === state.selectedServiceId);
  const freeProduct =
    bogoMode === 'same'
      ? paidProduct
      : selectableProducts.find((p) => p._id === state.freeProductId);
  const freeService =
    bogoMode === 'same'
      ? paidService
      : selectableServices.find((s) => s._id === state.freeServiceId);

  const paidName = paidProduct?.name || paidService?.name || 'Selected item';
  const paidPrice = paidProduct?.discounted_price ?? paidProduct?.price ?? paidService?.discounted_price ?? paidService?.price ?? 0;
  const freeName = freeProduct?.name || freeService?.name || paidName;
  const freePrice = freeProduct?.discounted_price ?? freeProduct?.price ?? freeService?.discounted_price ?? freeService?.price ?? 0;

  const discountNum = Number(state.discountPercent) || 0;
  const minNum = Number(state.minimumPurchase) || 0;
  const previewOrderValue = minNum > 0 ? minNum : 1000;
  const previewDiscount =
    category === 'percentage'
      ? Math.round((previewOrderValue * discountNum) / 100)
      : discountNum;
  const previewPayable = Math.max(0, previewOrderValue - previewDiscount);

  const offerLabel = useMemo(() => {
    if (category === 'bogo') {
      return bogoMode === 'same'
        ? `Buy 1 Get 1 Free on ${paidName}`
        : `Buy ${paidName} Get ${freeName} Free`;
    }
    if (category === 'free_item') {
      const item = paidName;
      if (hideMinPurchaseFreeItem) return `Get ${item} Free`;
      return `Free ${item} on orders above ${formatRupee(state.minimumPurchase || minNum || 299)}`;
    }
    if (category === 'custom') {
      const name = state.customRewardName.trim() || selectedSubOfferType?.label || 'Custom Reward';
      if (hideMinPurchaseFreeItem) return name;
      return `${name} on orders above ${formatRupee(state.minimumPurchase || minNum || 499)}`;
    }
    if (category === 'percentage') {
      const pct = state.discountPercent || '0';
      const prefix = isUptoPercentageSelected ? `Upto ${pct}%` : `${pct}%`;
      return `${prefix} OFF${minNum ? ` on ${formatRupee(minNum)}+` : ''}`;
    }
    if (category === 'flat_amount' || category === 'flat_discount') {
      return `${formatRupee(state.discountPercent || 0)} OFF${minNum ? ` on ${formatRupee(minNum)}+` : ''}`;
    }
    return `${state.discountPercent || '0'} OFF`;
  }, [
    category,
    bogoMode,
    paidName,
    freeName,
    hideMinPurchaseFreeItem,
    state.minimumPurchase,
    state.discountPercent,
    state.percentageMode,
    isUptoPercentageSelected,
    state.customRewardName,
    selectedSubOfferType,
    minNum,
  ]);

  useEffect(() => {
    onOfferLabelChange?.(offerLabel);
  }, [offerLabel, onOfferLabelChange]);

  const renderSubtypeCards = (
    title: string,
    subtitle: string,
    options?: { expandable?: boolean },
  ) => {
    const expandable = options?.expandable ?? false;

    return (
    <View style={styles.sectionGap}>
      <SectionHeader title={title} infoText={subtitle} />
      {fieldErrors.subOfferType ? (
        <Text style={styles.fieldErrorText}>{fieldErrors.subOfferType}</Text>
      ) : null}
      {isLoadingSubOfferTypes ? (
        <LoadingBlock />
      ) : subOfferTypes.length === 0 ? (
        <View style={styles.infoBanner}>
          <MaterialCommunityIcons name="information-outline" size={14} color="#2563EB" />
          <Text style={styles.infoBannerText}>No discount types available right now.</Text>
        </View>
      ) : (
        <View style={styles.gap10}>
          {subOfferTypes.map((subtype, index) => {
            const selected = state.selectedSubOfferTypeId === subtype._id;
            const expanded = expandedSubtypeId === subtype._id;
            const iconUri = resolveAssetUrl(subtype.icon);
            const expandDetails = getSubtypeExpandDetails(subtype, category);

            return (
              <View
                key={subtype._id}
                style={[
                  styles.subtypeLargeCard,
                  selected && { borderColor: theme.accent, backgroundColor: theme.soft },
                ]}
              >
                <View style={styles.subtypeTopRow}>
                  <TouchableOpacity
                    style={styles.subtypeSelectArea}
                    activeOpacity={0.85}
                    onPress={() => {
                      const patch: Partial<RewardSetupState> = { selectedSubOfferTypeId: subtype._id };
                      if (category === 'percentage') {
                        if (isUptoPercentageSubtype(subtype)) patch.percentageMode = 'upto';
                        else if (isFlatPercentageSubtype(subtype)) patch.percentageMode = 'flat';
                      }
                      onChange(patch);
                    }}
                  >
                    <View style={[styles.radioOuter, selected && { borderColor: theme.accent }]}>
                      {selected ? <View style={[styles.radioInner, { backgroundColor: theme.accent }]} /> : null}
                    </View>
                    {iconUri ? (
                      <Image source={{ uri: iconUri }} style={styles.subtypeThumb} resizeMode="contain" />
                    ) : (
                      <View style={styles.subtypeThumbFallback}>
                        <MaterialCommunityIcons name="shape-outline" size={18} color="#64748B" />
                      </View>
                    )}
                    <View style={{ flex: 1 }}>
                      <View style={styles.titleRow}>
                        <Text style={styles.subtypeTitle}>{w(subtype.label || subtype.value || '')}</Text>
                        {index === 0 ? (
                          <View style={[styles.recommendedBadge, { backgroundColor: theme.soft, borderColor: theme.border }]}>
                            <Text style={[styles.recommendedText, { color: theme.accent }]}>Recommended</Text>
                          </View>
                        ) : null}
                      </View>
                      {!expandable || !expanded ? (
                        <Text style={styles.subtypeDesc} numberOfLines={expandable ? 1 : undefined}>
                          {w(expandDetails.summary)}
                        </Text>
                      ) : null}
                    </View>
                  </TouchableOpacity>

                  {expandable ? (
                    <TouchableOpacity
                      style={styles.subtypeExpandBtn}
                      onPress={() =>
                        setExpandedSubtypeId((current) => (current === subtype._id ? null : subtype._id))
                      }
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                      <MaterialCommunityIcons
                        name={expanded ? 'chevron-up' : 'chevron-down'}
                        size={20}
                        color="#64748B"
                      />
                    </TouchableOpacity>
                  ) : null}
                </View>

                {expandable && expanded ? (
                  <View style={styles.subtypeExpandBody}>
                    {expandDetails.details.map((line) => (
                      <View key={`${subtype._id}-${line}`} style={styles.subtypeDetailRow}>
                        <MaterialCommunityIcons name="circle-small" size={18} color={theme.accent} />
                        <Text style={styles.subtypeDetailText}>{w(line)}</Text>
                      </View>
                    ))}
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      )}
    </View>
    );
  };

  const renderPercentageExtras = () => (
    <>
      <SectionHeader
        title="Discount Type"
        infoText="Choose how you want to give the percentage discount."
      />
      <View style={styles.row2Cards}>
        <ChoiceCard
          selected={state.percentageMode === 'flat'}
          title="Flat Percentage"
          desc="Give a fixed percentage discount on the bill."
          example="Example: 20% OFF"
          accent={theme.accent}
          onPress={() => onChange({ percentageMode: 'flat' })}
        />
        <ChoiceCard
          selected={state.percentageMode === 'upto'}
          title="Upto Percentage"
          desc="Give a maximum limit of discount."
          example="Example: Upto 30% OFF"
          accent={theme.accent}
          onPress={() => onChange({ percentageMode: 'upto' })}
        />
      </View>
    </>
  );

  const w = (text: string) => toCatalogWording(text, merchantItemMode);
  const catalogTypeForMode = merchantItemMode === 'service' ? 'service' : 'product';
  const subtypeText = subtypeToken(selectedSubOfferType);
  const isEntireBillPercentage =
    category === 'percentage' &&
    (subtypeText.includes('entire') ||
      subtypeText.includes('bill') ||
      (state.percentageMode === 'flat' && !subtypeText.includes('product') && !subtypeText.includes('item')));

  const openCatalogPicker = (
    selectedProductId: string,
    selectedServiceId: string,
    title: string,
    onPicked: (result: CatalogPickerResult) => void,
    options?: { allowMultiple?: boolean; selectedIds?: string[]; onSelectMany?: (results: CatalogPickerResult[]) => void },
  ) => {
    if (merchantItemMode === 'unknown') return;
    navigation.navigate('OfferCatalogPickerScreen', {
      catalogType: catalogTypeForMode,
      selectedId: selectedProductId || selectedServiceId,
      title,
      preloadedProducts: selectableProducts,
      preloadedServices: selectableServices,
      onSelect: onPicked,
      allowMultiple: options?.allowMultiple,
      selectedIds: options?.selectedIds,
      onSelectMany: options?.onSelectMany,
    });
  };

  const renderProductPicker = (
    label: string,
    subtitle: string,
    productId: string,
    serviceId: string,
    onSelectProduct: (id: string) => void,
    onSelectService: (id: string) => void,
    disabled?: boolean,
    showFreeTag?: boolean,
    errorMessage?: string,
  ) => {
    const selectedProduct = selectableProducts.find((p) => p._id === productId) || null;
    const selectedService = selectableServices.find((s) => s._id === serviceId) || null;
    const selectedItem = selectedProduct || selectedService;

    const handleOpenPicker = () => {
      openCatalogPicker(productId, serviceId, label, (result) => {
        if (result.kind === 'product') onSelectProduct(result.id);
        else onSelectService(result.id);
      });
    };

    return (
      <View style={styles.sectionGap}>
        <SectionHeader title={label} infoText={subtitle} />
        {merchantItemMode === 'unknown' ? (
          <View style={styles.infoBanner}>
            <MaterialCommunityIcons name="alert-circle-outline" size={14} color="#1D4ED8" />
            <Text style={styles.infoBannerText}>
              Shop category type is missing. Set your category in shop profile to load the correct list.
            </Text>
          </View>
        ) : null}

        {selectedItem ? (
          <View style={styles.selectedItemCard}>
            {imageForItem(selectedItem) ? (
              <Image
                source={{ uri: imageForItem(selectedItem) }}
                style={styles.itemImage}
                resizeMode="contain"
              />
            ) : (
              <View style={styles.itemImageFallback}>
                <MaterialCommunityIcons
                  name={merchantItemMode === 'service' ? 'briefcase-outline' : 'package-variant'}
                  size={22}
                  color="#94A3B8"
                />
              </View>
            )}
            <View style={{ flex: 1 }}>
              <Text style={styles.itemTitle}>{selectedItem.name}</Text>
              <Text style={styles.itemPrice}>
                {showFreeTag ? 'FREE' : formatRupee(selectedItem.discounted_price ?? selectedItem.price ?? 0)}
              </Text>
            </View>
            {!disabled ? (
              <TouchableOpacity style={styles.changeBtn} onPress={handleOpenPicker}>
                <Text style={styles.changeBtnText}>Change</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        ) : (
          <TouchableOpacity
            style={[styles.addItemBtn, errorMessage && styles.addItemBtnError]}
            onPress={handleOpenPicker}
            disabled={disabled || merchantItemMode === 'unknown'}
          >
            <MaterialCommunityIcons name="plus-circle-outline" size={18} color={errorMessage ? '#DC2626' : theme.accent} />
            <Text style={[styles.addItemBtnText, { color: errorMessage ? '#DC2626' : theme.accent }]}>
              Select {merchantItemMode === 'service' ? 'Service' : 'Product'}
            </Text>
          </TouchableOpacity>
        )}
        {errorMessage ? <Text style={styles.fieldErrorText}>{errorMessage}</Text> : null}
      </View>
    );
  };

  const renderMultiProductPicker = () => {
    const selectedItems = [
      ...selectableProducts.filter((product) => state.extraProductIds.includes(product._id)),
      ...selectableServices.filter((service) => state.extraProductIds.includes(service._id)),
    ];
    const pickerTitle = merchantItemMode === 'service' ? 'Select services' : 'Select products';
    return (
      <View style={styles.sectionGap}>
        <SectionHeader
          title={merchantItemMode === 'service' ? 'Select Services' : 'Select Products'}
          infoText="Choose one or more catalog items for this entire-bill offer. Customers see these in the offer preview."
        />
        {selectedItems.map((item) => (
          <View key={item._id} style={styles.selectedItemCard}>
            {imageForItem(item) ? (
              <Image
                source={{ uri: imageForItem(item) }}
                style={styles.itemImage}
                resizeMode="contain"
              />
            ) : (
              <View style={styles.itemImageFallback}>
                <MaterialCommunityIcons name="package-variant" size={22} color="#94A3B8" />
              </View>
            )}
            <View style={{ flex: 1 }}>
              <Text style={styles.itemTitle}>{item.name}</Text>
              <Text style={styles.itemPrice}>{formatRupee(item.discounted_price ?? item.price ?? 0)}</Text>
            </View>
            <TouchableOpacity
              style={styles.changeBtn}
              onPress={() =>
                onChange({ extraProductIds: state.extraProductIds.filter((id) => id !== item._id) })
              }
            >
              <Text style={styles.changeBtnText}>Remove</Text>
            </TouchableOpacity>
          </View>
        ))}
        <TouchableOpacity
          style={styles.addItemBtn}
          onPress={() =>
            openCatalogPicker('', '', pickerTitle, () => undefined, {
              allowMultiple: true,
              selectedIds: state.extraProductIds,
              onSelectMany: (results) =>
                onChange({ extraProductIds: Array.from(new Set(results.map((item) => item.id))) }),
            })
          }
        >
          <MaterialCommunityIcons name="plus-circle-outline" size={18} color={theme.accent} />
          <Text style={[styles.addItemBtnText, { color: theme.accent }]}>{pickerTitle}</Text>
        </TouchableOpacity>
      </View>
    );
  };

  const qtyOptions = ['1', '2', '3', '4', '5'];
  const validOnOptions =
    merchantItemMode === 'service'
      ? ['All Services (No restrictions)', 'Selected services only']
      : merchantItemMode === 'product'
        ? ['All Products (No restrictions)', 'Selected products only']
        : ['All Items (No restrictions)', 'Selected items only'];

  const renderOfferRules = () => (
    <View style={styles.sectionGap}>
      <SectionHeader
        title="Offer Rules"
        infoText="Set the conditions and limits for this offer."
      />
      {category === 'free_item' ? (
        <>
          <SelectDropdown
            label="Free Item Quantity"
            value={state.freeItemQty}
            options={qtyOptions}
            onSelect={(v) => onChange({ freeItemQty: v })}
          />
          <SelectDropdown
            label="Max Free Quantity per Order"
            value={state.maxFreeQtyPerOrder}
            options={qtyOptions}
            onSelect={(v) => onChange({ maxFreeQtyPerOrder: v })}
          />
          <SelectDropdown
            label="Offer Valid On"
            value={state.offerValidOn}
            options={validOnOptions}
            onSelect={(v) => onChange({ offerValidOn: v })}
          />
        </>
      ) : (
        <>
          <View style={styles.row2}>
            <View style={{ flex: 1 }}>
              <SelectDropdown
                label="Minimum Purchase Qty"
                value={state.bogoMinQty}
                options={qtyOptions}
                onSelect={(v) => onChange({ bogoMinQty: v })}
              />
            </View>
            <View style={{ flex: 1 }}>
              <SelectDropdown
                label={w('Free Product Qty')}
                value={state.bogoFreeQty}
                options={qtyOptions}
                onSelect={(v) => onChange({ bogoFreeQty: v })}
              />
            </View>
          </View>
          <SelectDropdown
            label="Maximum Free Qty per Order (Optional)"
            value={state.bogoMaxFreeQty}
            options={qtyOptions}
            onSelect={(v) => onChange({ bogoMaxFreeQty: v })}
          />
        </>
      )}
    </View>
  );

  const renderPreview = () => {
    let content: React.ReactNode = null;

    if (category === 'percentage' || category === 'flat_amount' || category === 'flat_discount') {
      content = (
        <View style={styles.previewFlow}>
          <Text style={styles.previewFlowLabel}>If order value is {formatRupee(previewOrderValue)}</Text>
          <MaterialCommunityIcons name="arrow-right" size={16} color="#94A3B8" />
          <Text style={styles.previewFlowLabel}>
            Discount ({category === 'percentage' ? `${discountNum}%` : formatRupee(discountNum)})
          </Text>
          <MaterialCommunityIcons name="arrow-right" size={16} color="#94A3B8" />
          <Text style={[styles.previewFlowValue, { color: theme.accent }]}>= {formatRupee(previewPayable)}</Text>
        </View>
      );
    } else if (category === 'bogo') {
      content = (
        <View style={styles.previewFlow}>
          <Text style={styles.previewFlowLabel}>Buys {state.bogoMinQty || '1'} × {paidName}</Text>
          <MaterialCommunityIcons name="arrow-right" size={16} color="#94A3B8" />
          <Text style={[styles.previewFlowValue, { color: '#16A34A' }]}>Gets FREE {freeName}</Text>
          <MaterialCommunityIcons name="arrow-right" size={16} color="#94A3B8" />
          <Text style={[styles.previewFlowValue, { color: theme.accent }]}>
            Pays {formatRupee(Number(paidPrice) * Number(state.bogoMinQty || 1))}
          </Text>
        </View>
      );
    } else if (category === 'free_item' || category === 'custom') {
      content = (
        <View style={styles.previewFlow}>
          <Text style={styles.previewFlowLabel}>
            {hideMinPurchaseFreeItem ? 'Customer gets' : `Orders above ${formatRupee(state.minimumPurchase || 299)}`}
          </Text>
          <MaterialCommunityIcons name="arrow-right" size={16} color="#94A3B8" />
          <Text style={[styles.previewFlowValue, { color: '#16A34A' }]}>
            Gets {category === 'custom' ? state.customRewardName || 'Reward' : freeName} FREE
          </Text>
          {!hideMinPurchaseFreeItem ? (
            <>
              <MaterialCommunityIcons name="arrow-right" size={16} color="#94A3B8" />
              <Text style={[styles.previewFlowValue, { color: theme.accent }]}>
                Pays {formatRupee(state.minimumPurchase || 299)}+
              </Text>
            </>
          ) : null}
        </View>
      );
    }

    return (
      <View style={styles.sectionGap}>
        <View style={styles.previewHeaderRow}>
          <View style={styles.previewHeaderLeft}>
            <Text style={[styles.previewHeader, { color: theme.accent }]}>How it will work (Preview)</Text>
            <InfoTipToggle
              open={previewInfoOpen}
              onPress={() => {
                animateInfoExpand();
                setPreviewInfoOpen((prev) => !prev);
              }}
              label="Preview"
            />
          </View>
          <Text style={styles.viewExampleLink}>View Example</Text>
        </View>
        {previewInfoOpen ? (
          <InfoExpandPanel text="This is just a preview. Final offer may change based on rules." />
        ) : null}
        <View style={[styles.previewBox, { backgroundColor: theme.soft, borderColor: theme.border }]}>
          {content}
        </View>
      </View>
    );
  };

  const renderOfferLabel = () => (
    <View style={styles.sectionGap}>
      <SectionHeader
        title="Offer Label (For Customers)"
        infoText="This will be shown to customers on the offer details. Keep it short and catchy to attract customers."
      />
      <View style={[styles.offerLabelCard, { borderColor: theme.border, backgroundColor: theme.soft }]}>
        <MaterialCommunityIcons name="tag-outline" size={18} color={theme.accent} />
        <View style={{ flex: 1 }}>
          <Text style={styles.offerLabelValue}>{offerLabel}</Text>
        </View>
      </View>
    </View>
  );

  const discountValueTitle =
    category === 'percentage'
      ? 'Discount Value'
      : category === 'flat_amount'
        ? 'Discount Amount *'
        : 'Discount Value';

  return (
    <View style={styles.gap12}>
      <View style={[styles.summaryCard, { backgroundColor: theme.soft, borderColor: theme.border }]}>
        {resolveAssetUrl((selectedRewardType as any)?.icon) ? (
          <Image source={{ uri: resolveAssetUrl((selectedRewardType as any)?.icon) }} style={styles.summaryIcon} resizeMode="contain" />
        ) : (
          <View style={[styles.summaryIconFallback, { backgroundColor: theme.accent }]}>
            <MaterialCommunityIcons
              name={
                category === 'percentage'
                  ? 'percent'
                  : category === 'bogo'
                    ? 'shopping'
                    : category === 'free_item'
                      ? 'gift'
                      : 'currency-inr'
              }
              size={20}
              color="#fff"
            />
          </View>
        )}
        <View style={{ flex: 1 }}>
          <Text style={styles.summaryTitle}>{w(selectedRewardType?.label || 'Offer Type')}</Text>
          <Text style={styles.summaryDesc}>{w(selectedRewardType?.description || 'Configure reward details')}</Text>
        </View>
        <View style={[styles.exampleBox, { borderColor: theme.border }]}>
          <Text style={[styles.exampleLabel, { color: theme.accent }]}>Example</Text>
          <Text style={[styles.exampleValue, { color: theme.accent }]}>{theme.example}</Text>
        </View>
      </View>

      {isLoadingTargetData ? (
        <LoadingBlock label={w('Loading products...')} />
      ) : null}

      {category === 'percentage' && subOfferTypes.length > 0
        ? renderSubtypeCards('Discount Type', 'Choose how you want to give the percentage discount.')
        : null}
      {category === 'percentage' && subOfferTypes.length === 0 ? renderPercentageExtras() : null}
      {isEntireBillPercentage || category === 'flat_amount' ? renderMultiProductPicker() : null}

      {category === 'flat_discount' && subOfferTypes.length > 0
        ? renderSubtypeCards(
            'Discount Type',
            'Choose how you want to apply the flat discount.',
            { expandable: true },
          )
        : null}
      {category === 'flat_discount' && subOfferTypes.length === 0 && !isLoadingSubOfferTypes ? (
        <View style={styles.infoBanner}>
          <MaterialCommunityIcons name="information-outline" size={14} color="#2563EB" />
          <Text style={styles.infoBannerText}>No flat discount types available from server.</Text>
        </View>
      ) : null}

      {(category === 'bogo' ||
        category === 'free_item' ||
        category === 'custom' ||
        category === 'generic') &&
      subOfferTypes.length > 0
        ? renderSubtypeCards(
            category === 'bogo' ? 'Offer Type' : category === 'free_item' ? 'Free Item Type' : 'Offer Subtype',
            category === 'bogo'
              ? 'Choose how you want to apply this offer.'
              : 'Select the option that matches your offer.',
          )
        : null}

      {category === 'flat_discount' && state.flatDiscountScope === 'cart' ? renderMultiProductPicker() : null}

      {category === 'flat_discount' && state.flatDiscountScope === 'product'
        ? renderProductPicker(
            merchantItemMode === 'service' ? 'Select Service' : 'Select Product',
            'Choose the item this flat discount applies to.',
            state.selectedProductId,
            state.selectedServiceId,
            (id) => onChange({ selectedProductId: id, selectedServiceId: '' }),
            (id) => onChange({ selectedServiceId: id, selectedProductId: '' }),
            false,
            false,
            fieldErrors.flatDiscountProduct,
          )
        : null}

      {category === 'custom' ? (
        <>
          <SectionHeader
            title="Reward Name"
            infoText="Give a name to your custom reward (visible to customers)."
          />
          <IconField
            icon="tag-outline"
            value={state.customRewardName}
            onChangeText={(customRewardName) => onChange({ customRewardName })}
            placeholder="e.g. Extra Gift with every order"
            maxLength={40}
            error={fieldErrors.customRewardName}
          />
        </>
      ) : null}

      {fieldErrors.shopCategory ? (
        <View style={styles.errorBanner}>
          <MaterialCommunityIcons name="alert-circle-outline" size={16} color="#DC2626" />
          <Text style={styles.errorBannerText}>{fieldErrors.shopCategory}</Text>
        </View>
      ) : null}

      {(category === 'bogo' || category === 'free_item') && subOfferTypes.length === 0 && category === 'bogo' ? (
        <>
          <SectionHeader
            title="Offer Type"
            infoText="Choose how you want to apply this offer."
          />
          <View style={styles.row2Cards}>
            <ChoiceCard
              selected={bogoMode === 'same'}
              title={w('Same Product')}
              desc={w('Buy a product and get the same product free.')}
              example={merchantItemMode === 'service' ? 'Buy 1 Haircut, Get 1 Free' : 'Buy 1 T-Shirt, Get 1 Free'}
              accent={theme.accent}
              onPress={() => onChange({ bogoMode: 'same' })}
            />
            <ChoiceCard
              selected={bogoMode === 'different'}
              title={w('Different Product')}
              desc={w('Buy one product and get another free.')}
              example={merchantItemMode === 'service' ? 'Buy Haircut, Get Head Massage Free' : 'Buy T-Shirt, Get Cap Free'}
              accent={theme.accent}
              onPress={() => onChange({ bogoMode: 'different' })}
            />
          </View>
        </>
      ) : null}

      {category === 'free_item' || category === 'custom'
        ? renderProductPicker(
            category === 'free_item' ? 'Select Free Item' : 'Reward Item',
            category === 'free_item'
              ? 'Choose the item that customers will get for free.'
              : 'Define the reward that customers will get.',
            state.selectedProductId,
            state.selectedServiceId,
            (id) => onChange({ selectedProductId: id, selectedServiceId: '' }),
            (id) => onChange({ selectedServiceId: id, selectedProductId: '' }),
            false,
            category === 'free_item',
            fieldErrors.rewardItem,
          )
        : null}

      {category === 'bogo' ? (
        <>
          {renderProductPicker(
            merchantItemMode === 'service' ? 'Customer Buys (Paid Service)' : 'Customer Buys (Paid Product)',
            merchantItemMode === 'service'
              ? 'Customer has to purchase this service.'
              : 'Customer has to purchase this product.',
            state.selectedProductId,
            state.selectedServiceId,
            (id) => onChange({ selectedProductId: id, selectedServiceId: '' }),
            (id) => onChange({ selectedServiceId: id, selectedProductId: '' }),
            false,
            undefined,
            fieldErrors.paidItem,
          )}
          {renderProductPicker(
            merchantItemMode === 'service' ? 'Customer Gets (Free Service)' : 'Customer Gets (Free Product)',
            merchantItemMode === 'service'
              ? 'Customer will get this service for free.'
              : 'Customer will get this product for free.',
            bogoMode === 'same' ? state.selectedProductId : state.freeProductId,
            bogoMode === 'same' ? state.selectedServiceId : state.freeServiceId,
            (id) => onChange({ freeProductId: id, freeServiceId: '' }),
            (id) => onChange({ freeServiceId: id, freeProductId: '' }),
            bogoMode === 'same',
            true,
            fieldErrors.freeItem,
          )}
        </>
      ) : null}

      {(category === 'free_item' || category === 'custom') && subOfferTypes.length === 0 ? (
        <View style={styles.sectionGap}>
          <SectionHeader
            title="Set Offer Condition"
            infoText="Choose when customers will get this reward."
          />
          <View style={styles.gap10}>
            <ChoiceCard
              selected={state.freeItemConditionMode === 'with_purchase'}
              title="With Purchase"
              desc="Customer has to buy something to get this reward."
              example="Free item on order above ₹299"
              accent={theme.accent}
              fullWidth
              onPress={() => onChange({ freeItemConditionMode: 'with_purchase' })}
            />
            <ChoiceCard
              selected={state.freeItemConditionMode === 'no_min_purchase'}
              title="No Minimum Purchase"
              desc="Customer can get the reward without any purchase."
              example="Get Free Sticker"
              accent={theme.accent}
              fullWidth
              onPress={() => onChange({ freeItemConditionMode: 'no_min_purchase' })}
            />
          </View>
        </View>
      ) : null}

      {needsDiscountValue ? (
        <View style={styles.sectionGap}>
          <SectionHeader
            title={category === 'flat_amount' ? 'Discount Details' : discountValueTitle}
            infoText={
              category === 'flat_amount'
                ? 'Enter the flat amount discount you want to offer. Example: Enter 100 to give ₹100 OFF.'
                : category === 'percentage'
                  ? 'Enter the percentage discount. Customers will get this exact discount on eligible amount.'
                  : 'Enter the flat discount amount you want to offer.'
            }
          />
          <IconField
            prefix={category === 'percentage' ? undefined : '₹'}
            icon={category === 'percentage' ? 'percent' : undefined}
            value={state.discountPercent}
            onChangeText={(discountPercent) => onChange({ discountPercent })}
            placeholder={category === 'percentage' ? 'e.g. 20' : 'e.g. 100'}
            keyboardType="numeric"
            error={fieldErrors.discountPercent}
          />
        </View>
      ) : null}

      {showMinPurchase && !hideMinPurchaseFreeItem ? (
        <View style={styles.sectionGap}>
          <SectionHeader
            title={
              category === 'free_item' || category === 'custom'
                ? 'Minimum Purchase Amount (With Purchase Only)'
                : 'Minimum Purchase (Optional)'
            }
            infoText={
              category === 'free_item'
                ? 'Set minimum order value to get the free item.'
                : 'Set a minimum order value to make this offer applicable.'
            }
          />
          <IconField
            prefix="₹"
            value={state.minimumPurchase}
            onChangeText={(minimumPurchase) => onChange({ minimumPurchase })}
            placeholder="e.g. 500"
            keyboardType="numeric"
            error={fieldErrors.minimumPurchase}
          />
        </View>
      ) : null}

      {showMaxCap ? (
        <View style={styles.sectionGap}>
          <SectionHeader title="Maximum Discount Cap (Optional)" infoText={maxCapInfoText} />
          <IconField
            prefix="₹"
            value={state.maximumDiscountCap}
            onChangeText={(maximumDiscountCap) => onChange({ maximumDiscountCap })}
            placeholder={minUptoDiscountCap !== null ? `Min ${formatRupee(minUptoDiscountCap)}` : 'e.g. 500'}
            keyboardType="numeric"
            error={fieldErrors.maximumDiscountCap}
          />
        </View>
      ) : null}

      {(category === 'bogo' || category === 'free_item') ? renderOfferRules() : null}

      {renderPreview()}
      {renderOfferLabel()}
    </View>
  );
};

const InfoExpandPanel = ({ text }: { text: string }) => (
  <View style={styles.infoExpandPanel}>
    <Text style={styles.infoExpandText}>{text}</Text>
  </View>
);

const InfoTipToggle = ({
  open,
  onPress,
  label,
}: {
  open: boolean;
  onPress: () => void;
  label: string;
}) => (
  <TouchableOpacity
    onPress={onPress}
    style={[styles.infoTipBtn, open && styles.infoTipBtnActive]}
    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
    accessibilityRole="button"
    accessibilityLabel={`${open ? 'Hide' : 'Show'} information about ${label}`}
  >
    <MaterialCommunityIcons
      name={open ? 'chevron-up' : 'chevron-down'}
      size={20}
      color={open ? colors.white : colors.primary}
    />
  </TouchableOpacity>
);

const SectionHeader = ({
  title,
  infoText,
}: {
  title: string;
  infoText?: string;
}) => {
  const [open, setOpen] = useState(false);

  return (
    <View style={styles.sectionHeaderWrap}>
      <View style={styles.sectionHeaderRow}>
        <Text style={styles.sectionTitle}>{title}</Text>
        {infoText ? (
          <InfoTipToggle
            open={open}
            onPress={() => {
              animateInfoExpand();
              setOpen((prev) => !prev);
            }}
            label={title}
          />
        ) : null}
      </View>
      {infoText && open ? <InfoExpandPanel text={infoText} /> : null}
    </View>
  );
};

const LoadingBlock = ({ label = 'Loading...' }: { label?: string }) => (
  <View style={styles.loadingWrap}>
    <ActivityIndicator color={colors.primary} />
    <Text style={styles.loadingText}>{label}</Text>
  </View>
);

const IconField = ({
  icon,
  prefix,
  value,
  onChangeText,
  placeholder,
  keyboardType = 'default',
  maxLength,
  error,
}: {
  icon?: string;
  prefix?: string;
  value: string;
  onChangeText: (v: string) => void;
  placeholder: string;
  keyboardType?: 'default' | 'numeric';
  maxLength?: number;
  error?: string;
}) => (
  <View>
    <View style={[styles.iconFieldWrap, error && styles.iconFieldWrapError]}>
    {prefix ? <Text style={styles.iconFieldPrefix}>{prefix}</Text> : null}
    {icon ? (
      <MaterialCommunityIcons name={icon as any} size={18} color="#64748B" style={styles.iconFieldIcon} />
    ) : null}
    <TextInput
      style={styles.iconFieldInput}
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor="#9CA3AF"
      keyboardType={keyboardType}
      maxLength={maxLength}
    />
    </View>
    {error ? <Text style={styles.fieldErrorText}>{error}</Text> : null}
  </View>
);

const ChoiceCard = ({
  selected,
  title,
  desc,
  example,
  accent,
  onPress,
  fullWidth,
}: {
  selected: boolean;
  title: string;
  desc: string;
  example: string;
  accent: string;
  onPress: () => void;
  fullWidth?: boolean;
}) => (
  <TouchableOpacity
    style={[
      styles.choiceCard,
      fullWidth && { width: '100%' },
      selected && { borderColor: accent, backgroundColor: '#FFFBEB' },
    ]}
    onPress={onPress}
  >
    <View style={[styles.radioOuter, selected && { borderColor: accent }]}>
      {selected ? <View style={[styles.radioInner, { backgroundColor: accent }]} /> : null}
    </View>
    <View style={{ flex: 1 }}>
      <Text style={styles.choiceCardTitle}>{title}</Text>
      <Text style={styles.choiceCardDesc}>{desc}</Text>
      <Text style={[styles.choiceCardExample, { color: accent }]}>{example}</Text>
    </View>
  </TouchableOpacity>
);

export default OfferRewardSetupStep;
export { getRewardCategory };

const styles = StyleSheet.create({
  gap12: { gap: 12, paddingBottom: 8 },
  gap10: { gap: 10 },
  sectionGap: { marginTop: 4 },
  summaryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
  },
  summaryIcon: { width: 48, height: 48, borderRadius: 12 },
  summaryIconFallback: {
    width: 48,
    height: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryTitle: { fontSize: 15, fontWeight: '800', color: '#111827' },
  summaryDesc: { fontSize: 12, color: '#64748B', marginTop: 2 },
  exampleBox: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 6,
    alignItems: 'center',
    minWidth: 72,
  },
  exampleLabel: { fontSize: 10, fontWeight: '700' },
  exampleValue: { fontSize: 11, fontWeight: '800', marginTop: 2, textAlign: 'center' },
  sectionHeaderWrap: {
    marginBottom: 8,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  sectionTitle: { fontSize: 14, fontWeight: '800', color: '#111827', flex: 1 },
  infoTipBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#EFF6FF',
  },
  infoTipBtnActive: {
    backgroundColor: colors.primary,
  },
  infoExpandPanel: {
    marginTop: 8,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  infoExpandText: {
    fontSize: 12,
    color: '#475569',
    lineHeight: 18,
  },
  subtypeLargeCard: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 12,
    backgroundColor: '#fff',
  },
  subtypeTopRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  subtypeSelectArea: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  radioOuter: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  radioInner: { width: 10, height: 10, borderRadius: 5 },
  subtypeThumb: { width: 40, height: 40, borderRadius: 10 },
  subtypeThumbFallback: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  subtypeTitle: { fontSize: 13, fontWeight: '800', color: '#111827' },
  subtypeDesc: { fontSize: 11, color: '#64748B', marginTop: 4, lineHeight: 16 },
  subtypeExpandBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F8FAFC',
  },
  subtypeExpandBody: {
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#EEF2F7',
    gap: 4,
  },
  subtypeDetailRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 2,
  },
  subtypeDetailText: {
    flex: 1,
    fontSize: 11,
    color: '#475569',
    lineHeight: 17,
  },
  recommendedBadge: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  recommendedText: { fontSize: 10, fontWeight: '700' },
  row2Cards: { flexDirection: 'row', gap: 8 },
  choiceCard: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 10,
    flexDirection: 'row',
    gap: 8,
    backgroundColor: '#fff',
  },
  choiceCardTitle: { fontSize: 12, fontWeight: '800', color: '#111827' },
  choiceCardDesc: { fontSize: 11, color: '#64748B', marginTop: 2 },
  choiceCardExample: { fontSize: 10, fontWeight: '700', marginTop: 6 },
  iconFieldWrap: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    backgroundColor: '#FAFAFA',
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: 12,
  },
  iconFieldWrapError: {
    borderColor: '#FCA5A5',
    backgroundColor: '#FEF2F2',
  },
  fieldErrorText: {
    fontSize: 12,
    color: '#DC2626',
    fontWeight: '600',
    marginTop: 6,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 10,
    padding: 10,
  },
  errorBannerText: {
    flex: 1,
    fontSize: 12,
    color: '#B91C1C',
    fontWeight: '600',
  },
  addItemBtnError: {
    borderColor: '#FCA5A5',
    backgroundColor: '#FEF2F2',
  },
  iconFieldIcon: { marginLeft: 12 },
  iconFieldPrefix: {
    marginLeft: 12,
    fontSize: 15,
    fontWeight: '700',
    color: '#64748B',
  },
  iconFieldInput: { flex: 1, marginLeft: 8, color: '#111827', fontSize: 14, paddingVertical: 12 },
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#EFF6FF',
    borderRadius: 10,
    padding: 10,
    marginTop: 8,
  },
  infoBannerText: { flex: 1, fontSize: 11, color: '#334155', lineHeight: 16 },
  tipBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEF9C3',
    borderRadius: 10,
    padding: 10,
    marginTop: 4,
  },
  tipBannerText: { flex: 1, fontSize: 11, color: '#713F12', lineHeight: 16 },
  previewHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  previewHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flex: 1,
  },
  previewHeader: { fontSize: 13, fontWeight: '800' },
  viewExampleLink: { fontSize: 12, color: '#64748B', fontWeight: '700' },
  previewBox: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  previewFlow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  previewFlowLabel: { fontSize: 12, color: '#475569', fontWeight: '600' },
  previewFlowValue: { fontSize: 13, fontWeight: '800' },
  offerLabelCard: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    flexDirection: 'row',
    gap: 10,
    alignItems: 'flex-start',
  },
  offerLabelValue: { fontSize: 14, fontWeight: '800', color: '#111827' },
  offerLabelHint: { fontSize: 11, color: '#64748B', marginTop: 4 },
  selectedItemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 10,
    backgroundColor: '#fff',
  },
  itemImage: { width: 56, height: 56, borderRadius: 10 },
  itemImageFallback: {
    width: 56,
    height: 56,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemTitle: { fontSize: 14, fontWeight: '800', color: '#111827' },
  itemPrice: { fontSize: 12, color: '#1D4ED8', fontWeight: '800', marginTop: 2 },
  changeBtn: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  changeBtnText: { fontSize: 12, fontWeight: '700', color: '#334155' },
  choiceRow: { flexDirection: 'row', gap: 8, marginTop: 8 },
  choiceChip: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F8FAFC',
  },
  choiceChipActive: { borderColor: '#93C5FD', backgroundColor: '#EFF6FF' },
  choiceChipText: { fontSize: 12, color: '#475569', fontWeight: '700' },
  choiceChipTextActive: { color: '#1D4ED8' },
  catalogListWrap: { marginTop: 8 },
  catalogScroll: { maxHeight: 260 },
  catalogRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 10,
    backgroundColor: '#fff',
    marginBottom: 8,
  },
  catalogRowActive: { borderColor: '#86EFAC', backgroundColor: '#F0FDF4' },
  catalogThumb: { width: 52, height: 52, borderRadius: 10, backgroundColor: '#E2E8F0' },
  catalogThumbFallback: {
    width: 52,
    height: 52,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  catalogName: { fontSize: 14, fontWeight: '800', color: '#111827' },
  catalogPrice: { fontSize: 12, color: '#1D4ED8', fontWeight: '800', marginTop: 2 },
  addItemBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 48,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#CBD5E1',
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
  },
  addItemBtnText: { fontSize: 13, fontWeight: '800' },
  emptyHint: { fontSize: 12, color: '#64748B' },
  row2: { flexDirection: 'row', gap: 8 },
  loadingWrap: { paddingVertical: 16, alignItems: 'center', gap: 8 },
  loadingText: { fontSize: 12, color: '#64748B', fontWeight: '600' },
});
