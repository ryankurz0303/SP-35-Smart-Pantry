jest.setTimeout(20000); // the first React Native render is slow when all test files run in parallel
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));

import { Text } from 'react-native';
import { act, create } from 'react-test-renderer';
import { addDays, startOfWeek, todayISO } from '../dates';
import { validateGroceryForm } from '../components/GroceryItemForm';
import GroceryScreen from '../screens/GroceryScreen';
import MealPlannerScreen from '../screens/MealPlannerScreen';

// Fake backend: routes[`${METHOD} ${path}`] -> body, or an Error to simulate a network failure.
let routes;
const requests = [];
beforeEach(() => {
  requests.length = 0;
  globalThis.fetch = jest.fn(async (url, opts = {}) => {
    const path = String(url).replace(/^https?:\/\/[^/]+\/api/, '');
    const key = `${opts.method || 'GET'} ${path.split('?')[0]}`;
    requests.push({ key, path, body: opts.body ? JSON.parse(opts.body) : undefined });
    const res = routes[key];
    if (res instanceof Error) throw res;
    if (res === undefined) return { ok: false, status: 404, json: async () => ({ error: { message: 'not found' } }) };
    return { ok: true, status: 200, json: async () => (typeof res === 'function' ? res() : res) };
  });
});

const mounted = [];
afterEach(() => act(() => { mounted.splice(0).forEach((t) => t.unmount()); })); // stops useToday's timer
const render = async (el) => { let tree; await act(async () => { tree = create(el); }); mounted.push(tree); return tree; };
const textOf = (tree) => tree.root.findAllByType(Text).map((n) => [].concat(n.props.children).join('')).join('\n');
const byLabel = (tree, label) => tree.root.find((n) => n.props.accessibilityLabel === label && n.props.onPress);
const byButton = (tree, label) => tree.root.find((n) => n.props.label === label && n.props.onPress);
const press = (node) => act(async () => { node.props.onPress(); });

// ---------- dates ----------

test('week helpers use Monday-start weeks on the local calendar', () => {
  expect(startOfWeek('2026-12-09')).toBe('2026-12-07'); // Wednesday -> Monday
  expect(startOfWeek('2026-12-13')).toBe('2026-12-07'); // Sunday belongs to the week that started Monday
  expect(startOfWeek('2026-12-07')).toBe('2026-12-07');
  expect(addDays('2026-12-28', 7)).toBe('2027-01-04');
  expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
});

// ---------- grocery ----------

test('grocery form validation', () => {
  expect(validateGroceryForm({ name: ' Milk ', quantity: '1,5', unit: ' L ', section: 'Dairy' }))
    .toEqual({ value: { name: 'Milk', quantity: 1.5, unit: 'L', section: 'Dairy' } });
  expect(Object.keys(validateGroceryForm({ name: '', quantity: '0', unit: '', section: 'Other' }).errors).sort())
    .toEqual(['name', 'quantity', 'unit']);
});

const groceryItems = [
  { id: 1, name: 'Bananas', quantity: 6, unit: 'pcs', section: 'Produce', isChecked: false, needsReview: false, note: null, source: 'manual' },
  { id: 2, name: 'Flour', quantity: 2, unit: 'cups', section: 'Pantry', isChecked: false, needsReview: true,
    note: "Your pantry has 1 kg, which can't be compared reliably.", source: 'meal_plan' },
  { id: 3, name: 'Eggs', quantity: 12, unit: 'pcs', section: 'Dairy', isChecked: false, needsReview: false, note: null, source: 'meal_plan' },
];

