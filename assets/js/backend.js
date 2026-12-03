// Capa de datos: Supabase cuando está configurado; modo demostración local si no.

const config = window.LCB_CONFIG || { demoMode: true };

const state = {
  categories: [],
  products: [],
  promotions: [],
  deliveryZones: [],
  settings: {},
  content: {},
  demoMode: true,
  ready: false,
};

let supabase = null;

export function isCloud() {
  return Boolean(supabase);
}

export function isDemo() {
  return state.demoMode;
}

export function getState() {
  return state;
}

export function getClient() {
  return supabase;
}

export function getSetting(key, fallback = "") {
  const value = state.settings[key];
  return value === undefined || value === null || value === "" ? fallback : value;
}

export async function initBackend() {
  if (config.demoMode) {
    const response = await fetch("/assets/data/demo.json", { cache: "no-store" });
    if (!response.ok) throw new Error("No se pudo cargar el catálogo de demostración.");
    const demo = await response.json();
    state.categories = demo.categories || [];
    state.products = demo.products || [];
    state.promotions = demo.promotions || [];
    state.deliveryZones = demo.delivery_zones || [];
    state.settings = demo.settings || {};
    state.content = demo.content || {};
    state.demoMode = true;
    state.ready = true;
    return state;
  }

  const { createClient } = await import("https://esm.sh/@supabase/supabase-js@2");
  supabase = createClient(config.supabaseUrl, config.supabaseAnonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  });
  state.demoMode = false;
  await refreshCatalog();
  state.ready = true;
  return state;
}

export async function refreshCatalog() {
  if (!supabase) return state;
  const [categories, products, promotions, zones, settings, content] = await Promise.all([
    supabase.from("categories").select("*").order("sort_order", { ascending: true }),
    supabase.from("products").select("*").order("featured", { ascending: false }).order("name"),
    supabase.from("promotions").select("*").order("created_at", { ascending: false }),
    supabase.from("delivery_zones").select("*").order("name"),
    supabase.from("settings").select("key,value"),
    supabase.from("site_content").select("key,value"),
  ]);

  const error = [categories, products, promotions, zones, settings, content].find((r) => r.error)?.error;
  if (error) {
    throw new Error(
      `No se pudo leer la base de datos. ¿Ejecutaste supabase/schema.sql y supabase/seed.sql? Detalle: ${error.message}`
    );
  }

  state.categories = categories.data || [];
  state.products = products.data || [];
  state.promotions = promotions.data || [];
  state.deliveryZones = zones.data || [];
  state.settings = Object.fromEntries((settings.data || []).map((row) => [row.key, row.value]));
  state.content = Object.fromEntries((content.data || []).map((row) => [row.key, row.value]));
  return state;
}

export function categoryName(categoryId) {
  return state.categories.find((category) => category.id === categoryId)?.name || "Sin categoría";
}

export function productBySlug(slug) {
  return state.products.find((product) => product.slug === slug);
}

export function productById(id) {
  return state.products.find((product) => product.id === id);
}

// ---------------------------------------------------------------------------
// Pedidos y reservas
// ---------------------------------------------------------------------------
function demoNumber(prefix) {
  const date = new Date().toISOString().slice(0, 10).replaceAll("-", "");
  const random = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `${prefix}-${date}-${random}`;
}

function readDemoOrders() {
  try {
    return JSON.parse(localStorage.getItem("lcb_demo_orders") || "[]");
  } catch {
    return [];
  }
}

function saveDemoOrder(order) {
  const orders = readDemoOrders();
  orders.push(order);
  localStorage.setItem("lcb_demo_orders", JSON.stringify(orders));
}

function normalizeDemoItems(items) {
  return items.map((item) => {
    const product = productById(item.product_id);
    if (!product) throw new Error("Un producto del carrito ya no está disponible.");
    const qty = Number(item.quantity) || 0;
    if (product.track_stock && product.stock < qty) {
      throw new Error(`No hay stock suficiente de ${product.name}.`);
    }
    const unit = Number(product.price_c) || 0;
    return {
      product_id: product.id,
      product_name: product.name,
      size: item.size || null,
      variety: item.variety || null,
      quantity: qty,
      unit_price_c: unit,
      line_total_c: unit * qty,
      notes: item.notes || null,
    };
  });
}

