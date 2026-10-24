import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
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
import ScreenFooter from '../../../../components/ScreenFooter';
import { colors } from '../../../../helpers/styles';
import { formatRupee } from '../../../../helpers/currency';
import { useAppContext } from '../../../../context/AppContext';
import { appAlert } from '../../../../services/dialogService';
import {
  fetchQuickOfferTemplatesRequest,
  QuickOfferTemplate,
  submitMerchantBidRequest,
  UserRequestRecord,
} from '../../../../services/merchantApi';
import {
  formatCountdown,
  formatDistance,
  getSuggestedPrice,
  validateOfferPrice,
} from './userRequests/userRequestUtils';
import { resolveCatalogKind } from '../Home/offerFlow/merchantItemMode';
import type { CatalogPickerResult } from '../Home/offerFlow/OfferCatalogPickerScreen';

const STEPS = [
  { id: 1, label: 'Your Offer' },
  { id: 2, label: 'Preview' },
];

const SubmitUserRequestOfferScreen = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const scrollRef = useRef<ScrollView>(null);
  const { authToken, shopDraft } = useAppContext();
  const request = route.params?.request as UserRequestRecord | undefined;
  const catalogKind = resolveCatalogKind(shopDraft);
  const catalogAddLabel = catalogKind === 'service' ? 'Select Service' : 'Select Product';
  const [selectedCatalog, setSelectedCatalog] = useState<CatalogPickerResult | undefined>(
    route.params?.selectedCatalog as CatalogPickerResult | undefined,
  );

  const [step, setStep] = useState(1);
  const [offerPrice, setOfferPrice] = useState('');
  const [additionalNotes, setAdditionalNotes] = useState('');
  const [selectedTemplateIds, setSelectedTemplateIds] = useState<string[]>([]);
  const [templates, setTemplates] = useState<QuickOfferTemplate[]>([]);
  const [isLoadingTemplates, setIsLoadingTemplates] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showMarketIntel, setShowMarketIntel] = useState(true);
  const [countdown, setCountdown] = useState('--:--');
  const hasSeededOfferPrice = useRef(false);

  const parsedOfferPrice = Number(String(offerPrice).replace(/[^\d.]/g, ''));
  const validation = useMemo(
    () => (request ? validateOfferPrice(request, parsedOfferPrice) : null),
    [request, parsedOfferPrice],
  );
  const suggestedPrice = request ? getSuggestedPrice(request) : null;
  const selectedTemplates = useMemo(
    () => templates.filter((template) => selectedTemplateIds.includes(template._id)),
    [templates, selectedTemplateIds],
  );
  const canContinue = Boolean(request?._id && validation?.isValid && parsedOfferPrice > 0);
  const canSubmit = Boolean(authToken && request?._id && canContinue && !isSubmitting);
  const stepTitle = STEPS.find((item) => item.id === step)?.label || 'Your Offer';

  const loadTemplates = useCallback(async () => {
    if (!authToken) {
      setIsLoadingTemplates(false);
      return;
    }

    try {
      setIsLoadingTemplates(true);
      const response = await fetchQuickOfferTemplatesRequest(authToken);
      setTemplates(response.templates || []);
    } catch (error: any) {
      appAlert('Quick templates', error?.message || 'Unable to load quick offer templates.');
    } finally {
      setIsLoadingTemplates(false);
    }
  }, [authToken]);

  useEffect(() => {
    loadTemplates();
  }, [loadTemplates]);

  useEffect(() => {
    if (!request?.expiresAt) {
      return;
    }
    const updateCountdown = () => setCountdown(formatCountdown(request.expiresAt));
    updateCountdown();
    const interval = setInterval(updateCountdown, 1000);
    return () => clearInterval(interval);
  }, [request?.expiresAt]);

  useEffect(() => {
    if (hasSeededOfferPrice.current || suggestedPrice == null) {
      return;
    }
    setOfferPrice(String(Math.round(suggestedPrice)));
    hasSeededOfferPrice.current = true;
  }, [suggestedPrice]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  }, [step]);

  const toggleTemplate = (templateId: string) => {
    setSelectedTemplateIds((current) =>
      current.includes(templateId) ? current.filter((id) => id !== templateId) : [...current, templateId],
    );
  };

  const handleBack = () => {
    if (step > 1) {
      setStep(1);
      return;
    }
    navigation.goBack();
  };

  const handleContinue = () => {
    if (!canContinue) {
      appAlert('Invalid offer', validation?.hint || 'Please enter a valid offer price.');
      return;
    }
    setStep(2);
  };

  const handleSubmit = async () => {
    if (!authToken || !request?._id) {
      appAlert('Session expired', 'Please login again.');
      return;
    }
    if (!canSubmit) {
      appAlert('Invalid offer', validation?.hint || 'Please enter a valid offer price.');
      return;
    }

    try {
      setIsSubmitting(true);
      const response = await submitMerchantBidRequest({
        token: authToken,
        requestId: request._id,
        offerPrice: parsedOfferPrice,
        additionalOfferNotes: additionalNotes,
        quickTemplateIds: selectedTemplateIds,
        productId: selectedCatalog?.kind === 'product' ? selectedCatalog.id : undefined,
        serviceId: selectedCatalog?.kind === 'service' ? selectedCatalog.id : undefined,
      });
      appAlert('Offer submitted', response.message || 'Your offer has been sent to the customer.', [
        { text: 'OK', onPress: () => navigation.goBack() },
      ]);
    } catch (error: any) {
      appAlert('Submit failed', error?.message || 'Unable to submit your offer right now.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderStepper = () => (
    <View style={styles.stepperWrap}>
      <View style={styles.stepperTrack}>
        {STEPS.map((item, index) => {
          const done = step > item.id;
          const active = step === item.id;
          return (
            <React.Fragment key={item.id}>
              <View style={[styles.stepDot, done && styles.stepDotDone, active && styles.stepDotActive]}>
                {done ? (
                  <MaterialCommunityIcons name="check" size={12} color={colors.white} />
                ) : (
                  <Text style={[styles.stepDotText, active && styles.stepDotTextActive]}>{item.id}</Text>
                )}
              </View>
              {index < STEPS.length - 1 ? (
                <View style={[styles.stepLine, step > item.id && styles.stepLineDone]} />
              ) : null}
            </React.Fragment>
          );
        })}
      </View>
      <View style={styles.stepperLabelsRow}>
        {STEPS.map((item) => (
          <Text key={item.id} style={[styles.stepLabel, step === item.id && styles.stepLabelActive]} numberOfLines={1}>
            {item.label}
          </Text>
        ))}
      </View>
      <Text style={styles.stepTitle}>{stepTitle}</Text>
    </View>
  );

  const renderRequestSummary = () => {
    if (!request) {
      return null;
    }

    const distanceLabel = formatDistance(request.distanceKm);

    const statusLabel = request.status
      ? request.status.charAt(0).toUpperCase() + request.status.slice(1)
      : 'Active';

    return (
      <View style={styles.summaryCard}>
        <Text style={styles.productName}>{request.productName}</Text>
        {!!request.categoryLabel && <Text style={styles.categoryLine}>{request.categoryLabel}</Text>}
        {!!request.description && (
          <Text style={styles.descriptionText} numberOfLines={4}>
            {request.description}
          </Text>
        )}
        {!!request.customerName && (
          <View style={styles.metaRow}>
            <MaterialCommunityIcons name="account-outline" size={16} color="#64748B" />
            <Text style={styles.metaText}>{request.customerName}</Text>
          </View>
        )}
        {!!request.location && (
          <View style={styles.locationRow}>
            <MaterialCommunityIcons name="map-marker-outline" size={16} color={colors.primaryDark} />
            <Text style={styles.locationText}>
              {request.formattedAddress || request.location}
              {distanceLabel ? ` • ${distanceLabel}` : ''}
            </Text>
          </View>
        )}
        {request.city && request.formattedAddress && request.city.toLowerCase() !== request.formattedAddress.toLowerCase() ? (
          <Text style={styles.cityText}>City: {request.city}</Text>
        ) : null}
        <View style={styles.summaryTags}>
          <View style={styles.tag}>
            <Text style={styles.tagText}>{request.timeframe || request.urgencyLabel || 'Flexible'}</Text>
          </View>
          <View style={[styles.tag, styles.tagMuted]}>
            <Text style={[styles.tagText, styles.tagTextMuted]}>{request.offerCount || 0} bids</Text>
          </View>
          <View style={[styles.tag, styles.tagMuted]}>
            <Text style={[styles.tagText, styles.tagTextMuted]}>{statusLabel}</Text>
          </View>
        </View>
        {request.customerBudget != null ? (
          <View style={styles.inlineBudgetRow}>
            <Text style={styles.inlineBudgetLabel}>Budget</Text>
            <Text style={styles.inlineBudgetValue}>{formatRupee(request.customerBudget)}</Text>
          </View>
        ) : null}
      </View>
    );
  };

  const renderDetailsStep = () => (
    <>
      {renderRequestSummary()}

      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>{catalogKind === 'service' ? 'Add Service' : 'Add Product'}</Text>
        <Text style={styles.sectionSub}>
          Choose an existing {catalogKind === 'service' ? 'service' : 'product'} from your catalog for this request.
        </Text>
        {selectedCatalog?.id ? (
          <View style={styles.selectedCatalogCard}>
            {selectedCatalog.thumbnail ? (
              <Image source={{ uri: selectedCatalog.thumbnail }} style={styles.selectedCatalogThumb} resizeMode="contain" />
            ) : (
              <View style={styles.selectedCatalogThumbFallback}>
                <MaterialCommunityIcons
                  name={selectedCatalog.kind === 'service' ? 'briefcase-outline' : 'package-variant-closed'}
                  size={22}
                  color="#94A3B8"
                />
              </View>
            )}
            <View style={styles.selectedCatalogBody}>
              <View style={styles.selectedCatalogBadge}>
                <MaterialCommunityIcons name="check" size={10} color="#166534" />
                <Text style={styles.selectedCatalogBadgeText}>Selected</Text>
              </View>
              <Text style={styles.selectedCatalogName} numberOfLines={2}>
                {selectedCatalog.name || selectedCatalog.id}
              </Text>
              {selectedCatalog.price != null ? (
                <Text style={styles.selectedCatalogPrice}>{formatRupee(selectedCatalog.price)}</Text>
              ) : null}
            </View>
            <View style={styles.selectedCatalogActions}>
              <TouchableOpacity
                style={styles.catalogChangeBtn}
                onPress={() =>
                  navigation.navigate('OfferCatalogPickerScreen', {
                    catalogType: catalogKind,
                    selectedId: selectedCatalog.id,
                    title: catalogAddLabel,
                    onSelect: (result: CatalogPickerResult) => setSelectedCatalog(result),
                  })
                }
                activeOpacity={0.85}
              >
                <Text style={styles.catalogChangeBtnText}>Change</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => setSelectedCatalog(undefined)} hitSlop={8} style={styles.catalogClearBtn}>
                <MaterialCommunityIcons name="close" size={16} color="#64748B" />
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <TouchableOpacity
            style={styles.addCatalogBtn}
            onPress={() =>
              navigation.navigate('OfferCatalogPickerScreen', {
                catalogType: catalogKind,
                selectedId: '',
                title: catalogAddLabel,
                onSelect: (result: CatalogPickerResult) => setSelectedCatalog(result),
              })
            }
            activeOpacity={0.85}
          >
            <View style={styles.addCatalogIconWrap}>
              <MaterialCommunityIcons
                name={catalogKind === 'service' ? 'briefcase-plus-outline' : 'plus-circle-outline'}
                size={22}
                color={colors.primaryDark}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.addCatalogBtnText}>{catalogAddLabel}</Text>
              <Text style={styles.addCatalogBtnSub}>Tap to choose from your catalog</Text>
            </View>
            <MaterialCommunityIcons name="chevron-right" size={18} color="#94A3B8" />
          </TouchableOpacity>
        )}
      </View>

      <TouchableOpacity
        style={styles.sectionCard}
        onPress={() => setShowMarketIntel((value) => !value)}
        activeOpacity={0.9}
      >
        <View style={styles.sectionHeader}>
          <MaterialCommunityIcons name="chart-line" size={18} color={colors.primaryDark} />
          <Text style={styles.sectionTitle}>Market Intelligence</Text>
          <MaterialCommunityIcons name={showMarketIntel ? 'chevron-up' : 'chevron-down'} size={20} color="#64748B" />
        </View>

        {showMarketIntel ? (
          <View style={styles.marketBody}>
            <View style={styles.marketRow}>
              <Text style={styles.marketLabel}>Average Market Price</Text>
              <Text style={styles.marketValue}>
                {formatRupee(request?.averageMarketPrice ?? request?.marketPrice ?? 0)}
              </Text>
            </View>
            <View style={styles.marketRow}>
              <Text style={styles.marketLabel}>Current Best Offer</Text>
              <Text style={[styles.marketValue, styles.bestOfferValue]}>
                {request?.currentBestOffer != null ? formatRupee(request.currentBestOffer) : '—'}
              </Text>
            </View>

            {suggestedPrice != null ? (
              <View style={styles.suggestedBox}>
                <View style={styles.suggestedHeader}>
                  <MaterialCommunityIcons name="robot-outline" size={18} color="#166534" />
                  <Text style={styles.suggestedTitle}>AI Suggested Price</Text>
                  <View style={styles.winBadge}>
                    <Text style={styles.winBadgeText}>Win probability: High</Text>
                  </View>
                </View>
                <Text style={styles.suggestedPrice}>{formatRupee(suggestedPrice)}</Text>
                <Text style={styles.suggestedHint}>
                  Recommended range: {formatRupee(Math.max(1, suggestedPrice - 500))} –{' '}
                  {formatRupee(suggestedPrice + 500)}
                </Text>
              </View>
            ) : null}
          </View>
        ) : null}
      </TouchableOpacity>

      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>Your Offer</Text>

        {request?.customerBudget != null ? (
          <View style={styles.budgetBox}>
            <Text style={styles.budgetLabel}>Customer Budget</Text>
            <Text style={styles.budgetValue}>{formatRupee(request.customerBudget)}</Text>
          </View>
        ) : null}

        <Text style={styles.inputLabel}>Offer Price</Text>
        <View style={styles.priceInputWrap}>
          <Text style={styles.currencyPrefix}>₹</Text>
          <TextInput
            value={offerPrice}
            onChangeText={setOfferPrice}
            keyboardType="numeric"
            placeholder="Enter your best price"
            placeholderTextColor={colors.lighterGray}
            style={styles.priceInput}
          />
        </View>

        {suggestedPrice != null ? (
          <TouchableOpacity
            style={styles.useSuggestedBtn}
            onPress={() => setOfferPrice(String(Math.round(suggestedPrice)))}
            activeOpacity={0.85}
          >
            <MaterialCommunityIcons name="lightning-bolt-outline" size={16} color={colors.primaryDark} />
            <Text style={styles.useSuggestedText}>Use suggested {formatRupee(Math.round(suggestedPrice))}</Text>
          </TouchableOpacity>
        ) : null}

        {validation && parsedOfferPrice > 0 ? (
          <View style={[styles.validationBox, validation.isBestOffer ? styles.validationSuccess : styles.validationWarning]}>
            <MaterialCommunityIcons
              name={validation.isBestOffer ? 'check-decagram' : 'alert-circle-outline'}
              size={18}
              color={validation.isBestOffer ? '#166534' : '#B45309'}
            />
            <View style={styles.validationContent}>
              <Text
                style={[
                  styles.validationTitle,
                  validation.isBestOffer ? styles.validationTitleSuccess : styles.validationTitleWarning,
                ]}
              >
                {validation.headline}
              </Text>
              {!!validation.hint && <Text style={styles.validationHint}>{validation.hint}</Text>}
              <View style={styles.checklist}>
                <Text style={styles.checklistItem}>{validation.isCompetitive ? '✓' : '○'} Competitive price</Text>
                <Text style={styles.checklistItem}>{parsedOfferPrice > 0 ? '✓' : '○'} Within profitable range</Text>
                <Text style={styles.checklistItem}>{validation.isWithinBudget ? '✓' : '○'} Within customer budget</Text>
              </View>
            </View>
          </View>
        ) : null}

        <Text style={[styles.inputLabel, styles.notesLabel]}>Additional Offer (Optional)</Text>
        <TextInput
          value={additionalNotes}
          onChangeText={setAdditionalNotes}
          placeholder="e.g. Free wireless earbuds, 1 year warranty"
          placeholderTextColor={colors.lighterGray}
          style={styles.notesInput}
          multiline
          textAlignVertical="top"
        />
      </View>

      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>Quick Offer Templates</Text>
        <Text style={styles.sectionSub}>Select perks to include with your offer</Text>

        {isLoadingTemplates ? (
          <ActivityIndicator color={colors.primary} style={styles.templateLoader} />
        ) : templates.length ? (
          templates.map((template) => {
            const selected = selectedTemplateIds.includes(template._id);
            return (
              <TouchableOpacity
                key={template._id}
                style={[styles.templateRow, selected && styles.templateRowSelected]}
                onPress={() => toggleTemplate(template._id)}
                activeOpacity={0.85}
              >
                <MaterialCommunityIcons
                  name={selected ? 'checkbox-marked' : 'checkbox-blank-outline'}
                  size={22}
                  color={selected ? colors.primary : '#94A3B8'}
                />
                <Text style={[styles.templateText, selected && styles.templateTextSelected]}>
                  {template.title || template.messageContent}
                </Text>
              </TouchableOpacity>
            );
          })
        ) : (
          <Text style={styles.emptyTemplates}>No quick offer templates available.</Text>
        )}
      </View>
    </>
  );

  const renderPreviewStep = () => (
    <>
      <View style={styles.previewIntroCard}>
        <Text style={styles.previewIntroTitle}>Review before submitting</Text>
        <Text style={styles.previewIntroSub}>
          Confirm your offer details below. Once submitted, your bid will be visible to the customer immediately.
        </Text>
      </View>

      {renderRequestSummary()}

      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>Offer Summary</Text>

        <View style={styles.previewPriceHero}>
          <Text style={styles.previewPriceLabel}>Your Best Offer</Text>
          <Text style={styles.previewPriceValue}>{formatRupee(parsedOfferPrice)}</Text>
          {validation?.isBestOffer ? (
            <View style={styles.previewBestBadge}>
              <MaterialCommunityIcons name="trophy-outline" size={14} color="#166534" />
              <Text style={styles.previewBestBadgeText}>Best Offer</Text>
            </View>
          ) : null}
        </View>

        <View style={styles.previewRow}>
          <Text style={styles.previewLabel}>Customer Budget</Text>
          <Text style={styles.previewValue}>
            {request?.customerBudget != null ? formatRupee(request.customerBudget) : '—'}
          </Text>
        </View>
        <View style={styles.previewDivider} />
        <View style={styles.previewRow}>
          <Text style={styles.previewLabel}>Current Best Offer</Text>
          <Text style={styles.previewValue}>
            {request?.currentBestOffer != null ? formatRupee(request.currentBestOffer) : '—'}
          </Text>
        </View>
        <View style={styles.previewDivider} />
        <View style={styles.previewRow}>
          <Text style={styles.previewLabel}>Market Price</Text>
          <Text style={styles.previewValue}>
            {formatRupee(request?.averageMarketPrice ?? request?.marketPrice ?? 0)}
          </Text>
        </View>
        {selectedCatalog?.id ? (
          <View style={styles.previewSelectedCard}>
            {selectedCatalog.thumbnail ? (
              <Image source={{ uri: selectedCatalog.thumbnail }} style={styles.previewSelectedThumb} resizeMode="contain" />
            ) : (
              <View style={styles.previewSelectedThumbFallback}>
                <MaterialCommunityIcons
                  name={selectedCatalog.kind === 'service' ? 'briefcase-outline' : 'package-variant-closed'}
                  size={18}
                  color="#94A3B8"
                />
              </View>
            )}
            <View style={{ flex: 1 }}>
              <Text style={styles.previewSelectedLabel}>
                {selectedCatalog.kind === 'service' ? 'Selected Service' : 'Selected Product'}
              </Text>
              <Text style={styles.previewSelectedName} numberOfLines={2}>
                {selectedCatalog.name || selectedCatalog.id}
              </Text>
              {selectedCatalog.price != null ? (
                <Text style={styles.previewSelectedPrice}>{formatRupee(selectedCatalog.price)}</Text>
              ) : null}
            </View>
          </View>
        ) : null}
      </View>

      {additionalNotes.trim() ? (
        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Additional Offer</Text>
          <Text style={styles.previewNotesText}>{additionalNotes.trim()}</Text>
        </View>
      ) : null}

      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>Quick Offer Templates</Text>
        {selectedTemplates.length ? (
          selectedTemplates.map((template) => (
            <View key={template._id} style={styles.previewTemplateRow}>
              <MaterialCommunityIcons name="check-circle" size={18} color={colors.primary} />
              <Text style={styles.previewTemplateText}>{template.title || template.messageContent}</Text>
            </View>
          ))
        ) : (
          <Text style={styles.emptyTemplates}>No quick offer templates selected.</Text>
        )}
      </View>

      {validation ? (
        <View style={[styles.validationBox, validation.isBestOffer ? styles.validationSuccess : styles.validationWarning]}>
          <MaterialCommunityIcons
            name={validation.isBestOffer ? 'check-decagram' : 'alert-circle-outline'}
            size={18}
            color={validation.isBestOffer ? '#166534' : '#B45309'}
          />
          <View style={styles.validationContent}>
            <Text
              style={[
                styles.validationTitle,
                validation.isBestOffer ? styles.validationTitleSuccess : styles.validationTitleWarning,
              ]}
            >
              {validation.headline}
            </Text>
            {!!validation.hint && <Text style={styles.validationHint}>{validation.hint}</Text>}
          </View>
        </View>
      ) : null}
    </>
  );

  if (!request) {
    return (
      <ScreenSafeArea style={styles.container}>
        <ScreenHeader title="Submit Offer" />
        <View style={styles.loadingWrap}>
          <Text style={styles.emptyText}>Request details not found.</Text>
        </View>
      </ScreenSafeArea>
    );
  }

  return (
    <ScreenSafeArea style={styles.container}>
      <ScreenHeader
        title="Submit Offer"
        onBack={handleBack}
        rightElement={
          <View style={styles.headerTimer}>
            <MaterialCommunityIcons name="clock-outline" size={14} color="#B45309" />
            <Text style={styles.headerTimerText}>{countdown}</Text>
          </View>
        }
      />

      {renderStepper()}

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {step === 1 ? renderDetailsStep() : renderPreviewStep()}
        </ScrollView>

        <ScreenFooter absolute={false} row>
          <TouchableOpacity style={styles.backBtn} onPress={handleBack}>
            <Text style={styles.backBtnText}>{step === 1 ? 'Cancel' : 'Back'}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.primaryBtn,
              step === 2 && styles.submitBtn,
              (step === 1 ? !canContinue : !canSubmit) && styles.primaryBtnDisabled,
            ]}
            onPress={step === 2 ? handleSubmit : handleContinue}
            disabled={step === 1 ? !canContinue : !canSubmit}
            activeOpacity={0.9}
          >
            {step === 2 && isSubmitting ? (
              <ActivityIndicator color={colors.white} />
            ) : (
              <Text style={styles.primaryBtnText}>{step === 2 ? 'Submit Offer' : 'Continue to Preview'}</Text>
            )}
          </TouchableOpacity>
        </ScreenFooter>
      </KeyboardAvoidingView>
    </ScreenSafeArea>
  );
};

