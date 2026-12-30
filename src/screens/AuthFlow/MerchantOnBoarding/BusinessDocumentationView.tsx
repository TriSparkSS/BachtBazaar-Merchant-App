import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    ActivityIndicator,
    InteractionManager,
    Modal,
    Pressable,
    StyleSheet,
    Text,
    View,
    TouchableOpacity,
    Image,
    TextInput,
    ScrollView,
    Dimensions,
} from 'react-native';
import ScreenSafeArea from '../../../components/ScreenSafeArea';
import ScreenFooter from '../../../components/ScreenFooter';
import { useStickyFooterScrollPadding } from '../../../helpers/safeArea';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import Feather from 'react-native-vector-icons/Feather';
import { colors, fonts } from '../../../helpers/styles';
import ScreenHeader from '../../../components/ScreenHeader';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { pick, types, isErrorWithCode, errorCodes } from '@react-native-documents/picker';
import { useAppContext } from '../../../context/AppContext';
import { uploadBusinessDocumentsRequest } from '../../../services/merchantApi';
import {
    extractBusinessDocTaskId,
    pollUdhyamVerificationTask,
    verifyBusinessDocumentWithRegistry,
} from '../../../services/businessDocVerificationApi';
import {
    getBusinessDocVerificationKind,
    isBusinessPanDocSelected,
    isBusinessUdhyamDocSelected,
    isPanDobFormatValid,
    resolveBusinessUploadDocumentType,
    supportsOnlineRegistryVerification,
} from '../../../helpers/businessDocVerificationUtils';
import {
    alertIfPaidVerificationLocked,
    beginPaidVerificationAttempt,
    getPaidVerificationAttemptState,
    lockedAttemptMessage,
    PaidVerificationAttemptState,
    resolveVerificationMerchantId,
    showPaidVerificationAttemptAlert,
} from '../../../helpers/documentVerificationAttempts';
import { resetToMainStack } from '../../../helpers/setupNavigation';
import { runIfCanEditMerchant } from '../../../helpers/editRequest';
import { clearEditWizard, isEditWizardRoute } from '../../../helpers/editWizard';
import EditWizardProgress from '../../../components/EditWizardProgress';
import { submitEditWizardUpdates } from '../../../helpers/submitEditWizard';
import { appAlert } from '../../../services/dialogService';
import { preparePickedFileUnderOneMb } from '../../../helpers/imageCompression';
import PanDobCalendarField from '../../../components/PanDobCalendarField';
import DocumentScanPreview from '../../../components/DocumentScanPreview';
import DocumentVerificationAttemptBanner from '../../../components/DocumentVerificationAttemptBanner';
import DocumentVerificationOverlay from '../../../components/DocumentVerificationOverlay';
import {
    maskDocumentNumber,
    resolveVerificationDocumentKind,
    VerificationDetailRow,
    VerificationUiStatus,
} from '../../../helpers/documentVerificationUi';
import {
    clearFieldError,
    formatMissingFieldsAlert,
    FORM_VALIDATION_COLORS,
    validateFieldChecks,
} from '../../../helpers/formValidationUtils';
import {
    BUSINESS_DOC_UI_OPTIONS,
    BusinessDocUiOption,
    getBusinessDocNumberForType,
    getMissingBusinessDocOptions,
    isBusinessDocTypeOnProfile,
    normalizeBusinessDocUiTitle,
} from '../../../helpers/profileDocumentUtils';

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

const resolveUploadUri = (file: any): string | null => {
    const rawUri = file?.fileCopyUri || file?.uri || file?.path;
    if (!rawUri || typeof rawUri !== 'string') {
        return null;
    }
    return rawUri;
};

