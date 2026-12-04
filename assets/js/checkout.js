// Checkout: guarda el pedido en la base y recién después abre WhatsApp.

import { createOrder, getSetting } from "./backend.js";
import { getCart, clearCart } from "./cart.js";
import { $, escapeHtml, money, orderMessage, toast, todayISO, waLink } from "./utils.js";

function closeModal(modal) {
  modal.classList.remove("is-open");
  document.body.classList.remove("no-scroll");
  setTimeout(() => modal.remove(), 200);
}

export function openCheckout({ onOrderCreated } = {}) {
  const cart = getCart();
  if (!cart.items.length) {
    toast("Tu carrito está vacío.", "warning");
    return;
  }

  const zones = window.__LCB_DELIVERY_ZONES__ || [];
  const settings = window.__LCB_SETTINGS__ || {};
  const defaultShipping = Number(getSetting("default_shipping_cost", 0)) || 0;
  const depositPercent = Number(getSetting("deposit_percent", 30)) || 0;
  const modal = document.createElement("div");
  modal.className = "modal";
  modal.setAttribute("role", "dialog");
  modal.setAttribute("aria-modal", "true");
  modal.setAttribute("aria-label", "Finalizar pedido");

  const itemsHtml = cart.items
    .map(
      (item) => `
      <li class="checkout-item">
        <div>
          <strong>${escapeHtml(item.name)}</strong>
          <small>${escapeHtml([item.size, item.variety].filter(Boolean).join(" · ") || "Presentación estándar")}</small>
          ${item.notes ? `<small class="checkout-item__note">Obs: ${escapeHtml(item.notes)}</small>` : ""}
        </div>
        <span>${item.quantity} × ${money(item.price_c)}</span>
      </li>`
    )
    .join("");

  const zoneOptions = zones
    .map((zone) => `<option value="${escapeHtml(zone.id)}" data-cost="${Number(zone.cost_c) || 0}">${escapeHtml(zone.name)} · ${money(zone.cost_c)}</option>`)
    .join("");

  modal.innerHTML = `
    <div class="modal__backdrop" data-close></div>
    <div class="modal__panel modal__panel--wide">
      <button class="modal__close" type="button" data-close aria-label="Cerrar">×</button>
      <p class="eyebrow"><span></span> ÚLTIMO PASO</p>
      <h2 class="modal__title">Confirmá tu pedido</h2>
      <p class="modal__lead">Guardamos el pedido antes de abrir WhatsApp, así no se pierde aunque no llegues a enviar el mensaje.</p>

      <div class="checkout-layout">
        <form class="checkout-form" id="checkoutForm" novalidate>
          <div class="form-grid">
            <label class="field">
              <span>Nombre y apellido *</span>
              <input name="customer_name" required autocomplete="name" placeholder="Ej: Ana Pérez">
            </label>
            <label class="field">
              <span>Teléfono / WhatsApp *</span>
              <input name="customer_phone" required autocomplete="tel" inputmode="tel" placeholder="Ej: 3835 40 2279">
            </label>
            <label class="field field--full">
              <span>Email (opcional)</span>
              <input name="customer_email" type="email" autocomplete="email" placeholder="tu@email.com">
            </label>
          </div>

          <fieldset class="field field--full">
            <legend>Modalidad de entrega *</legend>
            <div class="radio-row">
              <label class="radio-card">
                <input type="radio" name="delivery_type" value="retiro" checked>
                <span><b>Retiro en el local</b><small>General Roca 390</small></span>
              </label>
              <label class="radio-card">
                <input type="radio" name="delivery_type" value="envio">
                <span><b>Envío a domicilio</b><small>Coordinar zona y costo</small></span>
              </label>
            </div>
          </fieldset>

          <div class="form-grid shipping-fields" id="shippingFields" hidden>
            <label class="field field--full">
              <span>Dirección de entrega *</span>
              <input name="address" autocomplete="street-address" placeholder="Calle, número, barrio">
            </label>
            <label class="field field--full">
              <span>Zona de entrega</span>
              <select name="delivery_zone_id">
                <option value="">A coordinar / costo configurable</option>
                ${zoneOptions}
              </select>
            </label>
          </div>

          <div class="form-grid">
            <label class="field">
              <span>Fecha deseada</span>
              <input name="delivery_date" type="date" min="${todayISO()}">
            </label>
            <label class="field">
              <span>Horario</span>
              <select name="delivery_time">
                <option value="">A coordinar</option>
                <option>9:00 a 11:00</option>
                <option>11:00 a 13:00</option>
                <option>17:00 a 19:00</option>
                <option>19:00 a 21:00</option>
              </select>
            </label>
            <label class="field">
              <span>Forma de pago</span>
              <select name="payment_method">
                <option value="consultar">A coordinar</option>
                ${getSetting("cash_enabled", true) ? '<option value="efectivo">Efectivo</option>' : ""}
                <option value="transferencia">Transferencia</option>
                ${getSetting("pickup_payment_enabled", true) ? '<option value="pago al retirar">Pago al retirar</option>' : ""}
              </select>
            </label>
            <label class="field">
              <span>Cupón (opcional)</span>
              <input name="coupon" placeholder="Código promocional" autocomplete="off">
            </label>
          </div>

          <label class="field field--full">
            <span>Observaciones del pedido</span>
            <textarea name="notes" rows="3" placeholder="Alergias, dedicatoria, horario especial, etc."></textarea>
          </label>

          <p class="form-note">Seña para reservas personalizadas: ${depositPercent}% del total (se coordina por WhatsApp; no se cobra automáticamente desde la web).</p>

          <div class="checkout-submit">
            <button class="button button-dark" type="submit" id="checkoutSubmit">Guardar pedido y abrir WhatsApp <span>↗</span></button>
            <span class="checkout-status" id="checkoutStatus" role="status"></span>
          </div>
        </form>

        <aside class="checkout-summary">
          <h3>Tu pedido</h3>
          <ul class="checkout-items">${itemsHtml}</ul>
          <div class="summary-line"><span>Subtotal</span><strong id="checkoutSubtotal">${money(cart.subtotal)}</strong></div>
          <div class="summary-line"><span>Envío</span><strong id="checkoutShipping">$0</strong></div>
          <div class="summary-line summary-line--total"><span>Total</span><strong id="checkoutTotal">${money(cart.subtotal)}</strong></div>
          <p class="summary-hint">El descuento por cupón y el costo de envío final se validan al guardar el pedido.</p>
          <a class="summary-whatsapp" href="${waLink(getSetting("whatsapp_number", "5493835402279"), "Hola, tengo una consulta sobre mi pedido.")}" target="_blank" rel="noopener">¿Dudas? Escribinos por WhatsApp</a>
        </aside>
      </div>
    </div>`;

  document.body.appendChild(modal);
  document.body.classList.add("no-scroll");
  requestAnimationFrame(() => modal.classList.add("is-open"));

  const form = $("#checkoutForm", modal);
  const shippingFields = $("#shippingFields", modal);
  const shippingEl = $("#checkoutShipping", modal);
  const totalEl = $("#checkoutTotal", modal);
  const zoneSelect = form.elements.delivery_zone_id;
  const statusEl = $("#checkoutStatus", modal);

  function currentShipping() {
    if (form.elements.delivery_type.value !== "envio") return 0;
    const option = zoneSelect.selectedOptions[0];
    return option && option.value ? Number(option.dataset.cost) || 0 : defaultShipping;
  }

  function updateTotals() {
    const shipping = currentShipping();
    shippingEl.textContent = money(shipping);
    totalEl.textContent = money(cart.subtotal + shipping);
  }

  form.elements.delivery_type.forEach((radio) => {
    radio.addEventListener("change", () => {
      const isShipping = form.elements.delivery_type.value === "envio";
      shippingFields.hidden = !isShipping;
      form.elements.address.required = isShipping;
      updateTotals();
    });
  });
  zoneSelect.addEventListener("change", updateTotals);
  updateTotals();

  modal.querySelectorAll("[data-close]").forEach((el) => {
    el.addEventListener("click", () => closeModal(modal));
  });
  document.addEventListener(
    "keydown",
    (event) => {
      if (event.key === "Escape" && modal.isConnected) closeModal(modal);
    },
    { once: true }
  );

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const submit = $("#checkoutSubmit", modal);
    const customer = {
      name: form.elements.customer_name.value.trim(),
      phone: form.elements.customer_phone.value.trim(),
      email: form.elements.customer_email.value.trim(),
    };
    const deliveryType = form.elements.delivery_type.value;
    const address = form.elements.address.value.trim();
    const notes = form.elements.notes.value.trim();
    const deliveryDate = form.elements.delivery_date.value;
    const deliveryTime = form.elements.delivery_time.value;
    const paymentMethod = form.elements.payment_method.value;
    const coupon = form.elements.coupon.value.trim();

    if (!customer.name) return toast("Ingresá tu nombre.", "warning");
    if (!customer.phone || customer.phone.replace(/\D/g, "").length < 6) {
      return toast("Ingresá un teléfono válido.", "warning");
    }
    if (deliveryType === "envio" && !address) {
      return toast("La dirección es obligatoria para envíos.", "warning");
    }

    const selectedZone = zoneSelect.selectedOptions[0];
    const deliveryZoneName = selectedZone && selectedZone.value ? selectedZone.textContent.split(" · ")[0] : "";
    const payload = {
      customer_name: customer.name,
      customer_phone: customer.phone,
      customer_email: customer.email,
      delivery_type: deliveryType,
      address,
      delivery_zone_id: zoneSelect.value || null,
      delivery_date: deliveryDate || null,
      delivery_time: deliveryTime || null,
      payment_method: paymentMethod,
      coupon: coupon || null,
      notes,
      items: cart.items.map((item) => ({
        product_id: item.product_id,
        quantity: item.quantity,
        size: item.size || null,
        variety: item.variety || null,
        notes: item.notes || null,
      })),
    };

    // Abrimos una pestaña en blanco para que el navegador no bloquee el WhatsApp
    // después de esperar la respuesta del servidor. Si algo falla, la cerramos.
    const waWindow = window.open("", "_blank");

    submit.disabled = true;
    submit.innerHTML = "Guardando pedido…";
    statusEl.textContent = "Registrando el pedido en el sistema…";

    try {
      const result = await createOrder(payload);
      const order = {
        order_number: result.order_number,
        subtotal: Number(result.subtotal),
        discount: Number(result.discount) || 0,
        shipping: Number(result.shipping) || 0,
        total: Number(result.total),
      };
      const messageItems = cart.items.map((item) => ({
        ...item,
        unit_price_c: item.price_c,
        line_total_c: item.price_c * item.quantity,
      }));
      const message = orderMessage({
        order,
        customer,
        items: messageItems,
        delivery: {
          delivery_type: deliveryType,
          address,
          delivery_zone_name: deliveryZoneName,
          delivery_date: deliveryDate,
          delivery_time: deliveryTime,
          payment_method: paymentMethod,
          notes,
        },
        settings,
      });
      const url = waLink(result.whatsapp_number || getSetting("whatsapp_number", "5493835402279"), message);

      clearCart();
      statusEl.textContent = `Pedido ${result.order_number} guardado.`;
      toast(`Pedido ${result.order_number} guardado. Abriendo WhatsApp…`);
      if (waWindow) {
        waWindow.location.href = url;
      } else {
        // Si el navegador bloqueó la pestaña, mostramos el enlace.
        const link = document.createElement("a");
        link.href = url;
        link.target = "_blank";
        link.rel = "noopener";
        link.className = "button button-dark";
        link.textContent = "Abrir WhatsApp con mi pedido";
        statusEl.innerHTML = "";
        statusEl.appendChild(link);
      }
      onOrderCreated?.(result);
      setTimeout(() => closeModal(modal), 900);
    } catch (error) {
      if (waWindow) waWindow.close();
      statusEl.textContent = "";
      toast(error.message || "No se pudo guardar el pedido.", "error");
      submit.disabled = false;
      submit.innerHTML = 'Guardar pedido y abrir WhatsApp <span>↗</span>';
    }
  });
}
