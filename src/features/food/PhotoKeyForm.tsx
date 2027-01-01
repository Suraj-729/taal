import { useState } from 'react';
import { Linking, StyleSheet, TextInput, View } from 'react-native';

import { Button } from '@/components/Button';
import { Txt } from '@/components/Txt';
import { looksLikeKey, looksLikeModel, PHOTO_MODEL, PhotoError } from '@/logic/photoFood';
import { usePhotoAi } from '@/store/photoAi';
import { colors, radius, space, type } from '@/theme';

const KEYS_PAGE = 'https://openrouter.ai/settings/keys';

/** What happens to a photo, in plain words, before anyone turns this on. */
export function PhotoFacts() {
  return (
    <View style={styles.facts}>
      <Txt>
        Take a photo, and an AI names the food and guesses how much there is. You check it before
        anything is saved.
      </Txt>
      <Fact title="What is sent">
        The photo and a fixed question. Not your name, weight, runs or anything else in Taal. The
        place and time stored inside the photo are removed first.
      </Fact>
      <Fact title="Who gets it">
        OpenRouter, and the company that runs the AI model. For the free model that is NVIDIA, which
        keeps what it gets and uses it to improve its products. Keep faces, papers and screens out of
        the picture.
      </Fact>
    </View>
  );
}

function Fact({ title, children }: { title: string; children: string }) {
  return (
    <View style={styles.fact}>
      <Txt variant="strong">{title}</Txt>
      <Txt color="muted">{children}</Txt>
    </View>
  );
}

interface FieldProps {
  label: string;
  value: string;
  onChange: (text: string) => void;
  placeholder: string;
  secret?: boolean;
}

function Field({ label, value, onChange, placeholder, secret = false }: FieldProps) {
  return (
    <View style={styles.field}>
      <Txt variant="strong">{label}</Txt>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        secureTextEntry={secret}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="off"
        importantForAutofill="no"
        spellCheck={false}
        cursorColor={colors.text}
        selectionColor={colors.line}
        accessibilityLabel={label}
        maxFontSizeMultiplier={1.4}
        style={styles.input}
      />
    </View>
  );
}

/** Your own OpenRouter key, and for later also the model. */
export function PhotoKeyForm({ onSaved }: { onSaved?: () => void }) {
  const { status, model: current, save } = usePhotoAi();
  const on = status === 'on';
  const [key, setKey] = useState('');
  const [model, setModel] = useState(current ?? PHOTO_MODEL);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const typed = key.trim();
  const chosen = model.trim();
  const changed = typed !== '' || (on && chosen !== current);

  const submit = async () => {
    if (!on && typed === '') return setNote('Paste your key first.');
    if (typed !== '' && !looksLikeKey(typed)) {
      return setNote('That doesn’t look like an OpenRouter key. They start with sk-or-.');
    }
    if (!looksLikeModel(chosen)) {
      return setNote('A model looks like maker/name. Copy it from the model’s page on OpenRouter.');
    }
    setNote(null);
    setBusy(true);
    try {
      await save(typed === '' ? null : typed, chosen);
      setKey('');
      setNote('Saved.');
      onSaved?.();
    } catch (error) {
      const problem = error instanceof PhotoError ? error.problem : null;
      if (!problem) console.warn('Could not save the photo key');
      setNote(
        problem === 'key'
          ? 'OpenRouter doesn’t know this key. Copy it again from their page.'
          : problem === 'offline'
            ? 'There is no internet to check the key with. Please try again later.'
            : 'That didn’t save. Please try again.',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.form}>
      <Field
        label={on ? 'New key' : 'Your OpenRouter key'}
        value={key}
        onChange={setKey}
        placeholder={on ? 'Only to replace the saved one' : 'sk-or-…'}
        secret
      />
      {on && <Field label="Model" value={model} onChange={setModel} placeholder={PHOTO_MODEL} />}
      {note && <Txt accessibilityLiveRegion="polite">{note}</Txt>}
      <Button
        label={on ? 'Save' : 'Check and save'}
        busy={busy}
        disabled={on && !changed}
        onPress={() => void submit()}
      />
      <Button
        kind="quiet"
        label={on ? 'Open my keys on OpenRouter' : 'Get a free key on OpenRouter'}
        onPress={() => {
          Linking.openURL(KEYS_PAGE).catch(() => setNote(`Open ${KEYS_PAGE} in your browser.`));
        }}
      />
      <Txt variant="small" color="muted">
        The key is locked away on this phone and only ever sent to OpenRouter. It isn’t part of a
        copy of your data.
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  facts: { gap: space.m },
  fact: { gap: space.xs, padding: space.m, borderRadius: radius.m, backgroundColor: colors.surface },
  form: { gap: space.m },
  field: { gap: space.s },
  input: {
    ...type.body,
    lineHeight: undefined,
    minHeight: 56,
    paddingHorizontal: space.m,
    paddingVertical: space.s,
    borderRadius: radius.m,
    color: colors.text,
    backgroundColor: colors.raised,
  },
});
