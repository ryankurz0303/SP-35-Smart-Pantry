import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, Text, TextInput, View, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Screen, Card, SectionTitle, Button, colors, styles as ui } from '../ui';
import { api } from '../api';
import GroceryItemForm from '../components/GroceryItemForm';

export default function GroceryScreen() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(''); // loading failed
  const [actionError, setActionError] = useState(''); // add / tick failed; list stays visible
  const [text, setText] = useState('');
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(null);

  const load = useCallback(async () => {
    try {
      setItems((await api('/grocery')).items);
      setError('');
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function add() {
    const name = text.trim();
    if (!name || adding) return;
    setAdding(true);
    setActionError('');
    try {
      await api('/grocery', { method: 'POST', body: { name } });
      setText('');
      await load();
    } catch (e) {
      setActionError(e.message);
    } finally {
      setAdding(false);
    }
  }

  // Optimistic: flips immediately, saved to MySQL, and flipped back if saving fails.
  async function toggle(item) {
    const flip = (value) => setItems((list) => list.map((i) => (i.id === item.id ? { ...i, isChecked: value } : i)));
    flip(!item.isChecked);
    setActionError('');
    try {
      await api(`/grocery/${item.id}`, { method: 'PATCH', body: { isChecked: !item.isChecked } });
    } catch (e) {
      flip(item.isChecked);
      setActionError(e.message);
    }
  }

  const left = items.filter((i) => !i.isChecked).length;
  const sections = [...new Set(items.map((g) => g.section))];

  let body;
  if (loading) body = <ActivityIndicator color={colors.primary} style={{ marginTop: 24 }} />;
  else if (error) {
    body = (
      <Card style={{ marginTop: 16 }}>
        <Text style={s.error}>{error}</Text>
        <Button label="Retry" variant="outline" onPress={() => { setLoading(true); load(); }} style={{ marginTop: 10 }} />
      </Card>
    );
  } else if (!items.length) {
    body = <Text style={s.empty}>Your grocery list is empty. Add an item above, or generate one from your meal plan.</Text>;
  } else {
    body = sections.map((sec) => (
      <View key={sec}>
        <SectionTitle>{sec}</SectionTitle>
        {items.filter((g) => g.section === sec).map((g) => (
          <Card key={g.id} style={ui.row}>
            <Pressable onPress={() => toggle(g)} accessibilityRole="checkbox" accessibilityState={{ checked: g.isChecked }}
              accessibilityLabel={`Purchased ${g.name}`} hitSlop={10}>
              <Ionicons name={g.isChecked ? 'checkbox' : 'square-outline'} size={24} color={colors.primary} />
            </Pressable>
            <Pressable style={{ flex: 1, marginLeft: 12 }} onPress={() => setEditing(g)} accessibilityRole="button" accessibilityHint="Edit item">
              <Text style={[s.name, g.isChecked && s.done]}>{g.name}</Text>
              <Text style={s.qty}>{g.quantity} {g.unit}</Text>
              {g.needsReview && g.note ? <Text style={s.note} numberOfLines={2}>{g.note}</Text> : null}
            </Pressable>
            {g.needsReview
              ? <Text style={[ui.badge, s.review]}>Check amount</Text>
              : g.source === 'meal_plan' ? <Text style={[ui.badge, s.auto]}>From meal plan</Text> : null}
          </Card>
        ))}
      </View>
    ));
  }

  return (
    <>
      <Screen
        title="Grocery List"
        subtitle={`${left} item${left === 1 ? '' : 's'} left to buy`}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}
      >
        <View style={[ui.row, { gap: 10 }]}>
          <TextInput style={[ui.input, { flex: 1 }]} placeholder="Add an item…" accessibilityLabel="Add grocery item"
            value={text} onChangeText={setText} onSubmitEditing={add} returnKeyType="done" maxLength={150} editable={!adding} />
          <Pressable style={[s.add, (adding || !text.trim()) && { opacity: 0.6 }]} onPress={add} disabled={adding}
            accessibilityRole="button" accessibilityLabel="Add item">
            {adding ? <ActivityIndicator color="#fff" /> : <Ionicons name="add" size={26} color="#fff" />}
          </Pressable>
        </View>
        {actionError ? <Text style={[s.error, { marginTop: 8 }]} accessibilityRole="alert">{actionError}</Text> : null}

        {body}
      </Screen>

      <GroceryItemForm item={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />
    </>
  );
}

const s = StyleSheet.create({
  add: { width: 48, height: 48, borderRadius: 12, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: 16, color: colors.text },
  done: { textDecorationLine: 'line-through', color: colors.muted },
  qty: { color: colors.muted, fontSize: 13, marginTop: 2 },
  note: { color: colors.warn, fontSize: 12, marginTop: 2 },
  auto: { color: colors.primary, backgroundColor: colors.primarySoft },
  review: { color: colors.warn, backgroundColor: colors.warnSoft },
  error: { color: colors.danger, fontWeight: '500' },
  empty: { color: colors.muted, textAlign: 'center', marginTop: 24, paddingHorizontal: 16 },
});
