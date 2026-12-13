import { SUGGESTED_TAGS, TAG_MAX_LENGTH, MEMORY_MAX_TAGS, tagDisplayName, tagSlug } from '@little-moments/shared';
import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { memoriesApi } from '@/api/memories';
import { queryKeys } from '@/api/queryKeys';
import { Button } from '@/components/Button';
import { Sheet } from '@/components/Sheet';
import { TagChip } from '@/components/TagChip';
import { Text } from '@/components/Text';
import { TextField } from '@/components/TextField';
import { spacing } from '@/theme';

export function TagPicker({
  childId,
  value,
  onChange,
}: {
  childId: string;
  value: string[];
  onChange: (tags: string[]) => void;
}) {
  const { data } = useQuery({ queryKey: queryKeys.tags(childId), queryFn: () => memoriesApi.tags(childId) });
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState('');
  const [draftError, setDraftError] = useState<string | null>(null);

  const selectedSlugs = useMemo(() => new Set(value.map(tagSlug)), [value]);

  const options = useMemo(() => {
    const seen = new Set<string>();
    const out: string[] = [];
    const push = (name: string) => {
      const slug = tagSlug(name);
      if (!slug || seen.has(slug)) return;
      seen.add(slug);
      out.push(tagDisplayName(name));
    };
    const suggested = data?.suggested?.length ? data.suggested : [...SUGGESTED_TAGS];
    suggested.forEach(push);
    data?.custom.forEach((t) => push(t.name));
    value.forEach(push);
    return out;
  }, [data, value]);

  const toggle = (name: string) => {
    const slug = tagSlug(name);
    if (selectedSlugs.has(slug)) {
      onChange(value.filter((v) => tagSlug(v) !== slug));
    } else if (value.length < MEMORY_MAX_TAGS) {
      onChange([...value, name]);
    }
  };

  const addCustom = () => {
    const name = tagDisplayName(draft);
    if (!tagSlug(name)) {
      setDraftError('Please use letters or numbers.');
      return;
    }
    if (value.length >= MEMORY_MAX_TAGS && !selectedSlugs.has(tagSlug(name))) {
      setDraftError(`A memory can have up to ${MEMORY_MAX_TAGS} tags.`);
      return;
    }
    if (!selectedSlugs.has(tagSlug(name))) onChange([...value, name]);
    setDraft('');
    setDraftError(null);
    setAdding(false);
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.chips}>
        {options.map((name) => (
          <TagChip key={tagSlug(name)} label={name} selected={selectedSlugs.has(tagSlug(name))} onPress={() => toggle(name)} />
        ))}
        <TagChip label="Your own" icon="plus" onPress={() => setAdding(true)} />
      </View>
      {value.length >= MEMORY_MAX_TAGS ? (
        <Text variant="caption" color="mist">
          That’s the most tags a memory can hold ({MEMORY_MAX_TAGS}).
        </Text>
      ) : null}
      <Sheet visible={adding} onClose={() => setAdding(false)} title="Add your own tag">
        <View style={styles.sheet}>
          <TextField
            label="Tag"
            placeholder="e.g. Grandma’s house"
            value={draft}
            onChangeText={(t) => {
              setDraft(t);
              setDraftError(null);
            }}
            maxLength={TAG_MAX_LENGTH}
            autoFocus
            returnKeyType="done"
            onSubmitEditing={addCustom}
            error={draftError}
          />
          <Button label="Add tag" onPress={addCustom} disabled={!draft.trim()} />
        </View>
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  sheet: { gap: spacing.md, paddingTop: spacing.xs },
});
