import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    ActivityIndicator,
    InteractionManager,
    StyleSheet,
    Text,
    View,
    TouchableOpacity,
    Image,
    TextInput,
    ScrollView,
    Dimensions
} from 'react-native';
import ScreenSafeArea from '../../../components/ScreenSafeArea';
import DisplayableImage from '../../../components/DisplayableImage';
import { resolveProfileImageUri } from '../../../helpers/profileDocumentUtils';
import ScreenFooter from '../../../components/ScreenFooter';
import { useStickyFooterScrollPadding } from '../../../helpers/safeArea';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { colors, fonts } from '../../../helpers/styles';
import ScreenHeader from '../../../components/ScreenHeader';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { pick, types, isErrorWithCode, errorCodes } from '@react-native-documents/picker';
import { uploadMerchantDocumentsRequest } from '../../../services/merchantApi';
import { verifyBusinessDocumentWithRegistry } from '../../../services/businessDocVerificationApi';
import { isPanDobFormatValid } from '../../../helpers/businessDocVerificationUtils';
import {
    alertIfPaidVerificationLocked,
    beginPaidVerificationAttempt,
    getPaidVerificationAttemptState,
    lockedAttemptMessage,
    PaidVerificationAttemptState,
    resolveVerificationMerchantId,
    showPaidVerificationAttemptAlert,
} from '../../../helpers/documentVerificationAttempts';
import { useAppContext } from '../../../context/AppContext';
import { appAlert } from '../../../services/dialogService';
import { runIfCanEditMerchant } from '../../../helpers/editRequest';
import { EDIT_WIZARD_PARAMS, isEditWizardRoute } from '../../../helpers/editWizard';
import EditWizardProgress from '../../../components/EditWizardProgress';
import { preparePickedFileUnderOneMb } from '../../../helpers/imageCompression';
import PanDobCalendarField from '../../../components/PanDobCalendarField';
import DocumentScanPreview from '../../../components/DocumentScanPreview';
import DocumentVerificationAttemptBanner from '../../../components/DocumentVerificationAttemptBanner';
import DocumentVerificationOverlay from '../../../components/DocumentVerificationOverlay';
import {
    maskDocumentNumber,
    VerificationDetailRow,
    VerificationUiStatus,
} from '../../../helpers/documentVerificationUi';
import {
    clearFieldError,
    formatMissingFieldsAlert,
    FORM_VALIDATION_COLORS,
    validateFieldChecks,
} from '../../../helpers/formValidationUtils';

const { width } = Dimensions.get('window');
const MIN_SCAN_VISIBLE_MS = 2800;
const SCAN_DIALOG_PAINT_MS = 320;

const waitForScanVisibility = async (startedAt: number) => {
    const remaining = MIN_SCAN_VISIBLE_MS - (Date.now() - startedAt);
    if (remaining > 0) {
        await new Promise((resolve) => setTimeout(resolve, remaining));
    }
};

const showScanningDialog = async (
    setVerificationUi: (status: VerificationUiStatus) => void,
) => {
    setVerificationUi('verifying');
    await new Promise<void>((resolve) => {
        InteractionManager.runAfterInteractions(() => {
            setTimeout(resolve, SCAN_DIALOG_PAINT_MS);
        });
    });
};