test('grocery list shows manual and generated items with their badges', async () => {
  routes = { 'GET /grocery': { items: groceryItems } };
  const tree = await render(<GroceryScreen />);
  const text = textOf(tree);
  expect(text).toMatch(/3 items left to buy/);
  expect(text).toMatch(/Bananas/);
  expect(text).toMatch(/Check amount/); // generated, units couldn't be compared
  expect(text).toMatch(/can't be compared reliably/);
  expect(text).toMatch(/From meal plan/);
});

test('ticking an item is saved to the backend, and undone if saving fails', async () => {
  routes = { 'GET /grocery': { items: groceryItems }, 'PATCH /grocery/1': { item: {} } };
  const tree = await render(<GroceryScreen />);
  await press(byLabel(tree, 'Purchased Bananas'));
  expect(requests.find((r) => r.key === 'PATCH /grocery/1').body).toEqual({ isChecked: true });
  expect(textOf(tree)).toMatch(/2 items left to buy/);

  routes['PATCH /grocery/3'] = new TypeError('Network request failed');
  await press(byLabel(tree, 'Purchased Eggs'));
  const text = textOf(tree);
  expect(text).toMatch(/2 items left to buy/); // reverted
  expect(text).toMatch(/Can't reach the server/);
});

test('adding a manual item posts it and reloads the list', async () => {
  let items = [];
  routes = {
    'GET /grocery': () => ({ items }),
    'POST /grocery': () => { items = [{ ...groceryItems[0], id: 9, name: 'Coffee', section: 'Other' }]; return { item: items[0] }; },
  };
  const tree = await render(<GroceryScreen />);
  expect(textOf(tree)).toMatch(/Your grocery list is empty/);
  const input = tree.root.find((n) => n.props.accessibilityLabel === 'Add grocery item' && n.props.onChangeText);
  await act(async () => { input.props.onChangeText('  Coffee '); });
  await press(byLabel(tree, 'Add item'));
  expect(requests.find((r) => r.key === 'POST /grocery').body).toEqual({ name: 'Coffee' });
  expect(textOf(tree)).toMatch(/Coffee/);
});

test('grocery load failure shows an error with Retry', async () => {
  routes = { 'GET /grocery': new TypeError('Network request failed') };
  const tree = await render(<GroceryScreen />);
  expect(textOf(tree)).toMatch(/Can't reach the server/);
  routes['GET /grocery'] = { items: groceryItems };
  await press(byButton(tree, 'Retry'));
  expect(textOf(tree)).toMatch(/Bananas/);
});

// ---------- meal planner ----------

test('planner loads the current real week, navigates weeks, and generates the grocery list for that week', async () => {
  const monday = startOfWeek(todayISO());
  const sunday = addDays(monday, 6);
  routes = {
    'GET /meal-plans': { meals: [{ id: 1, date: todayISO(), mealType: 'dinner', title: 'Pancakes', recipeId: 5 }] },
    'POST /grocery/generate': { recipes: 1, added: 2, updated: 0, removed: 0, needsReview: 1, skipped: ['Egg'], items: [] },
  };
  const onNavigate = jest.fn();
  const tree = await render(<MealPlannerScreen onNavigate={onNavigate} />);
  expect(requests[0].path).toBe(`/meal-plans?start=${monday}&end=${sunday}`);
  expect(textOf(tree)).toMatch(/Pancakes/);
  expect(textOf(tree)).toMatch(/Nothing planned/);

  await press(byButton(tree, 'Generate Grocery List from Plan'));
  expect(requests.find((r) => r.key === 'POST /grocery/generate').body).toEqual({ start: monday, end: sunday });
  expect(textOf(tree)).toMatch(/2 added, 0 updated\. 1 need you to check the amount\. Already on your list: Egg\./);
  await press(byButton(tree, 'View Grocery List'));
  expect(onNavigate).toHaveBeenCalledWith('grocery');

  await press(byLabel(tree, 'Next week'));
  expect(requests.at(-1).path).toBe(`/meal-plans?start=${addDays(monday, 7)}&end=${addDays(sunday, 7)}`);
});

test('planner shows an error with Retry when the plan cannot load', async () => {
  routes = { 'GET /meal-plans': new TypeError('Network request failed') };
  const tree = await render(<MealPlannerScreen onNavigate={jest.fn()} />);
  expect(textOf(tree)).toMatch(/Can't reach the server/);
  routes['GET /meal-plans'] = { meals: [] };
  await press(byButton(tree, 'Retry'));
  expect(textOf(tree)).toMatch(/Nothing planned/);
});
