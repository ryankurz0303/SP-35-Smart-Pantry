import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, TextInput, View, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Button, Chip, colors, styles as ui } from '../ui';
import { categories } from '../data';
import { api } from '../api';
import { isValidISODate } from '../dates';

const units = ['pcs', 'g', 'kg', 'ml', 'L', 'cup', 'pack'];

// Returns { errors } or { value } ready to send to the API.
export function validatePantryForm({ name, quantity, unit, category, expirationDate }) {
  const errors = {};
  const qty = Number(quantity.trim().replace(',', '.'));
  if (!name.trim()) errors.name = 'Name is required.';
  else if (name.trim().length > 150) errors.name = 'Name is too long.';
  if (!quantity.trim() || !Number.isFinite(qty) || qty < 0) errors.quantity = 'Enter a quantity of 0 or more.';
  if (!unit.trim()) errors.unit = 'Unit is required.';
  else if (unit.trim().length > 20) errors.unit = 'Unit is too long.';
  if (expirationDate.trim() && !isValidISODate(expirationDate.trim())) errors.expirationDate = 'Use a real date like 2026-10-31.';
  if (Object.keys(errors).length) return { errors };
  return {
    value: { name: name.trim(), quantity: qty, unit: unit.trim(), category, expirationDate: expirationDate.trim() || null },
  };
}

// item: null = closed, {} = add new, existing item = edit.
export default function PantryItemForm({ item, onClose, onSaved }) {
  return (
    <Modal visible={!!item} transparent animationType="slide" onRequestClose={onClose}>
      {item ? <Form key={item.id ?? 'new'} item={item} onClose={onClose} onSaved={onSaved} /> : null}
    </Modal>
  );
}

function Form({ item, onClose, onSaved }) {
  const editing = !!item.id;
  const [form, setForm] = useState({
    name: item.name ?? '',
    quantity: item.quantity != null ? String(item.quantity) : '1',
    unit: item.unit ?? 'pcs',
    category: item.category ?? 'Other',
    expirationDate: item.expirationDate ?? '',
  });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const set = (key) => (v) => setForm((f) => ({ ...f, [key]: v }));

  async function run(request) {
    setBusy(true);
    setServerError('');
    try {
      await request();
      onSaved();
    } catch (e) {
      setServerError(e.message);
      setBusy(false);
    }
  }

  function save() {
    const { errors: errs, value } = validatePantryForm(form);
    setErrors(errs ?? {});
    if (errs) return;
    // A scanned product also saves its barcode and brand (the user doesn't edit those).
    const body = editing ? value : { ...value, barcode: item.barcode ?? null, brand: item.brand ?? null };
    run(() => api(editing ? `/pantry/${item.id}` : '/pantry', { method: editing ? 'PUT' : 'POST', body }));
  }

  function remove() {
    // Two taps instead of Alert.alert, which has no buttons on web.
    if (!confirmDelete) return setConfirmDelete(true);
    run(() => api(`/pantry/${item.id}`, { method: 'DELETE' }));
  }

  return (
    <KeyboardAvoidingView style={s.backdrop} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={s.sheet}>
        <View style={[ui.row, { marginBottom: 12 }]}>
          <Text style={s.title} accessibilityRole="header">{editing ? 'Edit Item' : 'Add Item'}</Text>
          <Pressable onPress={onClose} accessibilityLabel="Close" hitSlop={12} disabled={busy}>
            <Ionicons name="close" size={26} color={colors.muted} />
          </Pressable>
        </View>

        <ScrollView keyboardShouldPersistTaps="handled">
          {item.notice ? <Text style={s.notice}>{item.notice}</Text> : null}
          <Field label="Name" error={errors.name}>
            <TextInput style={ui.input} value={form.name} onChangeText={set('name')} placeholder="e.g. Whole Milk"
              accessibilityLabel="Name" maxLength={150} />
          </Field>

          <View style={[ui.row, { gap: 10, alignItems: 'flex-start' }]}>
            <Field label="Quantity" error={errors.quantity} style={{ flex: 1 }}>
              <TextInput style={ui.input} value={form.quantity} onChangeText={set('quantity')} keyboardType="decimal-pad"
                accessibilityLabel="Quantity" />
            </Field>
            <Field label="Unit" error={errors.unit} style={{ flex: 1 }}>
              <TextInput style={ui.input} value={form.unit} onChangeText={set('unit')} autoCapitalize="none"
                accessibilityLabel="Unit" maxLength={20} />
            </Field>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 14 }} keyboardShouldPersistTaps="handled">
            {units.map((u) => <Chip key={u} label={u} active={form.unit === u} onPress={() => set('unit')(u)} />)}
          </ScrollView>

          <Field label="Category">
            <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              {categories.filter((c) => c !== 'All').map((c) => (
                <Chip key={c} label={c} active={form.category === c} onPress={() => set('category')(c)} />
              ))}
            </ScrollView>
          </Field>

          <Field label="Expiration date (optional)" error={errors.expirationDate}>
            <TextInput style={ui.input} value={form.expirationDate} onChangeText={set('expirationDate')} placeholder="YYYY-MM-DD"
              keyboardType="numbers-and-punctuation" maxLength={10} accessibilityLabel="Expiration date" />
          </Field>

          {serverError ? <Text style={s.error} accessibilityRole="alert">{serverError}</Text> : null}

          <Button label={busy ? 'Saving…' : editing ? 'Save Changes' : 'Add Item'} onPress={save} disabled={busy} />
          {editing ? (
            <Button label={confirmDelete ? 'Tap again to delete' : 'Delete Item'} variant="outline" onPress={remove} disabled={busy}
              style={[{ marginTop: 10, borderColor: colors.danger }, confirmDelete && { backgroundColor: colors.dangerSoft }]} />
          ) : null}
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  );
}

function Field({ label, error, style, children }) {
  return (
    <View style={[{ marginBottom: 14 }, style]}>
      <Text style={s.label}>{label}</Text>
      {children}
      {error ? <Text style={s.error}>{error}</Text> : null}
    </View>
  );
}

const s = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.35)' },
  sheet: {
    backgroundColor: colors.bg, borderTopLeftRadius: 20, borderTopRightRadius: 20,
    padding: 16, paddingBottom: 32, maxHeight: '90%',
  },
  title: { flex: 1, fontSize: 22, fontWeight: '700', color: colors.text },
  label: { fontWeight: '600', color: colors.text, marginBottom: 6 },
  error: { color: colors.danger, marginTop: 4, marginBottom: 6, fontWeight: '500' },
  notice: { backgroundColor: colors.primarySoft, color: colors.primary, borderRadius: 12, padding: 12, marginBottom: 14 },
});
