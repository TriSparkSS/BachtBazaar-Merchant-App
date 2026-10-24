import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { JOURNAL_ACCENT } from '../helpers/customerJournalUtils';
import { useJournalVoicePlayer } from '../hooks/useJournalVoicePlayer';

type Props = {
  uri: string;
  label?: string;
  onRemove?: () => void;
};

const JournalVoicePlayer = ({ uri, label = 'Voice note', onRemove }: Props) => {
  const { isPlayingUri, progressLabel, play } = useJournalVoicePlayer();
  const playing = isPlayingUri(uri);

  return (
    <View style={styles.wrap}>
      <TouchableOpacity style={styles.playBtn} activeOpacity={0.85} onPress={() => play(uri)}>
        {playing ? (
          <MaterialCommunityIcons name="pause-circle" size={28} color={JOURNAL_ACCENT} />
        ) : (
          <MaterialCommunityIcons name="play-circle" size={28} color={JOURNAL_ACCENT} />
        )}
      </TouchableOpacity>
      <View style={styles.textWrap}>
        <Text style={styles.label} numberOfLines={1}>
          {label}
        </Text>
        <Text style={styles.time}>{playing ? progressLabel : 'Tap to play'}</Text>
      </View>
      {onRemove ? (
        <TouchableOpacity onPress={onRemove} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
          <MaterialCommunityIcons name="close-circle" size={20} color="#94A3B8" />
        </TouchableOpacity>
      ) : null}
    </View>
  );
};

export default JournalVoicePlayer;

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFF7ED',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 10,
  },
  playBtn: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textWrap: {
    flex: 1,
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
  },
  time: {
    marginTop: 2,
    fontSize: 12,
    color: '#64748B',
  },
});
