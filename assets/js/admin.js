// Panel administrativo de Los Caseros de Belén.
// Requiere Supabase Auth + RLS. En modo demo permite una vista previa de solo lectura.

import {
  initBackend,
  isDemo,
  getState,
  refreshCatalog,
  getSession,
  signIn,
  signOut,
  getAdminProfile,
  adminList,
  adminUpsert,
  adminUpdate,
  adminDelete,
  saveSetting,
  saveContent,
  uploadProductImage,
} from "./backend.js";
import {
  $,
  $$,
  escapeHtml,
  money,
  formatDate,
  todayISO,
  downloadCsv,
  toast,
  slugify,
  debounce,
  waLink,
} from "./utils.js";

const state = getState();
const data = {
  orders: [],
  orderItems: [],
  customers: [],
  reservations: [],
  promotions: [],
  payments: [],
  expenses: [],
};
let currentSection = "dashboard";
let demoPreview = false;
let activeModal = null;
let filters = { products: "", orders: "", customers: "", reservations: "", orderStatus: "todos" };

const SECTION_META = {
  dashboard: ["Inicio", "Resumen del negocio"],
  products: ["Productos", "Catálogo, precios y stock"],
  orders: ["Pedidos", "Gestión y estados"],
  customers: ["Clientes", "Historial y contacto"],
  reservations: ["Reservas", "Pedidos personalizados"],
  promotions: ["Promociones", "Ofertas, combos y cupones"],
  delivery: ["Entregas", "Zonas, costos y horarios"],
  reports: ["Reportes", "Estadísticas y exportación"],
  settings: ["Configuración", "Datos del negocio y contenido"],
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function truthy(value) {
  return value === true || value === "true" || value === 1 || value === "1";
}

function settingValue(key, fallback = "") {
  const value = state.settings?.[key];
  return value === undefined || value === null || value === "" ? fallback : value;
}

function splitList(value) {
  return String(value || "")
    .split(/[,\n]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function localISO(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function dateTime(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return new Intl.DateTimeFormat("es-AR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function dateOnly(value) {
  if (!value) return "—";
  return String(value).slice(0, 10);
}

function statusPill(status) {
  const key = String(status || "pendiente").toLowerCase().replace(/\s+/g, "-");
  return `<span class="pill pill--${escapeHtml(key)}">${escapeHtml(status || "pendiente")}</span>`;
}

function activePill(active) {
  return active
    ? '<span class="pill pill--activo">Activo</span>'
    : '<span class="pill pill--inactivo">Inactivo</span>';
}

function customerForOrder(order) {
  return data.customers.find((customer) => customer.id === order.customer_id) || null;
}

function orderForItem(item) {
  return data.orders.find((order) => order.id === item.order_id) || null;
}

function validOrders() {
  return data.orders.filter((order) => order.status !== "cancelado");
}

function sumTotals(orders) {
  return orders.reduce((sum, order) => sum + Number(order.total_c || 0), 0);
}

function ordersSince(date) {
  return validOrders().filter((order) => new Date(order.created_at) >= date);
}

function startOfDay(offsetDays = 0) {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() + offsetDays);
  return date;
}

function startOfWeek() {
  const date = startOfDay();
  const day = date.getDay();
  date.setDate(date.getDate() - (day === 0 ? 6 : day - 1));
  return date;
}

function startOfMonth() {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(1);
  return date;
}

function assertWritable() {
  if (demoPreview) {
    toast("Vista previa demo: conectá Supabase para guardar cambios.", "warning");
    return false;
  }
  return true;
}

async function reloadAndRender() {
  try {
    await loadData();
    renderSection(currentSection);
    updateCounts();
  } catch (error) {
    toast(error.message || "No se pudieron actualizar los datos.", "error");
  }
}

// ---------------------------------------------------------------------------
// Modales
// ---------------------------------------------------------------------------
function closeModal() {
  if (!activeModal) return;
  const node = activeModal;
  activeModal = null;
  node.classList.remove("is-open");
  setTimeout(() => node.remove(), 200);
  document.body.classList.remove("no-scroll");
}

function showModal({ title, subtitle = "", body = "", footer = "", wide = false }) {
  closeModal();
  const node = document.createElement("div");
  node.className = "modal";
  node.setAttribute("role", "dialog");
  node.setAttribute("aria-modal", "true");
  node.setAttribute("aria-label", title);
  node.innerHTML = `
    <div class="modal__backdrop" data-modal-close></div>
    <div class="modal__panel ${wide ? "modal__panel--wide" : ""}">
      <button class="modal__close" type="button" data-modal-close aria-label="Cerrar">×</button>
      <p class="eyebrow"><span></span> PANEL ADMINISTRATIVO</p>
      <h2 class="modal__title">${escapeHtml(title)}</h2>
      ${subtitle ? `<p class="modal__lead">${escapeHtml(subtitle)}</p>` : ""}
      <div style="margin-top:18px;">${body}</div>
      ${footer ? `<div style="margin-top:20px;display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap;">${footer}</div>` : ""}
    </div>`;
  document.getElementById("modalHost").appendChild(node);
  requestAnimationFrame(() => node.classList.add("is-open"));
  node.querySelectorAll("[data-modal-close]").forEach((el) => el.addEventListener("click", closeModal));
  document.body.classList.add("no-scroll");
  activeModal = node;
  return node;
}

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && activeModal) closeModal();
});

// ---------------------------------------------------------------------------
// Arranque / autenticación
// ---------------------------------------------------------------------------
function showBoot() {
  $("#adminBoot").hidden = false;
  $("#adminLogin").hidden = true;
  $("#adminSetup").hidden = true;
  $("#adminApp").hidden = true;
}

function showLogin(message = "") {
  $("#adminBoot").hidden = true;
  $("#adminLogin").hidden = false;
  $("#adminSetup").hidden = true;
  $("#adminApp").hidden = true;
  if (message) $("#loginStatus").textContent = message;
}

function showSetup() {
  $("#adminBoot").hidden = true;
  $("#adminLogin").hidden = true;
  $("#adminSetup").hidden = false;
  $("#adminApp").hidden = true;
}

function showApp() {
  $("#adminBoot").hidden = true;
  $("#adminLogin").hidden = true;
  $("#adminSetup").hidden = true;
  $("#adminApp").hidden = false;
}

async function boot() {
  showBoot();
  try {
    await initBackend();
  } catch (error) {
    console.error(error);
    showLogin("No se pudo cargar la configuración. Revisá la conexión con Supabase.");
    return;
  }

  if (isDemo()) {
    showSetup();
    bindSetup();
    return;
  }

  const session = await getSession();
  if (!session) {
    showLogin();
    bindLogin();
    return;
  }

  await enterApp(session, false);
}

function bindSetup() {
  $("#retryConfigBtn")?.addEventListener("click", () => location.reload());
  $("#demoPreviewBtn")?.addEventListener("click", () => {
    demoPreview = true;
    enterApp(null, true);
  });
}

function bindLogin() {
  const form = $("#loginForm");
  if (!form || form.dataset.bound === "1") return;
  form.dataset.bound = "1";
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const submit = $("#loginSubmit");
    const status = $("#loginStatus");
    const email = form.elements.email.value.trim();
    const password = form.elements.password.value;
    if (!email || !password) {
      status.textContent = "Completá email y contraseña.";
      return;
    }
    status.textContent = "";
    submit.disabled = true;
    submit.textContent = "Ingresando…";
    try {
      const session = await signIn(email, password);
      const profile = await getAdminProfile();
      if (!profile || profile.role !== "admin") {
        await signOut();
        status.textContent = "Ese usuario no es administrador. Ejecutá public.promote_to_admin('" + email + "') en Supabase.";
        return;
      }
      await enterApp(session, false);
    } catch (error) {
      status.textContent = error.message || "No se pudo iniciar sesión.";
    } finally {
      submit.disabled = false;
      submit.textContent = "Ingresar";
    }
  });
}

async function enterApp(session, preview) {
  demoPreview = preview;
  if (preview) {
    showApp();
    $("#demoRibbon").hidden = false;
    $("#adminEmail").textContent = "Vista previa demo";
    $("#logoutBtn").textContent = "Salir de la vista previa";
    $("#logoutBtn").onclick = () => {
      demoPreview = false;
      location.reload();
    };
  } else {
    const profile = await getAdminProfile();
    if (!profile || profile.role !== "admin") {
      await signOut();
      showLogin("Tu usuario no tiene permisos de administrador.");
      return;
    }
    showApp();
    $("#demoRibbon").hidden = true;
    $("#adminEmail").textContent = profile.email || session?.user?.email || "Administrador";
    $("#logoutBtn").textContent = "Cerrar sesión";
    $("#logoutBtn").onclick = async () => {
      await signOut();
      location.reload();
    };
  }

  bindShell();
  try {
    await loadData();
    renderSection("dashboard");
    updateCounts();
  } catch (error) {
    console.error(error);
    $("#adminView").innerHTML = `
      <div class="empty-state">
        <h3>No se pudieron cargar los datos</h3>
        <p>${escapeHtml(error.message || "Revisá las políticas RLS y las variables de entorno.")}</p>
      </div>`;
  }
}

function bindShell() {
  const nav = $("#sidebarNav");
  if (nav && nav.dataset.bound !== "1") {
    nav.dataset.bound = "1";
    nav.addEventListener("click", (event) => {
      const button = event.target.closest("[data-section]");
      if (!button) return;
      setSection(button.dataset.section);
    });
  }

  const refresh = $("#refreshBtn");
  if (refresh && refresh.dataset.bound !== "1") {
    refresh.dataset.bound = "1";
    refresh.addEventListener("click", () => reloadAndRender());
  }

  const view = $("#adminView");
  if (view && view.dataset.bound !== "1") {
    view.dataset.bound = "1";
    view.addEventListener("click", handleViewClick);
    view.addEventListener(
      "input",
      debounce((event) => {
        if (event.target.id === "adminProductSearch") {
          filters.products = event.target.value;
          renderSection("products");
        } else if (event.target.id === "adminOrderSearch") {
          filters.orders = event.target.value;
          renderSection("orders");
        } else if (event.target.id === "adminCustomerSearch") {
          filters.customers = event.target.value;
          renderSection("customers");
        } else if (event.target.id === "adminReservationSearch") {
          filters.reservations = event.target.value;
          renderSection("reservations");
        }
      }, 180)
    );
    view.addEventListener("change", (event) => {
      if (event.target.id === "adminOrderStatusFilter") {
        filters.orderStatus = event.target.value;
        renderSection("orders");
      }
      if (event.target.id === "reportPeriod") renderSection("reports");
    });
  }
}

function setSection(section) {
  currentSection = section;
  $$("#sidebarNav [data-section]").forEach((button) => {
    button.classList.toggle("is-active", button.dataset.section === section);
  });
  renderSection(section);
}

function updateCounts() {
  const pendingOrders = data.orders.filter((order) => order.status === "pendiente").length;
  const pendingReservations = data.reservations.filter((reservation) => reservation.status === "pendiente").length;
  const ordersCount = $("#countOrders");
  const reservationsCount = $("#countReservations");
  if (ordersCount) {
    ordersCount.textContent = String(pendingOrders);
    ordersCount.hidden = pendingOrders === 0;
  }
  if (reservationsCount) {
    reservationsCount.textContent = String(pendingReservations);
    reservationsCount.hidden = pendingReservations === 0;
  }
}

// ---------------------------------------------------------------------------
// Datos
// ---------------------------------------------------------------------------
async function loadData() {
  if (demoPreview) {
    seedPreviewData();
    return;
  }

  await refreshCatalog();
  const [orders, orderItems, customers, reservations, promotions, zones, payments, expenses] =
    await Promise.all([
      adminList("orders", "*", "created_at", false),
      adminList("order_items", "*", "created_at", false),
      adminList("customers", "*", "created_at", false),
      adminList("reservations", "*", "created_at", false),
      adminList("promotions", "*", "created_at", false),
      adminList("delivery_zones", "*", "name", true),
      adminList("payments", "*", "created_at", false),
      adminList("expenses", "*", "expense_date", false),
    ]);

  data.orders = orders;
  data.orderItems = orderItems;
  data.customers = customers;
  data.reservations = reservations;
  data.promotions = promotions;
  data.expenses = expenses;
  state.deliveryZones = zones;
}

