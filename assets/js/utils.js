// Utilidades compartidas entre la tienda y el panel administrativo.

export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

export function escapeHtml(value = "") {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

export function money(value = 0) {
  const number = Number(value) || 0;
  return new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: "ARS",
    maximumFractionDigits: number % 1 === 0 ? 0 : 2,
  }).format(number);
}

export function number(value = 0) {
  return new Intl.NumberFormat("es-AR").format(Number(value) || 0);
}

export function slugify(text = "") {
  return String(text)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function formatDate(value, options = {}) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return new Intl.DateTimeFormat("es-AR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    ...options,
  }).format(date);
}

export function todayISO(offsetDays = 0) {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  return date.toISOString().slice(0, 10);
}

export function downloadCsv(filename, rows) {
  if (!rows.length) return;
  const headers = Object.keys(rows[0]);
  const escape = (cell) => {
    const text = cell === null || cell === undefined ? "" : String(cell);
    return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  };
  const csv = [headers.join(";"), ...rows.map((row) => headers.map((h) => escape(row[h])).join(";"))].join("\n");
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function waLink(phone, message) {
  const clean = String(phone || "").replace(/[^\d]/g, "");
  return `https://wa.me/${clean}?text=${encodeURIComponent(message)}`;
}

export function orderMessage({ order, customer, items, delivery, settings, isReservation = false }) {
  const lines = [];
  if (isReservation) {
    lines.push(`Hola, ${settings.business_name || "Los Caseros de Belén"}. Quisiera solicitar una reserva personalizada.`);
    lines.push(`N° de reserva: *${order.reservation_number}*`);
    lines.push(`Cliente: ${customer.name}`);
    lines.push(`Teléfono: ${customer.phone}`);
    lines.push(`Producto solicitado: ${delivery.product_requested || "—"}`);
    lines.push(`Fecha del evento: ${delivery.event_date || "a confirmar"}`);
    lines.push(`Personas: ${delivery.people_count || "a confirmar"}`);
    lines.push(`Tamaño: ${delivery.size || "a confirmar"} · Sabor: ${delivery.flavor || "a confirmar"}`);
    if (delivery.decoration) lines.push(`Decoración: ${delivery.decoration}`);
    if (delivery.description) lines.push(`Detalle: ${delivery.description}`);
    if (delivery.estimated_budget) lines.push(`Presupuesto estimado: ${money(delivery.estimated_budget)}`);
    if (delivery.deposit) lines.push(`Seña ofrecida: ${money(delivery.deposit)}`);
    lines.push("Quedo a la espera de la confirmación. Gracias.");
    return lines.join("\n");
  }

  lines.push(`Hola, ${settings.business_name || "Los Caseros de Belén"}. Quisiera confirmar el siguiente pedido.`);
  lines.push(`N° de pedido: *${order.order_number}*`);
  lines.push(`Cliente: ${customer.name} · Tel: ${customer.phone}`);
  lines.push("");
  lines.push("*Productos*");
  items.forEach((item, index) => {
    lines.push(`${index + 1}) ${item.quantity} x ${item.name}` +
      `${item.size ? ` · ${item.size}` : ""}${item.variety ? ` · ${item.variety}` : ""}`);
    lines.push(`   Unitario: ${money(item.unit_price_c)} · Subtotal: ${money(item.line_total_c)}`);
    if (item.notes) lines.push(`   Obs: ${item.notes}`);
  });
  lines.push("");
  lines.push(`Subtotal: ${money(order.subtotal)}`);
  if (order.discount > 0) lines.push(`Descuento: -${money(order.discount)}`);
  if (order.shipping > 0) lines.push(`Envío: ${money(order.shipping)}`);
  lines.push(`*Total: ${money(order.total)}*`);
  lines.push("");
  lines.push(`Entrega: ${delivery.delivery_type === "envio" ? "Envío a domicilio" : "Retiro en el local"}`);
  if (delivery.delivery_type === "envio" && delivery.address) lines.push(`Dirección: ${delivery.address}`);
  if (delivery.delivery_zone_name) lines.push(`Zona: ${delivery.delivery_zone_name}`);
  if (delivery.delivery_date) lines.push(`Fecha solicitada: ${delivery.delivery_date}`);
  if (delivery.delivery_time) lines.push(`Horario: ${delivery.delivery_time}`);
  if (delivery.payment_method) lines.push(`Pago previsto: ${delivery.payment_method}`);
  if (delivery.notes) lines.push(`Observaciones: ${delivery.notes}`);
  lines.push("El pedido quedó registrado en el sistema. Quedo a la espera de la confirmación.");
  return lines.join("\n");
}

export function toast(message, type = "success") {
  let host = $("#toastHost");
  if (!host) {
    host = document.createElement("div");
    host.id = "toastHost";
    host.className = "toast-host";
    document.body.appendChild(host);
  }
  const node = document.createElement("div");
  node.className = `toast toast--${type}`;
  node.textContent = message;
  host.appendChild(node);
  requestAnimationFrame(() => node.classList.add("is-visible"));
  setTimeout(() => {
    node.classList.remove("is-visible");
    setTimeout(() => node.remove(), 300);
  }, 4200);
}

export function debounce(fn, ms = 200) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
}

export function revealOnScroll(root = document) {
  const items = $$("[data-reveal]", root);
  if (!("IntersectionObserver" in window)) {
    items.forEach((el) => el.classList.add("is-revealed"));
    return;
  }
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add("is-revealed");
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.12 });
  items.forEach((el) => observer.observe(el));
}