const MarchantOnBoarding = () => {
    const navigation = useNavigation<any>();
    const route = useRoute<any>();
    const isWizard = isEditWizardRoute(route);
    const {
        authToken,
        merchant,
        personalDocumentDraft,
        savePersonalDocumentDraft,
        merchantProfileSnapshot,
        accountAccess,
    } = useAppContext();
    const [documentType, setDocumentType] = useState(personalDocumentDraft.documentType); // 'Aadhaar' or 'PAN'
    const [documentNumber, setDocumentNumber] = useState(personalDocumentDraft.documentNumber);
    const [panName, setPanName] = useState(personalDocumentDraft.panName || merchant?.name?.trim() || '');
    const [dob, setDob] = useState(personalDocumentDraft.dob || '');
    const [selectedFile, setSelectedFile] = useState<any>(personalDocumentDraft.documentFile);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [submitStatus, setSubmitStatus] = useState<string | null>(null);
    const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
    const [verificationUi, setVerificationUi] = useState<VerificationUiStatus | null>(null);
    const [verificationMessage, setVerificationMessage] = useState('');
    const [verificationVerified, setVerificationVerified] = useState(false);
    const [verificationDetails, setVerificationDetails] = useState<VerificationDetailRow[]>([]);
    const pendingContinueRef = useRef<(() => void) | null>(null);
    const pendingAttemptAlertRef = useRef<PaidVerificationAttemptState | null>(null);
    const merchantId = resolveVerificationMerchantId(merchant);
    const [attemptState, setAttemptState] = useState<PaidVerificationAttemptState | null>(null);
    const scrollBottomPadding = useStickyFooterScrollPadding();
    const normalizedDraftNumber = (personalDocumentDraft.documentNumber || '').trim();
    const normalizedCurrentNumber = documentNumber.trim();
    const lastAutoSubmitRef = useRef('');
    const personalDraftRef = useRef({
        documentType,
        documentNumber,
        panName,
        dob,
        documentFile: selectedFile,
    });
    personalDraftRef.current = {
        documentType,
        documentNumber,
        panName,
        dob,
        documentFile: selectedFile,
    };

    const personalFromProfile = merchantProfileSnapshot?.personalDocuments;

    const existingDocumentPreviewUri = useMemo(() => {
        if (documentType === 'PAN') {
            return resolveProfileImageUri(personalFromProfile?.panImage);
        }
        return (
            resolveProfileImageUri(personalFromProfile?.aadharImage) ||
            resolveProfileImageUri(personalFromProfile?.aadhaarImage)
        );
    }, [documentType, personalFromProfile]);

    useEffect(() => {
        if (personalDocumentDraft.documentType) {
            setDocumentType(personalDocumentDraft.documentType);
        }
        if (personalDocumentDraft.documentNumber) {
            setDocumentNumber(personalDocumentDraft.documentNumber);
        }
        if (personalDocumentDraft.panName) {
            setPanName(personalDocumentDraft.panName);
        } else if (merchant?.name?.trim()) {
            setPanName(merchant.name.trim());
        }
        if (personalDocumentDraft.dob) {
            setDob(personalDocumentDraft.dob);
        }
    }, [
        personalDocumentDraft.documentType,
        personalDocumentDraft.documentNumber,
        personalDocumentDraft.panName,
        personalDocumentDraft.dob,
        personalDocumentDraft.uploaded,
        merchant?.name,
    ]);

    useEffect(() => {
        return () => {
            void savePersonalDocumentDraft(personalDraftRef.current);
        };
    }, [savePersonalDocumentDraft]);

    const hasExistingUploadedDoc = Boolean(
        personalDocumentDraft.uploaded &&
        documentType === personalDocumentDraft.documentType &&
        normalizedDraftNumber &&
        normalizedCurrentNumber === normalizedDraftNumber &&
        !selectedFile?.uri
    );

    const buildPersonalValidationChecks = useCallback(
        (hasDocumentFile: boolean) => {
            const checks = [
                { key: 'documentNumber', label: 'Document number', valid: Boolean(documentNumber.trim()) },
                { key: 'documentFile', label: 'Document image', valid: hasDocumentFile },
            ];
            if (documentType === 'PAN' && (!hasExistingUploadedDoc || isWizard)) {
                checks.push(
                    { key: 'panName', label: 'PAN holder name', valid: Boolean(panName.trim()) },
                    { key: 'dob', label: 'Date of birth (YYYY-MM-DD)', valid: isPanDobFormatValid(dob) },
                );
            }
            return checks;
        },
        [documentNumber, documentType, dob, hasExistingUploadedDoc, isWizard, panName],
    );

    const runVerifyAndSaveDocument = useCallback(
        async (fileForUpload: any, options?: { showValidationAlert?: boolean }) => {
            if (!authToken) {
                appAlert('Session expired', 'Please login again to continue onboarding.');
                return;
            }

            const hasDocumentFile = Boolean(fileForUpload?.uri) || hasExistingUploadedDoc;
            const validation = validateFieldChecks(buildPersonalValidationChecks(hasDocumentFile));
            if (!validation.isValid) {
                if (options?.showValidationAlert) {
                    setFieldErrors(validation.errors);
                    appAlert('Incomplete details', formatMissingFieldsAlert(validation.missingLabels));
                } else if (fileForUpload?.uri) {
                    setSubmitStatus(
                        `Document ready. Add ${validation.missingLabels.join(', ')} to save automatically.`,
                    );
                } else {
                    setSubmitStatus(null);
                }
                return;
            }
            setFieldErrors({});

            const alreadySubmittedInWizard = Boolean(
                isWizard &&
                    personalDocumentDraft.submittedInWizard &&
                    personalDocumentDraft.documentType === documentType &&
                    (personalDocumentDraft.documentNumber || '').trim() === documentNumber.trim() &&
                    (personalDocumentDraft.documentFile?.uri || '') === (fileForUpload?.uri || '') &&
                    (personalDocumentDraft.panName || '').trim() === panName.trim() &&
                    (personalDocumentDraft.dob || '').trim() === dob.trim(),
            );

            let registryVerified = false;
            let scanStartedAt = 0;
            let paidAttemptState: PaidVerificationAttemptState | null = null;
            const personalDetails: VerificationDetailRow[] = [
                { label: 'Document', value: documentType === 'PAN' ? 'PAN Card' : 'Aadhaar Card' },
                { label: 'Number', value: maskDocumentNumber(documentNumber) },
                documentType === 'PAN' ? { label: 'Name', value: panName.trim() } : null,
                documentType === 'PAN' ? { label: 'Date of birth', value: dob.trim() } : null,
            ].filter(Boolean) as VerificationDetailRow[];

            const showPersonalSuccess = (verified: boolean) => {
                setVerificationVerified(verified);
                setVerificationDetails(personalDetails);
                pendingAttemptAlertRef.current = paidAttemptState;
                pendingContinueRef.current = () =>
                    navigation.navigate(
                        'BusinessDocumentation',
                        isWizard ? EDIT_WIZARD_PARAMS : undefined,
                    );
                setVerificationUi('success');
            };

            try {
                setIsSubmitting(true);
                setVerificationMessage('');
                setVerificationVerified(false);

                if (alreadySubmittedInWizard) {
                    await savePersonalDocumentDraft({
                        documentType: documentType as 'Aadhaar' | 'PAN',
                        documentNumber: documentNumber.trim(),
                        panName: panName.trim(),
                        dob: dob.trim(),
                        uploaded: true,
                    });
                    navigation.navigate(
                        'BusinessDocumentation',
                        isWizard ? EDIT_WIZARD_PARAMS : undefined,
                    );
                    return;
                }

                if (hasExistingUploadedDoc && !fileForUpload?.uri) {
                    if (!isWizard) {
                        await savePersonalDocumentDraft({
                            documentType: documentType as 'Aadhaar' | 'PAN',
                            documentNumber: documentNumber.trim(),
                            panName: panName.trim(),
                            dob: dob.trim(),
                            uploaded: true,
                        });
                        navigation.navigate('BusinessDocumentation');
                        return;
                    }

                    if (documentType === 'PAN' && (await alertIfPaidVerificationLocked(merchantId, 'pan'))) {
                        return;
                    }
                    scanStartedAt = Date.now();
                    await showScanningDialog(setVerificationUi);
                    if (documentType === 'PAN') {
                        const panAttempt = await beginPaidVerificationAttempt(merchantId, 'pan');
                        if (!panAttempt.allowed) {
                            setVerificationUi(null);
                            appAlert('Verification limit reached', lockedAttemptMessage(panAttempt.state));
                            return;
                        }
                        paidAttemptState = panAttempt.state;
                        setSubmitStatus('Verifying PAN with official registry…');
                        await verifyBusinessDocumentWithRegistry({
                            token: authToken,
                            kind: 'pan',
                            documentNumber: documentNumber.trim(),
                            panFullName: panName.trim(),
                            panDob: dob.trim(),
                            onPhaseChange: setSubmitStatus,
                        });
                        registryVerified = true;
                    } else {
                        setSubmitStatus('Checking your Aadhaar document…');
                    }

                    await savePersonalDocumentDraft({
                        documentType: documentType as 'Aadhaar' | 'PAN',
                        documentNumber: documentNumber.trim(),
                        panName: panName.trim(),
                        dob: dob.trim(),
                        uploaded: true,
                        submittedInWizard: true,
                        registryVerified,
                    });
                    await waitForScanVisibility(scanStartedAt);
                    showPersonalSuccess(registryVerified);
                    return;
                }

                if (documentType === 'PAN' && (await alertIfPaidVerificationLocked(merchantId, 'pan'))) {
                    return;
                }
                scanStartedAt = Date.now();
                await showScanningDialog(setVerificationUi);

                if (documentType === 'PAN') {
                    const panAttempt = await beginPaidVerificationAttempt(merchantId, 'pan');
                    if (!panAttempt.allowed) {
                        setVerificationUi(null);
                        appAlert('Verification limit reached', lockedAttemptMessage(panAttempt.state));
                        return;
                    }
                    paidAttemptState = panAttempt.state;
                    setSubmitStatus('Verifying PAN with official registry…');
                    await verifyBusinessDocumentWithRegistry({
                        token: authToken,
                        kind: 'pan',
                        documentNumber: documentNumber.trim(),
                        panFullName: panName.trim(),
                        panDob: dob.trim(),
                        onPhaseChange: setSubmitStatus,
                    });
                    registryVerified = true;
                    setSubmitStatus('Verification complete. Saving your document…');
                } else {
                    setSubmitStatus('Saving your document…');
                }

                const response = await uploadMerchantDocumentsRequest({
                    token: authToken,
                    documentType: documentType as 'Aadhaar' | 'PAN',
                    documentNumber,
                    documentFile: fileForUpload,
                    ...(documentType === 'PAN'
                        ? { panName: panName.trim(), dob: dob.trim() }
                        : {}),
                });

                await savePersonalDocumentDraft({
                    documentType: documentType as 'Aadhaar' | 'PAN',
                    documentNumber,
                    documentFile: fileForUpload,
                    panName: panName.trim(),
                    dob: dob.trim(),
                    uploaded: true,
                    kycStatus: response.kycStatus,
                    submittedInWizard: isWizard,
                    registryVerified,
                });

                await waitForScanVisibility(scanStartedAt);
                showPersonalSuccess(registryVerified);
            } catch (error: any) {
                lastAutoSubmitRef.current = '';
                const failMessage = error?.message || 'Unable to upload personal documents right now.';
                if (scanStartedAt) {
                    await waitForScanVisibility(scanStartedAt);
                }
                setVerificationMessage(failMessage);
                pendingAttemptAlertRef.current = paidAttemptState;
                setVerificationUi('failure');
            } finally {
                setIsSubmitting(false);
                setSubmitStatus(null);
            }
        },
        [
            authToken,
            buildPersonalValidationChecks,
            documentNumber,
            documentType,
            dob,
            hasExistingUploadedDoc,
            merchantId,
            navigation,
            panName,
            personalDocumentDraft.documentFile?.uri,
            personalDocumentDraft.documentNumber,
            personalDocumentDraft.documentType,
            personalDocumentDraft.panName,
            personalDocumentDraft.dob,
            personalDocumentDraft.submittedInWizard,
            savePersonalDocumentDraft,
            isWizard,
        ],
    );

    const tryAutoSubmitDocument = useCallback(
        async (fileForUpload: any) => {
            if (isSubmitting) {
                return;
            }
            const uploadUri = fileForUpload?.uri;
            if (!uploadUri) {
                setSubmitStatus(null);
                return;
            }
            const fingerprint = [documentType, documentNumber.trim(), panName.trim(), dob.trim(), uploadUri].join('|');
            if (lastAutoSubmitRef.current === fingerprint) {
                return;
            }

            const validation = validateFieldChecks(buildPersonalValidationChecks(true));
            if (!validation.isValid) {
                setSubmitStatus(
                    `Document ready. Add ${validation.missingLabels.join(', ')} to save automatically.`,
                );
                return;
            }

            lastAutoSubmitRef.current = fingerprint;
            await runVerifyAndSaveDocument(fileForUpload, { showValidationAlert: false });
        },
        [
            buildPersonalValidationChecks,
            documentNumber,
            documentType,
            dob,
            isSubmitting,
            panName,
            runVerifyAndSaveDocument,
        ],
    );

    const markPersonalDraftDirty = useCallback(() => {
        lastAutoSubmitRef.current = '';
        void savePersonalDocumentDraft({ submittedInWizard: false, registryVerified: false });
    }, [savePersonalDocumentDraft]);

    const handleDetailsReadyForAutoSubmit = useCallback(() => {
        void savePersonalDocumentDraft(personalDraftRef.current);
        if (selectedFile?.uri) {
            void tryAutoSubmitDocument(selectedFile);
        }
    }, [savePersonalDocumentDraft, selectedFile, tryAutoSubmitDocument]);

    const handleContinue = async () => {
        if (!isWizard && !runIfCanEditMerchant(accountAccess, () => undefined)) {
            return;
        }
        await runVerifyAndSaveDocument(selectedFile, { showValidationAlert: true });
    };

    const handleSkipDocs = () => {
        navigation.navigate('BusinessDocumentation', EDIT_WIZARD_PARAMS);
    };

    const refreshAttemptState = useCallback(async () => {
        if (documentType !== 'PAN') {
            setAttemptState(null);
            return;
        }
        const nextState = await getPaidVerificationAttemptState(merchantId, 'pan');
        setAttemptState(nextState);
    }, [documentType, merchantId]);

    useFocusEffect(
        useCallback(() => {
            void refreshAttemptState();
        }, [refreshAttemptState]),
    );

    useEffect(() => {
        void refreshAttemptState();
    }, [refreshAttemptState]);

    const leavePersonalDocuments = () => {
        void savePersonalDocumentDraft(personalDraftRef.current);
        if (navigation.canGoBack()) {
            navigation.goBack();
            return;
        }
        navigation.navigate('Login');
    };

    const handleBack = () => {
        leavePersonalDocuments();
    };

    const pickDocument = async () => {
        if (documentType === 'PAN' && (await alertIfPaidVerificationLocked(merchantId, 'pan'))) {
            return;
        }
        try {
            const [file] = await pick({
                type: [types.images, types.pdf],
                copyTo: 'cachesDirectory',
            });
            const pickedFile: any = file;

            const normalizedFile = {
                ...pickedFile,
                uri: pickedFile.fileCopyUri || pickedFile.uri,
            };

            setSelectedFile(normalizedFile);
            setFieldErrors((prev) => clearFieldError(prev, 'documentFile'));
            setSubmitStatus('Preparing document…');

            InteractionManager.runAfterInteractions(() => {
                void (async () => {
                    const preparedFile = await preparePickedFileUnderOneMb(
                        normalizedFile,
                        normalizedFile.name || `personal-doc-${Date.now()}.jpg`,
                    );
                    setSelectedFile(preparedFile);
                    markPersonalDraftDirty();
                    void savePersonalDocumentDraft({
                        documentFile: preparedFile,
                        submittedInWizard: false,
                        registryVerified: false,
                    });
                    setSubmitStatus('Document selected. Saving when details are complete…');
                    void tryAutoSubmitDocument(preparedFile);
                })();
            });
        } catch (err) {
            if (isErrorWithCode(err) && err.code === errorCodes.OPERATION_CANCELED) {
                // User cancelled the picker
            } else {
                throw err;
            }
        }
    };

    return (
        <ScreenSafeArea style={styles.container} edges={['top']}>
            {/* Header */}
            <ScreenHeader
                title={isWizard ? 'Personal documents' : 'Documentation'}
                onBack={handleBack}
                rightElement={
                    <TouchableOpacity style={styles.helpBtn} onPress={() => navigation.navigate('HelpCenterScreen')}>
                        <MaterialCommunityIcons name="help-circle-outline" size={22} color="#0F172A" />
                    </TouchableOpacity>
                }
            />

            <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={[styles.scrollContent, { paddingBottom: scrollBottomPadding }]}
            >
                {isWizard ? (
                    <EditWizardProgress step={4} />
                ) : (
                    <View style={styles.progressContainer}>
                        <View style={styles.progressTextRow}>
                            <Text style={styles.progressLabel}>Personal Documents</Text>
                            <Text style={styles.stepLabel}>Step 1 of 3</Text>
                        </View>
                        <View style={styles.progressBarBg}>
                            <View style={[styles.progressBarFill, { width: '33%' }]} />
                        </View>
                    </View>
                )}

                {/* Content */}
                <View style={styles.content}>
                    <Text style={styles.title}>Personal documents</Text>
                    <Text style={styles.subtitle}>
                        {isWizard
                            ? 'Optional. Add or replace Aadhaar or PAN, or skip this page to go to business documents.'
                            : 'Upload Aadhaar with number and photo. For PAN, enter name and date of birth so we can verify online, then we save only your PAN number and image to your profile.'}
                    </Text>

                    {/* Personal Documents Header */}
                    <View style={styles.sectionHeader}>
                        <MaterialCommunityIcons name="shield-check" size={20} color={colors.primary} />
                        <Text style={styles.sectionTitle}>Personal Documents</Text>
                    </View>

                    {/* Document Selection Card */}
                    <View style={styles.formCard}>
                        <DocumentScanPreview document={documentType === 'PAN' ? 'pan' : 'aadhaar'} />
                        <DocumentVerificationAttemptBanner state={documentType === 'PAN' ? attemptState : null} />
                        <Text style={styles.inputLabel}>Select Document Type</Text>
                        <View style={styles.radioRow}>
                            <TouchableOpacity
                                style={[
                                    styles.radioButton,
                                    documentType === 'Aadhaar' && styles.radioActive
                                ]}
                                onPress={() => {
                                    setDocumentType('Aadhaar');
                                    markPersonalDraftDirty();
                                    requestAnimationFrame(() => {
                                        void savePersonalDocumentDraft({
                                            documentType: 'Aadhaar',
                                            submittedInWizard: false,
                                            registryVerified: false,
                                        });
                                    });
                                }}
                            >
                                <MaterialCommunityIcons
                                    name={documentType === 'Aadhaar' ? "radiobox-marked" : "radiobox-blank"}
                                    size={20}
                                    color={documentType === 'Aadhaar' ? colors.primary : colors.lightGray}
                                />
                                <Text style={[
                                    styles.radioText,
                                    documentType === 'Aadhaar' && styles.radioTextActive
                                ]}>Aadhaar Card</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={[
                                    styles.radioButton,
                                    documentType === 'PAN' && styles.radioActive
                                ]}
                                onPress={() => {
                                    setDocumentType('PAN');
                                    markPersonalDraftDirty();
                                    requestAnimationFrame(() => {
                                        void savePersonalDocumentDraft({
                                            documentType: 'PAN',
                                            submittedInWizard: false,
                                            registryVerified: false,
                                        });
                                    });
                                }}
                            >
                                <MaterialCommunityIcons
                                    name={documentType === 'PAN' ? "radiobox-marked" : "radiobox-blank"}
                                    size={20}
                                    color={documentType === 'PAN' ? colors.primary : colors.lightGray}
                                />
                                <Text style={[
                                    styles.radioText,
                                    documentType === 'PAN' && styles.radioTextActive
                                ]}>PAN Card</Text>
                            </TouchableOpacity>
                        </View>

                        <Text style={styles.inputLabel}>{documentType === 'Aadhaar' ? 'Aadhaar Number' : 'PAN Number'}</Text>
                        <View style={[styles.inputContainer, fieldErrors.documentNumber && styles.inputError]}>
                            <MaterialCommunityIcons name="card-account-details-outline" size={22} color={colors.lightGray} />
                            <TextInput
                                style={styles.input}
                                placeholder={documentType === 'Aadhaar' ? '123412341234' : 'ABCDE1234F'}
                                placeholderTextColor={colors.lighterGray}
                                value={documentNumber}
                                onChangeText={(value) => {
                                    setDocumentNumber(value);
                                    markPersonalDraftDirty();
                                    if (value.trim()) setFieldErrors((prev) => clearFieldError(prev, 'documentNumber'));
                                }}
                                onEndEditing={handleDetailsReadyForAutoSubmit}
                                keyboardType={documentType === 'Aadhaar' ? 'numeric' : 'default'}
                                autoCapitalize={documentType === 'PAN' ? 'characters' : 'none'}
                            />
                        </View>
                        {fieldErrors.documentNumber ? <Text style={styles.fieldErrorText}>{fieldErrors.documentNumber}</Text> : null}

                        {documentType === 'PAN' && (
                            <>
                                <Text style={styles.inputLabel}>PAN Holder Name</Text>
                                <View style={[styles.inputContainer, fieldErrors.panName && styles.inputError]}>
                                    <MaterialCommunityIcons name="account-outline" size={22} color={colors.lightGray} />
                                    <TextInput
                                        style={styles.input}
                                        placeholder="Enter name as per PAN"
                                        placeholderTextColor={colors.lighterGray}
                                        value={panName}
                                        onChangeText={(value) => {
                                            setPanName(value);
                                            markPersonalDraftDirty();
                                            if (value.trim()) setFieldErrors((prev) => clearFieldError(prev, 'panName'));
                                        }}
                                        onEndEditing={handleDetailsReadyForAutoSubmit}
                                    />
                                </View>
                                {fieldErrors.panName ? <Text style={styles.fieldErrorText}>{fieldErrors.panName}</Text> : null}

                                <Text style={styles.inputLabel}>Date of Birth</Text>
                                <PanDobCalendarField
                                    value={dob}
                                    error={Boolean(fieldErrors.dob)}
                                    onChange={(value) => {
                                        setDob(value);
                                        personalDraftRef.current = { ...personalDraftRef.current, dob: value };
                                        markPersonalDraftDirty();
                                        if (isPanDobFormatValid(value)) {
                                            setFieldErrors((prev) => clearFieldError(prev, 'dob'));
                                        }
                                    }}
                                    onClose={handleDetailsReadyForAutoSubmit}
                                />
                                {fieldErrors.dob ? <Text style={styles.fieldErrorText}>{fieldErrors.dob}</Text> : null}
                            </>
                        )}

                        <Text style={styles.inputLabel}>Upload Document Image</Text>
                        <TouchableOpacity style={[styles.uploadBox, fieldErrors.documentFile && styles.uploadBoxError]} onPress={pickDocument}>
                            {(selectedFile?.uri || (hasExistingUploadedDoc && existingDocumentPreviewUri)) ? (
                                <DisplayableImage
                                    uri={selectedFile?.uri || existingDocumentPreviewUri}
                                    style={styles.uploadPreview}
                                    containerStyle={styles.uploadPreviewWrap}
                                    resizeMode="contain"
                                />
                            ) : (
                            <View style={styles.uploadIconContainer}>
                                <MaterialCommunityIcons 
                                    name={selectedFile || hasExistingUploadedDoc ? "file-check-outline" : "camera-plus-outline"} 
                                    size={28} 
                                    color={selectedFile || hasExistingUploadedDoc ? "#10B981" : colors.primary} 
                                />
                            </View>
                            )}
                            <Text style={styles.uploadTitle}>
                                {selectedFile?.name || (hasExistingUploadedDoc ? "Document already uploaded" : "Click to capture or upload")}
                            </Text>
                            <Text style={styles.uploadSubtitle}>
                                {selectedFile
                                    ? isSubmitting
                                        ? 'Upload in progress…'
                                        : 'Save runs automatically when all required fields are filled'
                                    : hasExistingUploadedDoc
                                        ? 'Using your previously uploaded document'
                                        : 'Pick a document — upload runs automatically when details are filled'}
                            </Text>
                        </TouchableOpacity>
                        {fieldErrors.documentFile ? <Text style={styles.fieldErrorText}>{fieldErrors.documentFile}</Text> : null}
                    </View>
                </View>
            </ScrollView>

            {submitStatus ? (
                <View style={styles.statusBanner}>
                    <ActivityIndicator size="small" color={colors.primary} />
                    <Text style={styles.statusBannerText}>{submitStatus}</Text>
                </View>
            ) : null}

            <ScreenFooter row>
                <TouchableOpacity
                    style={styles.draftButton}
                    onPress={isWizard ? handleSkipDocs : handleBack}
                    activeOpacity={0.85}
                >
                    <Text style={styles.draftButtonText}>{isWizard ? 'Skip this page' : 'Back'}</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.continueButton} onPress={handleContinue} disabled={isSubmitting}>
                    {isSubmitting ? (
                        <ActivityIndicator color={colors.white} />
                    ) : (
                        <>
                            <Text style={styles.continueButtonText}>
                                {isWizard ? 'Next: Business documents' : 'Continue'}
                            </Text>
                            <MaterialCommunityIcons name="arrow-right" size={20} color={colors.white} />
                        </>
                    )}
                </TouchableOpacity>
            </ScreenFooter>

            <DocumentVerificationOverlay
                visible={Boolean(verificationUi)}
                document={documentType === 'PAN' ? 'pan' : 'aadhaar'}
                status={verificationUi || 'verifying'}
                verified={verificationVerified}
                message={verificationMessage}
                details={verificationDetails}
                onRetry={() => {
                    const attemptState = pendingAttemptAlertRef.current;
                    pendingAttemptAlertRef.current = null;
                    setVerificationUi(null);
                    void refreshAttemptState();
                    showPaidVerificationAttemptAlert(attemptState, () => {
                        void runVerifyAndSaveDocument(selectedFile, { showValidationAlert: true });
                    });
                }}
                onContinue={() => {
                    const next = pendingContinueRef.current;
                    const attemptState = pendingAttemptAlertRef.current;
                    pendingContinueRef.current = null;
                    pendingAttemptAlertRef.current = null;
                    setVerificationUi(null);
                    void refreshAttemptState();
                    showPaidVerificationAttemptAlert(attemptState, () => next?.());
                }}
                onCloseFailure={() => {
                    const attemptState = pendingAttemptAlertRef.current;
                    pendingAttemptAlertRef.current = null;
                    setVerificationUi(null);
                    void refreshAttemptState();
                    showPaidVerificationAttemptAlert(attemptState);
                }}
            />
        </ScreenSafeArea>
    );
};

