import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, Text, TextInput, View, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Screen, Card, Chip, Button, colors, styles as ui } from '../ui';
import { api } from '../api';
import RecipeDetails from '../components/RecipeDetails';

const filters = [['pantry', 'Use Pantry'], ['quick', 'Quick (<20 min)'], ['vegetarian', 'Vegetarian'], ['lowcal', 'Low Cal']];

export default function RecipeScreen() {
  const [filter, setFilter] = useState('pantry');
  const [text, setText] = useState('');
  const [query, setQuery] = useState(''); // searched on submit, not per keystroke, to save API quota
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [openId, setOpenId] = useState(null);
  const requestId = useRef(0); // ignore responses from an older search that finish late

  const load = useCallback(async (offset = 0) => {
    const id = ++requestId.current;
    if (offset) setLoadingMore(true);
    else setLoading(true);
    setError('');
    try {
      const qs = `filter=${filter}&offset=${offset}${query ? `&q=${encodeURIComponent(query)}` : ''}`;
      const data = await api(`/recipes?${qs}`);
      if (id !== requestId.current) return;
      setResult((prev) => ({ ...data, recipes: offset && prev ? [...prev.recipes, ...data.recipes] : data.recipes }));
    } catch (e) {
      if (id === requestId.current) setError(e.message);
    } finally {
      if (id === requestId.current) {
        setLoading(false);
        setLoadingMore(false);
      }
    }
  }, [filter, query]);

  useEffect(() => { load(0); }, [load]);

  const recipes = result?.recipes ?? [];
  let body;
  if (loading) body = <ActivityIndicator color={colors.primary} style={{ marginTop: 24 }} />;
  else if (error && !recipes.length) {
    body = (
      <Card>
        <Text style={s.error}>{error}</Text>
        <Button label="Retry" variant="outline" onPress={() => load(0)} style={{ marginTop: 10 }} />
      </Card>
    );
  } else if (!recipes.length) {
    body = (
      <Text style={s.empty}>
        {result?.pantryEmpty
          ? 'Add items to your pantry to get recipe ideas from what you have.'
          : 'No recipes found. Try a different search or filter.'}
      </Text>
    );
  } else {
    body = recipes.map((r) => (
      <Pressable key={r.id} onPress={() => setOpenId(r.id)} accessibilityRole="button" accessibilityHint="Show recipe details">
        <Card style={ui.row}>
          {r.image
            ? <Image source={{ uri: r.image }} style={s.thumb} accessibilityIgnoresInvertColors />
            : <View style={s.thumb}><Text style={{ fontSize: 30 }}>🍽️</Text></View>}
          <View style={{ flex: 1 }}>
            <Text style={s.title} numberOfLines={2}>{r.title}</Text>
            {r.readyInMinutes || r.calories ? (
              <View style={[ui.row, { gap: 12, marginTop: 4 }]}>
                {r.readyInMinutes ? <Meta icon="time-outline" text={`${r.readyInMinutes} min`} /> : null}
                {r.calories ? <Meta icon="flame-outline" text={`${r.calories} kcal`} /> : null}
              </View>
            ) : null}
            <Text style={[s.match, r.missedIngredientCount === 0 && { color: colors.primary }]}>
              {r.missedIngredientCount === 0 ? '✓ You have everything' : `Uses ${r.usedIngredientCount} · Missing ${r.missedIngredientCount}`}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.muted} />
        </Card>
      </Pressable>
    ));
  }

  return (
    <>
      <Screen title="Recipe Finder" subtitle="Ideas from what you already have">
        <TextInput style={[ui.input, { marginBottom: 12 }]} placeholder="Search recipes or ingredients…"
          accessibilityLabel="Search recipes" value={text} returnKeyType="search" clearButtonMode="while-editing"
          onChangeText={(t) => { setText(t); if (!t.trim()) setQuery(''); }} onSubmitEditing={() => setQuery(text.trim())} />

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
          {filters.map(([key, label]) => <Chip key={key} label={label} active={key === filter} onPress={() => setFilter(key)} />)}
        </ScrollView>

        {body}

        {error && recipes.length ? <Text style={[s.error, { marginBottom: 8 }]}>{error}</Text> : null}
        {!loading && result?.nextOffset != null ? (
          <Button label={loadingMore ? 'Loading…' : 'Load More Recipes'} variant="outline" style={{ marginTop: 6 }}
            disabled={loadingMore} onPress={() => load(result.nextOffset)} />
        ) : null}
        <Text style={s.credit}>Recipes powered by Spoonacular</Text>
      </Screen>

      <RecipeDetails id={openId} onClose={() => setOpenId(null)} />
    </>
  );
}

function Meta({ icon, text }) {
  return (
    <View style={[ui.row, { gap: 4 }]}>
      <Ionicons name={icon} size={14} color={colors.muted} />
      <Text style={{ color: colors.muted, fontSize: 13 }}>{text}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  thumb: {
    width: 64, height: 64, borderRadius: 12, backgroundColor: colors.primarySoft,
    alignItems: 'center', justifyContent: 'center', marginRight: 12,
  },
  title: { fontSize: 16, fontWeight: '600', color: colors.text },
  match: { marginTop: 4, fontSize: 13, color: colors.warn, fontWeight: '500' },
  credit: { textAlign: 'center', color: colors.muted, fontSize: 12, marginTop: 16 },
  error: { color: colors.danger, fontWeight: '500' },
  empty: { color: colors.muted, textAlign: 'center', marginTop: 24, paddingHorizontal: 16 },
});