function seedPreviewData() {
  let demoOrders = [];
  let demoReservations = [];
  try {
    demoOrders = JSON.parse(localStorage.getItem("lcb_demo_orders") || "[]");
  } catch {
    demoOrders = [];
  }
  try {
    demoReservations = JSON.parse(localStorage.getItem("lcb_demo_reservations") || "[]");
  } catch {
    demoReservations = [];
  }

  const customerMap = new Map();
  const orders = [];
  const items = [];
  const payments = [];

  demoOrders.forEach((demoOrder, index) => {
    const id = `demo-order-${index}`;
    const phone = demoOrder.customer_phone || demoOrder.delivery?.customer_phone || "—";
    let customer = customerMap.get(phone);
    if (!customer) {
      customer = {
        id: `demo-customer-${customerMap.size}`,
        name: demoOrder.customer_name,
        phone,
        email: demoOrder.delivery?.customer_email || "",
        address: demoOrder.delivery?.address || "",
        created_at: demoOrder.created_at,
      };
      customerMap.set(phone, customer);
    }
    orders.push({
      id,
      order_number: demoOrder.order_number,
      customer_id: customer.id,
      customer_name: demoOrder.customer_name,
      customer_phone: phone,
      status: "pendiente",
      delivery_type: demoOrder.delivery?.delivery_type || "retiro",
      address: demoOrder.delivery?.address || null,
      delivery_date: demoOrder.delivery?.delivery_date || null,
      delivery_time: demoOrder.delivery?.delivery_time || null,
      subtotal_c: demoOrder.subtotal || 0,
      discount_c: demoOrder.discount || 0,
      shipping_cost_c: demoOrder.shipping || 0,
      total_c: demoOrder.total || 0,
      coupon_code: demoOrder.delivery?.coupon || null,
      notes: demoOrder.delivery?.notes || null,
      created_at: demoOrder.created_at,
    });
    (demoOrder.items || []).forEach((item, itemIndex) => {
      items.push({
        id: `${id}-item-${itemIndex}`,
        order_id: id,
        product_id: item.product_id,
        product_name: item.product_name,
        size: item.size,
        variety: item.variety,
        quantity: item.quantity,
        unit_price_c: item.unit_price_c,
        line_total_c: item.line_total_c,
        notes: item.notes,
      });
    });
    payments.push({
      id: `demo-payment-${index}`,
      order_id: id,
      method: demoOrder.delivery?.payment_method || "consultar",
      amount_c: demoOrder.total || 0,
      status: "pendiente",
    });
  });

  const reservations = demoReservations.map((reservation, index) => ({
    id: `demo-reservation-${index}`,
    reservation_number: reservation.reservation_number,
    customer_name: reservation.customer_name,
    phone: reservation.phone,
    product_requested: reservation.product_requested,
    event_date: reservation.event_date,
    people_count: reservation.people_count,
    size: reservation.size,
    flavor: reservation.flavor,
    decoration: reservation.decoration,
    description: reservation.description,
    estimated_budget_c: reservation.estimated_budget,
    deposit_c: reservation.deposit,
    deposit_status: "pendiente",
    status: "pendiente",
    admin_notes: "",
    created_at: reservation.created_at,
  }));

  data.orders = orders;
  data.orderItems = items;
  data.customers = [...customerMap.values()];
  data.reservations = reservations;
  data.payments = payments;
  data.promotions = [];
  data.expenses = [];
}

// ---------------------------------------------------------------------------
// Router de secciones
// ---------------------------------------------------------------------------
function renderSection(section) {
  const meta = SECTION_META[section] || SECTION_META.dashboard;
  $("#sectionTitle").textContent = meta[0];
  $("#sectionSubtitle").textContent = meta[1];
  const view = $("#adminView");

  if (section === "products") view.innerHTML = renderProducts();
  else if (section === "orders") view.innerHTML = renderOrders();
  else if (section === "customers") view.innerHTML = renderCustomers();
  else if (section === "reservations") view.innerHTML = renderReservations();
  else if (section === "promotions") view.innerHTML = renderPromotions();
  else if (section === "delivery") view.innerHTML = renderDelivery();
  else if (section === "reports") view.innerHTML = renderReports();
  else if (section === "settings") view.innerHTML = renderSettings();
  else view.innerHTML = renderDashboard();
}

// ---------------------------------------------------------------------------
// Dashboard
// ---------------------------------------------------------------------------
function renderDashboard() {
  const today = ordersSince(startOfDay()).length;
  const week = ordersSince(startOfWeek()).length;
  const month = ordersSince(startOfMonth()).length;
  const revenueToday = sumTotals(ordersSince(startOfDay()));
  const revenueWeek = sumTotals(ordersSince(startOfWeek()));
  const revenueMonth = sumTotals(ordersSince(startOfMonth()));
  const pendingOrders = data.orders.filter((order) => order.status === "pendiente").length;
  const confirmedOrders = data.orders.filter((order) => ["confirmado", "preparando", "listo"].includes(order.status)).length;
  const pendingReservations = data.reservations.filter((reservation) => reservation.status === "pendiente").length;
  const threshold = Number(settingValue("low_stock_threshold", 5)) || 5;
  const lowStock = (state.products || []).filter(
    (product) => product.track_stock && Number(product.stock) <= threshold
  );
  const recent = [...data.orders].sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).slice(0, 6);
  const top = topProducts(30).slice(0, 5);
  const maxTop = Math.max(1, ...top.map((item) => item.quantity));

  return `
    <div class="admin-grid">
      <article class="metric-card metric-card--accent">
        <p class="metric-label">Ventas del mes</p>
        <p class="metric-value">${money(revenueMonth)}</p>
        <p class="metric-foot">${month} pedido${month === 1 ? "" : "s"} registrados</p>
      </article>
      <article class="metric-card">
        <p class="metric-label">Ventas de hoy</p>
        <p class="metric-value">${money(revenueToday)}</p>
        <p class="metric-foot">${today} pedido${today === 1 ? "" : "s"} hoy</p>
      </article>
      <article class="metric-card">
        <p class="metric-label">Esta semana</p>
        <p class="metric-value">${money(revenueWeek)}</p>
        <p class="metric-foot">${week} pedido${week === 1 ? "" : "s"}</p>
      </article>
      <article class="metric-card">
        <p class="metric-label">Pedidos pendientes</p>
        <p class="metric-value">${pendingOrders}</p>
        <p class="metric-foot">${confirmedOrders} confirmados / en preparación</p>
      </article>
      <article class="metric-card">
        <p class="metric-label">Reservas pendientes</p>
        <p class="metric-value">${pendingReservations}</p>
        <p class="metric-foot">Pedidos personalizados por revisar</p>
      </article>
      <article class="metric-card">
        <p class="metric-label">Stock bajo</p>
        <p class="metric-value">${lowStock.length}</p>
        <p class="metric-foot">Umbral configurado: ${threshold} unidades</p>
      </article>
      <article class="metric-card">
        <p class="metric-label">Ticket promedio</p>
        <p class="metric-value">${money(month ? revenueMonth / month : 0)}</p>
        <p class="metric-foot">Sobre pedidos del mes</p>
      </article>
      <article class="metric-card">
        <p class="metric-label">Ganancia estimada</p>
        <p class="metric-value">${money(estimatedProfit(validOrders()))}</p>
        <p class="metric-foot">Ventas menos costos cargados</p>
      </article>
    </div>

    <div class="report-grid">
      <section class="panel" style="margin-top:0;">
        <div class="panel-head">
          <div><h2>Últimos pedidos</h2><p>Los más recientes del sistema</p></div>
          <button class="button button-ghost button-sm" type="button" data-action="go-orders">Ver todos</button>
        </div>
        <div class="panel-body panel-body--flush">
          ${recent.length ? `<div class="table-wrap"><table class="admin-table">
            <thead><tr><th>Pedido</th><th>Cliente</th><th>Total</th><th>Estado</th></tr></thead>
            <tbody>${recent
              .map(
                (order) => `<tr>
                  <td class="cell-strong">${escapeHtml(order.order_number)}<br><span class="cell-muted" style="font-weight:400;font-size:10px;">${escapeHtml(dateTime(order.created_at))}</span></td>
                  <td>${escapeHtml(order.customer_name)}<br><span class="cell-muted" style="font-size:10px;">${escapeHtml(order.customer_phone)}</span></td>
                  <td class="cell-money">${money(order.total_c)}</td>
                  <td>${statusPill(order.status)}</td>
                </tr>`
              )
              .join("")}</tbody>
          </table></div>` : '<div class="table-empty">Todavía no hay pedidos registrados.</div>'}
        </div>
      </section>

      <section class="panel" style="margin-top:0;">
        <div class="panel-head">
          <div><h2>Productos más vendidos</h2><p>Últimos 30 días</p></div>
        </div>
        <div class="panel-body">
          ${top.length
            ? `<div class="bar-list">${top
                .map(
                  (item) => `<div class="bar-item">
                    <span class="bar-label">${escapeHtml(item.name)}</span>
                    <span class="bar-value">${item.quantity} u. · ${money(item.revenue)}</span>
                    <span class="bar-track"><span class="bar-fill" style="width:${Math.round((item.quantity / maxTop) * 100)}%"></span></span>
                  </div>`
                )
                .join("")}</div>`
            : '<div class="table-empty">Aún no hay ventas para calcular.</div>'}
        </div>
      </section>
    </div>

    <section class="panel">
      <div class="panel-head">
        <div><h2>Stock bajo</h2><p>Productos en o por debajo del umbral configurado</p></div>
        <button class="button button-ghost button-sm" type="button" data-action="go-products">Gestionar productos</button>
      </div>
      <div class="panel-body">
        ${lowStock.length
          ? `<div class="alert-list">${lowStock
              .map(
                (product) => `<div class="alert-item">
                  <span><strong>${escapeHtml(product.name)}</strong> — quedan ${Number(product.stock)} unidades</span>
                  <button class="button button-light button-sm" type="button" data-action="edit-product" data-id="${escapeHtml(product.id)}">Editar stock</button>
                </div>`
              )
              .join("")}</div>`
          : '<div class="hint-box">Sin alertas de stock. Todos los productos con control de stock están por encima del umbral.</div>'}
      </div>
    </section>

    ${
      data.orders.some((order) => order.status === "pendiente")
        ? `<section class="panel">
            <div class="panel-head"><div><h2>Pedidos pendientes de confirmación</h2><p>Revisá y cambiá el estado desde Pedidos</p></div></div>
            <div class="panel-body"><div class="alert-list">
              ${data.orders
                .filter((order) => order.status === "pendiente")
                .slice(0, 4)
                .map(
                  (order) => `<div class="alert-item" style="background:#f7efdd;">
                    <span><strong>${escapeHtml(order.order_number)}</strong> — ${escapeHtml(order.customer_name)} · ${money(order.total_c)}</span>
                    <button class="button button-light button-sm" type="button" data-action="view-order" data-id="${escapeHtml(order.id)}">Revisar</button>
                  </div>`
                )
                .join("")}
            </div></div>
          </section>`
        : ""
    }
  `;
}

function topProducts(days = 30) {
  const since = startOfDay(-days);
  const validIds = new Set(
    validOrders()
      .filter((order) => new Date(order.created_at) >= since)
      .map((order) => order.id)
  );
  const map = new Map();
  data.orderItems
    .filter((item) => validIds.has(item.order_id))
    .forEach((item) => {
      const key = item.product_name || "Producto";
      const entry = map.get(key) || { name: key, quantity: 0, revenue: 0 };
      entry.quantity += Number(item.quantity) || 0;
      entry.revenue += Number(item.line_total_c) || 0;
      map.set(key, entry);
    });
  return [...map.values()].sort((a, b) => b.quantity - a.quantity);
}

