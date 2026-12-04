// Tienda pública de Los Caseros de Belén.
// Catálogo dinámico, carrito, checkout por WhatsApp y reservas personalizadas.

import {
  initBackend,
  isDemo,
  getState,
  getSetting,
  productBySlug,
  productById,
  categoryName,
  createReservation,
} from "./backend.js";
import { getCart, addItem, updateQuantity, removeItem, clearCart, subscribe } from "./cart.js";
import { openCheckout } from "./checkout.js";
import {
  $,
  $$,
  escapeHtml,
  money,
  toast,
  waLink,
  orderMessage,
  todayISO,
  revealOnScroll,
  debounce,
} from "./utils.js";

const FALLBACK_IMG =
  "data:image/svg+xml;charset=utf-8," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="900" height="700" viewBox="0 0 900 700"><rect width="900" height="700" fill="#e9e0d1"/><circle cx="450" cy="320" r="120" fill="#d8cbb6"/><text x="450" y="345" text-anchor="middle" font-family="Georgia,serif" font-size="110" font-style="italic" fill="#9b805b">C</text><text x="450" y="520" text-anchor="middle" font-family="Arial,sans-serif" font-size="22" letter-spacing="6" fill="#8c7a5d">LOS CASEROS DE BELÉN</text></svg>'
  );

const state = getState();
let activeCategory = "all";
let searchTerm = "";
let sortMode = "featured";
let productModal = null;
let loadError = false;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function truthy(value) {
  return value === true || value === "true" || value === 1 || value === "1";
}

function setting(key, fallback = "") {
  const value = getSetting(key, fallback);
  return value === undefined || value === null || value === "" ? fallback : value;
}

function productImage(product) {
  return product?.image_url || product?.images?.[0] || FALLBACK_IMG;
}

function productGallery(product) {
  const list = [product?.image_url, ...(product?.images || [])].filter(Boolean);
  return list.length ? [...new Set(list)] : [FALLBACK_IMG];
}

function isSoldOut(product) {
  return Boolean(product?.track_stock) && Number(product?.stock) <= 0;
}

function isLowStock(product) {
  const threshold = Number(setting("low_stock_threshold", 5)) || 5;
  return Boolean(product?.track_stock) && Number(product?.stock) > 0 && Number(product?.stock) <= threshold;
}

function waHref(message) {
  return waLink(setting("whatsapp_number", "5493835402279"), message);
}

function setMeta(name, content) {
  if (!content) return;
  let tag = document.querySelector(`meta[name="${name}"]`);
  if (!tag) {
    tag = document.createElement("meta");
    tag.setAttribute("name", name);
    document.head.appendChild(tag);
  }
  tag.setAttribute("content", content);
}

function setOgMeta(property, content) {
  if (!content) return;
  let tag = document.querySelector(`meta[property="${property}"]`);
  if (!tag) {
    tag = document.createElement("meta");
    tag.setAttribute("property", property);
    document.head.appendChild(tag);
  }
  tag.setAttribute("content", content);
}

// ---------------------------------------------------------------------------
// Configuración y enlaces
// ---------------------------------------------------------------------------
function applySettings() {
  const settings = state.settings || {};
  const address = setting("address", "General Roca 390, Belén, Catamarca");
  const hours = setting("hours", "Lunes a domingo, 9:00 a 13:00 y 17:00 a 21:00");
  const business = setting("business_name", "Los Caseros de Belén");

  window.__LCB_SETTINGS__ = settings;
  window.__LCB_DELIVERY_ZONES__ = state.deliveryZones || [];

  document.title = `${business} | Productos caseros y pedidos online`;
  const announcement = setting("announcement", "");
  if (announcement) $("#announcement").textContent = announcement;

  const generic = `Hola, ${business}. Quisiera hacer una consulta sobre los productos caseros.`;
  const href = waHref(generic);
  ["headerWhatsapp", "floatingWhatsapp", "mainWhatsapp", "footerWhatsapp", "customOrderLink"].forEach((id) => {
    const node = document.getElementById(id);
    if (node) node.href = href;
  });

  const heroAddress = $("#heroAddress");
  if (heroAddress) heroAddress.textContent = `${address} · ${hours}`;
  const heroHours = $("#heroHours");
  if (heroHours) heroHours.textContent = hours.replace(/^.*?,\s*/i, "");

  const contactAddress = $("#contactAddress");
  if (contactAddress) contactAddress.innerHTML = escapeHtml(address).replace(/,\s*/, "<br>");
  const contactHours = $("#contactHours");
  if (contactHours) contactHours.textContent = `Atención: ${hours}`;

  const footerAddress = $("#footerAddress");
  if (footerAddress) footerAddress.textContent = address;
  const footerHours = $("#footerHours");
  if (footerHours) footerHours.textContent = hours;

  const instagram = setting("instagram_url", "");
  const facebook = setting("facebook_url", "");
  const email = setting("contact_email", "");
  toggleSocial("#footerInstagram", instagram);
  toggleSocial("#footerFacebook", facebook);
  if (email) {
    const node = $("#footerEmail");
    node.hidden = false;
    node.href = `mailto:${email}`;
    node.textContent = "Email";
  }

  const disclaimer = setting("price_disclaimer", "");
  if (disclaimer) $("#priceDisclaimer").textContent = disclaimer;
}