export async function createOrder(payload) {
  if (supabase) {
    const { data, error } = await supabase.rpc("create_order", { p_payload: payload });
    if (error) throw new Error(error.message);
    if (!data?.ok) throw new Error("No se pudo registrar el pedido.");
    return data;
  }

  // Modo demostración: replica las validaciones principales en el navegador.
  if (!payload.items?.length) throw new Error("El carrito está vacío.");
  if (!payload.customer_name?.trim()) throw new Error("Ingresá tu nombre.");
  if (!payload.customer_phone?.trim()) throw new Error("Ingresá tu teléfono.");
  if (payload.delivery_type === "envio" && !payload.address?.trim()) {
    throw new Error("La dirección es obligatoria para envíos.");
  }

  const items = normalizeDemoItems(payload.items);
  const subtotal = items.reduce((sum, item) => sum + item.line_total_c, 0);
  const shipping = payload.delivery_type === "envio" ? Number(getSetting("default_shipping_cost", 0)) : 0;
  const total = subtotal + shipping;
  const orderNumber = demoNumber("LCB");

  items.forEach((item) => {
    const product = productById(item.product_id);
    if (product?.track_stock) product.stock = Math.max(0, product.stock - item.quantity);
  });

  const order = {
    order_number: orderNumber,
    customer_name: payload.customer_name,
    customer_phone: payload.customer_phone,
    items,
    subtotal,
    discount: 0,
    shipping,
    total,
    delivery: payload,
    created_at: new Date().toISOString(),
    demo: true,
  };
  saveDemoOrder(order);

  return {
    ok: true,
    order_number: orderNumber,
    subtotal,
    discount: 0,
    shipping,
    total,
    whatsapp_number: getSetting("whatsapp_number", "5493835402279"),
  };
}

export async function createReservation(payload) {
  if (supabase) {
    const { data, error } = await supabase.rpc("create_reservation", { p_payload: payload });
    if (error) throw new Error(error.message);
    if (!data?.ok) throw new Error("No se pudo registrar la reserva.");
    return data;
  }

  if (!payload.customer_name?.trim()) throw new Error("Ingresá tu nombre.");
  if (!payload.phone?.trim()) throw new Error("Ingresá tu teléfono.");
  if (!payload.product_requested?.trim()) throw new Error("Indicá el producto o tipo de pedido.");
  const number = demoNumber("RES");
  const reservations = JSON.parse(localStorage.getItem("lcb_demo_reservations") || "[]");
  reservations.push({ ...payload, reservation_number: number, created_at: new Date().toISOString() });
  localStorage.setItem("lcb_demo_reservations", JSON.stringify(reservations));
  return {
    ok: true,
    reservation_number: number,
    whatsapp_number: getSetting("whatsapp_number", "5493835402279"),
  };
}

// ---------------------------------------------------------------------------
// Autenticación y administración
// ---------------------------------------------------------------------------
export async function getSession() {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session;
}

export async function signIn(email, password) {
  if (!supabase) throw new Error("El panel requiere conectar Supabase.");
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw new Error(error.message);
  return data.session;
}

export async function signOut() {
  if (supabase) await supabase.auth.signOut();
}

export async function getAdminProfile() {
  if (!supabase) return null;
  const session = await getSession();
  if (!session?.user) return null;
  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", session.user.id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

export async function adminList(table, select = "*", orderBy = "created_at", ascending = false) {
  if (!supabase) throw new Error("El panel requiere conectar Supabase.");
  let query = supabase.from(table).select(select);
  if (orderBy) query = query.order(orderBy, { ascending });
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data || [];
}

export async function adminUpsert(table, row) {
  if (!supabase) throw new Error("El panel requiere conectar Supabase.");
  const payload = { ...row };
  if (payload.id) {
    const { id, ...rest } = payload;
    const { data, error } = await supabase.from(table).update(rest).eq("id", id).select().single();
    if (error) throw new Error(error.message);
    return data;
  }
  delete payload.created_at;
  const { data, error } = await supabase.from(table).insert(payload).select().single();
  if (error) throw new Error(error.message);
  return data;
}

export async function adminUpdate(table, id, patch) {
  if (!supabase) throw new Error("El panel requiere conectar Supabase.");
  const { data, error } = await supabase.from(table).update(patch).eq("id", id).select().single();
  if (error) throw new Error(error.message);
  return data;
}

export async function adminDelete(table, id) {
  if (!supabase) throw new Error("El panel requiere conectar Supabase.");
  const { error } = await supabase.from(table).delete().eq("id", id);
  if (error) throw new Error(error.message);
  return true;
}

export async function saveSetting(key, value) {
  if (!supabase) throw new Error("El panel requiere conectar Supabase.");
  const { error } = await supabase.from("settings").upsert({ key, value }, { onConflict: "key" });
  if (error) throw new Error(error.message);
}

export async function saveContent(key, value) {
  if (!supabase) throw new Error("El panel requiere conectar Supabase.");
  const { error } = await supabase.from("site_content").upsert({ key, value }, { onConflict: "key" });
  if (error) throw new Error(error.message);
}

export async function uploadProductImage(file) {
  if (!supabase) throw new Error("El panel requiere conectar Supabase.");
  if (!file) throw new Error("Elegí una imagen.");
  if (!file.type.startsWith("image/")) throw new Error("El archivo debe ser una imagen.");
  if (file.size > 5 * 1024 * 1024) throw new Error("La imagen no puede superar 5 MB.");
  const clean = file.name.toLowerCase().replace(/[^a-z0-9.]+/g, "-");
  const path = `${Date.now()}-${clean}`;
  const { error } = await supabase.storage.from("product-images").upload(path, file, {
    cacheControl: "3600",
    upsert: false,
  });
  if (error) throw new Error(error.message);
  const { data } = supabase.storage.from("product-images").getPublicUrl(path);
  return data.publicUrl;
}