function estimatedProfit(orders) {
  const validIds = new Set(orders.map((order) => order.id));
  let cost = 0;
  data.orderItems
    .filter((item) => validIds.has(item.order_id))
    .forEach((item) => {
      const product = (state.products || []).find((entry) => entry.id === item.product_id);
      cost += Number(product?.cost_c || 0) * Number(item.quantity || 0);
    });
  return sumTotals(orders) - cost;
}

// ---------------------------------------------------------------------------
// Productos
// ---------------------------------------------------------------------------
function renderProducts() {
  const term = filters.products.trim().toLowerCase();
  const categories = state.categories || [];
  const products = (state.products || [])
    .filter((product) => {
      if (!term) return true;
      return [product.name, product.slug, product.description, categoryNameFor(product.category_id)]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(term);
    })
    .sort((a, b) => String(a.name).localeCompare(String(b.name), "es"));

  return `
    <div class="admin-toolbar">
      <input class="input search" id="adminProductSearch" type="search" value="${escapeHtml(filters.products)}" placeholder="Buscar producto o categoría…" aria-label="Buscar producto">
      <div class="spacer"></div>
      <button class="button button-ghost" type="button" data-action="manage-categories">Categorías</button>
      <button class="button button-dark" type="button" data-action="new-product">+ Nuevo producto</button>
    </div>

    <section class="panel" style="margin-top:0;">
      <div class="panel-head">
        <div><h2>Catálogo (${products.length})</h2><p>Precios, stock, disponibilidad y fotografías</p></div>
      </div>
      <div class="panel-body panel-body--flush">
        ${products.length
          ? `<div class="table-wrap"><table class="admin-table">
              <thead><tr><th>Producto</th><th>Categoría</th><th>Precio</th><th>Costo</th><th>Stock</th><th>Estado</th><th></th></tr></thead>
              <tbody>${products
                .map(
                  (product) => `<tr>
                    <td>
                      <div style="display:flex;align-items:center;gap:10px;">
                        <img class="thumb" src="${escapeHtml(product.image_url || "")}" alt="" onerror="this.style.visibility='hidden'">
                        <div>
                          <span class="cell-strong">${escapeHtml(product.name)}</span>
                          <div class="cell-muted" style="font-size:10px;">/p/${escapeHtml(product.slug)}</div>
                        </div>
                      </div>
                    </td>
                    <td class="cell-muted">${escapeHtml(categoryNameFor(product.category_id))}</td>
                    <td class="cell-money">${money(product.price_c)}</td>
                    <td class="cell-muted">${money(product.cost_c)}</td>
                    <td>${product.track_stock ? `<span class="${Number(product.stock) <= (Number(settingValue("low_stock_threshold", 5)) || 5) ? "cell-strong" : ""}">${Number(product.stock)}</span>` : '<span class="cell-muted">Por encargo</span>'}</td>
                    <td>${activePill(product.available)}${product.featured ? ' <span class="pill pill--confirmado">Destacado</span>' : ""}</td>
                    <td>
                      <div class="table-actions">
                        <button class="button button-light" type="button" data-action="edit-product" data-id="${escapeHtml(product.id)}">Editar</button>
                        <button class="button button-ghost" type="button" data-action="delete-product" data-id="${escapeHtml(product.id)}">Eliminar</button>
                      </div>
                    </td>
                  </tr>`
                )
                .join("")}</tbody>
            </table></div>`
          : '<div class="table-empty">No hay productos que coincidan con la búsqueda.</div>'}
      </div>
    </section>

    <div class="hint-box" style="margin-top:16px;">
      Los productos con “control de stock” se descuentan automáticamente al registrar un pedido. Si desactivás ese control, el producto se toma como hecho por encargo.
    </div>`;
}

function categoryNameFor(id) {
  return (state.categories || []).find((category) => category.id === id)?.name || "Sin categoría";
}

function openProductForm(product = null) {
  const categories = state.categories || [];
  const categoryOptions = categories
    .map((category) => `<option value="${escapeHtml(category.id)}" ${product?.category_id === category.id ? "selected" : ""}>${escapeHtml(category.name)}</option>`)
    .join("");

  const node = showModal({
    title: product ? "Editar producto" : "Nuevo producto",
    subtitle: "Los cambios se publican en la tienda y en el catálogo dinámico.",
    wide: true,
    body: `
      <form class="admin-form" id="productForm" novalidate>
        <div class="admin-form-grid">
          <label class="field"><span>Nombre *</span><input name="name" required value="${escapeHtml(product?.name || "")}" placeholder="Ej: Budín de limón"></label>
          <label class="field"><span>Slug / URL</span><input name="slug" value="${escapeHtml(product?.slug || "")}" placeholder="Se genera automáticamente"></label>
          <label class="field field--full"><span>Descripción</span><textarea name="description" rows="3" placeholder="Descripción para la tienda">${escapeHtml(product?.description || "")}</textarea></label>
          <label class="field"><span>Categoría</span><select name="category_id"><option value="">Sin categoría</option>${categoryOptions}</select></label>
          <label class="field"><span>Tiempo de preparación</span><input name="prep_time" value="${escapeHtml(product?.prep_time || "")}" placeholder="Ej: 24 hs"></label>
          <label class="field"><span>Precio de venta (ARS) *</span><input name="price_c" type="number" min="0" step="0.01" required value="${product?.price_c ?? 0}"></label>
          <label class="field"><span>Costo de elaboración (ARS)</span><input name="cost_c" type="number" min="0" step="0.01" value="${product?.cost_c ?? 0}"></label>
          <label class="field"><span>Stock</span><input name="stock" type="number" min="0" step="1" value="${product?.stock ?? 0}"></label>
          <label class="field"><span>Tamaños (separados por coma)</span><input name="sizes" value="${escapeHtml((product?.sizes || []).join(", "))}" placeholder="chico, grande"></label>
          <label class="field field--full"><span>Variedades / sabores (separados por coma)</span><input name="varieties" value="${escapeHtml((product?.varieties || []).join(", "))}" placeholder="limón, vainilla, marmolado"></label>
          <label class="field field--full"><span>Ingredientes</span><textarea name="ingredients" rows="2">${escapeHtml(product?.ingredients || "")}</textarea></label>
          <label class="field field--full"><span>Alérgenos</span><textarea name="allergens" rows="2">${escapeHtml(product?.allergens || "")}</textarea></label>
          <label class="field field--full"><span>Fotografía principal (URL)</span><input name="image_url" id="productImageUrl" value="${escapeHtml(product?.image_url || "")}" placeholder="https://…"></label>
          <label class="field field--full"><span>Subir fotografía (máx. 5 MB)</span><input type="file" name="image_file" id="productImageFile" accept="image/*"></label>
          <label class="field field--full"><span>Galería adicional (una URL por línea)</span><textarea name="images" rows="2">${escapeHtml((product?.images || []).join("\n"))}</textarea></label>
        </div>
        <div class="admin-form-grid admin-form-grid--3">
          <label class="check-field"><input type="checkbox" name="track_stock" ${product?.track_stock !== false ? "checked" : ""}> Controlar stock automáticamente</label>
          <label class="check-field"><input type="checkbox" name="available" ${product?.available !== false ? "checked" : ""}> Visible en la tienda</label>
          <label class="check-field"><input type="checkbox" name="featured" ${product?.featured ? "checked" : ""}> Producto destacado</label>
          <label class="check-field"><input type="checkbox" name="is_custom" ${product?.is_custom ? "checked" : ""}> Acepta personalización</label>
        </div>
        <div class="admin-form-actions">
          <button class="button button-ghost" type="button" data-modal-close>Cancelar</button>
          <button class="button button-dark" type="submit">${product ? "Guardar cambios" : "Crear producto"}</button>
        </div>
      </form>`,
  });

  node.querySelectorAll("[data-modal-close]").forEach((el) => el.addEventListener("click", closeModal));

  const fileInput = $("#productImageFile", node);
  const urlInput = $("#productImageUrl", node);
  fileInput?.addEventListener("change", async () => {
    if (!assertWritable()) {
      fileInput.value = "";
      return;
    }
    const file = fileInput.files?.[0];
    if (!file) return;
    try {
      fileInput.disabled = true;
      const url = await uploadProductImage(file);
      urlInput.value = url;
      toast("Imagen subida. Guardá el producto para publicarla.");
    } catch (error) {
      toast(error.message || "No se pudo subir la imagen.", "error");
    } finally {
      fileInput.disabled = false;
    }
  });

  $("#productForm", node).addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!assertWritable()) return;
    const form = event.currentTarget;
    const name = form.elements.name.value.trim();
    if (!name) {
      toast("El nombre es obligatorio.", "warning");
      return;
    }
    const slug = slugify(form.elements.slug.value.trim() || name);
    const payload = {
      name,
      slug,
      description: form.elements.description.value.trim(),
      category_id: form.elements.category_id.value || null,
      price_c: Number(form.elements.price_c.value) || 0,
      cost_c: Number(form.elements.cost_c.value) || 0,
      stock: Math.max(0, Math.floor(Number(form.elements.stock.value) || 0)),
      sizes: splitList(form.elements.sizes.value),
      varieties: splitList(form.elements.varieties.value),
      ingredients: form.elements.ingredients.value.trim() || null,
      allergens: form.elements.allergens.value.trim() || null,
      prep_time: form.elements.prep_time.value.trim() || null,
      image_url: form.elements.image_url.value.trim() || null,
      images: splitList(form.elements.images.value),
      track_stock: form.elements.track_stock.checked,
      available: form.elements.available.checked,
      featured: form.elements.featured.checked,
      is_custom: form.elements.is_custom.checked,
    };
    if (product?.id) payload.id = product.id;

    const submit = form.querySelector('button[type="submit"]');
    submit.disabled = true;
    submit.textContent = "Guardando…";
    try {
      await adminUpsert("products", payload);
      closeModal();
      toast(product ? "Producto actualizado." : "Producto creado.");
      await reloadAndRender();
    } catch (error) {
      toast(error.message || "No se pudo guardar el producto.", "error");
      submit.disabled = false;
      submit.textContent = product ? "Guardar cambios" : "Crear producto";
    }
  });
}

