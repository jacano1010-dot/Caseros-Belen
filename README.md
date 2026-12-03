# Los Caseros de Belén

Página web para vecinos que buscan productos caseros en Belén, Catamarca.
Permite reservar pedidos por WhatsApp, muestra la dirección, los horarios y el menú con precios orientativos.

**Web publicada:** https://los-caseros-de-belen.vercel.app

## Datos del local

- **Dirección:** General Roca 390, Belén, Catamarca
- **WhatsApp:** +54 9 3835 40-2279
- **Atención:** de 9:00 a 13:00 y de 17:00 a 21:00 hs
- **Pedidos:** por WhatsApp, con reserva previa y preparación en el momento

## Archivos

- `index.html`: estructura y contenido de la página.
- `style.css`: diseño y adaptación a celulares.
- `script.js`: enlaces de WhatsApp, reserva por producto y menú móvil.
- `LEEME.txt`: instrucciones detalladas en español.

## Desarrollo

Es un sitio estático: no requiere instalación ni build.
Abrí `index.html` en el navegador o serví la carpeta con cualquier servidor estático.

Los cambios en la rama `main` se publican automáticamente en Vercel.

## Precios

Los precios del menú son orientativos y están aclarados en la propia página.
Para actualizarlos, editá los bloques `<span class="price">` y el atributo `data-price` de cada botón en `index.html`.
