# Análisis y arquitectura — Los Caseros de Belén

## 1. Estado del proyecto antes del rediseño

Proyecto original (ZIP `nucis-nueces-proyecto.zip`, adaptado luego a `los-caseros-de-belen`):

| Archivo | Función | Qué se conserva |
| --- | --- | --- |
| `index.html` | Página de presentación estática | Marca, identidad visual, dirección, horarios, WhatsApp, menú de ejemplo |
| `style.css` | Diseño elegante en tonos crema/marrón/oliva | Paleta, tipografías Playfair Display + DM Sans, responsive |
| `script.js` | Enlaces `wa.me`, botones por producto, menú móvil, año | Patrón de mensajes de WhatsApp y navegación móvil |

Tecnologías previas: HTML5, CSS3, JavaScript vanilla, sin build, sin base de datos, sin dependencias.
Despliegue: Vercel (sitio estático) + repo GitHub `jacano1010-dot/Caseros-Belen`, rama `main`.

### Funcionalidades que ya funcionaban y se mantienen
- Número de WhatsApp configurable (`5493835402279`).
- Enlaces de reserva en header, hero, contacto y botón flotante.
- Dirección: General Roca 390, Belén, Catamarca.
- Atención: 9:00–13:00 y 17:00–21:00.
- Pedidos con reserva previa y preparación en el momento.
- Diseño adaptable a celular con menú hamburguesa.

### Problemas detectados
1. Catálogo y precios quemados en HTML: imposible editarlos sin tocar código.
2. No había carrito ni cantidades; cada botón abría un mensaje suelto.
3. No existía persistencia: si el cliente no enviaba el WhatsApp, el pedido se perdía.
4. No había panel administrativo ni autenticación.
5. No había stock, clientes, reservas, promociones ni estadísticas.
6. Los datos de negocio (alias, redes,textos) no eran configurables.
7. No había SEO avanzado, 404 ni rutas amigables de producto.

## 2. Arquitectura propuesta (evolución, no reemplazo)

Se mantiene Vercel y el sitio estático, y se agregan tres capas:

```
┌───────────────────────────────────────────────────────────┐
│ CLIENTE (HTML/CSS/JS vanilla, sin framework)              │
│  · Tienda pública  →  /                                   │
│  · Detalle producto→  /p/<slug>                           │
│  · Panel admin     →  /admin                              │
│  · Carrito en localStorage + carrito visual               │
└───────────────┬──────────────────────────┬────────────────┘
                │ anon key (público)       │ Auth JWT (admin)
                ▼                          ▼
┌───────────────────────────────────────────────────────────┐
│ SUPABASE (Postgres + Auth + Storage + RLS)                │
│  · Tablas: products, categories, orders, order_items,     │
│    customers, reservations, promotions, payments, etc.    │
│  · Funciones RPC: create_order(), create_reservation()    │
│    → validan stock, precios, cupones, límite diario       │
│    → insertan todo de forma atómica ANTES de WhatsApp     │
│  · Storage privado por RLS para fotos de productos        │
└───────────────┬──────────────────────────────────────────┘
                │ solo servidor
                ▼
┌───────────────────────────────────────────────────────────┐
│ VERCEL FUNCTIONS                                          │
│  · /api/config.js → entrega URL + anon key al frontend    │
│  · Nunca expone service_role_key ni credenciales          │
└───────────────────────────────────────────────────────────┘
```

### Decisiones clave
- **Sin framework pesado:** se conserva el HTML/CSS/JS existente y se modulariza en `assets/js/`. Mejora el rendimiento y evita romper lo que ya funciona.
- **Supabase como backend:** base de datos persistente, autenticación del panel y almacenamiento de imágenes.
- **Anon key público; service role nunca en frontend:** las escrituras sensibles pasan por funciones RPC con `security definer` y validaciones en SQL.
- **RLS por rol:** el cliente puede leer catálogo y crear pedidos/reservas, pero no puede ver ni modificar pedidos ajenos. El panel admin usa `is_admin()`.
- **Modo demostración:** si no hay variables de entorno, la tienda funciona con un catálogo local de ejemplo y el carrito sigue siendo real; los pedidos no se guardan en la nube y se avisa en pantalla.

## 3. Etapas implementadas

| Etapa | Alcance |
| --- | --- |
| 1 | Diseño renovado, catálogo dinámico, filtros, buscador, carrito, checkout y WhatsApp |
| 2 | Supabase, RLS, panel admin (productos, pedidos, clientes, stock) |
| 3 | Reservas, promociones, combos, entregas, zonas, señas y pagos |
| 4 | Dashboard, gráficos, costos, reportes CSV y configuración |

## 4. Variables de entorno (Vercel → Project → Settings → Environment Variables)

| Variable | Uso | ¿Frontend? |
| --- | --- | --- |
| `SUPABASE_URL` | URL del proyecto Supabase | No (vía `/api/config.js`) |
| `SUPABASE_ANON_KEY` | Clave pública de lectura/RPC | Sí, es pública por diseño |
| `NEXT_PUBLIC_DEMO_MODE` | Opcional; `1` fuerza modo demo | No |

No se usa ni se debe guardar `SUPABASE_SERVICE_ROLE_KEY` en el repositorio ni en variables del frontend.

## 5. Flujo crítico de pedido

1. Cliente arma carrito (localStorage).
2. Completa checkout (datos, entrega, fecha, observaciones, cupón).
3. Frontend valida y llama a `create_order()` (RPC).
4. Postgres valida stock, precios, cupón y límite diario; guarda cabecera, ítems y movimientos de stock en una sola transacción.
5. Recién con el número de pedido confirmado se abre `wa.me` con el mensaje armado.
6. Si falla el guardado, **no se abre WhatsApp** y se muestra el error.