function toggleSocial(selector, url) {
  const node = $(selector);
  if (!node) return;
  if (!url) {
    node.hidden = true;
    return;
  }
  node.hidden = false;
  node.href = url;
}

// ---------------------------------------------------------------------------
// Catálogo
// ---------------------------------------------------------------------------
function availableProducts() {
  return (state.products || []).filter((product) => product.available !== false);
}

function filteredProducts() {
  const term = searchTerm.trim().toLowerCase();
  let list = availableProducts();

  if (activeCategory !== "all") {
    list = list.filter((product) => product.category_id === activeCategory);
  }
  if (term) {
    list = list.filter((product) => {
      const haystack = [
        product.name,
        product.description,
        product.ingredients,
        ...(product.varieties || []),
        ...(product.sizes || []),
        categoryName(product.category_id),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(term);
    });
  }

  if (sortMode === "price-asc") list = [...list].sort((a, b) => Number(a.price_c) - Number(b.price_c));
  else if (sortMode === "price-desc") list = [...list].sort((a, b) => Number(b.price_c) - Number(a.price_c));
  else if (sortMode === "name") list = [...list].sort((a, b) => String(a.name).localeCompare(String(b.name), "es"));
  else list = [...list].sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)) || String(a.name).localeCompare(String(b.name), "es"));

  return list;
}

function renderCategories() {
  const host = $("#categoryChips");
  if (!host) return;
  const categories = (state.categories || []).filter((category) => category.active !== false);
  const valid = categories.some((category) => category.id === activeCategory);
  if (activeCategory !== "all" && !valid) activeCategory = "all";

  const chips = [
    `<button class="chip${activeCategory === "all" ? " is-active" : ""}" type="button" data-category="all">Todos</button>`,
    ...categories.map(
      (category) =>
        `<button class="chip${activeCategory === category.id ? " is-active" : ""}" type="button" data-category="${escapeHtml(category.id)}">${escapeHtml(category.name)}</button>`
    ),
  ];
  host.innerHTML = chips.join("");
}

function productCard(product) {
  const soldOut = isSoldOut(product);
  const low = isLowStock(product);
  const hasOptions = (product.sizes?.length || 0) > 0 || (product.varieties?.length || 0) > 0;
  const category = categoryName(product.category_id);
  const badges = [
    product.featured ? '<span class="product-tag product-tag--olive">Destacado</span>' : "",
    soldOut ? '<span class="product-tag product-tag--soldout">Sin stock</span>' : low ? `<span class="product-tag">Quedan ${Number(product.stock)}</span>` : "",
  ]
    .filter(Boolean)
    .join("");

  return `
    <article class="product-card" data-reveal>
      <div class="product-photo" data-open-product="${escapeHtml(product.id)}" role="button" tabindex="0" aria-label="Ver ${escapeHtml(product.name)}">
        <img src="${escapeHtml(productImage(product))}" alt="${escapeHtml(product.name)}" loading="lazy" decoding="async" onerror="this.src='${FALLBACK_IMG}'">
        <div class="product-badges">${badges}</div>
      </div>
      <div class="product-body">
        <p class="product-kind">${escapeHtml(category)}</p>
        <h3 data-open-product="${escapeHtml(product.id)}">${escapeHtml(product.name)}</h3>
        <p class="product-description">${escapeHtml(product.description || "Producto casero hecho a pedido.")}</p>
        <div class="product-meta">
          ${product.prep_time ? `<span>Preparación ${escapeHtml(product.prep_time)}</span>` : ""}
          ${(product.sizes || []).length ? `<span>${product.sizes.length} tamaños</span>` : ""}
          ${(product.varieties || []).length ? `<span>${product.varieties.length} variedades</span>` : ""}
        </div>
        <div class="product-bottom">
          <span class="price">${money(product.price_c)}<small>precio orientativo</small></span>
          <button class="add-cart" type="button" data-add-product="${escapeHtml(product.id)}" ${soldOut ? "disabled" : ""}>
            ${soldOut ? "Sin stock" : hasOptions ? "Elegir" : "Agregar"} <span>${soldOut ? "" : "→"}</span>
          </button>
        </div>
      </div>
    </article>`;
}

