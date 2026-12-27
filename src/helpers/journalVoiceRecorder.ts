import {
  DeviceEventEmitter,
  EmitterSubscription,
  NativeEventEmitter,
  NativeModules,
  PermissionsAndroid,
  Platform,
} from 'react-native';
import AudioRecorderPlayer from 'react-native-audio-recorder-player';
import ReactNativeBlobUtil from 'react-native-blob-util';

const { RNAudioRecorderPlayer, BachatVoiceRecorder } = NativeModules;
const playbackPlayer = new AudioRecorderPlayer();

type NativeVoiceRecorder = {
  startRecording: () => Promise<string>;
  stopRecording: () => Promise<string>;
  cancelRecording: () => Promise<boolean>;
  startPlayback: (uri: string) => Promise<boolean>;
  stopPlayback: () => Promise<boolean>;
};

const androidRecorder = BachatVoiceRecorder as NativeVoiceRecorder | undefined;

let activeRecordingUri = '';
let isRecordingActive = false;
let recordSubscription: EmitterSubscription | null = null;
let androidPlaybackSubscription: EmitterSubscription | null = null;
let androidPlaybackTimer: ReturnType<typeof setInterval> | null = null;
let androidPlaybackStartedAt = 0;
let androidPlaybackHandler: ((currentMs: number, durationMs: number, finished: boolean) => void) | null = null;

const stopAndroidPlaybackTimer = () => {
  if (androidPlaybackTimer) {
    clearInterval(androidPlaybackTimer);
    androidPlaybackTimer = null;
  }
  androidPlaybackSubscription?.remove();
  androidPlaybackSubscription = null;
  androidPlaybackHandler = null;
  androidPlaybackStartedAt = 0;
};

const ensureNativeModule = () => {
  if (Platform.OS === 'android') {
    if (!androidRecorder?.startRecording) {
      throw new Error('Voice recorder is not available. Rebuild the app and try again.');
    }
    return;
  }

  if (!RNAudioRecorderPlayer) {
    throw new Error('Audio recorder is not available. Rebuild the app and try again.');
  }
};

const fixFileUri = (uri: string) => {
  if (!uri || uri === 'Already recording' || uri === 'Already stopped') {
    return '';
  }

  if (/^https?:\/\//i.test(uri) || uri.startsWith('content://')) {
    return uri;
  }

  let path = uri;
  if (path.startsWith('file://')) {
    path = path.replace(/^file:\/+/, '/');
  }
  if (!path.startsWith('/')) {
    return uri;
  }
  return `file://${path}`;
};

const detachRecordListener = () => {
  recordSubscription?.remove();
  recordSubscription = null;
};

const attachRecordListener = (onProgress?: (positionMs: number) => void) => {
  detachRecordListener();
  if (!onProgress || Platform.OS === 'android') {
    return;
  }

  const handler = (event: { currentPosition?: number }) => {
    onProgress(Math.floor(event.currentPosition || 0));
  };

  recordSubscription = new NativeEventEmitter(RNAudioRecorderPlayer).addListener('rn-recordback', handler);
};

const hardResetRecorder = async () => {
  detachRecordListener();
  stopAndroidPlaybackTimer();
  isRecordingActive = false;
  activeRecordingUri = '';

  if (Platform.OS === 'android') {
    try {
      await androidRecorder?.cancelRecording?.();
    } catch {
      // ignore if recorder was not active
    }
    try {
      await androidRecorder?.stopPlayback?.();
    } catch {
      // ignore if player was not active
    }
    return;
  }

  try {
    await RNAudioRecorderPlayer.stopRecorder();
  } catch {
    // ignore if recorder was not active
  }
  try {
    await RNAudioRecorderPlayer.stopPlayer();
  } catch {
    // ignore if player was not active
  }
  try {
    await playbackPlayer.stopPlayer();
  } catch {
    // ignore if player was not active
  }
  playbackPlayer.removePlayBackListener();
};

export const ensureMicPermission = async () => {
  if (Platform.OS !== 'android') {
    return true;
  }

  const permission = PermissionsAndroid.PERMISSIONS.RECORD_AUDIO;
  const alreadyGranted = await PermissionsAndroid.check(permission);
  if (alreadyGranted) {
    return true;
  }

  const granted = await PermissionsAndroid.request(permission, {
    title: 'Microphone permission',
    message: 'NearEt Merchant needs microphone access to record voice notes.',
    buttonPositive: 'Allow',
    buttonNegative: 'Cancel',
  });
  return granted === PermissionsAndroid.RESULTS.GRANTED;
};

const buildIosRecordingPath = () => {
  const fileName = `journal-voice-${Date.now()}.m4a`;
  const path = `${ReactNativeBlobUtil.fs.dirs.CacheDir}/${fileName}`;
  return path.startsWith('file://') ? path : `file://${path}`;
};

