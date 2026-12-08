import { useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, ScrollView, Text, TextInput, View, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Button, colors, styles as ui } from '../ui';
import { BARCODE_RE, lookupProduct } from '../products';

const BARCODE_TYPES = ['ean13', 'ean8', 'upc_a', 'upc_e'];

// onFound(result) gets the lookupProduct() result; onAddManually() opens an empty form.
export default function BarcodeScanner({ visible, onClose, onFound, onAddManually, onDismiss }) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} onDismiss={onDismiss}>
      {/* Mounted only while open: only one camera preview may be active, and closing releases the camera. */}
      {visible ? <Scanner onClose={onClose} onFound={onFound} onAddManually={onAddManually} /> : null}
    </Modal>
  );
}

function Scanner({ onClose, onFound, onAddManually }) {
  const [permission, requestPermission] = useCameraPermissions();
  const [paused, setPaused] = useState(false); // camera stops reporting codes after a scan until "Scan Again"
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [manual, setManual] = useState('');
  const busyRef = useRef(false); // onBarcodeScanned fires many times per second, faster than state updates

  async function lookUp(code) {
    if (busyRef.current) return;
    busyRef.current = true;
    setPaused(true);
    setBusy(true);
    setError('');
    try {
      onFound(await lookupProduct(code));
    } catch (e) {
      setError(e.message);
      setBusy(false);
    } finally {
      busyRef.current = false;
    }
  }

  function submitManual() {
    const code = manual.trim();
    if (!BARCODE_RE.test(code)) return setError('Enter the 8, 12 or 13 digits printed under the barcode.');
    lookUp(code);
  }

  let camera;
  if (!permission) camera = <ActivityIndicator color={colors.primary} />;
  else if (!permission.granted) {
    camera = (
      <View style={s.blocked}>
        <Ionicons name="camera-outline" size={32} color={colors.muted} />
        <Text style={s.blockedText}>
          {permission.canAskAgain
            ? 'Allow camera access to scan barcodes, or type the number below.'
            : 'Camera access is turned off for Smart Pantry. Turn it on in Settings, or type the number below.'}
        </Text>
        {permission.canAskAgain ? (
          <Button label="Allow Camera" onPress={requestPermission} style={{ alignSelf: 'stretch' }} />
        ) : Platform.OS !== 'web' ? (
          <Button label="Open Settings" variant="outline" onPress={() => Linking.openSettings()} style={{ alignSelf: 'stretch' }} />
        ) : null}
      </View>
    );
  } else {
    camera = (
      <View style={s.cameraBox}>
        <CameraView
          style={StyleSheet.absoluteFill}
          facing="back"
          barcodeScannerSettings={{ barcodeTypes: BARCODE_TYPES }}
          onBarcodeScanned={paused ? undefined : ({ data }) => lookUp(data)}
        />
        <View style={s.frame} pointerEvents="none" />
        {busy ? <View style={s.overlay}><ActivityIndicator color="#fff" size="large" /><Text style={s.overlayText}>Looking up product…</Text></View> : null}
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={s.backdrop} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={s.sheet}>
        <View style={[ui.row, { marginBottom: 12 }]}>
          <Text style={s.title} accessibilityRole="header">Scan Barcode</Text>
          <Pressable onPress={onClose} accessibilityLabel="Close" hitSlop={12}>
            <Ionicons name="close" size={26} color={colors.muted} />
          </Pressable>
        </View>

        <ScrollView keyboardShouldPersistTaps="handled">
          {camera}
          {permission?.granted ? <Text style={s.hint}>Point the camera at a UPC or EAN barcode.</Text> : null}

          {error ? (
            <View style={{ marginBottom: 12 }}>
              <Text style={s.error} accessibilityRole="alert">{error}</Text>
              <View style={[ui.row, { gap: 10 }]}>
                {paused && permission?.granted ? (
                  <Button label="Scan Again" variant="outline" style={{ flex: 1 }} onPress={() => { setError(''); setPaused(false); }} />
                ) : null}
                <Button label="Add Manually" variant="outline" style={{ flex: 1 }} onPress={onAddManually} />
              </View>
            </View>
          ) : null}

          <Text style={s.label}>Or type the barcode number</Text>
          <View style={[ui.row, { gap: 10 }]}>
            <TextInput style={[ui.input, { flex: 1 }]} value={manual} onChangeText={(t) => setManual(t.replace(/\D/g, ''))}
              placeholder="e.g. 3017620422003" keyboardType="number-pad" maxLength={13} returnKeyType="search"
              onSubmitEditing={submitManual} accessibilityLabel="Barcode number" editable={!busy} />
            <Button label={busy ? '…' : 'Look Up'} onPress={submitManual} disabled={busy} />
          </View>
          <Text style={s.credit}>Product data from Open Food Facts</Text>
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.35)' },
  sheet: {
    backgroundColor: colors.bg, borderTopLeftRadius: 20, borderTopRightRadius: 20,
    padding: 16, paddingBottom: 32, maxHeight: '90%',
  },
  title: { flex: 1, fontSize: 22, fontWeight: '700', color: colors.text },
  cameraBox: { height: 260, borderRadius: 14, overflow: 'hidden', backgroundColor: '#000', marginBottom: 8 },
  frame: { position: 'absolute', left: '12%', right: '12%', top: '30%', bottom: '30%', borderWidth: 2, borderColor: '#fff', borderRadius: 12 },
  overlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center', gap: 8 },
  overlayText: { color: '#fff', fontWeight: '600' },
  blocked: {
    backgroundColor: colors.card, borderRadius: 14, padding: 16, alignItems: 'center', gap: 10, marginBottom: 12,
    borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border,
  },
  blockedText: { color: colors.text, textAlign: 'center' },
  hint: { color: colors.muted, textAlign: 'center', marginBottom: 14 },
  label: { fontWeight: '600', color: colors.text, marginBottom: 6 },
  error: { color: colors.danger, marginBottom: 8, fontWeight: '500' },
  credit: { textAlign: 'center', color: colors.muted, fontSize: 12, marginTop: 14 },
});