function renderEmptyState() {
  const title = $("#shopEmptyTitle");
  const text = $("#shopEmptyText");
  const reset = $("#shopEmptyReset");
  const whatsapp = $("#shopEmptyWhatsapp");
  if (!title || !text || !reset) return;

  if (whatsapp) {
    whatsapp.href = waLink(
      setting("whatsapp_number", "5493835402279"),
      "Hola, quiero consultar por un pedido especial."
    );
  }

  const category = activeCategory !== "all" ? categoryName(activeCategory) : "";
  const term = searchTerm.trim();

  if (loadError) {
    title.textContent = "No pudimos cargar el catálogo";
    text.textContent =
      "Revisá la conexión o la configuración de Supabase. Mientras tanto, escribinos por WhatsApp y te ayudamos a armar el pedido.";
    reset.hidden = false;
    reset.textContent = "Reintentar";
    reset.dataset.mode = "retry";
    return;
  }

  if (term) {
    title.textContent = `Sin resultados para “${term}”`;
    text.textContent =
      "Probá con otra palabra o mirá todas las categorías. También podés escribirnos y lo preparamos a pedido.";
    reset.hidden = false;
    reset.textContent = "Limpiar búsqueda";
    reset.dataset.mode = "search";
    return;
  }

  if (activeCategory !== "all") {
    title.textContent = `Todavía no hay productos en ${category}`;
    text.textContent =
      "Estamos actualizando esta categoría. Podés ver el resto del catálogo o consultarnos por WhatsApp para un pedido especial.";
    reset.hidden = false;
    reset.textContent = "Ver todo el catálogo";
    reset.dataset.mode = "category";
    return;
  }

  title.textContent = "Estamos preparando el catálogo";
  text.textContent =
    "Muy pronto vas a poder pedir online. Mientras tanto, escribinos por WhatsApp y coordinamos tu pedido.";
  reset.hidden = true;
}

function renderProducts() {
  const grid = $("#productGrid");
  if (!grid) return;
  const list = filteredProducts();
  const empty = $("#shopEmpty");

  if (!list.length) {
    grid.innerHTML = "";
    grid.hidden = true;
    if (empty) empty.hidden = false;
    renderEmptyState();
    return;
  }

  grid.hidden = false;
  empty.hidden = true;
  grid.innerHTML = list.map(productCard).join("");
  revealOnScroll(grid);
}

// ---------------------------------------------------------------------------
// Modal de producto
// ---------------------------------------------------------------------------
function closeProductModal({ updateHistory = true } = {}) {
  if (!productModal) return;
  const node = productModal;
  productModal = null;
  node.classList.remove("is-open");
  setTimeout(() => node.remove(), 220);
  syncScrollLock();
  document.title = `${setting("business_name", "Los Caseros de Belén")} | Productos caseros y pedidos online`;
  if (updateHistory && /^\/(p|c)\//.test(location.pathname)) {
    history.pushState({}, "", "/");
  }
}

