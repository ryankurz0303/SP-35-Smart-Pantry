import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { colors } from './src/ui';
import { setUnauthorizedHandler } from './src/api';
import { clearSession, restoreSession, signOut } from './src/auth';
import LoginScreen from './src/screens/LoginScreen';
import DashboardScreen from './src/screens/DashboardScreen';
import PantryScreen from './src/screens/PantryScreen';
import RecipeScreen from './src/screens/RecipeScreen';
import MealPlannerScreen from './src/screens/MealPlannerScreen';
import GroceryScreen from './src/screens/GroceryScreen';

// Tabs are plain state (no deep links or back stack). Consider expo-router if the app grows more screens.
const tabs = [
  { key: 'dashboard', label: 'Home', icon: 'home', Screen: DashboardScreen },
  { key: 'pantry', label: 'Pantry', icon: 'cube', Screen: PantryScreen },
  { key: 'recipes', label: 'Recipes', icon: 'restaurant', Screen: RecipeScreen },
  { key: 'planner', label: 'Planner', icon: 'calendar', Screen: MealPlannerScreen },
  { key: 'grocery', label: 'Grocery', icon: 'cart', Screen: GroceryScreen },
];

export default function App() {
  const [user, setUser] = useState(null);
  const [restoring, setRestoring] = useState(true);
  const [tab, setTab] = useState('dashboard');
  const { Screen } = tabs.find((t) => t.key === tab);

  const endSession = () => { setUser(null); setTab('dashboard'); };

  useEffect(() => {
    // Any 401 from the API (expired/revoked token) sends the user back to the login screen.
    setUnauthorizedHandler(() => { clearSession(); endSession(); });
    restoreSession().catch(() => null).then(setUser).finally(() => setRestoring(false));
  }, []);

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
        {restoring ? (
          <ActivityIndicator style={{ flex: 1 }} size="large" color={colors.primary} />
        ) : !user ? (
          <LoginScreen onLogin={setUser} />
        ) : (
          <>
            <View style={{ flex: 1 }}>
              <Screen user={user} onNavigate={setTab} onLogout={() => signOut().finally(endSession)} />
            </View>
            <View style={styles.tabBar} accessibilityRole="tablist">
              {tabs.map((t) => {
                const active = t.key === tab;
                return (
                  <Pressable key={t.key} style={styles.tab} onPress={() => setTab(t.key)}
                    accessibilityRole="tab" accessibilityState={{ selected: active }} accessibilityLabel={t.label}>
                    <Ionicons name={active ? t.icon : `${t.icon}-outline`} size={24}
                      color={active ? colors.primary : colors.muted} />
                    <Text style={[styles.tabLabel, active && { color: colors.primary }]}>{t.label}</Text>
                  </Pressable>
                );
              })}
            </View>
          </>
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  tabBar: {
    flexDirection: 'row', backgroundColor: colors.card,
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border,
  },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 8, minHeight: 56, justifyContent: 'center' },
  tabLabel: { fontSize: 11, marginTop: 2, color: colors.muted, fontWeight: '500' },
});
