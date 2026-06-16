import React, { useEffect, useMemo } from 'react';
import {
  ActivityIndicator,
  Image,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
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
  getRewardCategory,
  isDifferentProductSubtype,
  isNoMinPurchaseSubtype,
  isSameProductSubtype,
  isWithPurchaseSubtype,
  RewardCategory,
} from './rewardTypeUtils';
import { getItemThumbnailUri, MerchantItemMode } from './merchantItemMode';
import SelectDropdown from './SelectDropdown';
import type { OfferFieldErrors } from './offerFlowValidation';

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
  onOfferLabelChange,
  merchantItemMode,
  fieldErrors = {},
}: Props) => {
  const navigation = useNavigation<any>();
  const category = getRewardCategory(selectedRewardType);
  const theme = getCategoryTheme(category);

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
      const prefix = state.percentageMode === 'upto' ? `Upto ${pct}%` : `${pct}%`;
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
    state.customRewardName,
    selectedSubOfferType,
    minNum,
  ]);

  useEffect(() => {
    onOfferLabelChange?.(offerLabel);
  }, [offerLabel, onOfferLabelChange]);

  const renderSubtypeCards = (title: string, subtitle: string) => (
    <View style={styles.sectionGap}>
      <SectionHeader title={title} subtitle={subtitle} />
      {fieldErrors.subOfferType ? (
        <Text style={styles.fieldErrorText}>{fieldErrors.subOfferType}</Text>
      ) : null}
      {isLoadingSubOfferTypes ? (
        <LoadingBlock />
      ) : (
        <View style={styles.gap10}>
          {subOfferTypes.map((subtype, index) => {
            const selected = state.selectedSubOfferTypeId === subtype._id;
            const iconUri = resolveAssetUrl(subtype.icon);
            return (
              <TouchableOpacity
                key={subtype._id}
                style={[
                  styles.subtypeLargeCard,
                  selected && { borderColor: theme.accent, backgroundColor: theme.soft },
                ]}
                onPress={() => onChange({ selectedSubOfferTypeId: subtype._id })}
              >
                <View style={styles.subtypeTopRow}>
                  <View style={[styles.radioOuter, selected && { borderColor: theme.accent }]}>
                    {selected ? <View style={[styles.radioInner, { backgroundColor: theme.accent }]} /> : null}
                  </View>
                  {iconUri ? (
                    <Image source={{ uri: iconUri }} style={styles.subtypeThumb} />
                  ) : (
                    <View style={styles.subtypeThumbFallback}>
                      <MaterialCommunityIcons name="shape-outline" size={18} color="#64748B" />
                    </View>
                  )}
                  <View style={{ flex: 1 }}>
                    <View style={styles.titleRow}>
                      <Text style={styles.subtypeTitle}>{subtype.label || subtype.value}</Text>
                      {index === 0 ? (
                        <View style={[styles.recommendedBadge, { backgroundColor: theme.soft, borderColor: theme.border }]}>
                          <Text style={[styles.recommendedText, { color: theme.accent }]}>Recommended</Text>
                        </View>
                      ) : null}
                    </View>
                    <Text style={styles.subtypeDesc}>{subtype.description || 'Select this option'}</Text>
                  </View>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      )}
    </View>
  );

  const renderPercentageExtras = () => (
    <>
      <SectionHeader title="Discount Type" subtitle="Choose how you want to give the percentage discount." />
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

  const renderFlatDiscountScope = () => (
    <>
      <SectionHeader title="Choose Flat Discount Type" subtitle="Select how you want to apply the flat discount." />
      <View style={styles.gap10}>
        <ChoiceCard
          selected={state.flatDiscountScope === 'cart'}
          title="Entire Bill Discount"
          desc="Discount will be applied on the customer's total bill."
          example="Example: Flat ₹100 OFF on entire bill"
          accent={theme.accent}
          fullWidth
          onPress={() => onChange({ flatDiscountScope: 'cart' })}
        />
        <ChoiceCard
          selected={state.flatDiscountScope === 'product'}
          title="Selected Product Discount"
          desc="Discount will be applied only on selected products or categories."
          example="Example: Flat ₹100 OFF on selected product"
          accent={theme.accent}
          fullWidth
          onPress={() => onChange({ flatDiscountScope: 'product' })}
        />
      </View>
    </>
  );

  const catalogTypeForMode = merchantItemMode === 'service' ? 'service' : 'product';

  const openCatalogPicker = (
    selectedProductId: string,
    selectedServiceId: string,
    title: string,
    onPicked: (result: CatalogPickerResult) => void,
  ) => {
    if (merchantItemMode === 'unknown') return;
    navigation.navigate('OfferCatalogPickerScreen', {
      catalogType: catalogTypeForMode,
      selectedId: selectedProductId || selectedServiceId,
      title,
      preloadedProducts: selectableProducts,
      preloadedServices: selectableServices,
      onSelect: onPicked,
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
        <SectionHeader title={label} subtitle={subtitle} />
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
            {getItemThumbnailUri(selectedItem as any, resolveAssetUrl) ? (
              <Image
                source={{ uri: getItemThumbnailUri(selectedItem as any, resolveAssetUrl) }}
                style={styles.itemImage}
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

  const qtyOptions = ['1', '2', '3', '4', '5'];
  const validOnOptions =
    merchantItemMode === 'service'
      ? ['All Services (No restrictions)', 'Selected services only']
      : merchantItemMode === 'product'
        ? ['All Products (No restrictions)', 'Selected products only']
        : ['All Items (No restrictions)', 'Selected items only'];

  const renderOfferRules = () => (
    <View style={styles.sectionGap}>
      <SectionHeader title="Offer Rules" subtitle="Set the conditions and limits for this offer." />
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
                label="Free Product Qty"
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
          <Text style={[styles.previewHeader, { color: theme.accent }]}>How it will work (Preview)</Text>
          <Text style={styles.viewExampleLink}>View Example</Text>
        </View>
        <View style={[styles.previewBox, { backgroundColor: theme.soft, borderColor: theme.border }]}>
          {content}
          <View style={[styles.infoBanner, { marginTop: 10, backgroundColor: '#FFFFFFAA' }]}>
            <MaterialCommunityIcons name="information-outline" size={14} color={theme.accent} />
            <Text style={styles.infoBannerText}>This is just a preview. Final offer may change based on rules.</Text>
          </View>
        </View>
      </View>
    );
  };

  const renderOfferLabel = () => (
    <View style={styles.sectionGap}>
      <SectionHeader
        title="Offer Label (For Customers)"
        subtitle="This will be shown to customers on the offer details."
      />
      <View style={[styles.offerLabelCard, { borderColor: theme.border, backgroundColor: theme.soft }]}>
        <MaterialCommunityIcons name="tag-outline" size={18} color={theme.accent} />
        <View style={{ flex: 1 }}>
          <Text style={styles.offerLabelValue}>{offerLabel}</Text>
          <Text style={styles.offerLabelHint}>Fixed preview — shown in customer app offer details.</Text>
        </View>
      </View>
      <View style={styles.infoBanner}>
        <MaterialCommunityIcons name="information-outline" size={14} color="#2563EB" />
        <Text style={styles.infoBannerText}>Keep it short and catchy to attract customers.</Text>
      </View>
    </View>
  );

  const discountValueTitle =
    category === 'percentage'
      ? 'Discount Value'
      : category === 'flat_amount'
        ? 'Discount Amount *'
        : 'Discount Value';

  const discountValueSubtitle =
    category === 'percentage'
      ? 'Enter the percentage discount.'
      : category === 'flat_amount'
        ? 'Enter the flat amount discount you want to offer.'
        : 'Enter the flat discount amount you want to offer.';

  return (
    <View style={styles.gap12}>
      <View style={[styles.summaryCard, { backgroundColor: theme.soft, borderColor: theme.border }]}>
        {resolveAssetUrl((selectedRewardType as any)?.icon) ? (
          <Image source={{ uri: resolveAssetUrl((selectedRewardType as any)?.icon) }} style={styles.summaryIcon} />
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
          <Text style={styles.summaryTitle}>{selectedRewardType?.label || 'Offer Type'}</Text>
          <Text style={styles.summaryDesc}>{selectedRewardType?.description || 'Configure reward details'}</Text>
        </View>
        <View style={[styles.exampleBox, { borderColor: theme.border }]}>
          <Text style={[styles.exampleLabel, { color: theme.accent }]}>Example</Text>
          <Text style={[styles.exampleValue, { color: theme.accent }]}>{theme.example}</Text>
        </View>
      </View>

      {isLoadingTargetData ? (
        <LoadingBlock label="Loading products & services..." />
      ) : null}

      {category === 'percentage' && subOfferTypes.length > 0
        ? renderSubtypeCards('Discount Type', 'Choose how you want to give the percentage discount.')
        : null}
      {category === 'percentage' && subOfferTypes.length === 0 ? renderPercentageExtras() : null}

      {category === 'flat_discount' ? renderFlatDiscountScope() : null}
      {(category === 'flat_discount' ||
        category === 'bogo' ||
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

      {category === 'custom' ? (
        <>
          <SectionHeader title="Reward Name" subtitle="Give a name to your custom reward (visible to customers)." />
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
          <SectionHeader title="Offer Type" subtitle="Choose how you want to apply this offer." />
          <View style={styles.row2Cards}>
            <ChoiceCard
              selected={bogoMode === 'same'}
              title="Same Product"
              desc="Buy a product and get the same product free."
              example="Buy 1 T-Shirt, Get 1 Free"
              accent={theme.accent}
              onPress={() => onChange({ bogoMode: 'same' })}
            />
            <ChoiceCard
              selected={bogoMode === 'different'}
              title="Different Product"
              desc="Buy one product and get another free."
              example="Buy T-Shirt, Get Cap Free"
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
          <SectionHeader title="Set Offer Condition" subtitle="Choose when customers will get this reward." />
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
            subtitle={discountValueSubtitle}
          />
          <IconField
            prefix={category === 'percentage' ? undefined : '₹'}
            icon={category === 'percentage' ? 'percent' : undefined}
            value={state.discountPercent}
            onChangeText={(discountPercent) => onChange({ discountPercent })}
            placeholder={category === 'percentage' ? 'Enter percentage' : 'Enter amount'}
            keyboardType="numeric"
            hint={category === 'percentage' ? 'e.g. 20' : 'e.g. 100'}
            error={fieldErrors.discountPercent}
          />
          {category === 'flat_amount' ? (
            <View style={styles.tipBanner}>
              <MaterialCommunityIcons name="lightbulb-on-outline" size={14} color="#CA8A04" />
              <Text style={styles.tipBannerText}>Example: Enter 100 to give ₹100 OFF</Text>
            </View>
          ) : null}
          {category === 'percentage' ? (
            <View style={styles.infoBanner}>
              <MaterialCommunityIcons name="information-outline" size={14} color={theme.accent} />
              <Text style={styles.infoBannerText}>Customers will get this exact discount on eligible amount.</Text>
            </View>
          ) : null}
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
            subtitle={
              category === 'free_item'
                ? 'Set minimum order value to get the free item.'
                : 'Set a minimum order value to make this offer applicable.'
            }
          />
          <IconField
            prefix="₹"
            value={state.minimumPurchase}
            onChangeText={(minimumPurchase) => onChange({ minimumPurchase })}
            placeholder="Enter minimum order value"
            keyboardType="numeric"
            hint="e.g. 500"
            error={fieldErrors.minimumPurchase}
          />
        </View>
      ) : null}

      {showMaxCap ? (
        <View style={styles.sectionGap}>
          <SectionHeader
            title="Maximum Discount Cap (Optional)"
            subtitle="Set a maximum discount limit if you don't want discount to exceed a value."
          />
          <IconField
            prefix="₹"
            value={state.maximumDiscountCap}
            onChangeText={(maximumDiscountCap) => onChange({ maximumDiscountCap })}
            placeholder="Enter maximum discount limit"
            keyboardType="numeric"
            hint="e.g. 500"
          />
          <View style={styles.infoBanner}>
            <MaterialCommunityIcons name="information-outline" size={14} color="#2563EB" />
            <Text style={styles.infoBannerText}>Leave empty if you don't want to set any limit.</Text>
          </View>
        </View>
      ) : null}

      {(category === 'bogo' || category === 'free_item') ? renderOfferRules() : null}

      {renderPreview()}
      {renderOfferLabel()}

      <View style={styles.tipBanner}>
        <MaterialCommunityIcons name="lightbulb-on-outline" size={14} color="#CA8A04" />
        <Text style={styles.tipBannerText}>You can customize rules, dates and other settings in the next steps.</Text>
      </View>
    </View>
  );
};

const SectionHeader = ({ title, subtitle }: { title: string; subtitle: string }) => (
  <View style={{ marginBottom: 8 }}>
    <Text style={styles.sectionTitle}>{title}</Text>
    <Text style={styles.sectionSubtitle}>{subtitle}</Text>
  </View>
);

const LoadingBlock = ({ label = 'Loading...' }: { label?: string }) => (
  <View style={styles.loadingWrap}>
    <ActivityIndicator color={colors.orange} />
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
  hint,
  maxLength,
  error,
}: {
  icon?: string;
  prefix?: string;
  value: string;
  onChangeText: (v: string) => void;
  placeholder: string;
  keyboardType?: 'default' | 'numeric';
  hint?: string;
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
    {hint ? <Text style={styles.iconFieldHint}>{hint}</Text> : null}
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
  sectionTitle: { fontSize: 14, fontWeight: '800', color: '#111827' },
  sectionSubtitle: { fontSize: 12, color: '#64748B', marginTop: 2 },
  subtypeLargeCard: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 12,
    backgroundColor: '#fff',
  },
  subtypeTopRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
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
  iconFieldInput: { flex: 1, marginLeft: 8, color: '#111827', fontSize: 14 },
  iconFieldHint: { fontSize: 12, color: '#94A3B8', fontWeight: '600', marginRight: 4 },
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