function openCategoriesManager() {
  const categories = [...(state.categories || [])].sort((a, b) => Number(a.sort_order) - Number(b.sort_order));

  const node = showModal({
    title: "Categorías",
    subtitle: "Organizá el catálogo. El slug se usa en la URL /c/slug.",
    wide: true,
    body: `
      <form class="admin-form" id="categoryForm" novalidate>
        <div class="admin-form-grid admin-form-grid--3">
          <label class="field"><span>Nombre *</span><input name="name" required placeholder="Ej: Budines"></label>
          <label class="field"><span>Slug</span><input name="slug" placeholder="budines"></label>
          <label class="field"><span>Orden</span><input name="sort_order" type="number" step="1" value="0"></label>
          <label class="field field--full"><span>Descripción</span><input name="description" placeholder="Texto breve para la categoría"></label>
          <label class="check-field"><input type="checkbox" name="active" checked> Categoría activa</label>
        </div>
        <input type="hidden" name="id">
        <div class="admin-form-actions">
          <button class="button button-ghost" type="button" id="categoryReset">Limpiar</button>
          <button class="button button-dark" type="submit">Guardar categoría</button>
        </div>
      </form>
      <div class="table-wrap" style="margin-top:18px;">
        <table class="admin-table">
          <thead><tr><th>Nombre</th><th>Slug</th><th>Orden</th><th>Estado</th><th></th></tr></thead>
          <tbody>
            ${categories
              .map(
                (category) => `<tr>
                  <td class="cell-strong">${escapeHtml(category.name)}</td>
                  <td class="cell-muted">${escapeHtml(category.slug)}</td>
                  <td>${Number(category.sort_order) || 0}</td>
                  <td>${activePill(category.active)}</td>
                  <td><div class="table-actions">
                    <button class="button button-light" type="button" data-edit-category="${escapeHtml(category.id)}">Editar</button>
                    <button class="button button-ghost" type="button" data-delete-category="${escapeHtml(category.id)}">Eliminar</button>
                  </div></td>
                </tr>`
              )
              .join("")}
          </tbody>
        </table>
      </div>`,
  });

  node.querySelectorAll("[data-modal-close]").forEach((el) => el.addEventListener("click", closeModal));
  const form = $("#categoryForm", node);

  function fill(category) {
    form.elements.id.value = category?.id || "";
    form.elements.name.value = category?.name || "";
    form.elements.slug.value = category?.slug || "";
    form.elements.description.value = category?.description || "";
    form.elements.sort_order.value = category?.sort_order ?? 0;
    form.elements.active.checked = category?.active !== false;
  }

  $("#categoryReset", node).addEventListener("click", () => fill(null));

  node.querySelectorAll("[data-edit-category]").forEach((button) => {
    button.addEventListener("click", () => {
      const category = categories.find((entry) => entry.id === button.dataset.editCategory);
      fill(category);
      form.elements.name.focus();
    });
  });

  node.querySelectorAll("[data-delete-category]").forEach((button) => {
    button.addEventListener("click", async () => {
      if (!assertWritable()) return;
      if (!window.confirm("¿Eliminar esta categoría? Los productos quedarán sin categoría.")) return;
      try {
        await adminDelete("categories", button.dataset.deleteCategory);
        toast("Categoría eliminada.");
        closeModal();
        await reloadAndRender();
      } catch (error) {
        toast(error.message || "No se pudo eliminar la categoría.", "error");
      }
    });
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!assertWritable()) return;
    const name = form.elements.name.value.trim();
    if (!name) {
      toast("El nombre de la categoría es obligatorio.", "warning");
      return;
    }
    const payload = {
      name,
      slug: slugify(form.elements.slug.value.trim() || name),
      description: form.elements.description.value.trim() || null,
      sort_order: Number(form.elements.sort_order.value) || 0,
      active: form.elements.active.checked,
    };
    if (form.elements.id.value) payload.id = form.elements.id.value;
    try {
      await adminUpsert("categories", payload);
      toast("Categoría guardada.");
      closeModal();
      await reloadAndRender();
      openCategoriesManager();
    } catch (error) {
      toast(error.message || "No se pudo guardar la categoría.", "error");
    }
  });
}

// ---------------------------------------------------------------------------
// Pedidos
// ---------------------------------------------------------------------------
function renderOrders() {
  const term = filters.orders.trim().toLowerCase();
  let orders = [...data.orders].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  if (filters.orderStatus !== "todos") {
    orders = orders.filter((order) => order.status === filters.orderStatus);
  }
  if (term) {
    orders = orders.filter((order) =>
      [order.order_number, order.customer_name, order.customer_phone, order.notes]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(term)
    );
  }

  return `
    <div class="admin-toolbar">
      <input class="input search" id="adminOrderSearch" type="search" value="${escapeHtml(filters.orders)}" placeholder="Buscar por número, cliente o teléfono…" aria-label="Buscar pedido">
      <select class="input" id="adminOrderStatusFilter" aria-label="Filtrar por estado" style="max-width:190px;">
        ${["todos", "pendiente", "confirmado", "preparando", "listo", "entregado", "cancelado"]
          .map((status) => `<option value="${status}" ${filters.orderStatus === status ? "selected" : ""}>${status === "todos" ? "Todos los estados" : status.charAt(0).toUpperCase() + status.slice(1)}</option>`)
          .join("")}
      </select>
      <div class="spacer"></div>
      <button class="button button-ghost" type="button" data-action="export-orders">Exportar CSV</button>
    </div>

    <section class="panel" style="margin-top:0;">
      <div class="panel-head"><div><h2>Pedidos (${orders.length})</h2><p>Registrados antes de abrir WhatsApp</p></div></div>
      <div class="panel-body panel-body--flush">
        ${orders.length
          ? `<div class="table-wrap"><table class="admin-table">
              <thead><tr><th>N° pedido</th><th>Cliente</th><th>Entrega</th><th>Total</th><th>Estado</th><th>Fecha</th><th></th></tr></thead>
              <tbody>${orders
                .map(
                  (order) => `<tr>
                    <td class="cell-strong">${escapeHtml(order.order_number)}</td>
                    <td>${escapeHtml(order.customer_name)}<br><span class="cell-muted" style="font-size:10px;">${escapeHtml(order.customer_phone)}</span></td>
                    <td class="cell-muted">${order.delivery_type === "envio" ? "Envío" : "Retiro"}${order.delivery_date ? `<br><span style="font-size:10px;">${escapeHtml(dateOnly(order.delivery_date))}</span>` : ""}</td>
                    <td class="cell-money">${money(order.total_c)}</td>
                    <td>${statusPill(order.status)}</td>
                    <td class="cell-muted">${escapeHtml(dateTime(order.created_at))}</td>
                    <td><div class="table-actions"><button class="button button-light" type="button" data-action="view-order" data-id="${escapeHtml(order.id)}">Ver detalle</button></div></td>
                  </tr>`
                )
                .join("")}</tbody>
            </table></div>`
          : '<div class="table-empty">No hay pedidos con ese filtro.</div>'}
      </div>
    </section>`;
}

function openOrderDetail(orderId) {
  const order = data.orders.find((entry) => entry.id === orderId);
  if (!order) return;
  const items = data.orderItems.filter((item) => item.order_id === order.id);
  const payment = data.payments.find((entry) => entry.order_id === order.id);
  const customer = customerForOrder(order);

  const node = showModal({
    title: `Pedido ${order.order_number}`,
    subtitle: `Registrado ${dateTime(order.created_at)}`,
    wide: true,
    body: `
      <div class="detail-grid">
        <div><span>Cliente</span><strong>${escapeHtml(order.customer_name)}</strong></div>
        <div><span>Teléfono</span><strong><a href="${waLink(order.customer_phone, `Hola ${order.customer_name}, te escribimos por tu pedido ${order.order_number}.`)}" target="_blank" rel="noopener">${escapeHtml(order.customer_phone)}</a></strong></div>
        <div><span>Entrega</span><strong>${order.delivery_type === "envio" ? "Envío a domicilio" : "Retiro en el local"}</strong></div>
        <div><span>Dirección</span><p>${escapeHtml(order.address || "—")}</p></div>
        <div><span>Fecha / horario</span><p>${escapeHtml(dateOnly(order.delivery_date))} ${escapeHtml(order.delivery_time || "")}</p></div>
        <div><span>Observaciones</span><p>${escapeHtml(order.notes || "Sin observaciones")}</p></div>
        <div><span>Cliente registrado</span><p>${customer ? `${escapeHtml(customer.email || "sin email")} · ${escapeHtml(customer.address || "sin dirección")}` : "—"}</p></div>
        <div><span>Cupón</span><p>${escapeHtml(order.coupon_code || "—")}</p></div>
      </div>

      <div class="table-wrap">
        <table class="admin-table">
          <thead><tr><th>Producto</th><th>Cant.</th><th>Unitario</th><th>Subtotal</th></tr></thead>
          <tbody>${items
            .map(
              (item) => `<tr>
                <td><span class="cell-strong">${escapeHtml(item.product_name)}</span>${item.size || item.variety ? `<br><span class="cell-muted" style="font-size:10px;">${escapeHtml([item.size, item.variety].filter(Boolean).join(" · "))}</span>` : ""}${item.notes ? `<br><span class="cell-muted" style="font-size:10px;">Obs: ${escapeHtml(item.notes)}</span>` : ""}</td>
                <td>${Number(item.quantity)}</td>
                <td>${money(item.unit_price_c)}</td>
                <td class="cell-money">${money(item.line_total_c)}</td>
              </tr>`
            )
            .join("")}</tbody>
        </table>
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:18px;margin-top:18px;">
        <form class="admin-form" id="orderStatusForm">
          <div class="admin-form-grid">
            <label class="field"><span>Estado del pedido</span>
              <select name="status">
                ${["pendiente", "confirmado", "preparando", "listo", "entregado", "cancelado"]
                  .map((status) => `<option value="${status}" ${order.status === status ? "selected" : ""}>${status.charAt(0).toUpperCase() + status.slice(1)}</option>`)
                  .join("")}
              </select>
            </label>
            <div style="align-self:end;"><button class="button button-dark button-block" type="submit">Guardar estado</button></div>
          </div>
        </form>
        <div>
          <p class="field-label" style="margin-bottom:8px;">Pago</p>
          <div class="hint-box">
            Método: <strong>${escapeHtml(payment?.method || order.delivery_type || "a coordinar")}</strong><br>
            Monto: <strong>${money(payment?.amount_c ?? order.total_c)}</strong><br>
            Estado: ${payment ? statusPill(payment.status === "confirmado" ? "entregado" : payment.status === "rechazado" ? "cancelado" : "pendiente") : "Sin registro"}
          </div>
          ${
            payment && payment.status === "pendiente" && !demoPreview
              ? `<div class="table-actions" style="margin-top:10px;">
                  <button class="button button-olive" type="button" id="confirmPayment">Confirmar pago recibido</button>
                  <button class="button button-ghost" type="button" id="rejectPayment">Rechazar</button>
                </div>
                <p class="field-hint" style="margin-top:8px;">Confirmá solo cuando el pago esté verificado. La web no confirma pagos automáticamente.</p>`
              : ""
          }
        </div>
      </div>

      <div style="display:flex;justify-content:space-between;gap:16px;margin-top:18px;padding-top:14px;border-top:1px solid var(--line);font-size:13px;">
        <span>Subtotal ${money(order.subtotal_c)}</span>
        <span>Descuento ${money(order.discount_c)}</span>
        <span>Envío ${money(order.shipping_cost_c)}</span>
        <strong>Total ${money(order.total_c)}</strong>
      </div>`,
  });

  node.querySelectorAll("[data-modal-close]").forEach((el) => el.addEventListener("click", closeModal));

  $("#orderStatusForm", node).addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!assertWritable()) return;
    const status = event.currentTarget.elements.status.value;
    try {
      await adminUpdate("orders", order.id, { status });
      toast("Estado del pedido actualizado.");
      closeModal();
      await reloadAndRender();
    } catch (error) {
      toast(error.message || "No se pudo actualizar el pedido.", "error");
    }
  });

  $("#confirmPayment", node)?.addEventListener("click", async () => {
    if (!assertWritable()) return;
    try {
      await adminUpdate("payments", payment.id, { status: "confirmado", confirmed_at: new Date().toISOString() });
      toast("Pago marcado como confirmado.");
      closeModal();
      await reloadAndRender();
    } catch (error) {
      toast(error.message || "No se pudo confirmar el pago.", "error");
    }
  });

  $("#rejectPayment", node)?.addEventListener("click", async () => {
    if (!assertWritable()) return;
    try {
      await adminUpdate("payments", payment.id, { status: "rechazado" });
      toast("Pago marcado como rechazado.");
      closeModal();
      await reloadAndRender();
    } catch (error) {
      toast(error.message || "No se pudo actualizar el pago.", "error");
    }
  });
}

// ---------------------------------------------------------------------------
// Clientes
// ---------------------------------------------------------------------------
function customerStats(customer) {
  const orders = data.orders.filter(
    (order) => order.customer_id === customer.id || order.customer_phone === customer.phone
  );
  const valid = orders.filter((order) => order.status !== "cancelado");
  return {
    orders,
    count: orders.length,
    total: sumTotals(valid),
    last: orders.sort((a, b) => new Date(b.created_at) - new Date(a.created_at))[0] || null,
  };
}

