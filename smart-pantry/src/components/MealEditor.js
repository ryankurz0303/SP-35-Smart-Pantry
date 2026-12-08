import { useState } from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, TextInput, View, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Button, colors, styles as ui } from '../ui';
import { api } from '../api';
import { formatDate } from '../dates';

export const MEAL_LABELS = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snack: 'Snack' };

// slot: null = closed, { date, mealType, meal } = edit that slot (meal is null when nothing is planned).
export default function MealEditor({ slot, onClose, onSaved }) {
  return (
    <Modal visible={!!slot} transparent animationType="slide" onRequestClose={onClose}>
      {slot ? <Editor key={`${slot.date}-${slot.mealType}`} slot={slot} onClose={onClose} onSaved={onSaved} /> : null}
    </Modal>
  );
}

function Editor({ slot: { date, mealType, meal }, onClose, onSaved }) {
  const [text, setText] = useState('');
  const [results, setResults] = useState(null);
  const [searching, setSearching] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirmRemove, setConfirmRemove] = useState(false);

  async function search() {
    setSearching(true);
    setError('');
    try {
      const q = text.trim();
      // Empty search = ideas from the pantry (served from the backend's cache after the first time).
      const data = await api(`/recipes?filter=pantry&offset=0${q ? `&q=${encodeURIComponent(q)}` : ''}`);
      setResults(data.recipes);
    } catch (e) {
      setError(e.message);
    } finally {
      setSearching(false);
    }
  }

  async function run(request) {
    setBusy(true);
    setError('');
    try {
      await request();
      onSaved();
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }

  const path = `/meal-plans/${date}/${mealType}`;
  const save = (body) => run(() => api(path, { method: 'PUT', body }));
  function saveCustom() {
    const title = text.trim();
    if (!title) return setError('Type a meal name first, e.g. "Leftovers".');
    save({ title });
  }
  function remove() {
    if (!confirmRemove) return setConfirmRemove(true); // two taps: Alert has no buttons on web
    run(() => api(path, { method: 'DELETE' }));
  }

  return (
    <KeyboardAvoidingView style={s.backdrop} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={s.sheet}>
        <View style={[ui.row, { marginBottom: 4 }]}>
          <Text style={s.title} accessibilityRole="header">{MEAL_LABELS[mealType]}</Text>
          <Pressable onPress={onClose} accessibilityLabel="Close" hitSlop={12} disabled={busy}>
            <Ionicons name="close" size={26} color={colors.muted} />
          </Pressable>
        </View>
        <Text style={s.date}>{formatDate(date, { weekday: 'long', month: 'short', day: 'numeric' })}</Text>

        <ScrollView keyboardShouldPersistTaps="handled">
          {meal ? <Text style={s.current}>Planned: {meal.title}</Text> : null}

          <TextInput style={[ui.input, { marginBottom: 10 }]} value={text} onChangeText={setText} maxLength={100}
            placeholder="Search recipes or type a meal name" accessibilityLabel="Recipe search or meal name"
            returnKeyType="search" onSubmitEditing={search} editable={!busy} />
          <View style={[ui.row, { gap: 10, marginBottom: 12 }]}>
            <Button label={searching ? 'Searching…' : text.trim() ? 'Search Recipes' : 'Pantry Ideas'} onPress={search}
              disabled={searching || busy} style={{ flex: 1 }} />
            <Button label="Save as Meal" variant="outline" onPress={saveCustom} disabled={busy} style={{ flex: 1 }} />
          </View>

          {error ? <Text style={s.error} accessibilityRole="alert">{error}</Text> : null}
          {searching ? <ActivityIndicator color={colors.primary} /> : null}
          {results && !searching && !results.length ? <Text style={s.muted}>No recipes found. Try another search.</Text> : null}
          {results?.map((r) => (
            <Pressable key={r.id} onPress={() => save({ spoonacularId: r.id })} disabled={busy} accessibilityRole="button"
              accessibilityHint={`Plan ${r.title} for ${MEAL_LABELS[mealType]}`} style={[ui.card, ui.row]}>
              {r.image ? <Image source={{ uri: r.image }} style={s.thumb} /> : <View style={s.thumb}><Text>🍽️</Text></View>}
              <View style={{ flex: 1 }}>
                <Text style={s.recipe} numberOfLines={2}>{r.title}</Text>
                <Text style={s.muted}>Uses {r.usedIngredientCount} · Missing {r.missedIngredientCount}</Text>
              </View>
              <Ionicons name="add-circle-outline" size={24} color={colors.primary} />
            </Pressable>
          ))}

          {busy ? <ActivityIndicator color={colors.primary} style={{ marginVertical: 8 }} /> : null}
          {meal ? (
            <Button label={confirmRemove ? 'Tap again to remove' : 'Remove Meal'} variant="outline" onPress={remove} disabled={busy}
              style={[{ marginTop: 10, borderColor: colors.danger }, confirmRemove && { backgroundColor: colors.dangerSoft }]} />
          ) : null}
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.35)' },
  sheet: {
    backgroundColor: colors.bg, borderTopLeftRadius: 20, borderTopRightRadius: 20,
    padding: 16, paddingBottom: 32, maxHeight: '90%',
  },
  title: { flex: 1, fontSize: 22, fontWeight: '700', color: colors.text },
  date: { color: colors.muted, marginBottom: 12 },
  current: { backgroundColor: colors.primarySoft, color: colors.primary, borderRadius: 12, padding: 12, marginBottom: 12, fontWeight: '600' },
  thumb: {
    width: 44, height: 44, borderRadius: 10, backgroundColor: colors.primarySoft, marginRight: 12,
    alignItems: 'center', justifyContent: 'center',
  },
  recipe: { fontSize: 15, fontWeight: '600', color: colors.text },
  muted: { color: colors.muted, fontSize: 13, marginTop: 2 },
  error: { color: colors.danger, fontWeight: '500', marginBottom: 8 },
});