function openProductModal(productId, { updateHistory = true } = {}) {
  const product = productById(productId);
  if (!product) {
    toast("Ese producto ya no está disponible.", "warning");
    return;
  }
  closeProductModal({ updateHistory: false });

  const gallery = productGallery(product);
  const hasSizes = (product.sizes || []).length > 0;
  const hasVarieties = (product.varieties || []).length > 0;
  const soldOut = isSoldOut(product);
  let selectedSize = hasSizes ? product.sizes[0] : "";
  let selectedVariety = hasVarieties ? product.varieties[0] : "";
  let quantity = 1;
  let activeImage = gallery[0];

  const node = document.createElement("div");
  node.className = "modal";
  node.setAttribute("role", "dialog");
  node.setAttribute("aria-modal", "true");
  node.setAttribute("aria-label", product.name);
  node.innerHTML = `
    <div class="modal__backdrop" data-close></div>
    <div class="modal__panel modal__panel--wide">
      <button class="modal__close" type="button" data-close aria-label="Cerrar">×</button>
      <div class="product-detail">
        <div>
          <div class="product-detail__media">
            <img id="detailImage" src="${escapeHtml(activeImage)}" alt="${escapeHtml(product.name)}" onerror="this.src='${FALLBACK_IMG}'">
          </div>
          ${
            gallery.length > 1
              ? `<div class="product-detail__thumbs">
                  ${gallery
                    .map(
                      (url, index) =>
                        `<button type="button" class="${index === 0 ? "is-active" : ""}" data-thumb="${escapeHtml(url)}"><img src="${escapeHtml(url)}" alt="Vista ${index + 1} de ${escapeHtml(product.name)}"></button>`
                    )
                    .join("")}
                </div>`
              : ""
          }
        </div>
        <div class="product-detail__info">
          <p class="eyebrow"><span></span> ${escapeHtml(categoryName(product.category_id))}</p>
          <h2>${escapeHtml(product.name)}</h2>
          <div class="product-detail__price">
            <strong>${money(product.price_c)}</strong>
            <small>precio orientativo</small>
          </div>
          <p class="product-detail__description">${escapeHtml(product.description || "Producto casero hecho a pedido.")}</p>

          ${
            hasSizes
              ? `<div class="option-group" data-option-group="size">
                  <span>Tamaño</span>
                  <div class="option-pills">
                    ${product.sizes
                      .map(
                        (size, index) =>
                          `<button class="option-pill${index === 0 ? " is-active" : ""}" type="button" data-option="size" data-value="${escapeHtml(size)}">${escapeHtml(size)}</button>`
                      )
                      .join("")}
                  </div>
                </div>`
              : ""
          }
          ${
            hasVarieties
              ? `<div class="option-group" data-option-group="variety">
                  <span>Variedad / sabor</span>
                  <div class="option-pills">
                    ${product.varieties
                      .map(
                        (variety, index) =>
                          `<button class="option-pill${index === 0 ? " is-active" : ""}" type="button" data-option="variety" data-value="${escapeHtml(variety)}">${escapeHtml(variety)}</button>`
                      )
                      .join("")}
                  </div>
                </div>`
              : ""
          }

          <div class="product-detail__facts">
            ${product.ingredients ? `<p><b>Ingredientes:</b> ${escapeHtml(product.ingredients)}</p>` : ""}
            ${product.allergens ? `<p><b>Alérgenos:</b> ${escapeHtml(product.allergens)}</p>` : ""}
            ${product.prep_time ? `<p><b>Preparación:</b> ${escapeHtml(product.prep_time)}</p>` : ""}
            ${product.track_stock ? `<p><b>Disponibilidad:</b> ${soldOut ? "Sin stock por el momento" : `${Number(product.stock)} unidades`}</p>` : ""}
            ${product.is_custom ? "<p><b>Pedido personalizado:</b> podemos ajustar detalles por WhatsApp.</p>" : ""}
          </div>

          <label class="field">
            <span>Observaciones para este producto</span>
            <textarea id="detailNotes" rows="2" placeholder="Ej: sin nueces, dedicatoria, color preferido…"></textarea>
          </label>

          <div class="product-detail__actions">
            <div class="qty-control">
              <button type="button" data-qty="-1" aria-label="Restar">−</button>
              <input id="detailQty" type="number" value="1" min="1" max="99" aria-label="Cantidad">
              <button type="button" data-qty="1" aria-label="Sumar">+</button>
            </div>
            <button class="button button-dark" type="button" id="detailAdd" ${soldOut ? "disabled" : ""}>
              ${soldOut ? "Sin stock" : "Agregar al carrito"} <span>${soldOut ? "" : "+"}</span>
            </button>
          </div>
          <p class="form-note" style="margin-top:14px;">El precio final y la disponibilidad se confirman al guardar el pedido.</p>
        </div>
      </div>
    </div>`;
  document.body.appendChild(node);
  productModal = node;
  requestAnimationFrame(() => node.classList.add("is-open"));
  syncScrollLock();

  document.title = `${product.name} | ${setting("business_name", "Los Caseros de Belén")}`;
  setMeta("description", product.description || `Comprá ${product.name} casero en Belén, Catamarca.`);
  setOgMeta("og:title", `${product.name} | ${setting("business_name", "Los Caseros de Belén")}`);
  setOgMeta("og:description", product.description || "Producto casero con pedido por WhatsApp.");
  setOgMeta("og:image", productImage(product));

  if (updateHistory) {
    const url = `/p/${product.slug}`;
    if (location.pathname !== url) history.pushState({ product: product.slug }, "", url);
  }

  node.querySelectorAll("[data-close]").forEach((el) => {
    el.addEventListener("click", () => closeProductModal());
  });

  node.querySelectorAll("[data-thumb]").forEach((thumb) => {
    thumb.addEventListener("click", () => {
      activeImage = thumb.dataset.thumb;
      $("#detailImage", node).src = activeImage;
      node.querySelectorAll("[data-thumb]").forEach((other) => other.classList.toggle("is-active", other === thumb));
    });
  });

  node.querySelectorAll("[data-option]").forEach((pill) => {
    pill.addEventListener("click", () => {
      const group = pill.dataset.option;
      node.querySelectorAll(`[data-option="${group}"]`).forEach((other) => other.classList.toggle("is-active", other === pill));
      if (group === "size") selectedSize = pill.dataset.value;
      if (group === "variety") selectedVariety = pill.dataset.value;
    });
  });

  const qtyInput = $("#detailQty", node);
  const clampQty = () => {
    const next = Math.min(99, Math.max(1, Math.floor(Number(qtyInput.value) || 1)));
    qtyInput.value = String(next);
    quantity = next;
  };
  qtyInput.addEventListener("change", clampQty);
  qtyInput.addEventListener("input", () => {
    quantity = Math.max(1, Math.floor(Number(qtyInput.value) || 1));
  });
  node.querySelectorAll("[data-qty]").forEach((button) => {
    button.addEventListener("click", () => {
      quantity = Math.min(99, Math.max(1, quantity + Number(button.dataset.qty)));
      qtyInput.value = String(quantity);
    });
  });

  $("#detailAdd", node).addEventListener("click", () => {
    if (soldOut) return;
    clampQty();
    addItem(product, {
      quantity,
      size: selectedSize,
      variety: selectedVariety,
      notes: $("#detailNotes", node).value.trim(),
    });
    toast(`${product.name} agregado al carrito.`);
    closeProductModal();
    openCart();
  });
}