function renderCustomers() {
  const term = filters.customers.trim().toLowerCase();
  const customers = data.customers
    .filter((customer) =>
      term
        ? [customer.name, customer.phone, customer.email, customer.address]
            .filter(Boolean)
            .join(" ")
            .toLowerCase()
            .includes(term)
        : true
    )
    .map((customer) => ({ ...customer, stats: customerStats(customer) }))
    .sort((a, b) => b.stats.total - a.stats.total);

  return `
    <div class="admin-toolbar">
      <input class="input search" id="adminCustomerSearch" type="search" value="${escapeHtml(filters.customers)}" placeholder="Buscar por nombre, teléfono o email…" aria-label="Buscar cliente">
      <div class="spacer"></div>
      <button class="button button-ghost" type="button" data-action="export-customers">Exportar CSV</button>
    </div>

    <section class="panel" style="margin-top:0;">
      <div class="panel-head"><div><h2>Clientes (${customers.length})</h2><p>Se crean automáticamente al registrar pedidos o reservas</p></div></div>
      <div class="panel-body panel-body--flush">
        ${customers.length
          ? `<div class="table-wrap"><table class="admin-table">
              <thead><tr><th>Cliente</th><th>Teléfono</th><th>Pedidos</th><th>Total comprado</th><th>Último pedido</th><th></th></tr></thead>
              <tbody>${customers
                .map(
                  (customer) => `<tr>
                    <td class="cell-strong">${escapeHtml(customer.name)}<br><span class="cell-muted" style="font-weight:400;font-size:10px;">${escapeHtml(customer.email || "sin email")}</span></td>
                    <td><a href="${waLink(customer.phone, "Hola, te escribimos de Los Caseros de Belén.")}" target="_blank" rel="noopener">${escapeHtml(customer.phone)}</a></td>
                    <td>${customer.stats.count}</td>
                    <td class="cell-money">${money(customer.stats.total)}</td>
                    <td class="cell-muted">${customer.stats.last ? escapeHtml(dateOnly(customer.stats.last.created_at)) : "—"}</td>
                    <td><div class="table-actions"><button class="button button-light" type="button" data-action="view-customer" data-id="${escapeHtml(customer.id)}">Historial</button></div></td>
                  </tr>`
                )
                .join("")}</tbody>
            </table></div>`
          : '<div class="table-empty">Todavía no hay clientes registrados.</div>'}
      </div>
    </section>`;
}

function openCustomerDetail(customerId) {
  const customer = data.customers.find((entry) => entry.id === customerId);
  if (!customer) return;
  const stats = customerStats(customer);
  const orders = [...stats.orders].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

  const node = showModal({
    title: customer.name,
    subtitle: "Historial de compras y datos de contacto",
    wide: true,
    body: `
      <div class="detail-grid">
        <div><span>Teléfono</span><strong>${escapeHtml(customer.phone)}</strong></div>
        <div><span>Email</span><p>${escapeHtml(customer.email || "—")}</p></div>
        <div><span>Dirección</span><p>${escapeHtml(customer.address || "—")}</p></div>
        <div><span>Notas</span><p>${escapeHtml(customer.notes || "—")}</p></div>
        <div><span>Pedidos</span><strong>${stats.count}</strong></div>
        <div><span>Total comprado</span><strong>${money(stats.total)}</strong></div>
      </div>
      <div class="table-wrap">
        <table class="admin-table">
          <thead><tr><th>Pedido</th><th>Fecha</th><th>Total</th><th>Estado</th><th></th></tr></thead>
          <tbody>${orders.length
            ? orders
                .map(
                  (order) => `<tr>
                    <td class="cell-strong">${escapeHtml(order.order_number)}</td>
                    <td class="cell-muted">${escapeHtml(dateTime(order.created_at))}</td>
                    <td class="cell-money">${money(order.total_c)}</td>
                    <td>${statusPill(order.status)}</td>
                    <td><button class="button button-light button-sm" type="button" data-view-order="${escapeHtml(order.id)}">Ver</button></td>
                  </tr>`
                )
                .join("")
            : '<tr><td colspan="5" class="table-empty">Sin pedidos registrados.</td></tr>'}</tbody>
        </table>
      </div>`,
  });

  node.querySelectorAll("[data-modal-close]").forEach((el) => el.addEventListener("click", closeModal));
  node.querySelectorAll("[data-view-order]").forEach((button) => {
    button.addEventListener("click", () => openOrderDetail(button.dataset.viewOrder));
  });
}

// ---------------------------------------------------------------------------
// Reservas
// ---------------------------------------------------------------------------
function renderReservations() {
  const term = filters.reservations.trim().toLowerCase();
  const reservations = [...data.reservations]
    .filter((reservation) =>
      term
        ? [reservation.reservation_number, reservation.customer_name, reservation.phone, reservation.product_requested]
            .filter(Boolean)
            .join(" ")
            .toLowerCase()
            .includes(term)
        : true
    )
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

  return `
    <div class="admin-toolbar">
      <input class="input search" id="adminReservationSearch" type="search" value="${escapeHtml(filters.reservations)}" placeholder="Buscar reserva, cliente o producto…" aria-label="Buscar reserva">
      <div class="spacer"></div>
    </div>

    <section class="panel" style="margin-top:0;">
      <div class="panel-head"><div><h2>Reservas (${reservations.length})</h2><p>Solicitudes de tortas, eventos y pedidos personalizados</p></div></div>
      <div class="panel-body panel-body--flush">
        ${reservations.length
          ? `<div class="table-wrap"><table class="admin-table">
              <thead><tr><th>N° reserva</th><th>Cliente</th><th>Producto</th><th>Evento</th><th>Presupuesto</th><th>Estado</th><th></th></tr></thead>
              <tbody>${reservations
                .map(
                  (reservation) => `<tr>
                    <td class="cell-strong">${escapeHtml(reservation.reservation_number)}</td>
                    <td>${escapeHtml(reservation.customer_name)}<br><span class="cell-muted" style="font-size:10px;">${escapeHtml(reservation.phone)}</span></td>
                    <td>${escapeHtml(reservation.product_requested)}</td>
                    <td class="cell-muted">${escapeHtml(dateOnly(reservation.event_date))}</td>
                    <td class="cell-money">${reservation.estimated_budget_c ? money(reservation.estimated_budget_c) : "—"}</td>
                    <td>${statusPill(reservation.status)}</td>
                    <td><div class="table-actions"><button class="button button-light" type="button" data-action="view-reservation" data-id="${escapeHtml(reservation.id)}">Gestionar</button></div></td>
                  </tr>`
                )
                .join("")}</tbody>
            </table></div>`
          : '<div class="table-empty">Todavía no hay reservas registradas.</div>'}
      </div>
    </section>`;
}

function openReservationDetail(reservationId) {
  const reservation = data.reservations.find((entry) => entry.id === reservationId);
  if (!reservation) return;

  const node = showModal({
    title: `Reserva ${reservation.reservation_number}`,
    subtitle: `Solicitada ${dateTime(reservation.created_at)}`,
    wide: true,
    body: `
      <form class="admin-form" id="reservationForm">
        <div class="admin-form-grid">
          <label class="field"><span>Cliente</span><input name="customer_name" value="${escapeHtml(reservation.customer_name)}" required></label>
          <label class="field"><span>Teléfono</span><input name="phone" value="${escapeHtml(reservation.phone)}" required></label>
          <label class="field field--full"><span>Producto solicitado</span><input name="product_requested" value="${escapeHtml(reservation.product_requested)}" required></label>
          <label class="field"><span>Fecha del evento</span><input name="event_date" type="date" value="${escapeHtml(dateOnly(reservation.event_date) === "—" ? "" : dateOnly(reservation.event_date))}"></label>
          <label class="field"><span>Cantidad de personas</span><input name="people_count" type="number" min="1" value="${reservation.people_count ?? ""}"></label>
          <label class="field"><span>Tamaño</span><input name="size" value="${escapeHtml(reservation.size || "")}"></label>
          <label class="field"><span>Sabor</span><input name="flavor" value="${escapeHtml(reservation.flavor || "")}"></label>
          <label class="field field--full"><span>Decoración</span><input name="decoration" value="${escapeHtml(reservation.decoration || "")}"></label>
          <label class="field field--full"><span>Descripción</span><textarea name="description" rows="3">${escapeHtml(reservation.description || "")}</textarea></label>
          <label class="field"><span>Presupuesto estimado (ARS)</span><input name="estimated_budget_c" type="number" min="0" step="0.01" value="${reservation.estimated_budget_c ?? ""}"></label>
          <label class="field"><span>Seña (ARS)</span><input name="deposit_c" type="number" min="0" step="0.01" value="${reservation.deposit_c ?? 0}"></label>
          <label class="field"><span>Estado de la reserva</span>
            <select name="status">
              ${["pendiente", "aceptada", "modificada", "rechazada", "entregada"]
                .map((status) => `<option value="${status}" ${reservation.status === status ? "selected" : ""}>${status.charAt(0).toUpperCase() + status.slice(1)}</option>`)
                .join("")}
            </select>
          </label>
          <label class="field"><span>Estado de la seña</span>
            <select name="deposit_status">
              ${["pendiente", "recibida", "rechazada", "devuelta"]
                .map((status) => `<option value="${status}" ${reservation.deposit_status === status ? "selected" : ""}>${status.charAt(0).toUpperCase() + status.slice(1)}</option>`)
                .join("")}
            </select>
          </label>
          <label class="field field--full"><span>Notas internas del administrador</span><textarea name="admin_notes" rows="2">${escapeHtml(reservation.admin_notes || "")}</textarea></label>
        </div>
        <div class="admin-form-actions">
          <a class="button button-ghost" href="${waLink(reservation.phone, `Hola ${reservation.customer_name}, te escribimos por tu reserva ${reservation.reservation_number}.`)}" target="_blank" rel="noopener">Abrir WhatsApp</a>
          <button class="button button-ghost" type="button" data-modal-close>Cancelar</button>
          <button class="button button-dark" type="submit">Guardar reserva</button>
        </div>
      </form>`,
  });

  node.querySelectorAll("[data-modal-close]").forEach((el) => el.addEventListener("click", closeModal));

  $("#reservationForm", node).addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!assertWritable()) return;
    const form = event.currentTarget;
    const payload = {
      customer_name: form.elements.customer_name.value.trim(),
      phone: form.elements.phone.value.trim(),
      product_requested: form.elements.product_requested.value.trim(),
      event_date: form.elements.event_date.value || null,
      people_count: form.elements.people_count.value ? Number(form.elements.people_count.value) : null,
      size: form.elements.size.value.trim() || null,
      flavor: form.elements.flavor.value.trim() || null,
      decoration: form.elements.decoration.value.trim() || null,
      description: form.elements.description.value.trim() || null,
      estimated_budget_c: form.elements.estimated_budget_c.value ? Number(form.elements.estimated_budget_c.value) : null,
      deposit_c: form.elements.deposit_c.value ? Number(form.elements.deposit_c.value) : 0,
      deposit_status: form.elements.deposit_status.value,
      status: form.elements.status.value,
      admin_notes: form.elements.admin_notes.value.trim() || null,
    };
    try {
      await adminUpdate("reservations", reservation.id, payload);
      toast("Reserva actualizada.");
      closeModal();
      await reloadAndRender();
    } catch (error) {
      toast(error.message || "No se pudo actualizar la reserva.", "error");
    }
  });
}

