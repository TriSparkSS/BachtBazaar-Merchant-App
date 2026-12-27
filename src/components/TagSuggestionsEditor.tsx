import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { colors } from '../helpers/styles';
import { appendCommaTag, parseCommaTags, removeCommaTag } from '../helpers/tagUtils';
import { fetchTagSuggestionsRequest } from '../services/merchantApi';

type Props = {
  authToken?: string;
  categoryId: string;
  subcategoryId?: string;
  value: string;
  onChangeText: (text: string) => void;
  label?: string;
  placeholder?: string;
  inputIcon?: string;
};

const TagSuggestionsEditor = ({
  authToken,
  categoryId,
  subcategoryId,
  value,
  onChangeText,
  label = 'Tags',
  placeholder = 'Type a tag, then tap Add',
  inputIcon,
}: Props) => {
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const requestIdRef = useRef(0);

  const selectedTags = useMemo(() => parseCommaTags(value), [value]);

  const availableSuggestions = useMemo(() => {
    const selectedLower = new Set(selectedTags.map((tag) => tag.toLowerCase()));
    return suggestions.filter((tag) => !selectedLower.has(tag.toLowerCase()));
  }, [selectedTags, suggestions]);

  useEffect(() => {
    if (!authToken || !categoryId?.trim()) {
      setSuggestions([]);
      setLoadError(null);
      return;
    }

    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;
    const timer = setTimeout(async () => {
      try {
        setIsLoading(true);
        setLoadError(null);
        const response = await fetchTagSuggestionsRequest(authToken, categoryId, subcategoryId);
        if (requestIdRef.current !== requestId) {
          return;
        }
        setSuggestions(response.suggestions || []);
      } catch (error: any) {
        if (requestIdRef.current !== requestId) {
          return;
        }
        setSuggestions([]);
        setLoadError(error?.message || null);
      } finally {
        if (requestIdRef.current === requestId) {
          setIsLoading(false);
        }
      }
    }, 280);

    return () => clearTimeout(timer);
  }, [authToken, categoryId, subcategoryId]);

  const commitDraft = (raw = draft) => {
    const next = raw.trim().replace(/^#/, '');
    if (!next) {
      setDraft('');
      return;
    }
    onChangeText(appendCommaTag(value, next));
    setDraft('');
  };

  const addSuggestion = (tag: string) => {
    onChangeText(appendCommaTag(value, tag));
  };

  const removeTag = (tag: string) => {
    onChangeText(removeCommaTag(value, tag));
  };

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.inputWrap}>
        {inputIcon ? (
          <MaterialCommunityIcons name={inputIcon as any} size={18} color={colors.primary} style={styles.inputIcon} />
        ) : null}
        <TextInput
          value={draft}
          onChangeText={setDraft}
          onSubmitEditing={() => commitDraft()}
          placeholder={placeholder}
          placeholderTextColor={colors.lighterGray}
          style={[styles.input, inputIcon ? styles.inputWithIcon : null]}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="done"
          blurOnSubmit
        />
        <Pressable style={styles.addBtn} onPress={() => commitDraft()} disabled={!draft.trim()}>
          <Text style={styles.addBtnText}>Add</Text>
        </Pressable>
      </View>

      {selectedTags.length > 0 ? (
        <View style={styles.chipRow}>
          {selectedTags.map((tag) => (
            <Pressable key={tag} style={styles.selectedChip} onPress={() => removeTag(tag)}>
              <Text style={styles.selectedChipText}>#{tag}</Text>
              <MaterialCommunityIcons name="close-circle" size={14} color={colors.primaryDark} />
            </Pressable>
          ))}
        </View>
      ) : (
        <Text style={styles.hint}>Type one tag, tap Add, then type the next. Tap a chip to remove it.</Text>
      )}

      {!categoryId?.trim() ? (
        <Text style={styles.mutedHint}>Select a category to load tag suggestions.</Text>
      ) : (
        <View style={styles.suggestBlock}>
          <View style={styles.suggestHeader}>
            <Text style={styles.suggestTitle}>Suggested tags</Text>
            {isLoading ? <ActivityIndicator size="small" color={colors.primary} /> : null}
          </View>
          {loadError ? <Text style={styles.errorHint}>Suggestions unavailable right now.</Text> : null}
          {!isLoading && availableSuggestions.length === 0 && !loadError ? (
            <Text style={styles.mutedHint}>No suggestions for this category yet — type your own tags above.</Text>
          ) : null}
          {availableSuggestions.length > 0 ? (
            <View style={styles.chipRow}>
              {availableSuggestions.map((tag) => (
                <Pressable key={tag} style={styles.suggestChip} onPress={() => addSuggestion(tag)}>
                  <MaterialCommunityIcons name="plus" size={14} color={colors.primaryDark} />
                  <Text style={styles.suggestChipText}>{tag}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  label: { fontSize: 13, fontWeight: '700', color: colors.darkblue },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    backgroundColor: '#FAFAFA',
    paddingHorizontal: 12,
    minHeight: 48,
  },
  inputIcon: { marginRight: 8 },
  input: {
    flex: 1,
    fontSize: 14,
    color: colors.darkblue,
    paddingVertical: 10,
  },
  addBtn: {
    backgroundColor: colors.primary,
    borderRadius: 10,
    paddingHorizontal: 12,
    minHeight: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addBtnText: { color: '#fff', fontWeight: '800', fontSize: 13 },
  inputWithIcon: { paddingLeft: 0 },
  hint: { fontSize: 11, color: '#94A3B8' },
  mutedHint: { fontSize: 11, color: '#94A3B8', lineHeight: 16 },
  errorHint: { fontSize: 11, color: '#B45309' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  selectedChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  selectedChipText: { fontSize: 12, color: colors.primaryDark, fontWeight: '700' },
  suggestBlock: { gap: 8, marginTop: 4 },
  suggestHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  suggestTitle: { fontSize: 12, fontWeight: '800', color: '#64748B' },
  suggestChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  suggestChipText: { fontSize: 12, color: colors.darkblue, fontWeight: '600' },
});

export default TagSuggestionsEditor;
