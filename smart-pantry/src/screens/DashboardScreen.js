import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, AppState, Pressable, RefreshControl, Text, View, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Screen, Card, SectionTitle, Button, colors, expiryStyle, styles as ui } from '../ui';
import { api } from '../api';
import { daysUntil, sortByExpiry, useToday } from '../dates';

const MEALS = [['breakfast', 'Breakfast'], ['lunch', 'Lunch'], ['dinner', 'Dinner'], ['snack', 'Snack']];

// Remounts (and so refetches) each time its tab is opened, which picks up pantry, grocery and meal plan changes.
export default function DashboardScreen({ user, onNavigate, onLogout }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const today = useToday();

  // Depends on `today`, so the effect below refetches (expiring count, today's meals) when the date rolls over.
  const load = useCallback(async () => {
    try {
      setData(await api(`/dashboard?date=${today}`)); // phone's local date, not the server's time zone
      setError('');
    } catch (e) {
      setError(e.message);
    } finally {
      setRefreshing(false);
    }
  }, [today]);

  useEffect(() => {
    load();
    // Also refresh when the app comes back to the foreground (e.g. the next morning).
    const sub = AppState.addEventListener('change', (state) => state === 'active' && load());
    return () => sub.remove();
  }, [load]);

  const firstName = (user?.name || user?.email?.split('@')[0] || 'there').split(' ')[0];
  const stats = [
    { label: 'Items', value: data?.pantryCount, icon: 'cube-outline', tab: 'pantry' },
    { label: 'Expiring', value: data?.expiringCount, icon: 'alert-circle-outline', tab: 'pantry' },
    { label: 'To Buy', value: data?.uncheckedGroceryCount, icon: 'cart-outline', tab: 'grocery' },
  ];
  const meals = data?.todaysMeals ?? [];
  const todayLabel = new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });

  return (
    <Screen
      title={`Hi, ${firstName} 👋`}
      subtitle="Here's your kitchen at a glance"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}
      right={
        <Pressable onPress={onLogout} accessibilityLabel="Log out" hitSlop={12}>
          <Ionicons name="log-out-outline" size={26} color={colors.muted} />
        </Pressable>
      }
    >
      {error ? (
        <Card style={{ borderColor: colors.danger }}>
          <Text style={s.error}>{error}</Text>
          <Button label="Retry" variant="outline" onPress={load} style={{ marginTop: 10 }} />
        </Card>
      ) : null}

      <View style={ui.row}>
        {stats.map((st) => (
          <Pressable key={st.label} style={s.stat} onPress={() => onNavigate(st.tab)} accessibilityRole="button">
            <Ionicons name={st.icon} size={22} color={colors.primary} />
            <Text style={s.statValue}>{st.value ?? '–'}</Text>
            <Text style={s.statLabel}>{st.label}</Text>
          </Pressable>
        ))}
      </View>

      <SectionTitle>Use Soon</SectionTitle>
      {!data && !error ? <ActivityIndicator color={colors.primary} /> : null}
      {data && !data.expiringItems.length ? (
        <Card><Text style={s.muted}>Nothing expiring in the next 3 days.</Text></Card>
      ) : null}
      {data && sortByExpiry(data.expiringItems).map((item) => {
        const e = expiryStyle(daysUntil(item.expirationDate, today));
        return (
          <Card key={item.id} style={ui.row}>
            <Text style={{ flex: 1, fontSize: 16 }}>{item.name}</Text>
            <Text style={[ui.badge, { color: e.color, backgroundColor: e.bg }]}>{e.label}</Text>
          </Card>
        );
      })}

      <SectionTitle>{`Today's Meals · ${todayLabel}`}</SectionTitle>
      <Card>
        {MEALS.filter(([type]) => type !== 'snack' || meals.some((m) => m.mealType === 'snack')).map(([type, label]) => {
          const dish = meals.filter((m) => m.mealType === type).map((m) => m.title).join(', ');
          return (
            <View key={type} style={s.mealRow}>
              <Text style={s.mealLabel}>{label}</Text>
              <Text style={{ flex: 1, color: dish ? colors.text : colors.muted }}>{dish || 'Not planned'}</Text>
            </View>
          );
        })}
      </Card>

      <SectionTitle>Quick Actions</SectionTitle>
      <View style={[ui.row, { flexWrap: 'wrap', gap: 10 }]}>
        <Action icon="barcode-outline" label="Scan Item" onPress={() => onNavigate('pantry')} />
        <Action icon="restaurant-outline" label="Find Recipes" onPress={() => onNavigate('recipes')} />
        <Action icon="calendar-outline" label="Plan Week" onPress={() => onNavigate('planner')} />
        <Action icon="list-outline" label="Grocery List" onPress={() => onNavigate('grocery')} />
      </View>
    </Screen>
  );
}

function Action({ icon, label, onPress }) {
  return (
    <Pressable style={s.action} onPress={onPress} accessibilityRole="button">
      <Ionicons name={icon} size={24} color={colors.primary} />
      <Text style={s.actionText}>{label}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  stat: {
    flex: 1, backgroundColor: colors.card, borderRadius: 14, padding: 12, marginHorizontal: 4,
    alignItems: 'center', borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border,
  },
  statValue: { fontSize: 22, fontWeight: '700', marginTop: 4, color: colors.text },
  statLabel: { fontSize: 12, color: colors.muted },
  mealRow: { flexDirection: 'row', paddingVertical: 8 },
  mealLabel: { width: 90, fontWeight: '600', color: colors.muted },
  action: {
    flexBasis: '47%', flexGrow: 1, backgroundColor: colors.primarySoft, borderRadius: 14,
    padding: 16, alignItems: 'center', minHeight: 80, justifyContent: 'center',
  },
  actionText: { marginTop: 6, fontWeight: '600', color: colors.primary },
  error: { color: colors.danger, fontWeight: '500' },
  muted: { color: colors.muted },
});