const startIosRecording = async (onProgress?: (positionMs: number) => void) => {
  try {
    await RNAudioRecorderPlayer.setSubscriptionDuration(0.2);
  } catch {
    // ignore if subscription duration is unavailable
  }

  attachRecordListener(onProgress);

  const uri = await RNAudioRecorderPlayer.startRecorder(buildIosRecordingPath(), null, false);
  const fixedUri = fixFileUri(uri);
  if (!fixedUri) {
    detachRecordListener();
    throw new Error('Could not start recording. Please try again.');
  }

  isRecordingActive = true;
  activeRecordingUri = fixedUri;
  onProgress?.(0);
  return fixedUri;
};

const stopIosRecording = async () => {
  detachRecordListener();

  let uri = '';
  try {
    uri = await RNAudioRecorderPlayer.stopRecorder();
  } catch (error: any) {
    isRecordingActive = false;
    if (activeRecordingUri) {
      const fallback = activeRecordingUri;
      activeRecordingUri = '';
      return fallback;
    }
    throw new Error(error?.message || 'Could not stop recording.');
  }

  isRecordingActive = false;
  const fixedUri = fixFileUri(uri) || activeRecordingUri;
  activeRecordingUri = '';
  return fixedUri;
};

export const startJournalVoiceRecording = async (
  onProgress?: (positionMs: number) => void,
) => {
  ensureNativeModule();
  await hardResetRecorder();

  const allowed = await ensureMicPermission();
  if (!allowed) {
    throw new Error('Microphone permission is required to record voice notes.');
  }

  if (Platform.OS === 'android') {
    const uri = await androidRecorder!.startRecording();
    const fixedUri = fixFileUri(uri);
    if (!fixedUri) {
      throw new Error('Could not start recording. Please try again.');
    }
    isRecordingActive = true;
    activeRecordingUri = fixedUri;
    onProgress?.(0);
    return fixedUri;
  }

  return startIosRecording(onProgress);
};

export const stopJournalVoiceRecording = async () => {
  ensureNativeModule();

  if (Platform.OS === 'android') {
    if (!isRecordingActive) {
      return activeRecordingUri;
    }

    try {
      const uri = await androidRecorder!.stopRecording();
      isRecordingActive = false;
      activeRecordingUri = '';
      return fixFileUri(uri);
    } catch (error: any) {
      isRecordingActive = false;
      activeRecordingUri = '';
      throw new Error(error?.message || 'Could not stop recording.');
    }
  }

  return stopIosRecording();
};

export const cancelJournalVoiceRecording = async () => {
  await hardResetRecorder();
};

export const formatVoiceDuration = (positionMs: number, durationMs: number) => {
  const posSec = Math.max(0, Math.floor(positionMs / 1000));
  const durSec = Math.max(0, Math.floor(durationMs / 1000));
  const format = (total: number) => {
    const mins = Math.floor(total / 60);
    const secs = total % 60;
    return `${mins}:${`${secs}`.padStart(2, '0')}`;
  };
  if (!durSec) {
    return format(posSec);
  }
  return `${format(posSec)} / ${format(durSec)}`;
};

export const playJournalVoice = async (
  uri: string,
  onProgress?: (currentMs: number, durationMs: number, finished: boolean) => void,
) => {
  ensureNativeModule();
  await stopJournalVoicePlayback();
  const normalized = fixFileUri(uri);

  if (Platform.OS === 'android') {
    androidPlaybackHandler = onProgress || null;
    androidPlaybackStartedAt = Date.now();
    androidPlaybackSubscription = DeviceEventEmitter.addListener('BachatVoicePlaybackFinished', () => {
      const elapsed = Date.now() - androidPlaybackStartedAt;
      androidPlaybackHandler?.(elapsed, elapsed, true);
      stopAndroidPlaybackTimer();
    });

    await androidRecorder!.startPlayback(normalized);

    androidPlaybackTimer = setInterval(() => {
      const elapsed = Date.now() - androidPlaybackStartedAt;
      androidPlaybackHandler?.(elapsed, 0, false);
    }, 200);

    return;
  }

  await playbackPlayer.startPlayer(normalized);
  playbackPlayer.addPlayBackListener((event) => {
    const current = event.currentPosition || 0;
    const duration = event.duration || 0;
    const finished = Boolean(event.isFinished) || (duration > 0 && current >= duration);
    onProgress?.(current, duration, finished);
    if (finished) {
      stopJournalVoicePlayback();
    }
  });
};

export const stopJournalVoicePlayback = async () => {
  stopAndroidPlaybackTimer();

  if (Platform.OS === 'android') {
    try {
      await androidRecorder?.stopPlayback?.();
    } catch {
      // ignore if player was not active
    }
    return;
  }

  try {
    await playbackPlayer.stopPlayer();
  } catch {
    // ignore if player was not active
  }
  try {
    await RNAudioRecorderPlayer.stopPlayer();
  } catch {
    // ignore if player was not active
  }
  playbackPlayer.removePlayBackListener();
};
