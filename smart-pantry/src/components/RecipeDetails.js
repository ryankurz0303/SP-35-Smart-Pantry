import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Image, Linking, Modal, Pressable, ScrollView, Text, View, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Button, Chip, colors, styles as ui } from '../ui';
import { api } from '../api';
import { addDays, formatDate, useToday } from '../dates';

const PLAN_MEALS = [['breakfast', 'Breakfast'], ['lunch', 'Lunch'], ['dinner', 'Dinner']];

// id: null = closed, number = show that Spoonacular recipe.
export default function RecipeDetails({ id, onClose }) {
  return (
    <Modal visible={id != null} transparent animationType="slide" onRequestClose={onClose}>
      {id != null ? <Details key={id} id={id} onClose={onClose} /> : null}
    </Modal>
  );
}

function Details({ id, onClose }) {
  const [recipe, setRecipe] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      setRecipe((await api(`/recipes/${id}`)).recipe);
    } catch (e) {
      setError(e.message);
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  let body;
  if (error) {
    body = (
      <>
        <Text style={s.error}>{error}</Text>
        <Button label="Retry" variant="outline" onPress={load} style={{ marginTop: 10 }} />
      </>
    );
  } else if (!recipe) body = <ActivityIndicator color={colors.primary} style={{ marginVertical: 32 }} />;
  else {
    const meta = [recipe.readyInMinutes && `${recipe.readyInMinutes} min`, recipe.servings && `${recipe.servings} servings`].filter(Boolean);
    body = (
      <>
        {recipe.image ? <Image source={{ uri: recipe.image }} style={s.image} accessibilityIgnoresInvertColors /> : null}
        <Text style={s.title}>{recipe.title}</Text>
        {meta.length ? <Text style={s.meta}>{meta.join(' · ')}</Text> : null}
        <Text style={[s.match, recipe.missedIngredientCount === 0 && { color: colors.primary }]}>
          {recipe.missedIngredientCount === 0
            ? '✓ You have everything'
            : `Uses ${recipe.usedIngredientCount} · Missing ${recipe.missedIngredientCount}`}
        </Text>

        <Text style={ui.section}>Ingredients</Text>
        {recipe.ingredients.length ? recipe.ingredients.map((ing, i) => (
          <View key={i} style={[ui.row, s.line]}>
            <Ionicons name={ing.have ? 'checkmark-circle' : 'ellipse-outline'} size={18}
              color={ing.have ? colors.primary : colors.muted} accessibilityLabel={ing.have ? 'In your pantry' : 'Missing'} />
            <Text style={s.lineText}>{ing.text}</Text>
          </View>
        )) : <Text style={s.meta}>No ingredient list provided.</Text>}

        <Text style={ui.section}>Instructions</Text>
        {recipe.steps.length ? recipe.steps.map((step, i) => (
          <View key={i} style={[ui.row, s.line, { alignItems: 'flex-start' }]}>
            <Text style={s.stepNo}>{i + 1}</Text>
            <Text style={s.lineText}>{step}</Text>
          </View>
        )) : <Text style={s.meta}>No instructions provided{recipe.sourceUrl ? ', see the original recipe.' : '.'}</Text>}

        <AddToPlan recipeId={recipe.id} />

        {recipe.sourceUrl ? (
          <Button label={`View original recipe${recipe.sourceName ? ` (${recipe.sourceName})` : ''}`} variant="outline"
            style={{ marginTop: 16 }} onPress={() => Linking.openURL(recipe.sourceUrl)} />
        ) : null}
        <Text style={s.credit}>Recipe data from Spoonacular</Text>
      </>
    );
  }

  return (
    <View style={s.backdrop}>
      <View style={s.sheet}>
        <View style={[ui.row, { marginBottom: 12 }]}>
          <Text style={s.header} accessibilityRole="header">Recipe</Text>
          <Pressable onPress={onClose} accessibilityLabel="Close" hitSlop={12}>
            <Ionicons name="close" size={26} color={colors.muted} />
          </Pressable>
        </View>
        <ScrollView>{body}</ScrollView>
      </View>
    </View>
  );
}

// Plans this recipe for one of the next 7 days (replacing whatever is in that slot). Other days: use the Planner tab.
function AddToPlan({ recipeId }) {
  const today = useToday();
  const [date, setDate] = useState(today);
  const [mealType, setMealType] = useState('dinner');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState(null); // { ok, text }
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i));

  async function add() {
    setBusy(true);
    setStatus(null);
    try {
      await api(`/meal-plans/${date}/${mealType}`, { method: 'PUT', body: { spoonacularId: recipeId } });
      const label = PLAN_MEALS.find(([k]) => k === mealType)[1];
      setStatus({ ok: true, text: `Added to ${formatDate(date, { weekday: 'long', month: 'short', day: 'numeric' })} · ${label}.` });
    } catch (e) {
      setStatus({ ok: false, text: e.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Text style={ui.section}>Add to Meal Plan</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8 }}>
        {days.map((d, i) => (
          <Chip key={d} label={i === 0 ? 'Today' : formatDate(d, { weekday: 'short', day: 'numeric' })} active={d === date}
            onPress={() => { setDate(d); setStatus(null); }} />
        ))}
      </ScrollView>
      <View style={[ui.row, { marginBottom: 10 }]}>
        {PLAN_MEALS.map(([key, label]) => (
          <Chip key={key} label={label} active={key === mealType} onPress={() => { setMealType(key); setStatus(null); }} />
        ))}
      </View>
      <Button label={busy ? 'Adding…' : 'Add to Meal Plan'} onPress={add} disabled={busy} />
      {status ? <Text style={[status.ok ? s.ok : s.error, { marginTop: 8 }]} accessibilityRole="alert">{status.text}</Text> : null}
    </>
  );
}

const s = StyleSheet.create({
  ok: { color: colors.primary, fontWeight: '600' },
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.35)' },
  sheet: {
    backgroundColor: colors.bg, borderTopLeftRadius: 20, borderTopRightRadius: 20,
    padding: 16, paddingBottom: 32, maxHeight: '90%',
  },
  header: { flex: 1, fontSize: 22, fontWeight: '700', color: colors.text },
  image: { width: '100%', height: 190, borderRadius: 14, marginBottom: 12, backgroundColor: colors.primarySoft },
  title: { fontSize: 20, fontWeight: '700', color: colors.text },
  meta: { color: colors.muted, marginTop: 4 },
  match: { marginTop: 6, fontSize: 14, color: colors.warn, fontWeight: '500' },
  line: { gap: 10, paddingVertical: 6 },
  lineText: { flex: 1, color: colors.text, fontSize: 15 },
  stepNo: {
    width: 24, height: 24, borderRadius: 12, backgroundColor: colors.primarySoft, color: colors.primary,
    textAlign: 'center', lineHeight: 24, fontWeight: '700', overflow: 'hidden',
  },
  error: { color: colors.danger, fontWeight: '500' },
  credit: { textAlign: 'center', color: colors.muted, fontSize: 12, marginTop: 16 },
});