// ---------------------------------------------------------------------------
// Carrito
// ---------------------------------------------------------------------------
function syncScrollLock() {
  const drawerOpen = $("#cartDrawer")?.classList.contains("is-open");
  const modalOpen = Boolean(document.querySelector(".modal.is-open"));
  document.body.classList.toggle("no-scroll", Boolean(drawerOpen || modalOpen));
}

function openCart() {
  $("#cartDrawer")?.classList.add("is-open");
  $("#cartBackdrop")?.classList.add("is-open");
  $("#cartDrawer")?.setAttribute("aria-hidden", "false");
  $("#cartTrigger")?.setAttribute("aria-expanded", "true");
  syncScrollLock();
}

function closeCart() {
  $("#cartDrawer")?.classList.remove("is-open");
  $("#cartBackdrop")?.classList.remove("is-open");
  $("#cartDrawer")?.setAttribute("aria-hidden", "true");
  $("#cartTrigger")?.setAttribute("aria-expanded", "false");
  syncScrollLock();
}

function cartItemHtml(item) {
  return `
    <div class="cart-item" data-cart-item="${escapeHtml(item.key)}">
      <div class="cart-item__media">
        <img src="${escapeHtml(item.image_url || FALLBACK_IMG)}" alt="${escapeHtml(item.name)}" loading="lazy" onerror="this.src='${FALLBACK_IMG}'">
      </div>
      <div>
        <div class="cart-item__top">
          <div>
            <h4>${escapeHtml(item.name)}</h4>
            <span class="cart-item__variant">${escapeHtml([item.size, item.variety].filter(Boolean).join(" · ") || "Presentación estándar")}</span>
            ${item.notes ? `<p class="cart-item__note">Obs: ${escapeHtml(item.notes)}</p>` : ""}
          </div>
          <button class="cart-remove" type="button" data-cart-action="remove" data-key="${escapeHtml(item.key)}" aria-label="Quitar ${escapeHtml(item.name)}">×</button>
        </div>
        <div class="cart-item__bottom">
          <div class="qty-control">
            <button type="button" data-cart-action="dec" data-key="${escapeHtml(item.key)}" aria-label="Restar">−</button>
            <input type="number" min="1" max="99" value="${Number(item.quantity)}" data-cart-action="set" data-key="${escapeHtml(item.key)}" aria-label="Cantidad de ${escapeHtml(item.name)}">
            <button type="button" data-cart-action="inc" data-key="${escapeHtml(item.key)}" aria-label="Sumar">+</button>
          </div>
          <span class="cart-item__price">${money(Number(item.price_c) * Number(item.quantity))}</span>
        </div>
      </div>
    </div>`;
}

function renderCart(cart) {
  const count = $("#cartCount");
  if (count) {
    count.textContent = String(cart.count);
    count.dataset.empty = String(cart.count === 0);
  }

  const body = $("#cartBody");
  const foot = $("#cartFoot");
  if (!body || !foot) return;

  if (!cart.items.length) {
    body.innerHTML = `
      <div class="cart-empty">
        <h3>Tu carrito está vacío</h3>
        <p>Agregá productos caseros desde el catálogo y volvé para confirmar tu pedido.</p>
        <button class="button button-light button-sm" type="button" data-cart-action="browse">Ver productos</button>
      </div>`;
    foot.innerHTML = `<p class="cart-note">Los pedidos se preparan con reserva previa.</p>`;
    return;
  }

  body.innerHTML = `<div class="cart-items">${cart.items.map(cartItemHtml).join("")}</div>`;
  foot.innerHTML = `
    <div class="cart-total-row"><span>Total estimado</span><strong>${money(cart.subtotal)}</strong></div>
    <button class="button button-dark" type="button" id="cartCheckout">Confirmar pedido <span>↗</span></button>
    <div class="cart-foot-actions">
      <button type="button" data-cart-action="continue">Seguir comprando</button>
      <button type="button" data-cart-action="clear">Vaciar carrito</button>
    </div>
    <p class="cart-note">El pedido se guarda antes de abrir WhatsApp. El envío y los descuentos se validan al confirmar.</p>`;
}

