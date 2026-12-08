import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Screen, Card, Button, colors, styles as ui } from '../ui';
import { api } from '../api';
import { addDays, formatDate, startOfWeek, useToday } from '../dates';
import MealEditor, { MEAL_LABELS } from '../components/MealEditor';

const SLOTS = ['breakfast', 'lunch', 'dinner'];

export default function MealPlannerScreen({ onNavigate }) {
  const today = useToday();
  const [weekStart, setWeekStart] = useState(() => startOfWeek(today));
  const [day, setDay] = useState(today);
  const [meals, setMeals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null);
  const [generating, setGenerating] = useState(false);
  const [generated, setGenerated] = useState(null); // { message, error }

  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const weekEnd = weekDays[6];

  const load = useCallback(async () => {
    setError('');
    try {
      setMeals((await api(`/meal-plans?start=${weekStart}&end=${weekEnd}`)).meals);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [weekStart, weekEnd]);

  useEffect(() => {
    setLoading(true);
    load();
  }, [load]);

  function goToWeek(start) {
    setWeekStart(start);
    setDay(today >= start && today <= addDays(start, 6) ? today : start);
    setGenerated(null);
  }

  async function generate() {
    setGenerating(true);
    setGenerated(null);
    try {
      const r = await api('/grocery/generate', { method: 'POST', body: { start: weekStart, end: weekEnd } });
      if (!r.recipes) {
        setGenerated({ message: 'No recipes planned this week. Pick recipes for your meals (custom meals have no ingredient list).' });
      } else {
        const parts = [`${r.added} added`, `${r.updated} updated`, r.removed && `${r.removed} removed`].filter(Boolean).join(', ');
        const review = r.needsReview ? ` ${r.needsReview} need you to check the amount.` : '';
        const skipped = r.skipped.length ? ` Already on your list: ${r.skipped.join(', ')}.` : '';
        setGenerated({ message: `Grocery list updated from ${r.recipes} recipe${r.recipes === 1 ? '' : 's'}: ${parts}.${review}${skipped}`, done: true });
      }
    } catch (e) {
      setGenerated({ error: e.message });
    } finally {
      setGenerating(false);
    }
  }

  const dayMeals = meals.filter((m) => m.date === day);
  const slots = dayMeals.some((m) => m.mealType === 'snack') ? [...SLOTS, 'snack'] : SLOTS;
  const isThisWeek = weekStart === startOfWeek(today);
  const short = (iso) => formatDate(iso, { month: 'short', day: 'numeric' });

  return (
    <>
      <Screen
        title="Meal Planner"
        subtitle={`Week of ${short(weekStart)} – ${short(weekEnd)}`}
        right={
          <View style={[ui.row, { gap: 4 }]}>
            <Pressable onPress={() => goToWeek(addDays(weekStart, -7))} accessibilityLabel="Previous week" hitSlop={8} style={s.nav}>
              <Ionicons name="chevron-back" size={24} color={colors.primary} />
            </Pressable>
            {!isThisWeek ? (
              <Pressable onPress={() => goToWeek(startOfWeek(today))} accessibilityRole="button" hitSlop={8} style={s.nav}>
                <Text style={s.todayText}>Today</Text>
              </Pressable>
            ) : null}
            <Pressable onPress={() => goToWeek(addDays(weekStart, 7))} accessibilityLabel="Next week" hitSlop={8} style={s.nav}>
              <Ionicons name="chevron-forward" size={24} color={colors.primary} />
            </Pressable>
          </View>
        }
      >
        <View style={s.week}>
          {weekDays.map((d) => {
            const active = d === day;
            return (
              <Pressable key={d} onPress={() => setDay(d)} accessibilityRole="button" accessibilityState={{ selected: active }}
                accessibilityLabel={formatDate(d, { weekday: 'long', month: 'long', day: 'numeric' })}
                style={[s.day, d === today && !active && s.dayToday, active && s.dayActive]}>
                <Text style={[s.dayText, active && { color: '#fff' }]}>{formatDate(d, { weekday: 'short' })}</Text>
                <Text style={[s.dateText, active && { color: '#fff' }]}>{Number(d.slice(8))}</Text>
              </Pressable>
            );
          })}
        </View>

        {loading ? <ActivityIndicator color={colors.primary} style={{ marginVertical: 24 }} /> : null}
        {!loading && error ? (
          <Card>
            <Text style={s.error}>{error}</Text>
            <Button label="Retry" variant="outline" onPress={() => { setLoading(true); load(); }} style={{ marginTop: 10 }} />
          </Card>
        ) : null}
        {!loading && !error ? slots.map((type) => {
          const meal = dayMeals.find((m) => m.mealType === type) ?? null;
          return (
            <Pressable key={type} onPress={() => setEditing({ date: day, mealType: type, meal })} accessibilityRole="button"
              accessibilityHint={meal ? `Edit ${MEAL_LABELS[type]}` : `Plan ${MEAL_LABELS[type]}`}>
              <Card style={ui.row}>
                <View style={{ flex: 1 }}>
                  <Text style={s.meal}>{MEAL_LABELS[type]}</Text>
                  <Text style={[s.dish, !meal && { color: colors.muted, fontStyle: 'italic' }]}>{meal?.title ?? 'Nothing planned'}</Text>
                </View>
                <Ionicons name={meal ? 'create-outline' : 'add-circle-outline'} size={24} color={colors.primary} />
              </Card>
            </Pressable>
          );
        }) : null}

        <Button label={generating ? 'Generating…' : 'Generate Grocery List from Plan'} style={{ marginTop: 12 }}
          onPress={generate} disabled={generating || loading} />
        {generated ? (
          <Card style={{ marginTop: 12 }}>
            <Text style={generated.error ? s.error : s.result} accessibilityRole="alert">{generated.error || generated.message}</Text>
            {generated.done ? (
              <Button label="View Grocery List" variant="outline" onPress={() => onNavigate('grocery')} style={{ marginTop: 10 }} />
            ) : null}
          </Card>
        ) : null}
      </Screen>

      <MealEditor slot={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); setGenerated(null); load(); }} />
    </>
  );
}

const s = StyleSheet.create({
  week: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 16 },
  day: {
    flex: 1, marginHorizontal: 2, paddingVertical: 10, borderRadius: 10, alignItems: 'center',
    backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border,
  },
  dayToday: { borderColor: colors.primary },
  dayActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  dayText: { fontWeight: '600', color: colors.text, fontSize: 13 },
  dateText: { color: colors.muted, fontSize: 12, marginTop: 2 },
  nav: { minWidth: 36, minHeight: 36, alignItems: 'center', justifyContent: 'center' },
  todayText: { color: colors.primary, fontWeight: '600' },
  meal: { fontSize: 13, fontWeight: '600', color: colors.muted, textTransform: 'uppercase' },
  dish: { fontSize: 16, color: colors.text, marginTop: 2 },
  error: { color: colors.danger, fontWeight: '500' },
  result: { color: colors.text },
});
