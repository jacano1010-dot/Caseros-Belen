/* Los Caseros de Belén — configuración y acciones */

/** Número de WhatsApp con código de país, sin espacios ni signos. */
const WHATSAPP_NUMBER = "5493835402279";

const DEFAULT_MESSAGE =
  "Hola, Los Caseros de Belén. Quisiera reservar un pedido de productos caseros. ¿Me pasan disponibilidad, precios y horario de retiro?";

/** Genera la URL de WhatsApp con un mensaje ya codificado. */
function buildWhatsAppUrl(message = DEFAULT_MESSAGE) {
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
}

/** Aplica una URL de WhatsApp a un enlace. */
function setWhatsAppLink(element, message = DEFAULT_MESSAGE) {
  if (!element) return;
  element.href = buildWhatsAppUrl(message);
  element.target = "_blank";
  element.rel = "noopener noreferrer";
}

// Enlaces principales de reserva.
[
  "navWhatsapp",
  "heroWhatsapp",
  "mainWhatsapp",
  "floatingWhatsapp",
  "customOrderLink",
].forEach((id) => setWhatsAppLink(document.getElementById(id)));

// Cada producto arma un mensaje con el producto y su precio orientativo.
document.querySelectorAll(".order-button").forEach((button) => {
  button.addEventListener("click", () => {
    const { product, price } = button.dataset;
    const message =
      `Hola, Los Caseros de Belén. Quisiera reservar ${product} ` +
      `(precio orientativo: ${price}). ` +
      "¿Me confirmán disponibilidad, precio final y horario de retiro?";

    window.open(buildWhatsAppUrl(message), "_blank", "noopener,noreferrer");
  });
});

// Menú desplegable en celulares.
const menuToggle = document.getElementById("menuToggle");
const mainNav = document.getElementById("mainNav");

function closeMenu() {
  if (!mainNav || !menuToggle) return;
  mainNav.classList.remove("open");
  menuToggle.setAttribute("aria-expanded", "false");
  menuToggle.setAttribute("aria-label", "Abrir menú");
}

if (menuToggle && mainNav) {
  menuToggle.addEventListener("click", () => {
    const isOpen = mainNav.classList.toggle("open");
    menuToggle.setAttribute("aria-expanded", String(isOpen));
    menuToggle.setAttribute("aria-label", isOpen ? "Cerrar menú" : "Abrir menú");
  });

  mainNav.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", closeMenu);
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeMenu();
  });
}

// Año automático en el pie de página.
const yearElement = document.getElementById("year");
if (yearElement) yearElement.textContent = new Date().getFullYear();