function handleCartAction(event) {
  const target = event.target.closest("[data-cart-action]");
  if (!target) return;
  const action = target.dataset.cartAction;
  const key = target.dataset.key;

  if (action === "remove") removeItem(key);
  else if (action === "inc") {
    const item = getCart().items.find((entry) => entry.key === key);
    if (item) updateQuantity(key, Number(item.quantity) + 1);
  } else if (action === "dec") {
    const item = getCart().items.find((entry) => entry.key === key);
    if (item) updateQuantity(key, Number(item.quantity) - 1);
  } else if (action === "set") {
    // El valor se aplica en "change" para no saltar en cada tecla.
    return;
  } else if (action === "clear") {
    if (window.confirm("¿Vaciar el carrito?")) clearCart();
  } else if (action === "continue" || action === "browse") {
    closeCart();
    document.getElementById("tienda")?.scrollIntoView({ behavior: "smooth" });
  }
}

function bindCartChange(event) {
  const input = event.target.closest('input[data-cart-action="set"]');
  if (!input) return;
  updateQuantity(input.dataset.key, input.value);
}

// ---------------------------------------------------------------------------
// Reservas
// ---------------------------------------------------------------------------
function bindReservationForm() {
  const form = $("#reservationForm");
  if (!form) return;

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const submit = $("#reservationSubmit");
    const status = $("#reservationStatus");
    const data = Object.fromEntries(new FormData(form).entries());

    if (!String(data.customer_name || "").trim()) return toast("Ingresá tu nombre.", "warning");
    if (String(data.phone || "").replace(/\D/g, "").length < 6) return toast("Ingresá un teléfono válido.", "warning");
    if (!String(data.product_requested || "").trim()) return toast("Indicá el producto o tipo de pedido.", "warning");

    const payload = {
      customer_name: data.customer_name.trim(),
      phone: data.phone.trim(),
      product_requested: data.product_requested.trim(),
      event_date: data.event_date || null,
      people_count: data.people_count ? Number(data.people_count) : null,
      size: data.size?.trim() || null,
      flavor: data.flavor?.trim() || null,
      decoration: data.decoration?.trim() || null,
      description: data.description?.trim() || null,
      estimated_budget: data.estimated_budget ? Number(data.estimated_budget) : null,
      deposit: data.deposit ? Number(data.deposit) : 0,
    };

    const waWindow = window.open("", "_blank");
    submit.disabled = true;
    submit.innerHTML = "Guardando solicitud…";
    status.textContent = "Registrando la solicitud…";

    try {
      const result = await createReservation(payload);
      const message = orderMessage({
        order: { reservation_number: result.reservation_number },
        customer: { name: payload.customer_name, phone: payload.phone },
        delivery: payload,
        settings: state.settings || {},
        isReservation: true,
      });
      const url = waLink(result.whatsapp_number || setting("whatsapp_number", "5493835402279"), message);
      if (waWindow) waWindow.location.href = url;
      else window.open(url, "_blank", "noopener");

      status.textContent = `Solicitud ${result.reservation_number} guardada. Abriendo WhatsApp…`;
      toast(`Solicitud ${result.reservation_number} guardada.`);
      form.reset();
    } catch (error) {
      if (waWindow) waWindow.close();
      status.textContent = "";
      toast(error.message || "No se pudo guardar la solicitud.", "error");
    } finally {
      submit.disabled = false;
      submit.innerHTML = 'Guardar solicitud y abrir WhatsApp <span>↗</span>';
    }
  });
}

// ---------------------------------------------------------------------------
// Contenido configurable
// ---------------------------------------------------------------------------
function renderContent() {
  const content = state.content || {};

  const about = $("#aboutText");
  if (about && content.about) about.textContent = content.about;
  const history = $("#aboutHistory");
  if (history && content.history) {
    history.textContent = content.history;
    history.hidden = false;
  }
  const elaboration = $("#aboutElaboration");
  if (elaboration && content.elaboration) {
    elaboration.textContent = content.elaboration;
    elaboration.hidden = false;
  }

  const delivery = $("#deliveryInfoText");
  if (delivery) {
    if (content.delivery_info) delivery.textContent = content.delivery_info;
    else {
      const zones = (state.deliveryZones || []).filter((zone) => zone.active !== false);
      const zoneText = zones.length
        ? ` Zonas: ${zones.map((zone) => `${zone.name} (${money(zone.cost_c)})`).join(", ")}.`
        : " El envío se coordina por WhatsApp según la zona.";
      delivery.textContent = `Retiro en ${setting("address", "General Roca 390, Belén, Catamarca")}.${zoneText}`;
    }
  }

  const payment = $("#paymentInfoText");
  if (payment) {
    if (content.payment_info) payment.textContent = content.payment_info;
    else {
      const methods = [];
      const alias = setting("bank_alias", "");
      const cbu = setting("bank_cbu", "");
      if (alias || cbu) {
        methods.push(`Transferencia${alias ? ` (alias ${alias})` : ""}${cbu ? ` (CBU ${cbu})` : ""}`);
      } else {
        methods.push("Transferencia (datos al confirmar)");
      }
      if (truthy(setting("cash_enabled", true))) methods.push("Efectivo");
      if (truthy(setting("pickup_payment_enabled", true))) methods.push("Pago al retirar");
      const deposit = Number(setting("deposit_percent", 0)) || 0;
      payment.textContent = `${methods.join(" · ")}.${deposit ? ` Para reservas personalizadas se puede acordar una seña del ${deposit}%.` : ""} Los pagos se confirman por WhatsApp; la web no cobra automáticamente.`;
    }
  }
}