// ---------------------------------------------------------------------------
// Promociones
// ---------------------------------------------------------------------------
function renderPromotions() {
  const promotions = [...data.promotions].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  return `
    <div class="admin-toolbar">
      <div class="hint-box" style="flex:1 1 320px;">Las promociones activas se aplican al validar pedidos con la cantidad mínima. Los cupones se ingresan en el checkout.</div>
      <button class="button button-dark" type="button" data-action="new-promotion">+ Nueva promoción</button>
    </div>

    <section class="panel" style="margin-top:0;">
      <div class="panel-head"><div><h2>Promociones (${promotions.length})</h2><p>Descuentos, combos, cupones y temporadas</p></div></div>
      <div class="panel-body panel-body--flush">
        ${promotions.length
          ? `<div class="table-wrap"><table class="admin-table">
              <thead><tr><th>Nombre</th><th>Tipo</th><th>Descuento</th><th>Cupón</th><th>Vigencia</th><th>Estado</th><th></th></tr></thead>
              <tbody>${promotions
                .map(
                  (promotion) => `<tr>
                    <td class="cell-strong">${escapeHtml(promotion.name)}</td>
                    <td class="cell-muted">${escapeHtml(promotion.type)}</td>
                    <td>${Number(promotion.discount_percent || 0)}%${Number(promotion.discount_amount_c || 0) ? ` + ${money(promotion.discount_amount_c)}` : ""}</td>
                    <td class="cell-muted">${escapeHtml(promotion.coupon_code || "—")}</td>
                    <td class="cell-muted">${escapeHtml(promotion.starts_at ? dateOnly(promotion.starts_at) : "desde")} → ${escapeHtml(promotion.ends_at ? dateOnly(promotion.ends_at) : "sin fin")}</td>
                    <td>${activePill(promotion.active)}</td>
                    <td><div class="table-actions">
                      <button class="button button-light" type="button" data-action="edit-promotion" data-id="${escapeHtml(promotion.id)}">Editar</button>
                      <button class="button button-ghost" type="button" data-action="delete-promotion" data-id="${escapeHtml(promotion.id)}">Eliminar</button>
                    </div></td>
                  </tr>`
                )
                .join("")}</tbody>
            </table></div>`
          : '<div class="table-empty">No hay promociones cargadas. Creá la primera cuando tengas precios y condiciones reales.</div>'}
      </div>
    </section>`;
}

function openPromotionForm(promotion = null) {
  const products = state.products || [];
  const productOptions = products
    .map(
      (product) => `<option value="${escapeHtml(product.id)}" ${(promotion?.product_ids || []).includes(product.id) ? "selected" : ""}>${escapeHtml(product.name)}</option>`
    )
    .join("");

  const node = showModal({
    title: promotion ? "Editar promoción" : "Nueva promoción",
    subtitle: "No inventes descuentos: cargá solo condiciones reales del negocio.",
    wide: true,
    body: `
      <form class="admin-form" id="promotionForm">
        <div class="admin-form-grid">
          <label class="field"><span>Nombre *</span><input name="name" required value="${escapeHtml(promotion?.name || "")}" placeholder="Ej: Combo merienda"></label>
          <label class="field"><span>Slug</span><input name="slug" value="${escapeHtml(promotion?.slug || "")}" placeholder="Se genera automáticamente"></label>
          <label class="field"><span>Tipo</span>
            <select name="type">
              ${["descuento", "combo", "cupon", "temporada", "destacado"]
                .map((type) => `<option value="${type}" ${promotion?.type === type ? "selected" : ""}>${type.charAt(0).toUpperCase() + type.slice(1)}</option>`)
                .join("")}
            </select>
          </label>
          <label class="field"><span>Código de cupón (solo tipo cupón)</span><input name="coupon_code" value="${escapeHtml(promotion?.coupon_code || "")}" placeholder="Ej: MERIENDA10"></label>
          <label class="field"><span>Descuento (%)</span><input name="discount_percent" type="number" min="0" max="100" step="0.01" value="${promotion?.discount_percent ?? 0}"></label>
          <label class="field"><span>Descuento fijo (ARS)</span><input name="discount_amount_c" type="number" min="0" step="0.01" value="${promotion?.discount_amount_c ?? 0}"></label>
          <label class="field"><span>Cantidad mínima</span><input name="min_quantity" type="number" min="1" step="1" value="${promotion?.min_quantity ?? 1}"></label>
          <label class="check-field" style="align-self:end;"><input type="checkbox" name="active" ${promotion?.active !== false ? "checked" : ""}> Promoción activa</label>
          <label class="field field--full"><span>Descripción</span><textarea name="description" rows="2">${escapeHtml(promotion?.description || "")}</textarea></label>
          <label class="field"><span>Inicio</span><input name="starts_at" type="datetime-local" value="${promotion?.starts_at ? String(promotion.starts_at).slice(0, 16) : ""}"></label>
          <label class="field"><span>Fin</span><input name="ends_at" type="datetime-local" value="${promotion?.ends_at ? String(promotion.ends_at).slice(0, 16) : ""}"></label>
          <label class="field field--full"><span>Productos alcanzados (Ctrl/Cmd para varios; vacío = todos)</span>
            <select name="product_ids" multiple size="6">${productOptions}</select>
          </label>
        </div>
        <div class="admin-form-actions">
          <button class="button button-ghost" type="button" data-modal-close>Cancelar</button>
          <button class="button button-dark" type="submit">${promotion ? "Guardar cambios" : "Crear promoción"}</button>
        </div>
      </form>`,
  });

  node.querySelectorAll("[data-modal-close]").forEach((el) => el.addEventListener("click", closeModal));

  $("#promotionForm", node).addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!assertWritable()) return;
    const form = event.currentTarget;
    const name = form.elements.name.value.trim();
    if (!name) {
      toast("El nombre es obligatorio.", "warning");
      return;
    }
    const payload = {
      name,
      slug: slugify(form.elements.slug.value.trim() || name),
      type: form.elements.type.value,
      description: form.elements.description.value.trim() || null,
      coupon_code: form.elements.coupon_code.value.trim().toLowerCase() || null,
      discount_percent: Number(form.elements.discount_percent.value) || 0,
      discount_amount_c: Number(form.elements.discount_amount_c.value) || 0,
      min_quantity: Math.max(1, Number(form.elements.min_quantity.value) || 1),
      product_ids: [...form.elements.product_ids.selectedOptions].map((option) => option.value),
      active: form.elements.active.checked,
      starts_at: form.elements.starts_at.value ? new Date(form.elements.starts_at.value).toISOString() : null,
      ends_at: form.elements.ends_at.value ? new Date(form.elements.ends_at.value).toISOString() : null,
    };
    if (promotion?.id) payload.id = promotion.id;
    try {
      await adminUpsert("promotions", payload);
      toast("Promoción guardada.");
      closeModal();
      await reloadAndRender();
    } catch (error) {
      toast(error.message || "No se pudo guardar la promoción.", "error");
    }
  });
}

// ---------------------------------------------------------------------------
// Entregas
// ---------------------------------------------------------------------------
function renderDelivery() {
  const zones = [...(state.deliveryZones || [])].sort((a, b) => String(a.name).localeCompare(String(b.name), "es"));
  const defaultCost = Number(settingValue("default_shipping_cost", 0)) || 0;
  const dailyLimit = Number(settingValue("daily_order_limit", 20)) || 20;
  return `
    <div class="admin-toolbar">
      <div class="hint-box" style="flex:1 1 320px;">Retiro en ${escapeHtml(settingValue("address", "General Roca 390, Belén, Catamarca"))}. El límite diario de pedidos y el costo por defecto se configuran en Configuración.</div>
      <button class="button button-dark" type="button" data-action="new-zone">+ Nueva zona</button>
    </div>

    <div class="admin-grid" style="grid-template-columns:repeat(3,minmax(0,1fr));">
      <article class="metric-card"><p class="metric-label">Zonas activas</p><p class="metric-value">${zones.filter((zone) => zone.active).length}</p><p class="metric-foot">de ${zones.length} cargadas</p></article>
      <article class="metric-card"><p class="metric-label">Costo por defecto</p><p class="metric-value">${money(defaultCost)}</p><p class="metric-foot">Cuando no se elige zona</p></article>
      <article class="metric-card"><p class="metric-label">Límite diario</p><p class="metric-value">${dailyLimit}</p><p class="metric-foot">Pedidos por fecha de entrega</p></article>
    </div>

    <section class="panel">
      <div class="panel-head"><div><h2>Zonas de entrega</h2><p>El costo se suma al total del pedido</p></div></div>
      <div class="panel-body panel-body--flush">
        ${zones.length
          ? `<div class="table-wrap"><table class="admin-table">
              <thead><tr><th>Zona</th><th>Costo</th><th>Estado</th><th></th></tr></thead>
              <tbody>${zones
                .map(
                  (zone) => `<tr>
                    <td class="cell-strong">${escapeHtml(zone.name)}</td>
                    <td class="cell-money">${money(zone.cost_c)}</td>
                    <td>${activePill(zone.active)}</td>
                    <td><div class="table-actions">
                      <button class="button button-light" type="button" data-action="edit-zone" data-id="${escapeHtml(zone.id)}">Editar</button>
                      <button class="button button-ghost" type="button" data-action="delete-zone" data-id="${escapeHtml(zone.id)}">Eliminar</button>
                    </div></td>
                  </tr>`
                )
                .join("")}</tbody>
            </table></div>`
          : '<div class="table-empty">No hay zonas cargadas. Agregá solo las zonas y costos reales.</div>'}
      </div>
    </section>

    <section class="panel">
      <div class="panel-head"><div><h2>Horarios y calendario</h2><p>Información pública que se muestra en la tienda</p></div></div>
      <div class="panel-body">
        <div class="detail-grid">
          <div><span>Horario de atención</span><p>${escapeHtml(settingValue("hours", "Lunes a domingo, 9:00 a 13:00 y 17:00 a 21:00"))}</p></div>
          <div><span>Dirección de retiro</span><p>${escapeHtml(settingValue("address", "General Roca 390, Belén, Catamarca"))}</p></div>
        </div>
        <button class="button button-light" type="button" data-action="go-settings">Editar horarios y datos</button>
      </div>
    </section>`;
}

function openZoneForm(zone = null) {
  const node = showModal({
    title: zone ? "Editar zona de entrega" : "Nueva zona de entrega",
    subtitle: "Usá costos reales. Si no hay envío a una zona, no la cargues.",
    body: `
      <form class="admin-form" id="zoneForm">
        <div class="admin-form-grid">
          <label class="field field--full"><span>Nombre de la zona *</span><input name="name" required value="${escapeHtml(zone?.name || "")}" placeholder="Ej: Centro de Belén"></label>
          <label class="field"><span>Costo de envío (ARS)</span><input name="cost_c" type="number" min="0" step="0.01" value="${zone?.cost_c ?? 0}"></label>
          <label class="check-field" style="align-self:end;"><input type="checkbox" name="active" ${zone?.active !== false ? "checked" : ""}> Zona activa</label>
        </div>
        <div class="admin-form-actions">
          <button class="button button-ghost" type="button" data-modal-close>Cancelar</button>
          <button class="button button-dark" type="submit">Guardar zona</button>
        </div>
      </form>`,
  });

  node.querySelectorAll("[data-modal-close]").forEach((el) => el.addEventListener("click", closeModal));
  $("#zoneForm", node).addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!assertWritable()) return;
    const form = event.currentTarget;
    const name = form.elements.name.value.trim();
    if (!name) {
      toast("El nombre de la zona es obligatorio.", "warning");
      return;
    }
    const payload = {
      name,
      cost_c: Number(form.elements.cost_c.value) || 0,
      active: form.elements.active.checked,
    };
    if (zone?.id) payload.id = zone.id;
    try {
      await adminUpsert("delivery_zones", payload);
      toast("Zona guardada.");
      closeModal();
      await reloadAndRender();
    } catch (error) {
      toast(error.message || "No se pudo guardar la zona.", "error");
    }
  });
}

// ---------------------------------------------------------------------------
// Reportes
// ---------------------------------------------------------------------------
function reportPeriodDays() {
  const select = document.getElementById("reportPeriod");
  const value = select?.value || "30";
  return value === "all" ? null : Number(value);
}

function ordersInReportPeriod() {
  const days = reportPeriodDays();
  const list = validOrders();
  if (days === null) return list;
  const since = startOfDay(-days);
  return list.filter((order) => new Date(order.created_at) >= since);
}

