jest.setTimeout(20000); // the first React Native render is slow when all test files run in parallel
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
// Fake camera: records the props so tests can fire scan events and see whether scanning is paused.
jest.mock('expo-camera', () => ({
  CameraView: (props) => { globalThis.mockCameraProps = props; return null; },
  useCameraPermissions: () => [globalThis.mockPermission, jest.fn()],
}));

import { act, create } from 'react-test-renderer';
import BarcodeScanner from '../components/BarcodeScanner';
import { formFromLookup, lookupProduct } from '../products';

const product = { barcode: '3017620422003', name: 'Nutella', brand: 'Ferrero', quantity: 400, unit: 'g', packageSize: '400 g', category: null };
const ok = (body) => ({ ok: true, status: 200, json: async () => body });

beforeEach(() => {
  globalThis.fetch = jest.fn(async () => ok({ found: true, product }));
  globalThis.mockPermission = { granted: true, canAskAgain: true, status: 'granted' };
  globalThis.mockCameraProps = null;
});

test('lookupProduct rejects malformed barcodes without calling the server', async () => {
  await expect(lookupProduct('12345')).rejects.toMatchObject({ status: 400 });
  await expect(lookupProduct('abc')).rejects.toMatchObject({ status: 400 });
  expect(fetch).not.toHaveBeenCalled();
});

test('lookupProduct asks the backend (not Open Food Facts directly)', async () => {
  await expect(lookupProduct(' 3017620422003 ')).resolves.toEqual({ found: true, product });
  expect(fetch.mock.calls[0][0]).toMatch(/\/api\/products\/3017620422003$/);
});

test('form is pre-filled only with provided data and never an expiration date', () => {
  const form = formFromLookup({ found: true, product });
  expect(form).toMatchObject({ barcode: '3017620422003', name: 'Nutella', brand: 'Ferrero', quantity: 400, unit: 'g', category: null });
  expect(form).not.toHaveProperty('expirationDate');
  expect(form.notice).toMatch(/Ferrero, 400 g/);
  expect(formFromLookup({ found: false, barcode: '96385074' })).toEqual({
    barcode: '96385074', notice: expect.stringMatching(/Not found/),
  });
});

test('scanner looks up a barcode once even when the camera reports it repeatedly', async () => {
  const onFound = jest.fn();
  await act(async () => { create(<BarcodeScanner visible onClose={jest.fn()} onFound={onFound} onAddManually={jest.fn()} />); });
  const scan = globalThis.mockCameraProps.onBarcodeScanned;
  expect(globalThis.mockCameraProps.barcodeScannerSettings.barcodeTypes).toEqual(['ean13', 'ean8', 'upc_a', 'upc_e']);

  await act(async () => {
    scan({ data: '3017620422003', type: 'ean13' });
    scan({ data: '3017620422003', type: 'ean13' });
    scan({ data: '3017620422003', type: 'ean13' });
  });
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(onFound).toHaveBeenCalledWith({ found: true, product });
  expect(globalThis.mockCameraProps.onBarcodeScanned).toBeUndefined(); // camera paused after a scan
});

test('scanner shows the error and offers retry / manual add when the lookup fails', async () => {
  globalThis.fetch = jest.fn(async () => { throw new TypeError('Network request failed'); });
  let tree;
  await act(async () => { tree = create(<BarcodeScanner visible onClose={jest.fn()} onFound={jest.fn()} onAddManually={jest.fn()} />); });
  await act(async () => { globalThis.mockCameraProps.onBarcodeScanned({ data: '3017620422003' }); });
  const text = JSON.stringify(tree.toJSON());
  expect(text).toMatch(/Can't reach the server/);
  expect(text).toMatch(/Scan Again/);
  expect(text).toMatch(/Add Manually/);
});

test('permission denied: no camera, settings shortcut, manual entry still available', async () => {
  globalThis.mockPermission = { granted: false, canAskAgain: false, status: 'denied' };
  let tree;
  await act(async () => { tree = create(<BarcodeScanner visible onClose={jest.fn()} onFound={jest.fn()} onAddManually={jest.fn()} />); });
  const text = JSON.stringify(tree.toJSON());
  expect(globalThis.mockCameraProps).toBeNull();
  expect(text).toMatch(/Open Settings/);
  expect(text).toMatch(/type the barcode number/);
});