const BusinessDocumentationView = () => {
    const navigation = useNavigation<any>();
    const route = useRoute<any>();
    const isEditMode = route.params?.mode === 'edit';
    const isWizard = isEditWizardRoute(route);
    const {
        authToken,
        businessDocumentDraft,
        saveBusinessDocumentDraft,
        merchantProfileSnapshot,
        refreshMerchantProfile,
        accountAccess,
        merchant,
        shopDraft,
        storeBrandingDraft,
        personalDocumentDraft,
    } = useAppContext();
    
    const [selectedDocType, setSelectedDocType] = useState(businessDocumentDraft.selectedDocType || '');
    const [certificateId, setCertificateId] = useState(businessDocumentDraft.certificateId);
    const [uploadedFile, setUploadedFile] = useState<any>(businessDocumentDraft.uploadedFile);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const scrollBottomPadding = useStickyFooterScrollPadding();
    const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
    const [panFullName, setPanFullName] = useState(businessDocumentDraft.panFullName || '');
    const [panDob, setPanDob] = useState(businessDocumentDraft.panDob || '');
    const [submitStatus, setSubmitStatus] = useState<string | null>(null);
    const [showDocTypePicker, setShowDocTypePicker] = useState(false);
    const [verificationUi, setVerificationUi] = useState<VerificationUiStatus | null>(null);
    const [verificationMessage, setVerificationMessage] = useState('');
    const [verificationVerified, setVerificationVerified] = useState(false);
    const [verificationDetails, setVerificationDetails] = useState<VerificationDetailRow[]>([]);
    const pendingContinueRef = useRef<(() => void) | null>(null);
    const pendingAttemptAlertRef = useRef<PaidVerificationAttemptState | null>(null);
    const merchantId = resolveVerificationMerchantId(merchant);
    const [attemptState, setAttemptState] = useState<PaidVerificationAttemptState | null>(null);

    const normalizedSelectedDocType = normalizeBusinessDocUiTitle(selectedDocType);
    const showsRegistryVerification = supportsOnlineRegistryVerification(normalizedSelectedDocType);
    const isPanSelected = isBusinessPanDocSelected(normalizedSelectedDocType);
    const isUdhyamSelected = isBusinessUdhyamDocSelected(normalizedSelectedDocType);
    const lastAutoSubmitRef = useRef('');
    const draftRef = useRef({
        selectedDocType,
        certificateId,
        uploadedFile,
        panFullName,
        panDob,
    });
    draftRef.current = {
        selectedDocType,
        certificateId,
        uploadedFile,
        panFullName,
        panDob,
    };

    const buildValidationChecks = useCallback(
        (normalizedDocNumber: string, uploadUri: string | null, hasExistingUploadedDoc: boolean) => {
            const checks = [
                { key: 'docType', label: 'Document type', valid: Boolean(selectedDocType) },
                { key: 'certificateId', label: 'Document number', valid: Boolean(normalizedDocNumber) },
                {
                    key: 'documentFile',
                    label: 'Document upload',
                    valid: Boolean(uploadUri) || hasExistingUploadedDoc,
                },
            ];
            if (isPanSelected && !hasExistingUploadedDoc) {
                checks.push(
                    { key: 'panFullName', label: 'Name as on PAN', valid: Boolean(panFullName.trim()) },
                    {
                        key: 'panDob',
                        label: 'Date of birth (YYYY-MM-DD)',
                        valid: isPanDobFormatValid(panDob),
                    },
                );
            }
            return checks;
        },
        [isPanSelected, panDob, panFullName, selectedDocType],
    );

    const profileBusinessDocuments = merchantProfileSnapshot?.businessDocuments;

    const docOptions = useMemo(
        () => getMissingBusinessDocOptions(profileBusinessDocuments),
        [profileBusinessDocuments],
    );

    const profileBusinessDocsLoaded = merchantProfileSnapshot?.businessDocuments != null;
    const allBusinessDocsOnProfile = profileBusinessDocsLoaded && docOptions.length === 0;
    const documentsVerified = Boolean(accountAccess.isVerified || accountAccess.isActive);
    const documentsEditLocked =
        (isEditMode || isWizard) && documentsVerified && !accountAccess.canEditProfile;

    useEffect(() => {
        if (!documentsEditLocked || selectedDocType) return;
        const option = BUSINESS_DOC_UI_OPTIONS.find((item) =>
            isBusinessDocTypeOnProfile(profileBusinessDocuments, item.id),
        );
        if (!option) return;
        setSelectedDocType(option.title);
        setCertificateId(getBusinessDocNumberForType(profileBusinessDocuments, option.id));
    }, [documentsEditLocked, profileBusinessDocuments, selectedDocType]);

    const savedDocumentVisible = Boolean(
        documentsEditLocked &&
        BUSINESS_DOC_UI_OPTIONS.some(
            (option) =>
                option.title === normalizedSelectedDocType &&
                isBusinessDocTypeOnProfile(profileBusinessDocuments, option.id),
        ),
    );
    const documentOnScreen = Boolean(uploadedFile || businessDocumentDraft.uploaded || savedDocumentVisible);

    useFocusEffect(
        useCallback(() => {
            if (authToken && merchantProfileSnapshot?.businessDocuments == null) {
                void refreshMerchantProfile();
            }
        }, [authToken, merchantProfileSnapshot?.businessDocuments, refreshMerchantProfile]),
    );

    useEffect(() => {
        return () => {
            void saveBusinessDocumentDraft(draftRef.current);
        };
    }, [saveBusinessDocumentDraft]);

    const handleSelectDocType = useCallback(
        (option: BusinessDocUiOption) => {
            if (documentsEditLocked) return;
            const title = option.title;
            const profileNumber = getBusinessDocNumberForType(profileBusinessDocuments, option.id);
            const alreadyOnProfile = isBusinessDocTypeOnProfile(profileBusinessDocuments, option.id);

            lastAutoSubmitRef.current = '';
            setShowDocTypePicker(false);
            setSelectedDocType(title);
            setCertificateId(profileNumber);
            setUploadedFile(null);
            if (option.id !== 'pan') {
                setPanFullName('');
                setPanDob('');
            }
            setFieldErrors((prev) => clearFieldError(prev, 'docType'));
            requestAnimationFrame(() => {
                void saveBusinessDocumentDraft({
                    selectedDocType: title,
                    certificateId: profileNumber,
                    uploadedFile: null,
                    uploaded: alreadyOnProfile,
                    ...(option.id !== 'pan' ? { panFullName: '', panDob: '' } : {}),
                });
            });
        },
        [documentsEditLocked, profileBusinessDocuments, saveBusinessDocumentDraft],
    );

    const runVerifyAndSaveDocument = useCallback(
        async (fileForUpload: any, options?: { showValidationAlert?: boolean }) => {
            if (!authToken) {
                appAlert('Session expired', 'Please login again to continue onboarding.');
                return;
            }

            const normalizedDocNumber = certificateId.trim();
            const uploadUri = resolveUploadUri(fileForUpload);
            const hasExistingUploadedDoc = Boolean(
                businessDocumentDraft.uploaded &&
                businessDocumentDraft.selectedDocType === selectedDocType &&
                (businessDocumentDraft.certificateId || '').trim() === normalizedDocNumber &&
                !uploadUri,
            );

            const validation = validateFieldChecks(
                buildValidationChecks(normalizedDocNumber, uploadUri, hasExistingUploadedDoc),
            );
            if (!validation.isValid) {
                if (options?.showValidationAlert) {
                    setFieldErrors(validation.errors);
                    appAlert('Incomplete details', formatMissingFieldsAlert(validation.missingLabels));
                } else if (uploadUri) {
                    setSubmitStatus(
                        `Document ready. Add ${validation.missingLabels.join(', ')} to verify and save automatically.`,
                    );
                } else {
                    setSubmitStatus(null);
                }
                return;
            }
            setFieldErrors({});

            const pendingVerificationKind = getBusinessDocVerificationKind(selectedDocType);
            if (
                pendingVerificationKind &&
                Boolean(uploadUri) &&
                (await alertIfPaidVerificationLocked(merchantId, pendingVerificationKind))
            ) {
                return;
            }

            if (isWizard) {
                const nextBusinessDraft = {
                    selectedDocType,
                    certificateId: normalizedDocNumber,
                    uploadedFile: fileForUpload,
                    panFullName: panFullName.trim(),
                    panDob: panDob.trim(),
                    uploaded: Boolean(uploadUri) || hasExistingUploadedDoc,
                };
                await saveBusinessDocumentDraft(nextBusinessDraft);
                const wizardDocKind = resolveVerificationDocumentKind(selectedDocType);
                const scanStartedAt = Date.now();
                try {
                    setIsSubmitting(true);
                    if (wizardDocKind) {
                        await showScanningDialog(setVerificationUi);
                    }
                    setSubmitStatus('Submitting all edited details…');
                    const submitResult = await submitEditWizardUpdates({
                        token: authToken,
                        merchantFallback: merchant,
                        merchantId,
                        shopDraft,
                        storeBrandingDraft,
                        personalDocumentDraft,
                        businessDocumentDraft: nextBusinessDraft,
                        onPhaseChange: setSubmitStatus,
                    });
                    clearEditWizard();
                    await refreshMerchantProfile();
                    const finishWizard = () => {
                        appAlert('Details submitted', 'All edited details were submitted together and are under review.');
                        resetToMainStack();
                    };
                    if (wizardDocKind) {
                        await waitForScanVisibility(scanStartedAt);
                        pendingAttemptAlertRef.current = submitResult.paidAttemptState;
                        const verified = Boolean(submitResult.businessRegistryVerified);
                        setVerificationVerified(verified);
                        setVerificationDetails(
                            [
                                { label: 'Document', value: normalizedSelectedDocType || selectedDocType },
                                { label: 'Number', value: maskDocumentNumber(normalizedDocNumber) },
                            ],
                        );
                        pendingContinueRef.current = finishWizard;
                        setVerificationUi('success');
                    } else {
                        finishWizard();
                    }
                } catch (error: any) {
                    const failMessage = error?.message || 'Unable to submit edited details right now.';
                    if (pendingVerificationKind) {
                        const attemptState = await getPaidVerificationAttemptState(
                            merchantId,
                            pendingVerificationKind,
                        );
                        pendingAttemptAlertRef.current = attemptState.used > 0 ? attemptState : null;
                    }
                    if (resolveVerificationDocumentKind(selectedDocType)) {
                        await waitForScanVisibility(scanStartedAt);
                        setVerificationMessage(failMessage);
                        setVerificationUi('failure');
                    } else {
                        appAlert('Save failed', failMessage);
                    }
                } finally {
                    setIsSubmitting(false);
                    setSubmitStatus(null);
                }
                return;
            }

            let registryVerifiedStep = false;
            let scanStartedAt = 0;
            let paidAttemptState: PaidVerificationAttemptState | null = null;
            const documentKind = resolveVerificationDocumentKind(selectedDocType);
            try {
                setIsSubmitting(true);
                setVerificationMessage('');
                setVerificationVerified(false);

                const normalizedFile = {
                    ...fileForUpload,
                    uri: uploadUri,
                };

                if (hasExistingUploadedDoc && !uploadUri) {
                    await saveBusinessDocumentDraft({
                        selectedDocType,
                        certificateId: normalizedDocNumber,
                        panFullName: panFullName.trim(),
                        panDob: panDob.trim(),
                        uploaded: true,
                    });
                    if (isEditMode) {
                        navigation.goBack();
                    } else {
                        resetToMainStack();
                    }
                    return;
                }

                if (documentKind) {
                    scanStartedAt = Date.now();
                    await showScanningDialog(setVerificationUi);
                }

                const verificationKind = getBusinessDocVerificationKind(selectedDocType);
                if (verificationKind && verificationKind !== 'udhyam') {
                    const businessAttempt = await beginPaidVerificationAttempt(merchantId, verificationKind);
                    if (!businessAttempt.allowed) {
                        setVerificationUi(null);
                        appAlert('Verification limit reached', lockedAttemptMessage(businessAttempt.state));
                        return;
                    }
                    paidAttemptState = businessAttempt.state;
                    setSubmitStatus('Verifying document with official registry…');
                    await verifyBusinessDocumentWithRegistry({
                        token: authToken,
                        kind: verificationKind,
                        documentNumber: normalizedDocNumber,
                        panFullName: panFullName.trim(),
                        panDob: panDob.trim(),
                        onPhaseChange: setSubmitStatus,
                    });
                    registryVerifiedStep = true;
                    setSubmitStatus('Verification complete. Saving your document…');
                } else {
                    setSubmitStatus(isUdhyamSelected ? 'Uploading Udyam document…' : 'Saving your document…');
                }

                const uploadResponse = await uploadBusinessDocumentsRequest({
                    token: authToken,
                    documentType: resolveBusinessUploadDocumentType(selectedDocType),
                    documentNumber: normalizedDocNumber,
                    documentFile: normalizedFile,
                });

                if (verificationKind === 'udhyam') {
                    const taskId = extractBusinessDocTaskId(uploadResponse);
                    if (taskId) {
                        const udyamAttempt = await beginPaidVerificationAttempt(merchantId, 'udhyam');
                        if (!udyamAttempt.allowed) {
                            setVerificationUi(null);
                            appAlert('Verification limit reached', lockedAttemptMessage(udyamAttempt.state));
                            return;
                        }
                        paidAttemptState = udyamAttempt.state;
                        setSubmitStatus('Checking Udyam with official registry…');
                        await pollUdhyamVerificationTask(authToken, taskId, {
                            onProgress: (_response, attempt) => {
                                if (attempt > 1) {
                                    setSubmitStatus(`Still verifying Udyam… (${attempt})`);
                                }
                            },
                        });
                        registryVerifiedStep = true;
                    }
                }

                await saveBusinessDocumentDraft({
                    selectedDocType,
                    certificateId: normalizedDocNumber,
                    uploadedFile: normalizedFile,
                    panFullName: panFullName.trim(),
                    panDob: panDob.trim(),
                    uploaded: true,
                    registryVerified: Boolean(verificationKind),
                });

                const finishBusinessSubmit = () => {
                    appAlert(
                        'Documents submitted',
                        'Personal and business documents are sent for admin verification. Blue tick is enabled after admin approves them.',
                    );
                    if (isEditMode) {
                        navigation.goBack();
                    } else {
                        resetToMainStack();
                    }
                };

                if (documentKind) {
                    await waitForScanVisibility(scanStartedAt);
                    pendingAttemptAlertRef.current = paidAttemptState;
                    setVerificationVerified(registryVerifiedStep);
                    setVerificationDetails(
                        [
                            { label: 'Document', value: normalizedSelectedDocType || selectedDocType },
                            { label: 'Number', value: maskDocumentNumber(normalizedDocNumber) },
                            isPanSelected ? { label: 'Name', value: panFullName.trim() } : null,
                            isPanSelected ? { label: 'Date of birth', value: panDob.trim() } : null,
                        ].filter(Boolean) as VerificationDetailRow[],
                    );
                    pendingContinueRef.current = finishBusinessSubmit;
                    setVerificationUi('success');
                } else {
                    finishBusinessSubmit();
                }
            } catch (error: any) {
                lastAutoSubmitRef.current = '';
                const verificationKind = getBusinessDocVerificationKind(selectedDocType);
                const failMessage = error?.message || 'Unable to complete business document submission right now.';
                if (documentKind) {
                    if (scanStartedAt) {
                        await waitForScanVisibility(scanStartedAt);
                    }
                    pendingAttemptAlertRef.current = paidAttemptState;
                    setVerificationMessage(failMessage);
                    setVerificationUi('failure');
                } else {
                    const title =
                        verificationKind && !registryVerifiedStep ? 'Verification failed' : 'Save failed';
                    appAlert(title, failMessage);
                }
            } finally {
                setIsSubmitting(false);
                setSubmitStatus(null);
            }
        },
        [
            authToken,
            buildValidationChecks,
            businessDocumentDraft.certificateId,
            businessDocumentDraft.selectedDocType,
            businessDocumentDraft.uploaded,
            certificateId,
            navigation,
            panDob,
            panFullName,
            saveBusinessDocumentDraft,
            selectedDocType,
            isEditMode,
            isUdhyamSelected,
            isWizard,
            merchant,
            merchantId,
            shopDraft,
            storeBrandingDraft,
            personalDocumentDraft,
            refreshMerchantProfile,
        ],
    );

    const tryAutoSubmitDocument = useCallback(
        async (fileForUpload: any) => {
            if (isSubmitting) {
                return;
            }
            const uploadUri = resolveUploadUri(fileForUpload);
            if (!uploadUri) {
                setSubmitStatus(null);
                return;
            }
            const fingerprint = [
                selectedDocType,
                certificateId.trim(),
                panFullName.trim(),
                panDob.trim(),
                uploadUri,
            ].join('|');
            if (lastAutoSubmitRef.current === fingerprint) {
                return;
            }

            const normalizedDocNumber = certificateId.trim();
            const hasExistingUploadedDoc = Boolean(
                businessDocumentDraft.uploaded &&
                businessDocumentDraft.selectedDocType === selectedDocType &&
                (businessDocumentDraft.certificateId || '').trim() === normalizedDocNumber &&
                !uploadUri,
            );
            const validation = validateFieldChecks(
                buildValidationChecks(normalizedDocNumber, uploadUri, hasExistingUploadedDoc),
            );
            if (!validation.isValid) {
                setSubmitStatus(
                    `Document ready. Add ${validation.missingLabels.join(', ')} to verify and save automatically.`,
                );
                return;
            }

            lastAutoSubmitRef.current = fingerprint;
            if (isWizard) {
                await saveBusinessDocumentDraft({
                    selectedDocType,
                    certificateId: normalizedDocNumber,
                    uploadedFile: fileForUpload,
                    panFullName: panFullName.trim(),
                    panDob: panDob.trim(),
                    uploaded: true,
                });
                return;
            }
            await runVerifyAndSaveDocument(fileForUpload, { showValidationAlert: false });
        },
        [
            buildValidationChecks,
            businessDocumentDraft.certificateId,
            businessDocumentDraft.selectedDocType,
            businessDocumentDraft.uploaded,
            certificateId,
            isSubmitting,
            isWizard,
            panDob,
            panFullName,
            runVerifyAndSaveDocument,
            saveBusinessDocumentDraft,
            selectedDocType,
        ],
    );

    const handleDetailsReadyForAutoSubmit = useCallback(() => {
        void saveBusinessDocumentDraft(draftRef.current);
        if (uploadedFile?.uri) {
            void tryAutoSubmitDocument(uploadedFile);
        }
    }, [saveBusinessDocumentDraft, tryAutoSubmitDocument, uploadedFile]);

    const handleContinue = async () => {
        if (documentsEditLocked) {
            return;
        }
        if (isWizard) {
            const uploadUri = resolveUploadUri(uploadedFile);
            const hasExistingUploadedDoc = Boolean(
                businessDocumentDraft.uploaded &&
                    businessDocumentDraft.selectedDocType === selectedDocType &&
                    (businessDocumentDraft.certificateId || '').trim() === certificateId.trim() &&
                    !uploadUri,
            );
            const validation = validateFieldChecks(
                buildValidationChecks(certificateId.trim(), uploadUri, hasExistingUploadedDoc),
            );
            if (validation.isValid || uploadUri) {
                await runVerifyAndSaveDocument(uploadedFile, { showValidationAlert: true });
                return;
            }
            await submitWizardChanges();
            return;
        }
        if (!runIfCanEditMerchant(accountAccess, () => undefined)) {
            return;
        }
        await runVerifyAndSaveDocument(uploadedFile, { showValidationAlert: true });
    };

    const submitWizardChanges = async () => {
        if (!authToken) {
            appAlert('Session expired', 'Please log in again.');
            return;
        }
        try {
            setIsSubmitting(true);
            setSubmitStatus('Submitting all edited details…');
            const submitResult = await submitEditWizardUpdates({
                token: authToken,
                merchantFallback: merchant,
                merchantId,
                shopDraft,
                storeBrandingDraft,
                personalDocumentDraft,
                businessDocumentDraft,
                onPhaseChange: setSubmitStatus,
            });
            clearEditWizard();
            await refreshMerchantProfile();
            showPaidVerificationAttemptAlert(submitResult.paidAttemptState, () => {
                appAlert('Details submitted', 'All edited details were submitted together and are under review.');
                resetToMainStack();
            });
        } catch (error: any) {
            appAlert('Save failed', error?.message || 'Unable to submit edited details right now.');
        } finally {
            setIsSubmitting(false);
            setSubmitStatus(null);
        }
    };

    const refreshAttemptState = useCallback(async () => {
        const verificationKind = getBusinessDocVerificationKind(selectedDocType);
        if (!verificationKind) {
            setAttemptState(null);
            return;
        }
        const nextState = await getPaidVerificationAttemptState(merchantId, verificationKind);
        setAttemptState(nextState);
    }, [merchantId, selectedDocType]);

    useFocusEffect(
        useCallback(() => {
            void refreshAttemptState();
        }, [refreshAttemptState]),
    );

    useEffect(() => {
        void refreshAttemptState();
    }, [refreshAttemptState]);

    const leaveBusinessDocuments = () => {
        void saveBusinessDocumentDraft(draftRef.current);
        if (navigation.canGoBack()) {
            navigation.goBack();
            return;
        }
        navigation.navigate('EditProfile');
    };

    const handleBack = () => {
        leaveBusinessDocuments();
    };

    const pickDocument = async () => {
        if (documentsEditLocked) return;
        const verificationKind = getBusinessDocVerificationKind(selectedDocType);
        if (await alertIfPaidVerificationLocked(merchantId, verificationKind)) {
            return;
        }
        try {
            const [res] = await pick({
                type: [types.pdf, types.images],
                copyTo: 'cachesDirectory',
            });
            const pickedFile: any = res;
            const normalizedFile = {
                ...pickedFile,
                uri: pickedFile.fileCopyUri || pickedFile.uri,
            };

            setUploadedFile(normalizedFile);
            setFieldErrors((prev) => clearFieldError(prev, 'documentFile'));
            setSubmitStatus('Preparing document…');

            InteractionManager.runAfterInteractions(() => {
                void (async () => {
                    const preparedFile = await preparePickedFileUnderOneMb(
                        normalizedFile,
                        normalizedFile.name || `business-doc-${Date.now()}.jpg`,
                    );
                    setUploadedFile(preparedFile);
                    void saveBusinessDocumentDraft({ uploadedFile: preparedFile });
                    setSubmitStatus('Document selected. Starting verification…');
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
                title={isWizard ? 'Business documents' : 'Documentation'}
                onBack={handleBack}
                rightElement={
                    <TouchableOpacity style={styles.helpBtn} onPress={() => navigation.navigate('HelpCenterScreen')}>
                        <MaterialCommunityIcons name="help-circle-outline" size={22} color="#0F172A" />
                    </TouchableOpacity>
                }
            />

            <ScrollView
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                nestedScrollEnabled
                contentContainerStyle={[styles.scrollContent, { paddingBottom: scrollBottomPadding }]}
            >
                {isWizard ? (
                    <EditWizardProgress step={5} />
                ) : (
                    <View style={styles.progressContainer}>
                        <View style={styles.progressTextRow}>
                            <Text style={styles.progressLabel}>Business Documents</Text>
                            <Text style={styles.stepLabel}>Step 1 of 3</Text>
                        </View>
                        <View style={styles.progressBarBg}>
                            <View style={[styles.progressBarFill, { width: '33%' }]} />
                        </View>
                    </View>
                )}

                {/* Content */}
                <View style={styles.content}>
                    <Text style={styles.title}>{isWizard ? 'Last step — business documents' : 'Document Verification'}</Text>
                    <Text style={styles.subtitle}>
                        {isWizard
                            ? 'This is the last page. Submit all your edited details here. Documents are optional — leave them blank and tap Submit, or add a document first.'
                            : 'Complete your merchant profile by verifying your business documents. This helps us ensure a secure marketplace for all users.'}
                    </Text>

                    {documentsEditLocked ? (
                        <View style={styles.completeCard}>
                            <MaterialCommunityIcons name="check-decagram" size={28} color="#15803d" />
                            <View style={{ flex: 1 }}>
                                <Text style={styles.completeTitle}>Your documents are verified</Text>
                                <Text style={styles.completeSubtitle}>
                                    You can view these documents. Editing is not enabled, so they cannot be changed.
                                </Text>
                            </View>
                        </View>
                    ) : null}

                    <View style={styles.sectionHeader}>
                        <MaterialCommunityIcons name="briefcase-variant" size={20} color={colors.primary} />
                        <Text style={styles.sectionTitle}>Business Documents</Text>
                    </View>

                    {allBusinessDocsOnProfile && !isEditMode && !documentsEditLocked ? (
                        <View style={styles.completeCard}>
                            <MaterialCommunityIcons name="check-decagram" size={28} color="#15803d" />
                            <View style={{ flex: 1 }}>
                                <Text style={styles.completeTitle}>Business documents on file</Text>
                                <Text style={styles.completeSubtitle}>
                                    Your profile already includes the business documents we have on record. You can continue to shop setup.
                                </Text>
                            </View>
                        </View>
                    ) : null}

                    {allBusinessDocsOnProfile && isEditMode && !documentsEditLocked ? (
                        <View style={styles.editHintCard}>
                            <MaterialCommunityIcons name="pencil-outline" size={20} color="#0369A1" />
                            <Text style={styles.editHintText}>
                                Tap the document type below to choose a different business document and update it.
                            </Text>
                        </View>
                    ) : null}

                    {(!allBusinessDocsOnProfile || isEditMode) ? (
                    <View style={styles.formCard} pointerEvents={documentsEditLocked ? 'none' : 'auto'}>
                        {resolveVerificationDocumentKind(normalizedSelectedDocType) ? (
                            <DocumentScanPreview document={resolveVerificationDocumentKind(normalizedSelectedDocType)!} />
                        ) : null}
                        <DocumentVerificationAttemptBanner state={attemptState} />
                        <Text style={styles.inputLabel}>Select Business Document Type</Text>
                        {!profileBusinessDocsLoaded ? (
                            <Text style={styles.verifyInfoTextMuted}>Checking which documents are still needed…</Text>
                        ) : null}
                        <TouchableOpacity
                            style={[styles.dropdown, fieldErrors.docType && styles.inputError]}
                            activeOpacity={0.85}
                            onPress={() => setShowDocTypePicker(true)}
                        >
                            <MaterialCommunityIcons
                                name="file-document-outline"
                                size={20}
                                color={colors.darkGray}
                                style={{ marginRight: 10 }}
                            />
                            <Text style={[styles.dropdownText, !normalizedSelectedDocType && styles.dropdownPlaceholder]}>
                                {normalizedSelectedDocType || 'Tap to choose document type'}
                            </Text>
                            <Feather name="chevron-down" size={20} color={colors.darkGray} />
                        </TouchableOpacity>
                        <Text style={styles.changeTypeHint}>You can change the document type anytime before saving.</Text>
                        {fieldErrors.docType ? <Text style={styles.fieldErrorText}>{fieldErrors.docType}</Text> : null}

                        <Text style={styles.inputLabel}>Document Number</Text>
                        <View style={[styles.inputContainer, fieldErrors.certificateId && styles.inputError]}>
                            <MaterialCommunityIcons name="card-text-outline" size={22} color={colors.lightGray} />
                            <TextInput
                                style={styles.input}
                                value={certificateId}
                                editable={!documentsEditLocked}
                                onChangeText={(value) => {
                                    setCertificateId(value);
                                    if (value.trim()) setFieldErrors((prev) => clearFieldError(prev, 'certificateId'));
                                }}
                                onEndEditing={handleDetailsReadyForAutoSubmit}
                                placeholder="Enter ID number"
                            />
                        </View>
                        {fieldErrors.certificateId ? <Text style={styles.fieldErrorText}>{fieldErrors.certificateId}</Text> : null}

                        {isPanSelected && (
                            <>
                                <Text style={styles.inputLabel}>Name as on PAN</Text>
                                <View style={[styles.inputContainer, fieldErrors.panFullName && styles.inputError]}>
                                    <MaterialCommunityIcons name="account-outline" size={22} color={colors.lightGray} />
                                    <TextInput
                                        style={styles.input}
                                        value={panFullName}
                                        editable={!documentsEditLocked}
                                        onChangeText={(value) => {
                                            setPanFullName(value);
                                            if (value.trim()) setFieldErrors((prev) => clearFieldError(prev, 'panFullName'));
                                        }}
                                        onEndEditing={handleDetailsReadyForAutoSubmit}
                                        placeholder="Full name for registry check"
                                    />
                                </View>
                                {fieldErrors.panFullName ? (
                                    <Text style={styles.fieldErrorText}>{fieldErrors.panFullName}</Text>
                                ) : null}

                                <Text style={styles.inputLabel}>Date of birth</Text>
                                <PanDobCalendarField
                                    value={panDob}
                                    error={Boolean(fieldErrors.panDob)}
                                    onChange={(value) => {
                                        setPanDob(value);
                                        draftRef.current = { ...draftRef.current, panDob: value };
                                        if (isPanDobFormatValid(value)) {
                                            setFieldErrors((prev) => clearFieldError(prev, 'panDob'));
                                        }
                                    }}
                                    onClose={handleDetailsReadyForAutoSubmit}
                                />
                                {fieldErrors.panDob ? <Text style={styles.fieldErrorText}>{fieldErrors.panDob}</Text> : null}
                            </>
                        )}

                        {showsRegistryVerification ? (
                            <View style={styles.verifyInfoCard}>
                                <MaterialCommunityIcons name="shield-check-outline" size={22} color="#0369A1" />
                                <Text style={styles.verifyInfoText}>
                                    After you upload the document image, we automatically verify it with the official registry,
                                    then save it to your profile. Fill document number first, or complete it
                                    after upload — saving starts as soon as everything is ready.
                                </Text>
                            </View>
                        ) : normalizedSelectedDocType ? (
                            <View style={styles.verifyInfoCardMuted}>
                                <MaterialCommunityIcons name="information-outline" size={22} color={colors.darkGray} />
                                <Text style={styles.verifyInfoTextMuted}>
                                    After you upload the image, we automatically save this document. No online registry check is required.
                                </Text>
                            </View>
                        ) : null}

                        <Text style={styles.inputLabel}>Select Document Image</Text>
                        <TouchableOpacity style={[styles.uploadBox, fieldErrors.documentFile && styles.uploadBoxError]} onPress={pickDocument}>
                            <View style={styles.uploadIconContainer}>
                                <MaterialCommunityIcons 
                                    name={documentOnScreen ? 'file-check-outline' : 'camera-plus-outline'} 
                                    size={26} 
                                    color={documentOnScreen ? '#15803d' : colors.primary}
                                />
                            </View>
                            <Text style={styles.uploadTitle}>
                                {uploadedFile?.name || (documentOnScreen ? 'Document already uploaded' : 'Tap to pick document image')}
                            </Text>
                            <Text style={styles.uploadSubtitle}>
                                {uploadedFile
                                    ? isSubmitting
                                        ? 'Verification and save in progress…'
                                        : 'We will verify (if applicable) and save automatically when details are complete'
                                    : documentOnScreen
                                        ? 'Using your previously uploaded document'
                                        : 'Pick an image — verify and save run automatically when details are filled'}
                            </Text>
                        </TouchableOpacity>
                        {fieldErrors.documentFile ? <Text style={styles.fieldErrorText}>{fieldErrors.documentFile}</Text> : null}

                        {/* Upload Success Status */}
                                {documentOnScreen && (
                            <View style={styles.successCard}>
                                <View style={styles.successIconBox}>
                                    <MaterialCommunityIcons name="file-document" size={24} color="#15803d" />
                                </View>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.successTitle}>Document uploaded successfully</Text>
                                    <Text style={styles.successFilename}>{uploadedFile?.name || 'Previously uploaded document'}</Text>
                                </View>
                                {!documentsEditLocked ? (
                                <TouchableOpacity onPress={pickDocument}>
                                    <Text style={styles.changeFileText}>Change{"\n"}File</Text>
                                </TouchableOpacity>
                                ) : null}
                            </View>
                        )}
                    </View>
                    ) : null}

                    <Modal
                        visible={showDocTypePicker}
                        transparent
                        animationType="none"
                        onRequestClose={() => setShowDocTypePicker(false)}
                    >
                        <Pressable style={styles.modalBackdrop} onPress={() => setShowDocTypePicker(false)}>
                            <Pressable style={styles.modalSheet} onPress={(event) => event.stopPropagation()}>
                                <View style={styles.modalHeader}>
                                    <Text style={styles.modalTitle}>Business document type</Text>
                                    <TouchableOpacity onPress={() => setShowDocTypePicker(false)} hitSlop={12}>
                                        <Feather name="x" size={22} color={colors.darkGray} />
                                    </TouchableOpacity>
                                </View>
                                <ScrollView keyboardShouldPersistTaps="handled" style={styles.modalList}>
                                    {BUSINESS_DOC_UI_OPTIONS.map((opt) => {
                                        const isActive = normalizedSelectedDocType === opt.title;
                                        const onProfile = isBusinessDocTypeOnProfile(profileBusinessDocuments, opt.id);
                                        return (
                                            <TouchableOpacity
                                                key={opt.id}
                                                style={[styles.optionItem, isActive && styles.activeOption]}
                                                activeOpacity={0.85}
                                                onPress={() => handleSelectDocType(opt)}
                                            >
                                                <View style={styles.optionIconBox}>
                                                    <MaterialCommunityIcons name={opt.icon as any} size={22} color={colors.darkGray} />
                                                </View>
                                                <View style={{ flex: 1 }}>
                                                    <Text style={styles.optionTitle}>{opt.title}</Text>
                                                    <Text style={styles.optionSubtitle}>{opt.subtitle}</Text>
                                                </View>
                                                {onProfile ? (
                                                    <Text style={styles.onProfileBadge}>On file</Text>
                                                ) : null}
                                                {isActive ? (
                                                    <MaterialCommunityIcons name="check-circle" size={22} color={colors.primary} />
                                                ) : null}
                                            </TouchableOpacity>
                                        );
                                    })}
                                </ScrollView>
                            </Pressable>
                        </Pressable>
                    </Modal>

                    {/* Support Card */}
                    <TouchableOpacity style={styles.supportCard} activeOpacity={0.9} onPress={() => navigation.navigate('HelpCenterScreen')}>
                        <View style={styles.supportContent}>
                            <Text style={styles.supportTitle}>Need help with documents?</Text>
                            <Text style={styles.supportSubtitle}>
                                Our support team is available 24/7 to guide you through verification.
                            </Text>
                            <View style={styles.contactLink}>
                                <Text style={styles.contactText}>Contact Support</Text>
                                <Feather name="external-link" size={14} color={colors.primary} />
                            </View>
                        </View>
                        <Image 
                            source={{ uri: 'https://cdn-icons-png.flaticon.com/512/3135/3135715.png' }} 
                            style={styles.supportMascot} 
                        />
                    </TouchableOpacity>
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
                    onPress={handleBack}
                    activeOpacity={0.85}
                    disabled={isSubmitting}
                >
                    <Text style={styles.draftButtonText}>Back</Text>
                </TouchableOpacity>
                <TouchableOpacity 
                    style={[styles.continueButton, documentsEditLocked && styles.continueButtonDisabled]}
                    onPress={() => {
                        if (documentsEditLocked) return;
                        if (isWizard) {
                            void handleContinue();
                            return;
                        }
                        if (allBusinessDocsOnProfile && !isEditMode) {
                            navigation.navigate('ShopDetails');
                            return;
                        }
                        void handleContinue();
                    }}
                    disabled={isSubmitting || documentsEditLocked}
                >
                    {isSubmitting ? (
                        <ActivityIndicator color={colors.white} />
                    ) : (
                        <>
                            <Text style={styles.continueButtonText}>
                                {isWizard
                                    ? 'Submit all changes'
                                    : allBusinessDocsOnProfile && !isEditMode
                                      ? 'Continue to shop setup'
                                      : 'Continue'}
                            </Text>
                            <MaterialCommunityIcons name="arrow-right" size={20} color={colors.white} />
                        </>
                    )}
                </TouchableOpacity>
            </ScreenFooter>

            {resolveVerificationDocumentKind(normalizedSelectedDocType) ? (
                <DocumentVerificationOverlay
                    visible={Boolean(verificationUi)}
                    document={resolveVerificationDocumentKind(normalizedSelectedDocType)!}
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
                            void runVerifyAndSaveDocument(uploadedFile, { showValidationAlert: true });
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
            ) : null}
        </ScreenSafeArea>
    );
};

export default BusinessDocumentationView;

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
        backgroundColor: '#DBEAFE',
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
        fontWeight: '700',
        color: colors.black,
        marginTop: 10,
        marginBottom: 8,
    },
    subtitle: {
        fontSize: 13,
        color: colors.lightGray,
        lineHeight: 18,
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
    completeCard: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 12,
        backgroundColor: '#DCFCE7',
        borderRadius: 16,
        padding: 16,
        marginBottom: 20,
        borderWidth: 1,
        borderColor: '#86EFAC',
    },
    completeTitle: {
        fontSize: 15,
        fontWeight: '800',
        color: '#15803d',
        marginBottom: 4,
    },
    completeSubtitle: {
        fontSize: 13,
        lineHeight: 18,
        color: '#166534',
    },
    formCard: {
        backgroundColor: colors.white,
        borderRadius: 20,
        padding: 16,
        marginBottom: 20,
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    inputLabel: {
        fontSize: 13,
        fontWeight: '600',
        color: colors.darkGray,
        marginBottom: 10,
        marginTop: 5,
    },
    dropdown: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.white,
        borderRadius: 12,
        padding: 14,
        marginBottom: 8,
        borderWidth: 1,
        borderColor: '#E5E7EB',
    },
    dropdownText: {
        flex: 1,
        fontSize: 15,
        color: colors.darkGray,
        fontWeight: '600',
    },
    dropdownPlaceholder: {
        color: colors.lightGray,
        fontWeight: '500',
    },
    changeTypeHint: {
        fontSize: 12,
        color: colors.lightGray,
        marginBottom: 16,
    },
    editHintCard: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 10,
        backgroundColor: '#E0F2FE',
        borderRadius: 12,
        padding: 12,
        marginBottom: 16,
    },
    editHintText: {
        flex: 1,
        fontSize: 13,
        lineHeight: 18,
        color: '#0369A1',
    },
    modalBackdrop: {
        flex: 1,
        backgroundColor: 'rgba(15, 23, 42, 0.45)',
        justifyContent: 'flex-end',
    },
    modalSheet: {
        backgroundColor: colors.white,
        borderTopLeftRadius: 20,
        borderTopRightRadius: 20,
        maxHeight: '72%',
        paddingBottom: 24,
    },
    modalHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 20,
        paddingTop: 18,
        paddingBottom: 12,
        borderBottomWidth: 1,
        borderBottomColor: '#E5E7EB',
    },
    modalTitle: {
        fontSize: 17,
        fontWeight: '700',
        color: colors.black,
    },
    modalList: {
        paddingHorizontal: 16,
        paddingTop: 12,
    },
    onProfileBadge: {
        fontSize: 10,
        fontWeight: '700',
        color: '#15803d',
        backgroundColor: '#DCFCE7',
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 8,
        marginRight: 8,
        overflow: 'hidden',
    },
    optionsList: {
        marginBottom: 20,
        gap: 10,
    },
    optionItem: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.white,
        borderRadius: 12,
        padding: 12,
        marginBottom: 10,
        borderWidth: 1,
        borderColor: '#E5E7EB',
    },
    activeOption: {
        borderColor: colors.primary,
    },
    optionIconBox: {
        width: 40,
        height: 40,
        backgroundColor: '#F1F5F9',
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 12,
    },
    optionTitle: {
        fontSize: 14,
        fontWeight: '700',
        color: '#1B202D',
    },
    optionSubtitle: {
        fontSize: 11,
        color: colors.lightGray,
        marginTop: 2,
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
        fontWeight: '600',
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
        marginBottom: 4,
        fontWeight: '600',
    },
    verifyInfoCard: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 10,
        backgroundColor: '#E0F2FE',
        borderRadius: 12,
        padding: 12,
        marginBottom: 16,
    },
    verifyInfoCardMuted: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 10,
        backgroundColor: '#F3F4F6',
        borderRadius: 12,
        padding: 12,
        marginBottom: 16,
    },
    verifyInfoText: {
        flex: 1,
        fontSize: 12,
        lineHeight: 18,
        color: '#0369A1',
    },
    verifyInfoTextMuted: {
        flex: 1,
        fontSize: 12,
        lineHeight: 18,
        color: colors.darkGray,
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
    uploadBox: {
        borderWidth: 1,
        borderColor: '#D1D5DB',
        borderStyle: 'dashed',
        borderRadius: 12,
        paddingVertical: 16,
        paddingHorizontal: 14,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 20,
        backgroundColor: '#FFFFFF',
    },
    uploadIconContainer: {
        width: 52,
        height: 52,
        borderRadius: 26,
        backgroundColor: '#F8FAFC',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 8,
    },
    uploadTitle: {
        fontSize: 14,
        fontWeight: '700',
        color: colors.darkGray,
        textAlign: 'center',
    },
    uploadSubtitle: {
        fontSize: 12,
        color: colors.lightGray,
        textAlign: 'center',
        marginTop: 4,
    },
    successCard: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#D1FAE5',
        borderRadius: 12,
        padding: 12,
        borderWidth: 1,
        borderColor: '#86EFAC',
    },
    successIconBox: {
        width: 44,
        height: 44,
        backgroundColor: '#15803d20',
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 12,
    },
    successTitle: {
        fontSize: 13,
        fontWeight: 'bold',
        color: '#15803d',
    },
    successFilename: {
        fontSize: 11,
        color: '#166534',
        marginTop: 2,
    },
    changeFileText: {
        fontSize: 12,
        color: '#15803d',
        fontWeight: 'bold',
        textAlign: 'right',
    },
    supportCard: {
        backgroundColor: '#F0F9FF', // Light blue-ish
        borderRadius: 20,
        padding: 20,
        flexDirection: 'row',
        alignItems: 'center',
        overflow: 'hidden',
        marginBottom: 30,
    },
    supportContent: {
        flex: 1,
        zIndex: 1,
    },
    supportTitle: {
        fontSize: 16,
        fontWeight: 'bold',
        color: colors.primary,
        marginBottom: 6,
    },
    supportSubtitle: {
        fontSize: 12,
        color: '#0369A1',
        lineHeight: 18,
        maxWidth: '85%',
    },
    contactLink: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 12,
        gap: 6,
    },
    contactText: {
        fontSize: 13,
        fontWeight: 'bold',
        color: colors.primary,
    },
    supportMascot: {
        width: 80,
        height: 80,
        position: 'absolute',
        right: -10,
        bottom: -10,
        opacity: 0.1,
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
    continueButtonDisabled: {
        opacity: 0.45,
    },
    continueButtonText: {
        fontSize: 15,
        fontWeight: 'bold',
        color: colors.white,
    },
});
