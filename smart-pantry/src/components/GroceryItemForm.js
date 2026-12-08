import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, TextInput, View, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Button, Chip, colors, styles as ui } from '../ui';
import { api } from '../api';

export const SECTIONS = ['Produce', 'Dairy', 'Meat', 'Pantry', 'Other'];

// Returns { errors } or { value } ready to PATCH.
export function validateGroceryForm({ name, quantity, unit, section }) {
  const errors = {};
  const qty = Number(String(quantity).trim().replace(',', '.'));
  if (!name.trim()) errors.name = 'Name is required.';
  else if (name.trim().length > 150) errors.name = 'Name is too long.';
  if (!String(quantity).trim() || !Number.isFinite(qty) || qty <= 0) errors.quantity = 'Enter a quantity greater than 0.';
  if (!unit.trim()) errors.unit = 'Unit is required.';
  else if (unit.trim().length > 20) errors.unit = 'Unit is too long.';
  if (Object.keys(errors).length) return { errors };
  return { value: { name: name.trim(), quantity: qty, unit: unit.trim(), section } };
}

// item: null = closed, grocery item = edit it.
export default function GroceryItemForm({ item, onClose, onSaved }) {
  return (
    <Modal visible={!!item} transparent animationType="slide" onRequestClose={onClose}>
      {item ? <Form key={item.id} item={item} onClose={onClose} onSaved={onSaved} /> : null}
    </Modal>
  );
}

function Form({ item, onClose, onSaved }) {
  const [form, setForm] = useState({ name: item.name, quantity: String(item.quantity), unit: item.unit, section: item.section });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const set = (key) => (v) => setForm((f) => ({ ...f, [key]: v }));
  const sections = SECTIONS.includes(item.section) ? SECTIONS : [...SECTIONS, item.section];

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
    const { errors: errs, value } = validateGroceryForm(form);
    setErrors(errs ?? {});
    if (!errs) run(() => api(`/grocery/${item.id}`, { method: 'PATCH', body: value }));
  }

  function remove() {
    if (!confirmDelete) return setConfirmDelete(true); // two taps: Alert has no buttons on web
    run(() => api(`/grocery/${item.id}`, { method: 'DELETE' }));
  }

  return (
    <KeyboardAvoidingView style={s.backdrop} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={s.sheet}>
        <View style={[ui.row, { marginBottom: 12 }]}>
          <Text style={s.title} accessibilityRole="header">Edit Item</Text>
          <Pressable onPress={onClose} accessibilityLabel="Close" hitSlop={12} disabled={busy}>
            <Ionicons name="close" size={26} color={colors.muted} />
          </Pressable>
        </View>

        <ScrollView keyboardShouldPersistTaps="handled">
          {item.needsReview ? (
            <View style={s.review}>
              <Text style={s.reviewText}>{item.note || 'Please check this amount.'}</Text>
              <Button label="Amount Looks Right" variant="outline" disabled={busy} style={{ marginTop: 10, backgroundColor: colors.card }}
                onPress={() => run(() => api(`/grocery/${item.id}`, { method: 'PATCH', body: { needsReview: false } }))} />
            </View>
          ) : null}

          <Field label="Name" error={errors.name}>
            <TextInput style={ui.input} value={form.name} onChangeText={set('name')} accessibilityLabel="Name" maxLength={150} />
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
          <Field label="Section">
            <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              {sections.map((sec) => <Chip key={sec} label={sec} active={form.section === sec} onPress={() => set('section')(sec)} />)}
            </ScrollView>
          </Field>

          {serverError ? <Text style={s.error} accessibilityRole="alert">{serverError}</Text> : null}
          <Button label={busy ? 'Saving…' : 'Save Changes'} onPress={save} disabled={busy} />
          <Button label={confirmDelete ? 'Tap again to delete' : 'Delete Item'} variant="outline" onPress={remove} disabled={busy}
            style={[{ marginTop: 10, borderColor: colors.danger }, confirmDelete && { backgroundColor: colors.dangerSoft }]} />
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
  review: { backgroundColor: colors.warnSoft, borderRadius: 12, padding: 12, marginBottom: 14 },
  reviewText: { color: colors.text },
});