export default SubmitUserRequestOfferScreen;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F4F6FA' },
  flex: { flex: 1 },
  loadingWrap: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyText: { color: '#64748B' },
  headerTimer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.pastelYellow,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  headerTimerText: { fontSize: 12, fontWeight: '800', color: '#B45309' },
  stepperWrap: {
    backgroundColor: colors.white,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#E8EDF4',
  },
  stepperTrack: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 0,
  },
  stepDot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepDotActive: { backgroundColor: colors.primary },
  stepDotDone: { backgroundColor: '#16A34A' },
  stepDotText: { fontSize: 12, fontWeight: '800', color: '#64748B' },
  stepDotTextActive: { color: colors.white },
  stepLine: { width: 72, height: 3, backgroundColor: '#E2E8F0', borderRadius: 999 },
  stepLineDone: { backgroundColor: '#16A34A' },
  stepperLabelsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 8,
    paddingHorizontal: 8,
  },
  stepLabel: { flex: 1, textAlign: 'center', fontSize: 11, fontWeight: '600', color: '#94A3B8' },
  stepLabelActive: { color: colors.primaryDark, fontWeight: '800' },
  stepTitle: {
    marginTop: 10,
    fontSize: 15,
    fontWeight: '800',
    color: colors.darkblue,
    textAlign: 'center',
  },
  scrollContent: { padding: 16, paddingBottom: 24, gap: 14 },
  summaryCard: {
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E8EDF4',
  },
  productName: { fontSize: 20, fontWeight: '800', color: colors.darkblue, marginBottom: 6 },
  categoryLine: { fontSize: 12, fontWeight: '700', color: colors.primaryDark, marginBottom: 8 },
  descriptionText: { fontSize: 14, color: '#475569', lineHeight: 20, marginBottom: 10 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 },
  metaText: { fontSize: 13, color: '#64748B', fontWeight: '600' },
  cityText: { fontSize: 12, color: '#94A3B8', fontWeight: '600', marginBottom: 8, marginLeft: 22 },
  locationRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, marginBottom: 10 },
  locationText: { flex: 1, fontSize: 13, color: '#64748B', fontWeight: '600', lineHeight: 18 },
  inlineBudgetRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  inlineBudgetLabel: { fontSize: 13, fontWeight: '700', color: '#64748B' },
  inlineBudgetValue: { fontSize: 18, fontWeight: '800', color: '#92400E' },
  useSuggestedBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    marginTop: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: colors.pastelBlue,
  },
  useSuggestedText: { fontSize: 12, fontWeight: '700', color: colors.primaryDark },
  summaryTags: { flexDirection: 'row', gap: 8 },
  tag: {
    backgroundColor: colors.pastelBlue,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  tagMuted: { backgroundColor: '#F1F5F9' },
  tagText: { fontSize: 11, fontWeight: '700', color: colors.primaryDark },
  tagTextMuted: { color: '#64748B' },
  selectedCatalogCard: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#F0FDF4',
    borderWidth: 1.5,
    borderColor: '#BBF7D0',
    borderRadius: 16,
    padding: 12,
  },
  selectedCatalogThumb: { width: 64, height: 64, borderRadius: 14, backgroundColor: '#E2E8F0' },
  selectedCatalogThumbFallback: {
    width: 64,
    height: 64,
    borderRadius: 14,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectedCatalogBody: { flex: 1, minWidth: 0 },
  selectedCatalogBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#fff',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginBottom: 4,
  },
  selectedCatalogBadgeText: { fontSize: 10, fontWeight: '800', color: '#166534' },
  selectedCatalogName: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.darkblue,
  },
  selectedCatalogPrice: { fontSize: 13, fontWeight: '800', color: colors.primary, marginTop: 4 },
  selectedCatalogActions: { alignItems: 'flex-end', gap: 8 },
  catalogChangeBtn: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  catalogChangeBtnText: { fontSize: 12, fontWeight: '800', color: '#166534' },
  catalogClearBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addCatalogBtn: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#EFF6FF',
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#93C5FD',
    borderRadius: 16,
    padding: 14,
  },
  addCatalogIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addCatalogBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.primaryDark,
  },
  addCatalogBtnSub: { fontSize: 12, fontWeight: '600', color: '#64748B', marginTop: 2 },
  previewSelectedCard: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    padding: 12,
  },
  previewSelectedThumb: { width: 52, height: 52, borderRadius: 12, backgroundColor: '#E2E8F0' },
  previewSelectedThumbFallback: {
    width: 52,
    height: 52,
    borderRadius: 12,
    backgroundColor: '#EEF2F7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewSelectedLabel: { fontSize: 11, fontWeight: '700', color: '#64748B', marginBottom: 2 },
  previewSelectedName: { fontSize: 14, fontWeight: '800', color: colors.darkblue },
  previewSelectedPrice: { fontSize: 13, fontWeight: '800', color: colors.primary, marginTop: 4 },
  sectionCard: {
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E8EDF4',
  },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sectionTitle: { flex: 1, fontSize: 16, fontWeight: '800', color: colors.darkblue },
  sectionSub: { fontSize: 12, color: '#64748B', marginTop: 4, marginBottom: 10 },
  marketBody: { marginTop: 14, gap: 10 },
  marketRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  marketLabel: { fontSize: 13, color: '#64748B', fontWeight: '600' },
  marketValue: { fontSize: 14, fontWeight: '800', color: colors.darkblue },
  bestOfferValue: { color: '#16A34A' },
  suggestedBox: {
    marginTop: 4,
    backgroundColor: '#ECFDF3',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#BBF7D0',
  },
  suggestedHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  suggestedTitle: { flex: 1, fontSize: 13, fontWeight: '800', color: '#166534' },
  winBadge: {
    backgroundColor: '#DCFCE7',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  winBadgeText: { fontSize: 10, fontWeight: '700', color: '#166534' },
  suggestedPrice: { fontSize: 22, fontWeight: '800', color: '#166534' },
  suggestedHint: { fontSize: 12, color: '#15803D', marginTop: 4 },
  budgetBox: {
    backgroundColor: colors.pastelYellow,
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  budgetLabel: { fontSize: 12, color: '#92400E', fontWeight: '700' },
  budgetValue: { fontSize: 20, fontWeight: '800', color: '#92400E', marginTop: 4 },
  inputLabel: { fontSize: 13, fontWeight: '700', color: colors.darkblue, marginBottom: 8 },
  notesLabel: { marginTop: 14 },
  priceInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    backgroundColor: '#FAFAFA',
    paddingHorizontal: 12,
    height: 52,
  },
  currencyPrefix: { fontSize: 22, fontWeight: '800', color: colors.darkblue, marginRight: 8 },
  priceInput: { flex: 1, fontSize: 22, fontWeight: '800', color: colors.darkblue, padding: 0 },
  validationBox: {
    flexDirection: 'row',
    gap: 10,
    borderRadius: 12,
    padding: 12,
    marginTop: 12,
    borderWidth: 1,
  },
  validationSuccess: { backgroundColor: '#ECFDF3', borderColor: '#BBF7D0' },
  validationWarning: { backgroundColor: '#FFFBEB', borderColor: '#FDE68A' },
  validationContent: { flex: 1 },
  validationTitle: { fontSize: 14, fontWeight: '800' },
  validationTitleSuccess: { color: '#166534' },
  validationTitleWarning: { color: '#B45309' },
  validationHint: { fontSize: 12, color: '#64748B', marginTop: 4, lineHeight: 17 },
  checklist: { marginTop: 8, gap: 4 },
  checklistItem: { fontSize: 12, color: '#166534', fontWeight: '600' },
  notesInput: {
    minHeight: 96,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    backgroundColor: '#FAFAFA',
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontSize: 14,
    color: colors.darkblue,
  },
  templateLoader: { marginVertical: 12 },
  templateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  templateRowSelected: {
    backgroundColor: colors.pastelBlue,
    borderRadius: 10,
    paddingHorizontal: 8,
    borderBottomWidth: 0,
  },
  templateText: { flex: 1, fontSize: 14, color: colors.darkblue, fontWeight: '600' },
  templateTextSelected: { color: colors.primaryDark },
  emptyTemplates: { fontSize: 13, color: '#64748B', marginTop: 8 },
  previewIntroCard: {
    backgroundColor: colors.pastelBlue,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  previewIntroTitle: { fontSize: 16, fontWeight: '800', color: colors.darkblue, marginBottom: 6 },
  previewIntroSub: { fontSize: 13, color: '#475569', lineHeight: 19 },
  previewPriceHero: {
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    padding: 16,
    alignItems: 'center',
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  previewPriceLabel: { fontSize: 12, fontWeight: '700', color: '#64748B' },
  previewPriceValue: { fontSize: 32, fontWeight: '800', color: colors.primaryDark, marginTop: 6 },
  previewBestBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 10,
    backgroundColor: '#ECFDF3',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  previewBestBadgeText: { fontSize: 12, fontWeight: '800', color: '#166534' },
  previewRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  previewLabel: { fontSize: 13, color: '#64748B', fontWeight: '600' },
  previewValue: { fontSize: 14, fontWeight: '800', color: colors.darkblue },
  previewDivider: { height: 1, backgroundColor: '#F1F5F9', marginVertical: 12 },
  previewNotesText: { fontSize: 14, color: colors.darkblue, lineHeight: 21, marginTop: 4 },
  previewTemplateRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  previewTemplateText: { flex: 1, fontSize: 14, color: colors.darkblue, fontWeight: '600' },
  backBtn: {
    flex: 1,
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.white,
  },
  backBtnText: { fontSize: 14, fontWeight: '800', color: colors.darkblue },
  primaryBtn: {
    flex: 1.4,
    height: 48,
    borderRadius: 14,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitBtn: { backgroundColor: colors.primaryDark },
  primaryBtnDisabled: { opacity: 0.55 },
  primaryBtnText: { color: colors.white, fontSize: 14, fontWeight: '800' },
});