const DEFAULT_FAQ = [
  {
    q: "¿Cómo hago un pedido?",
    a: "Elegí los productos en la tienda, agregalos al carrito y completá tus datos. El pedido se guarda en el sistema antes de abrir WhatsApp, y después lo confirmás con nosotros por ese medio.",
  },
  {
    q: "¿Cuánto tarda la preparación?",
    a: "Cada producto indica un tiempo estimado de preparación. Los pedidos se elaboran con reserva previa para asegurar que estén frescos.",
  },
  {
    q: "¿Puedo retirar en el local?",
    a: "Sí. El retiro es en General Roca 390, Belén, Catamarca, dentro de los horarios de atención: 9:00 a 13:00 y 17:00 a 21:00.",
  },
  {
    q: "¿Hacen envíos a domicilio?",
    a: "Los envíos se coordinan por WhatsApp según la zona. Si hay zonas y costos configurados, aparecen al completar el pedido.",
  },
  {
    q: "¿Cómo puedo pagar?",
    a: "Las formas de pago se acuerdan por WhatsApp: efectivo, transferencia o pago al retirar, según corresponda. La web no procesa pagos automáticamente.",
  },
  {
    q: "¿Puedo pedir una torta o algo personalizado?",
    a: "Sí. Usá el formulario de reservas para contarnos la fecha, la cantidad de personas, el tamaño, el sabor y la decoración que tenés en mente.",
  },
];

function parsePairs(text) {
  return String(text || "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [first, ...rest] = line.split("|");
      return { first: first.trim(), second: rest.join("|").trim() };
    })
    .filter((pair) => pair.first && pair.second);
}

function renderFaq() {
  const host = $("#faqList");
  if (!host) return;
  const custom = parsePairs(state.content?.faq);
  const items = custom.length ? custom.map((pair) => ({ q: pair.first, a: pair.second })) : DEFAULT_FAQ;
  host.innerHTML = items
    .map(
      (item, index) => `
      <div class="faq-item">
        <button class="faq-question" type="button" aria-expanded="false" aria-controls="faqAnswer${index}">
          ${escapeHtml(item.q)}
        </button>
        <div class="faq-answer" id="faqAnswer${index}"><p>${escapeHtml(item.a)}</p></div>
      </div>`
    )
    .join("");
}

function renderReviews() {
  const section = $("#opiniones");
  const host = $("#reviewGrid");
  if (!section || !host) return;
  const custom = parsePairs(state.content?.reviews);
  if (!custom.length) {
    section.hidden = true;
    return;
  }
  section.hidden = false;
  host.innerHTML = custom
    .map((pair) => {
      const stars = Math.min(5, Math.max(1, Number(pair.second) || 5));
      return `
        <article class="review-card">
          <div class="review-stars">${"★".repeat(stars)}${"☆".repeat(5 - stars)}</div>
          <p>“${escapeHtml(pair.first)}”</p>
          <div class="review-author"><span class="review-avatar">${escapeHtml((pair.first || "C")[0].toUpperCase())}</span> Cliente de Los Caseros de Belén</div>
        </article>`;
    })
    .join("");
}

// ---------------------------------------------------------------------------
// Rutas amigables
// ---------------------------------------------------------------------------
function handleRoute() {
  const productMatch = location.pathname.match(/^\/p\/([^/]+)\/?$/);
  if (productMatch) {
    const product = productBySlug(decodeURIComponent(productMatch[1]));
    if (product) {
      openProductModal(product.id, { updateHistory: false });
    } else {
      toast("Ese producto ya no está disponible.", "warning");
      history.replaceState({}, "", "/");
    }
    return;
  }

  const categoryMatch = location.pathname.match(/^\/c\/([^/]+)\/?$/);
  if (categoryMatch) {
    const slug = decodeURIComponent(categoryMatch[1]);
    const category = (state.categories || []).find((item) => item.slug === slug);
    if (category) {
      activeCategory = category.id;
      renderCategories();
      renderProducts();
      document.getElementById("tienda")?.scrollIntoView({ behavior: "smooth" });
    } else {
      history.replaceState({}, "", "/");
    }
    return;
  }

  closeProductModal({ updateHistory: false });
}