function renderReports() {
  const days = reportPeriodDays() ?? "all";
  const orders = ordersInReportPeriod();
  const revenue = sumTotals(orders);
  const profit = estimatedProfit(orders);
  const cost = revenue - profit;
  const ticket = orders.length ? revenue / orders.length : 0;

  const validIds = new Set(orders.map((order) => order.id));
  const productMap = new Map();
  data.orderItems
    .filter((item) => validIds.has(item.order_id))
    .forEach((item) => {
      const key = item.product_name || "Producto";
      const entry = productMap.get(key) || { name: key, quantity: 0, revenue: 0 };
      entry.quantity += Number(item.quantity) || 0;
      entry.revenue += Number(item.line_total_c) || 0;
      productMap.set(key, entry);
    });
  const productRows = [...productMap.values()].sort((a, b) => b.quantity - a.quantity);
  const top = productRows.slice(0, 8);
  const bottom = productRows.slice(-5).reverse();
  const maxTop = Math.max(1, ...top.map((item) => item.quantity));

  const customerMap = new Map();
  orders.forEach((order) => {
    const key = order.customer_phone || order.customer_name;
    const entry = customerMap.get(key) || { name: order.customer_name, phone: order.customer_phone, orders: 0, total: 0 };
    entry.orders += 1;
    entry.total += Number(order.total_c) || 0;
    customerMap.set(key, entry);
  });
  const frequent = [...customerMap.values()].sort((a, b) => b.total - a.total).slice(0, 8);

  const couponMap = new Map();
  orders.filter((order) => order.coupon_code).forEach((order) => {
    const key = order.coupon_code;
    const entry = couponMap.get(key) || { code: key, orders: 0, total: 0 };
    entry.orders += 1;
    entry.total += Number(order.total_c) || 0;
    couponMap.set(key, entry);
  });
  const coupons = [...couponMap.values()];

  const totalExpenses = data.expenses.reduce((sum, expense) => sum + Number(expense.amount_c || 0), 0);

  const dailyMap = new Map();
  orders.forEach((order) => {
    const key = localISO(new Date(order.created_at));
    dailyMap.set(key, (dailyMap.get(key) || 0) + Number(order.total_c || 0));
  });
  const daily = [...dailyMap.entries()].sort((a, b) => b[0].localeCompare(a[0])).slice(0, 10);
  const maxDaily = Math.max(1, ...daily.map((entry) => entry[1]));

  return `
    <div class="admin-toolbar">
      <label class="field" style="min-width:190px;"><span>Período</span>
        <select id="reportPeriod">
          <option value="7" ${days === 7 || days === "7" ? "selected" : ""}>Últimos 7 días</option>
          <option value="30" ${days === 30 || days === "30" ? "selected" : ""}>Últimos 30 días</option>
          <option value="90" ${days === 90 || days === "90" ? "selected" : ""}>Últimos 90 días</option>
          <option value="all" ${days === "all" ? "selected" : ""}>Todo el historial</option>
        </select>
      </label>
      <div class="spacer"></div>
      <button class="button button-ghost" type="button" data-action="export-report">Exportar productos vendidos</button>
      <button class="button button-ghost" type="button" data-action="export-orders">Exportar pedidos</button>
      <button class="button button-ghost" type="button" data-action="export-customers">Exportar clientes</button>
    </div>

    <div class="admin-grid">
      <article class="metric-card metric-card--accent"><p class="metric-label">Facturación</p><p class="metric-value">${money(revenue)}</p><p class="metric-foot">${orders.length} pedidos no cancelados</p></article>
      <article class="metric-card"><p class="metric-label">Ticket promedio</p><p class="metric-value">${money(ticket)}</p><p class="metric-foot">Por pedido</p></article>
      <article class="metric-card"><p class="metric-label">Costos cargados</p><p class="metric-value">${money(cost)}</p><p class="metric-foot">Según costo de cada producto</p></article>
      <article class="metric-card"><p class="metric-label">Ganancia estimada</p><p class="metric-value">${money(profit)}</p><p class="metric-foot">No incluye gastos generales: ${money(totalExpenses)}</p></article>
    </div>

    <div class="report-grid">
      <section class="report-card">
        <h3>Productos más vendidos</h3>
        <p>Por cantidad de unidades en el período.</p>
        ${top.length
          ? `<div class="bar-list">${top
              .map(
                (item) => `<div class="bar-item">
                  <span class="bar-label">${escapeHtml(item.name)}</span>
                  <span class="bar-value">${item.quantity} u. · ${money(item.revenue)}</span>
                  <span class="bar-track"><span class="bar-fill" style="width:${Math.round((item.quantity / maxTop) * 100)}%"></span></span>
                </div>`
              )
              .join("")}</div>`
          : '<div class="table-empty" style="padding:20px;">Sin ventas en el período.</div>'}
      </section>

      <section class="report-card">
        <h3>Productos con menos salida</h3>
        <p>Para revisar precios, fotos o rotación.</p>
        ${bottom.length
          ? `<div class="bar-list">${bottom
              .map(
                (item) => `<div class="bar-item">
                  <span class="bar-label">${escapeHtml(item.name)}</span>
                  <span class="bar-value">${item.quantity} u. · ${money(item.revenue)}</span>
                  <span class="bar-track"><span class="bar-fill" style="width:${Math.max(6, Math.round((item.quantity / Math.max(1, bottom[0]?.quantity || 1)) * 100))}%;background:#b7a380;"></span></span>
                </div>`
              )
              .join("")}</div>`
          : '<div class="table-empty" style="padding:20px;">Sin datos suficientes.</div>'}
      </section>

      <section class="report-card">
        <h3>Clientes frecuentes</h3>
        <p>Ordenados por total comprado.</p>
        ${frequent.length
          ? `<div class="table-wrap"><table class="admin-table" style="min-width:0;">
              <thead><tr><th>Cliente</th><th>Pedidos</th><th>Total</th></tr></thead>
              <tbody>${frequent
                .map(
                  (customer) => `<tr><td class="cell-strong">${escapeHtml(customer.name)}<br><span class="cell-muted" style="font-size:10px;font-weight:400;">${escapeHtml(customer.phone || "")}</span></td><td>${customer.orders}</td><td class="cell-money">${money(customer.total)}</td></tr>`
                )
                .join("")}</tbody>
            </table></div>`
          : '<div class="table-empty" style="padding:20px;">Sin clientes en el período.</div>'}
      </section>

      <section class="report-card">
        <h3>Rendimiento de promociones</h3>
        <p>Pedidos que usaron cupón.</p>
        ${coupons.length
          ? `<div class="table-wrap"><table class="admin-table" style="min-width:0;">
              <thead><tr><th>Cupón</th><th>Pedidos</th><th>Facturación</th></tr></thead>
              <tbody>${coupons
                .map(
                  (coupon) => `<tr><td class="cell-strong">${escapeHtml(coupon.code)}</td><td>${coupon.orders}</td><td class="cell-money">${money(coupon.total)}</td></tr>`
                )
                .join("")}</tbody>
            </table></div>`
          : '<div class="table-empty" style="padding:20px;">Sin cupones usados en el período.</div>'}
      </section>
    </div>

    <section class="panel">
      <div class="panel-head"><div><h2>Facturación por día</h2><p>Últimos días con pedidos registrados</p></div></div>
      <div class="panel-body">
        ${daily.length
          ? `<div class="bar-list">${daily
              .map(
                ([day, amount]) => `<div class="bar-item">
                  <span class="bar-label">${escapeHtml(formatDate(day, { day: "2-digit", month: "short" }))}</span>
                  <span class="bar-value">${money(amount)}</span>
                  <span class="bar-track"><span class="bar-fill" style="width:${Math.round((amount / maxDaily) * 100)}%"></span></span>
                </div>`
              )
              .join("")}</div>`
          : '<div class="table-empty">Sin pedidos registrados todavía.</div>'}
      </div>
    </section>

    <section class="panel">
      <div class="panel-head">
        <div><h2>Gastos y costos generales</h2><p>Registrá gastos reales para estimar mejor la ganancia</p></div>
        <button class="button button-ghost button-sm" type="button" data-action="new-expense">+ Registrar gasto</button>
      </div>
      <div class="panel-body panel-body--flush">
        ${data.expenses.length
          ? `<div class="table-wrap"><table class="admin-table">
              <thead><tr><th>Concepto</th><th>Categoría</th><th>Fecha</th><th>Monto</th><th></th></tr></thead>
              <tbody>${data.expenses
                .map(
                  (expense) => `<tr>
                    <td class="cell-strong">${escapeHtml(expense.concept)}</td>
                    <td class="cell-muted">${escapeHtml(expense.category || "—")}</td>
                    <td class="cell-muted">${escapeHtml(dateOnly(expense.expense_date))}</td>
                    <td class="cell-money">${money(expense.amount_c)}</td>
                    <td><div class="table-actions"><button class="button button-ghost" type="button" data-action="delete-expense" data-id="${escapeHtml(expense.id)}">Eliminar</button></div></td>
                  </tr>`
                )
                .join("")}</tbody>
            </table></div>`
          : '<div class="table-empty">No hay gastos registrados. Los costos por producto ya se descuentan de la ganancia estimada.</div>'}
      </div>
    </section>`;
}

function openExpenseForm() {
  const node = showModal({
    title: "Registrar gasto",
    subtitle: "Cargá gastos reales para el reporte de ganancia estimada.",
    body: `
      <form class="admin-form" id="expenseForm">
        <div class="admin-form-grid">
          <label class="field field--full"><span>Concepto *</span><input name="concept" required placeholder="Ej: compra de harina y huevos"></label>
          <label class="field"><span>Monto (ARS) *</span><input name="amount_c" type="number" min="0" step="0.01" required value="0"></label>
          <label class="field"><span>Categoría</span><input name="category" placeholder="Ej: insumos, packaging"></label>
          <label class="field"><span>Fecha</span><input name="expense_date" type="date" value="${todayISO()}"></label>
          <label class="field field--full"><span>Notas</span><textarea name="notes" rows="2"></textarea></label>
        </div>
        <div class="admin-form-actions">
          <button class="button button-ghost" type="button" data-modal-close>Cancelar</button>
          <button class="button button-dark" type="submit">Guardar gasto</button>
        </div>
      </form>`,
  });

  node.querySelectorAll("[data-modal-close]").forEach((el) => el.addEventListener("click", closeModal));
  $("#expenseForm", node).addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!assertWritable()) return;
    const form = event.currentTarget;
    const concept = form.elements.concept.value.trim();
    if (!concept) {
      toast("El concepto es obligatorio.", "warning");
      return;
    }
    try {
      await adminUpsert("expenses", {
        concept,
        amount_c: Number(form.elements.amount_c.value) || 0,
        category: form.elements.category.value.trim() || null,
        expense_date: form.elements.expense_date.value || todayISO(),
        notes: form.elements.notes.value.trim() || null,
      });
      toast("Gasto registrado.");
      closeModal();
      await reloadAndRender();
    } catch (error) {
      toast(error.message || "No se pudo registrar el gasto.", "error");
    }
  });
}

// ---------------------------------------------------------------------------
// Configuración
// ---------------------------------------------------------------------------
const SETTING_FIELDS = [
  { key: "business_name", label: "Nombre del negocio", type: "text" },
  { key: "whatsapp_number", label: "WhatsApp (solo dígitos, con código país)", type: "text", hint: "Ej: 5493835402279" },
  { key: "address", label: "Dirección", type: "text" },
  { key: "hours", label: "Horarios de atención", type: "text" },
  { key: "announcement", label: "Aviso superior de la tienda", type: "text", full: true },
  { key: "price_disclaimer", label: "Aclaración sobre precios", type: "textarea", full: true },
  { key: "daily_order_limit", label: "Límite de pedidos por día", type: "number" },
  { key: "low_stock_threshold", label: "Umbral de stock bajo", type: "number" },
  { key: "default_shipping_cost", label: "Costo de envío por defecto (ARS)", type: "number" },
  { key: "deposit_percent", label: "Seña para reservas (%)", type: "number" },
  { key: "bank_alias", label: "Alias bancario", type: "text" },
  { key: "bank_cbu", label: "CBU / CVU", type: "text" },
  { key: "instagram_url", label: "Instagram (URL)", type: "text" },
  { key: "facebook_url", label: "Facebook (URL)", type: "text" },
  { key: "contact_email", label: "Email de contacto", type: "text" },
  { key: "cash_enabled", label: "Aceptar efectivo", type: "checkbox" },
  { key: "pickup_payment_enabled", label: "Aceptar pago al retirar", type: "checkbox" },
  { key: "online_gateway_enabled", label: "Pasarela online habilitada (preparado, no activo)", type: "checkbox" },
];

