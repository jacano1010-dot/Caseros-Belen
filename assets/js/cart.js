// Carrito persistente en localStorage. Funciona igual en demo y en Supabase.

const STORAGE_KEY = "lcb_cart_v1";
const listeners = new Set();

let items = load();

function load() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    return Array.isArray(parsed) ? parsed.filter((item) => item && item.product_id && item.quantity > 0) : [];
  } catch {
    return [];
  }
}

function persist() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
}

function itemKey(productId, size, variety, notes) {
  return [productId, size || "", variety || "", notes || ""].join("::");
}

function snapshot() {
  const subtotal = items.reduce((sum, item) => sum + Number(item.price_c) * Number(item.quantity), 0);
  const count = items.reduce((sum, item) => sum + Number(item.quantity), 0);
  return { items: [...items], subtotal, count };
}

function emit() {
  const value = snapshot();
  listeners.forEach((listener) => listener(value));
}

export function getCart() {
  return snapshot();
}

export function subscribe(listener) {
  listeners.add(listener);
  listener(snapshot());
  return () => listeners.delete(listener);
}

export function addItem(product, { quantity = 1, size = "", variety = "", notes = "" } = {}) {
  const key = itemKey(product.id, size, variety, notes);
  const existing = items.find((item) => item.key === key);
  if (existing) {
    existing.quantity += Number(quantity) || 1;
  } else {
    items.push({
      key,
      product_id: product.id,
      slug: product.slug,
      name: product.name,
      price_c: Number(product.price_c) || 0,
      image_url: product.image_url || "",
      size,
      variety,
      notes,
      quantity: Math.max(1, Number(quantity) || 1),
    });
  }
  persist();
  emit();
}

export function updateQuantity(key, quantity) {
  const item = items.find((entry) => entry.key === key);
  if (!item) return;
  const next = Number(quantity);
  if (!Number.isFinite(next) || next < 1) {
    removeItem(key);
    return;
  }
  item.quantity = Math.min(99, Math.floor(next));
  persist();
  emit();
}

export function removeItem(key) {
  items = items.filter((item) => item.key !== key);
  persist();
  emit();
}

export function clearCart() {
  items = [];
  persist();
  emit();
}

export function replaceItems(nextItems) {
  items = Array.isArray(nextItems) ? nextItems : [];
  persist();
  emit();
}