// ---------------------------------------------------------------------------
// Eventos
// ---------------------------------------------------------------------------
function bindEvents() {
  const nav = $("#storeNav");
  const toggle = $("#menuToggle");
  toggle?.addEventListener("click", () => {
    const open = !nav.classList.contains("is-open");
    nav.classList.toggle("is-open", open);
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? "Cerrar menú" : "Abrir menú");
  });
  nav?.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => {
      nav.classList.remove("is-open");
      toggle?.setAttribute("aria-expanded", "false");
    });
  });

  $("#productSearch")?.addEventListener(
    "input",
    debounce((event) => {
      searchTerm = event.target.value;
      renderProducts();
    }, 180)
  );

  $("#productSort")?.addEventListener("change", (event) => {
    sortMode = event.target.value;
    renderProducts();
  });

  $("#categoryChips")?.addEventListener("click", (event) => {
    const chip = event.target.closest("[data-category]");
    if (!chip) return;
    activeCategory = chip.dataset.category;
    renderCategories();
    renderProducts();
  });

  $("#shopEmptyReset")?.addEventListener("click", (event) => {
    const mode = event.currentTarget.dataset.mode;
    if (mode === "retry") {
      location.reload();
      return;
    }
    searchTerm = "";
    activeCategory = "all";
    const search = $("#productSearch");
    if (search) search.value = "";
    renderCategories();
    renderProducts();
    document.getElementById("tienda")?.scrollIntoView({ behavior: "smooth", block: "start" });
  });

  $("#productGrid")?.addEventListener("click", (event) => {
    const addButton = event.target.closest("[data-add-product]");
    if (addButton && !addButton.disabled) {
      const product = productById(addButton.dataset.addProduct);
      if (!product) return;
      const hasOptions = (product.sizes?.length || 0) > 0 || (product.varieties?.length || 0) > 0;
      if (hasOptions) {
        openProductModal(product.id);
      } else {
        addItem(product, { quantity: 1 });
        toast(`${product.name} agregado al carrito.`);
        openCart();
      }
      return;
    }
    const openTarget = event.target.closest("[data-open-product]");
    if (openTarget) openProductModal(openTarget.dataset.openProduct);
  });

  $("#productGrid")?.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    const target = event.target.closest("[data-open-product]");
    if (!target) return;
    event.preventDefault();
    openProductModal(target.dataset.openProduct);
  });

  $("#cartTrigger")?.addEventListener("click", openCart);
  $("#cartClose")?.addEventListener("click", closeCart);
  $("#cartBackdrop")?.addEventListener("click", closeCart);

  $("#cartBody")?.addEventListener("click", handleCartAction);
  $("#cartFoot")?.addEventListener("click", (event) => {
    if (event.target.closest("#cartCheckout")) {
      openCheckout({ onOrderCreated: () => closeCart() });
      return;
    }
    handleCartAction(event);
  });
  $("#cartBody")?.addEventListener("change", bindCartChange);
  $("#cartFoot")?.addEventListener("change", bindCartChange);

  $("#faqList")?.addEventListener("click", (event) => {
    const button = event.target.closest(".faq-question");
    if (!button) return;
    const item = button.closest(".faq-item");
    const open = !item.classList.contains("is-open");
    item.classList.toggle("is-open", open);
    button.setAttribute("aria-expanded", String(open));
  });

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (productModal) closeProductModal();
    else if ($("#cartDrawer")?.classList.contains("is-open")) closeCart();
  });

  window.addEventListener("popstate", handleRoute);

  // Cierra el menú móvil al cambiar de tamaño.
  window.addEventListener("resize", () => {
    if (window.innerWidth > 900) {
      nav?.classList.remove("is-open");
      toggle?.setAttribute("aria-expanded", "false");
    }
  });
}

// ---------------------------------------------------------------------------
// Arranque
// ---------------------------------------------------------------------------
async function main() {
  try {
    await initBackend();
  } catch (error) {
    console.error(error);
    loadError = true;
    toast("No se pudo cargar el catálogo. Revisá la configuración de Supabase.", "error");
  }

  applySettings();
  if (isDemo()) $("#demoBanner")?.classList.add("is-visible");

  renderCategories();
  renderProducts();
  renderContent();
  renderFaq();
  renderReviews();
  bindEvents();
  bindReservationForm();
  subscribe(renderCart);
  handleRoute();
  revealOnScroll();

  const year = $("#year");
  if (year) year.textContent = String(new Date().getFullYear());
}

main();