const CONTENT_FIELDS = [
  { key: "about", label: "Quiénes somos", hint: "Si está vacío se usa un texto base editable." },
  { key: "history", label: "Nuestra historia", hint: "Se muestra solo si completás este campo." },
  { key: "elaboration", label: "Cómo elaboramos", hint: "Se muestra solo si completás este campo." },
  { key: "faq", label: "Preguntas frecuentes", hint: "Una por línea con formato: pregunta|respuesta" },
  { key: "reviews", label: "Opiniones de clientes", hint: "Una por línea con formato: texto de la opinión|5 (estrellas). La sección se oculta si está vacía." },
  { key: "delivery_info", label: "Información de entregas", hint: "Se usa en la sección Entregas y pagos." },
  { key: "payment_info", label: "Información de pagos", hint: "Se usa en la sección Entregas y pagos." },
];

function renderSettings() {
  const settingsHtml = SETTING_FIELDS.map((field) => {
    const value = state.settings?.[field.key] ?? "";
    if (field.type === "checkbox") {
      return `<label class="check-field"><input type="checkbox" name="${field.key}" ${truthy(value) ? "checked" : ""}> ${escapeHtml(field.label)}</label>`;
    }
    if (field.type === "textarea") {
      return `<label class="field ${field.full ? "field--full" : ""}"><span>${escapeHtml(field.label)}</span><textarea name="${field.key}" rows="3">${escapeHtml(String(value))}</textarea>${field.hint ? `<span class="field-hint">${escapeHtml(field.hint)}</span>` : ""}</label>`;
    }
    return `<label class="field ${field.full ? "field--full" : ""}"><span>${escapeHtml(field.label)}</span><input name="${field.key}" type="${field.type}" value="${escapeHtml(String(value))}">${field.hint ? `<span class="field-hint">${escapeHtml(field.hint)}</span>` : ""}</label>`;
  }).join("");

  const contentHtml = CONTENT_FIELDS.map(
    (field) => `<label class="field field--full"><span>${escapeHtml(field.label)}</span><textarea name="${field.key}" rows="4">${escapeHtml(String(state.content?.[field.key] || ""))}</textarea><span class="field-hint">${escapeHtml(field.hint)}</span></label>`
  ).join("");

  return `
    ${demoPreview ? '<div class="hint-box" style="margin-bottom:16px;">Vista previa demo: los formularios se pueden completar, pero no se guardan.</div>' : ""}
    <section class="panel" style="margin-top:0;">
      <div class="panel-head"><div><h2>Datos del negocio</h2><p>WhatsApp, dirección, horarios, pagos y alertas</p></div></div>
      <div class="panel-body">
        <form class="admin-form" id="settingsForm">
          <div class="admin-form-grid">${settingsHtml}</div>
          <div class="admin-form-actions"><button class="button button-dark" type="submit">Guardar configuración</button></div>
        </form>
      </div>
    </section>

    <section class="panel">
      <div class="panel-head"><div><h2>Contenido de la tienda</h2><p>Textos de las secciones públicas</p></div></div>
      <div class="panel-body">
        <form class="admin-form" id="contentForm">
          ${contentHtml}
          <div class="admin-form-actions"><button class="button button-dark" type="submit">Guardar contenido</button></div>
        </form>
        <div class="hint-box" style="margin-top:16px;">
          Formato de preguntas frecuentes y opiniones: una entrada por línea, separando con <code>|</code>.
          Las secciones de historia, elaboración y opiniones se ocultan si quedan vacías para no publicar datos inventados.
        </div>
      </div>
    </section>`;
}

function bindSettingsForms() {
  const settingsForm = $("#settingsForm");
  if (settingsForm) {
    settingsForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (!assertWritable()) return;
      const submit = settingsForm.querySelector('button[type="submit"]');
      submit.disabled = true;
      submit.textContent = "Guardando…";
      try {
        for (const field of SETTING_FIELDS) {
          const element = settingsForm.elements[field.key];
          let value;
          if (field.type === "checkbox") value = element.checked;
          else if (field.type === "number") value = Number(element.value) || 0;
          else value = element.value.trim();
          await saveSetting(field.key, value);
        }
        toast("Configuración guardada. La tienda se actualizará al recargar.");
        await refreshCatalog();
        await reloadAndRender();
      } catch (error) {
        toast(error.message || "No se pudo guardar la configuración.", "error");
      } finally {
        submit.disabled = false;
        submit.textContent = "Guardar configuración";
      }
    });
  }

  const contentForm = $("#contentForm");
  if (contentForm) {
    contentForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (!assertWritable()) return;
      const submit = contentForm.querySelector('button[type="submit"]');
      submit.disabled = true;
      submit.textContent = "Guardando…";
      try {
        for (const field of CONTENT_FIELDS) {
          await saveContent(field.key, contentForm.elements[field.key].value.trim());
        }
        toast("Contenido guardado.");
        await refreshCatalog();
        await reloadAndRender();
      } catch (error) {
        toast(error.message || "No se pudo guardar el contenido.", "error");
      } finally {
        submit.disabled = false;
        submit.textContent = "Guardar contenido";
      }
    });
  }
}

// ---------------------------------------------------------------------------
// Acciones de la vista
// ---------------------------------------------------------------------------
async function handleViewClick(event) {
  const button = event.target.closest("[data-action]");
  if (!button) return;
  const action = button.dataset.action;
  const id = button.dataset.id;

  if (action === "go-orders") setSection("orders");
  else if (action === "go-products") setSection("products");
  else if (action === "go-settings") setSection("settings");
  else if (action === "new-product") openProductForm();
  else if (action === "edit-product") openProductForm((state.products || []).find((product) => product.id === id));
  else if (action === "delete-product") await deleteProduct(id);
  else if (action === "manage-categories") openCategoriesManager();
  else if (action === "view-order") openOrderDetail(id);
  else if (action === "view-customer") openCustomerDetail(id);
  else if (action === "view-reservation") openReservationDetail(id);
  else if (action === "new-promotion") openPromotionForm();
  else if (action === "edit-promotion") openPromotionForm(data.promotions.find((promotion) => promotion.id === id));
  else if (action === "delete-promotion") await deletePromotion(id);
  else if (action === "new-zone") openZoneForm();
  else if (action === "edit-zone") openZoneForm((state.deliveryZones || []).find((zone) => zone.id === id));
  else if (action === "delete-zone") await deleteZone(id);
  else if (action === "new-expense") openExpenseForm();
  else if (action === "delete-expense") await deleteExpense(id);
  else if (action === "export-orders") exportOrders();
  else if (action === "export-customers") exportCustomers();
  else if (action === "export-report") exportReportProducts();
}

async function deleteProduct(id) {
  if (!assertWritable()) return;
  const product = (state.products || []).find((entry) => entry.id === id);
  if (!window.confirm(`¿Eliminar “${product?.name || "este producto"}”? Esta acción no se puede deshacer.`)) return;
  try {
    await adminDelete("products", id);
    toast("Producto eliminado.");
    await reloadAndRender();
  } catch (error) {
    toast(error.message || "No se pudo eliminar el producto.", "error");
  }
}

async function deletePromotion(id) {
  if (!assertWritable()) return;
  if (!window.confirm("¿Eliminar esta promoción?")) return;
  try {
    await adminDelete("promotions", id);
    toast("Promoción eliminada.");
    await reloadAndRender();
  } catch (error) {
    toast(error.message || "No se pudo eliminar la promoción.", "error");
  }
}

async function deleteZone(id) {
  if (!assertWritable()) return;
  if (!window.confirm("¿Eliminar esta zona de entrega?")) return;
  try {
    await adminDelete("delivery_zones", id);
    toast("Zona eliminada.");
    await reloadAndRender();
  } catch (error) {
    toast(error.message || "No se pudo eliminar la zona.", "error");
  }
}

async function deleteExpense(id) {
  if (!assertWritable()) return;
  if (!window.confirm("¿Eliminar este gasto?")) return;
  try {
    await adminDelete("expenses", id);
    toast("Gasto eliminado.");
    await reloadAndRender();
  } catch (error) {
    toast(error.message || "No se pudo eliminar el gasto.", "error");
  }
}

// ---------------------------------------------------------------------------
// Exportaciones CSV
// ---------------------------------------------------------------------------
function exportOrders() {
  const orders = ordersInReportPeriod();
  if (!orders.length) {
    toast("No hay pedidos para exportar en el período.", "warning");
    return;
  }
  const rows = orders.map((order) => ({
    Pedido: order.order_number,
    Fecha: dateTime(order.created_at),
    Cliente: order.customer_name,
    Telefono: order.customer_phone,
    Estado: order.status,
    Entrega: order.delivery_type === "envio" ? "Envio" : "Retiro",
    Direccion: order.address || "",
    Fecha_entrega: order.delivery_date || "",
    Horario: order.delivery_time || "",
    Subtotal: Number(order.subtotal_c || 0).toFixed(2),
    Descuento: Number(order.discount_c || 0).toFixed(2),
    Envio: Number(order.shipping_cost_c || 0).toFixed(2),
    Total: Number(order.total_c || 0).toFixed(2),
    Cupon: order.coupon_code || "",
    Observaciones: order.notes || "",
  }));
  downloadCsv(`pedidos-${localISO()}.csv`, rows);
}

function exportCustomers() {
  const customers = data.customers.map((customer) => {
    const stats = customerStats(customer);
    return {
      Cliente: customer.name,
      Telefono: customer.phone,
      Email: customer.email || "",
      Direccion: customer.address || "",
      Pedidos: stats.count,
      Total_comprado: Number(stats.total).toFixed(2),
      Ultimo_pedido: stats.last ? dateOnly(stats.last.created_at) : "",
    };
  });
  if (!customers.length) {
    toast("No hay clientes para exportar.", "warning");
    return;
  }
  downloadCsv(`clientes-${localISO()}.csv`, customers);
}

function exportReportProducts() {
  const orders = ordersInReportPeriod();
  const validIds = new Set(orders.map((order) => order.id));
  const map = new Map();
  data.orderItems
    .filter((item) => validIds.has(item.order_id))
    .forEach((item) => {
      const key = item.product_name || "Producto";
      const entry = map.get(key) || { name: key, quantity: 0, revenue: 0 };
      entry.quantity += Number(item.quantity) || 0;
      entry.revenue += Number(item.line_total_c) || 0;
      map.set(key, entry);
    });
  const rows = [...map.values()]
    .sort((a, b) => b.quantity - a.quantity)
    .map((item) => ({
      Producto: item.name,
      Unidades: item.quantity,
      Ingresos: Number(item.revenue).toFixed(2),
    }));
  if (!rows.length) {
    toast("No hay ventas para exportar en el período.", "warning");
    return;
  }
  downloadCsv(`productos-vendidos-${localISO()}.csv`, rows);
}

// ---------------------------------------------------------------------------
// Arranque
// ---------------------------------------------------------------------------
boot();

// Reasigna los formularios de configuración cada vez que se renderiza esa sección.
const originalRenderSection = renderSection;
renderSection = function patchedRenderSection(section) {
  originalRenderSection(section);
  if (section === "settings") bindSettingsForms();
};
