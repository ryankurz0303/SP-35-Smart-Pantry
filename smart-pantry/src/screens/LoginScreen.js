import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Text, TextInput, View, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Button, colors, styles as ui } from '../ui';
import { signIn, signUp, validateAuth } from '../auth';

export default function LoginScreen({ onLogin }) {
  const [mode, setMode] = useState('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const signup = mode === 'signup';

  async function submit() {
    const invalid = validateAuth({ mode, name, email, password });
    if (invalid) return setError(invalid);
    setError('');
    setBusy(true);
    try {
      onLogin(signup ? await signUp(name, email, password) : await signIn(email, password));
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }

  function switchMode() {
    setMode(signup ? 'signin' : 'signup');
    setError('');
  }

  return (
    <KeyboardAvoidingView style={s.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={s.logo}>
        <Ionicons name="nutrition" size={48} color="#fff" />
      </View>
      <Text style={s.brand}>Smart Pantry</Text>
      <Text style={s.tagline}>{signup ? 'Create your account' : 'Track food, cut waste, plan meals.'}</Text>

      {signup ? (
        <TextInput style={[ui.input, s.field]} placeholder="Name" value={name} onChangeText={setName}
          autoComplete="name" textContentType="name" accessibilityLabel="Name" />
      ) : null}
      <TextInput style={[ui.input, s.field]} placeholder="Email" keyboardType="email-address" value={email} onChangeText={setEmail}
        autoCapitalize="none" autoComplete="email" textContentType="emailAddress" accessibilityLabel="Email" />
      <TextInput style={[ui.input, s.field]} placeholder={signup ? 'Password (min. 8 characters)' : 'Password'} secureTextEntry
        value={password} onChangeText={setPassword} onSubmitEditing={submit}
        autoComplete={signup ? 'new-password' : 'current-password'} textContentType={signup ? 'newPassword' : 'password'}
        accessibilityLabel="Password" />

      {error ? <Text style={s.error} accessibilityRole="alert">{error}</Text> : null}
      {signup ? <View style={{ height: 20 }} /> : <Text style={s.forgot}>Forgot password?</Text>}

      <Button label={busy ? 'Please wait…' : signup ? 'Create Account' : 'Sign In'} onPress={submit} disabled={busy} />
      <Button label={signup ? 'Back to Sign In' : 'Create Account'} variant="outline" onPress={switchMode}
        disabled={busy} style={{ marginTop: 12 }} />
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', padding: 24, backgroundColor: colors.bg },
  logo: {
    alignSelf: 'center', width: 88, height: 88, borderRadius: 24, backgroundColor: colors.primary,
    alignItems: 'center', justifyContent: 'center',
  },
  brand: { fontSize: 30, fontWeight: '800', textAlign: 'center', marginTop: 16, color: colors.text },
  tagline: { textAlign: 'center', color: colors.muted, marginTop: 4, marginBottom: 32 },
  field: { marginBottom: 12 },
  forgot: { color: colors.primary, textAlign: 'right', marginBottom: 20, fontWeight: '500' },
  error: { color: colors.danger, marginBottom: 8, fontWeight: '500' },
});