export default MarchantOnBoarding;

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#F8FAFC',
    },
    helpBtn: {
        width: 42,
        height: 42,
        alignItems: 'center',
        justifyContent: 'center',
    },
    scrollContent: {
        paddingBottom: 24,
    },
    progressContainer: {
        paddingHorizontal: 20,
        paddingVertical: 15,
    },
    progressTextRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginBottom: 8,
    },
    progressLabel: {
        fontSize: 14,
        color: colors.primary,
        fontWeight: '600',
    },
    stepLabel: {
        fontSize: 12,
        color: colors.lightGray,
    },
    progressBarBg: {
        height: 6,
        backgroundColor: '#E5E7EB',
        borderRadius: 3,
    },
    progressBarFill: {
        height: 6,
        backgroundColor: colors.primary,
        borderRadius: 3,
    },
    content: {
        paddingHorizontal: 20,
    },
    title: {
        fontSize: 22,
        fontWeight: 'bold',
        color: colors.black,
        marginTop: 10,
        marginBottom: 8,
    },
    subtitle: {
        fontSize: 14,
        color: colors.lightGray,
        lineHeight: 20,
        marginBottom: 25,
    },
    sectionHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 15,
    },
    sectionTitle: {
        fontSize: 16,
        fontWeight: 'bold',
        color: colors.darkGray,
        marginLeft: 8,
    },
    formCard: {
        backgroundColor: colors.white,
        borderRadius: 20,
        padding: 18,
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    inputLabel: {
        fontSize: 14,
        fontWeight: '600',
        color: colors.darkGray,
        marginBottom: 10,
        marginTop: 5,
    },
    radioRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginBottom: 20,
    },
    radioButton: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.white,
        borderWidth: 1,
        borderColor: '#E5E7EB',
        borderRadius: 12,
        paddingVertical: 12,
        paddingHorizontal: 15,
        width: '48%',
    },
    radioActive: {
        borderColor: colors.primary,
        backgroundColor: '#EFF6FF',
    },
    radioText: {
        fontSize: 13,
        color: colors.darkGray,
        fontWeight: '500',
        marginLeft: 8,
        maxWidth: '80%',
    },
    radioTextActive: {
        color: colors.primary,
    },
    inputError: {
        borderColor: FORM_VALIDATION_COLORS.errorBorder,
        borderWidth: 1,
    },
    uploadBoxError: {
        borderColor: FORM_VALIDATION_COLORS.errorBorder,
        borderWidth: 2,
    },
    fieldErrorText: {
        color: FORM_VALIDATION_COLORS.errorText,
        fontSize: 12,
        marginTop: 6,
        fontWeight: '600',
    },
    inputContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: 12,
        paddingHorizontal: 15,
        height: 56,
        marginBottom: 20,
    },
    input: {
        flex: 1,
        marginLeft: 10,
        fontSize: 16,
        color: colors.black,
    },
    uploadBox: {
        borderWidth: 1,
        borderColor: '#CBD5E1',
        borderStyle: 'dashed',
        borderRadius: 16,
        backgroundColor: colors.white,
        paddingVertical: 30,
        alignItems: 'center',
        justifyContent: 'center',
    },
    uploadIconContainer: {
        marginBottom: 10,
    },
    uploadPreviewWrap: {
        width: '100%',
        marginBottom: 12,
        borderRadius: 12,
        overflow: 'hidden',
    },
    uploadPreview: {
        width: '100%',
        height: 160,
        borderRadius: 12,
    },
    uploadTitle: {
        fontSize: 15,
        fontWeight: 'bold',
        color: colors.black,
        marginBottom: 4,
    },
    uploadSubtitle: {
        fontSize: 12,
        color: colors.lightGray,
    },
    draftButton: {
        backgroundColor: '#F3F4F6',
        borderRadius: 30,
        paddingVertical: 15,
        paddingHorizontal: 25,
        width: '45%',
        alignItems: 'center',
    },
    draftButtonText: {
        fontSize: 15,
        fontWeight: 'bold',
        color: colors.darkGray,
    },
    continueButton: {
        backgroundColor: colors.primary,
        borderRadius: 30,
        paddingVertical: 15,
        paddingHorizontal: 25,
        width: '50%',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
    },
    continueButtonText: {
        fontSize: 15,
        fontWeight: 'bold',
        color: colors.white,
    },
    statusBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingHorizontal: 20,
        paddingVertical: 10,
        backgroundColor: '#F0F9FF',
        borderTopWidth: 1,
        borderTopColor: '#BAE6FD',
    },
    statusBannerText: {
        flex: 1,
        fontSize: 13,
        color: '#0369A1',
        fontWeight: '600',
    },
});
