import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, RefreshControl, ScrollView, Text, TextInput, View, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Screen, Card, Chip, Button, colors, expiryStyle, styles as ui } from '../ui';
import { categories } from '../data';
import { api } from '../api';
import { daysUntil, expirySummary, sortByExpiry, useToday } from '../dates';
import PantryItemForm from '../components/PantryItemForm';
import BarcodeScanner from '../components/BarcodeScanner';
import { formFromLookup } from '../products';

export default function PantryScreen() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [category, setCategory] = useState('All');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState(null); // null = closed, {} = new, item = edit
  const today = useToday(); // badges, order and counts recalculate when the date rolls over
  const [scanning, setScanning] = useState(false);
  const pendingForm = useRef(null);

  // Scanner closes, then the Add Item form opens. iOS can't present a modal while another is closing,
  // so there the form opens from the scanner's onDismiss.
  function scannerToForm(form) {
    if (Platform.OS === 'ios') pendingForm.current = form;
    else setEditing(form);
    setScanning(false);
  }

  const load = useCallback(async () => {
    try {
      setItems((await api('/pantry')).items);
      setError('');
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  // Search and filter run on the client over the full list; move them to the API if pantries grow very large.
  const q = search.trim().toLowerCase();
  const visible = sortByExpiry(items.filter((i) => (category === 'All' || i.category === category) && (!q || i.name.toLowerCase().includes(q))));
  const { expired, soon } = expirySummary(items, today);
  const subtitle = [`${items.length} items tracked`, expired && `${expired} expired`, soon && `${soon} expiring soon`]
    .filter(Boolean).join(' · ');

  let body;
  if (loading) body = <ActivityIndicator color={colors.primary} style={{ marginTop: 24 }} />;
  else if (error) {
    body = (
      <Card>
        <Text style={s.error}>{error}</Text>
        <Button label="Retry" variant="outline" onPress={() => { setLoading(true); load(); }} style={{ marginTop: 10 }} />
      </Card>
    );
  } else if (!visible.length) {
    body = (
      <Text style={s.empty}>
        {items.length ? 'No items match your search.' : 'Your pantry is empty. Tap "Add Manually" to add your first item.'}
      </Text>
    );
  } else {
    body = visible.map((item) => {
      const e = expiryStyle(daysUntil(item.expirationDate, today));
      return (
        <Pressable key={item.id} onPress={() => setEditing(item)} accessibilityRole="button" accessibilityHint="Edit item">
          <Card style={ui.row}>
            <View style={{ flex: 1 }}>
              <Text style={s.name}>{item.name}</Text>
              <Text style={s.meta}>{item.category} · {item.quantity} {item.unit}</Text>
            </View>
            <Text style={[ui.badge, { color: e.color, backgroundColor: e.bg }]}>{e.label}</Text>
          </Card>
        </Pressable>
      );
    });
  }

  return (
    <>
      <Screen
        title="Pantry Stock"
        subtitle={subtitle}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}
      >
        <View style={[ui.row, { gap: 10, marginBottom: 12 }]}>
          <Pressable style={s.addBtn} onPress={() => setScanning(true)} accessibilityRole="button">
            <Ionicons name="barcode-outline" size={20} color="#fff" />
            <Text style={s.addText}>Scan Barcode</Text>
          </Pressable>
          <Pressable style={[s.addBtn, s.addOutline]} onPress={() => setEditing({})} accessibilityRole="button">
            <Ionicons name="add" size={20} color={colors.primary} />
            <Text style={[s.addText, { color: colors.primary }]}>Add Manually</Text>
          </Pressable>
        </View>

        <TextInput style={[ui.input, { marginBottom: 12 }]} placeholder="Search pantry…" accessibilityLabel="Search pantry"
          value={search} onChangeText={setSearch} clearButtonMode="while-editing" />

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
          {categories.map((c) => <Chip key={c} label={c} active={c === category} onPress={() => setCategory(c)} />)}
        </ScrollView>

        {body}
      </Screen>

      <BarcodeScanner
        visible={scanning}
        onClose={() => setScanning(false)}
        onFound={(result) => scannerToForm(formFromLookup(result))}
        onAddManually={() => scannerToForm({})}
        onDismiss={() => {
          if (pendingForm.current) setEditing(pendingForm.current);
          pendingForm.current = null;
        }}
      />
      <PantryItemForm item={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />
    </>
  );
}

const s = StyleSheet.create({
  addBtn: {
    flex: 1, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.primary, borderRadius: 12, minHeight: 48,
  },
  addOutline: { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: colors.primary },
  addText: { color: '#fff', fontWeight: '600' },
  name: { fontSize: 16, fontWeight: '600', color: colors.text },
  meta: { color: colors.muted, marginTop: 2 },
  error: { color: colors.danger, fontWeight: '500' },
  empty: { color: colors.muted, textAlign: 'center', marginTop: 24, paddingHorizontal: 16 },
});
