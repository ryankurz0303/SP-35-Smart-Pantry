import { ScrollView, StyleSheet, Text, View, Pressable } from 'react-native';

export const colors = {
  primary: '#2E7D32',
  primarySoft: '#E8F5E9',
  bg: '#F6F7F4',
  card: '#FFFFFF',
  text: '#1C1C1E',
  muted: '#6B7280',
  border: '#E5E7EB',
  danger: '#D32F2F',
  dangerSoft: '#FDECEA',
  warn: '#ED6C02',
  warnSoft: '#FFF3E0',
};

export function Screen({ title, subtitle, right, refreshControl, children }) {
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled"
      refreshControl={refreshControl}>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title} accessibilityRole="header">{title}</Text>
          {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
        </View>
        {right}
      </View>
      {children}
    </ScrollView>
  );
}

export function Card({ style, children }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function SectionTitle({ children }) {
  return <Text style={styles.section}>{children}</Text>;
}

export function Button({ label, onPress, variant = 'primary', style, disabled }) {
  const outline = variant === 'outline';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.button, outline && styles.buttonOutline, (pressed || disabled) && { opacity: 0.6 }, style]}
    >
      <Text style={[styles.buttonText, outline && { color: colors.primary }]}>{label}</Text>
    </Pressable>
  );
}

export function Chip({ label, active, onPress }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: !!active }}
      style={[styles.chip, active && styles.chipActive]}>
      <Text style={[styles.chipText, active && { color: '#fff' }]}>{label}</Text>
    </Pressable>
  );
}

// Badge colour for an item's days until expiry (null = no expiry date).
export function expiryStyle(days) {
  if (days == null) return { label: 'No date', color: colors.muted, bg: colors.bg };
  if (days < 0) return { label: 'Expired', color: colors.danger, bg: colors.dangerSoft };
  if (days === 0) return { label: 'Today', color: colors.warn, bg: colors.warnSoft };
  if (days <= 3) return { label: `${days}d left`, color: colors.warn, bg: colors.warnSoft };
  return { label: `${days}d left`, color: colors.primary, bg: colors.primarySoft };
}

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, paddingBottom: 32 },
  header: { flexDirection: 'row', alignItems: 'center', marginBottom: 16 },
  title: { fontSize: 26, fontWeight: '700', color: colors.text },
  subtitle: { fontSize: 14, color: colors.muted, marginTop: 2 },
  section: { fontSize: 17, fontWeight: '600', color: colors.text, marginTop: 20, marginBottom: 10 },
  card: {
    backgroundColor: colors.card, borderRadius: 14, padding: 14, marginBottom: 10,
    borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border,
  },
  button: {
    backgroundColor: colors.primary, borderRadius: 12, paddingVertical: 14, paddingHorizontal: 16,
    alignItems: 'center', minHeight: 48, justifyContent: 'center',
  },
  buttonOutline: { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: colors.primary },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  chip: {
    paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, marginRight: 8,
    backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border,
  },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { color: colors.text, fontWeight: '500' },
  input: {
    backgroundColor: colors.card, borderRadius: 12, borderWidth: 1, borderColor: colors.border,
    paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, color: colors.text, minHeight: 48,
  },
  row: { flexDirection: 'row', alignItems: 'center' },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, fontSize: 12, fontWeight: '600', overflow: 'hidden' },
});
