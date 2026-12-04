# Los Caseros de Belén

Tienda online artesanal para **Los Caseros de Belén**. Catálogo dinámico, carrito, pedidos por WhatsApp con reserva previa, reservas personalizadas y panel administrativo privado.

**Sitio publicado:** https://los-caseros-de-belen.vercel.app
**Panel administrativo:** https://los-caseros-de-belen.vercel.app/admin/

> Los precios y productos cargados son **orientativos**. Revisalos en el panel antes de vender.

---

## Informe final del proyecto

**Sitio web:** https://los-caseros-de-belen.vercel.app/
**Estado del despliegue:** Publicado en Vercel (READY).
**Commit:** `00d55a1`
**Fecha:** 4 de diciembre de 2026.

### 1. Estado general del proyecto

Se completó una importante actualización de Los Caseros de Belén, transformando la página de presentación original en una plataforma de comercio electrónico artesanal.

El proyecto incorpora una tienda pública, catálogo dinámico, carrito de compras, pedidos por WhatsApp, reservas personalizadas y un panel administrativo.

Se conservaron las funcionalidades existentes y se realizaron mejoras de diseño, navegación, adaptación a dispositivos móviles y organización interna.

### 2. Funcionalidades desarrolladas

**Tienda pública**
- Catálogo de productos.
- Búsqueda y filtros.
- Categorías.
- Ordenamiento de productos.
- Fichas individuales.
- Variantes, tamaños y observaciones.
- Estados vacíos diferenciados.

**Carrito de compras**
- Agregar y eliminar productos.
- Modificar cantidades.
- Calcular subtotales y totales.
- Aplicar promociones y cupones.
- Agregar observaciones.
- Seleccionar modalidad de entrega.

**Pedidos por WhatsApp**
- Generación de números de pedido.
- Registro del pedido antes de abrir WhatsApp.
- Resumen con productos, cantidades y precios.
- Datos del cliente.
- Información de entrega y observaciones.

**Reservas personalizadas**
- Solicitudes para tortas y eventos.
- Registro de información del cliente.
- Fecha y detalles del pedido.
- Generación de identificadores de reserva.
- Gestión administrativa.

**Panel administrativo**
- Dashboard.
- Gestión de productos.
- Categorías.
- Pedidos.
- Clientes.
- Reservas.
- Promociones.
- Entregas.
- Reportes y configuración.

**Control comercial**
- Precios y costos.
- Stock.
- Movimientos de inventario.
- Alertas de stock bajo.
- Estados de pedidos.
- Seguimiento de reservas.
- Estadísticas comerciales.
- Productos más y menos vendidos.
- Clientes frecuentes.
- Gastos y ganancias estimadas.
- Exportación de información en CSV.

### 3. Mejoras técnicas realizadas

- Actualización de la identidad visual.
- Corrección de la paleta de colores.
- Mejoras en el menú móvil.
- Correcciones del diseño responsive.
- Solución de desbordamientos horizontales.
- Corrección de elementos ocultos.
- Mejoras en el checkout.
- Actualización de versiones de archivos CSS y JavaScript.
- Ajustes de favicon y color del navegador.
- Revisión de botones, enlaces y formularios.
- Preparación de la estructura de seguridad.

### 4. Seguridad y base de datos

Se preparó la estructura para trabajar con Supabase y PostgreSQL.

Se contemplan:
- Autenticación de administradores.
- Políticas RLS.
- Protección de datos.
- Permisos administrativos.
- Operaciones RPC.
- Gestión de fotografías.
- Control de inventario.
- Registro persistente de pedidos y reservas.

### 5. Estado actual y limitaciones

El proyecto está publicado en Vercel y funciona en modo demo.

Las funcionalidades fueron probadas en el entorno local y en producción bajo esa modalidad.

Sin embargo, todavía no se encuentra conectado a una base de datos real de Supabase.

Por lo tanto, quedan pendientes:
- Crear el proyecto de Supabase.
- Ejecutar el esquema SQL.
- Cargar los datos iniciales.
- Crear el usuario administrador.
- Configurar los permisos.
- Conectar las variables de entorno en Vercel.
- Realizar un nuevo despliegue.
- Probar las operaciones contra la base de datos real.

Hasta completar estos pasos no se debe considerar habilitada la administración persistente en la nube.

### 6. Próxima etapa de implementación

La siguiente etapa consiste en conectar Supabase y completar la configuración comercial.

Será necesario configurar:
- Usuario y contraseña administrativa.
- Productos reales.
- Precios actualizados.
- Fotografías.
- Stock inicial.
- Alias y CBU.
- Métodos de pago.
- Zonas y costos de envío.
- Horarios de atención.
- Promociones vigentes.
- Número de WhatsApp comercial.

También se deberá comprobar que los pedidos y reservas permanezcan guardados después de cerrar y volver a abrir la página.

### 7. Conclusión

Los Caseros de Belén cuenta con una plataforma de comercio electrónico desarrollada y publicada, con las principales funcionalidades comerciales y administrativas preparadas.

La estructura del proyecto está encaminada para convertirse en una herramienta integral de gestión y venta de productos artesanales.

**Estado final:**
- Diseño y tienda pública: desarrollados.
- Carrito y checkout: implementados.
- Pedidos y reservas: implementados en modo demo.
- Panel administrativo: desarrollado en modo demo.
- Estadísticas y reportes: implementados en la estructura del proyecto.
- Base de datos real: pendiente de conexión.
- Operación comercial real: pendiente de configuración y validación final.

El objetivo de la próxima etapa es pasar del modo demo a un sistema conectado a una base de datos real, seguro y preparado para administrar las ventas de Los Caseros de Belén.

---

## Datos del negocio

| Dato | Valor |
| --- | --- |
| Nombre | Los Caseros de Belén |
| Dirección | General Roca 390, Belén, Catamarca |
| WhatsApp | +54 9 3835 40-2279 (`5493835402279`) |
| Atención | 9:00 a 13:00 y 17:00 a 21:00 |
| Pedidos | Por WhatsApp, con reserva previa y preparación en el momento |

Estos datos se configuran desde **Admin → Configuración** y se guardan en la tabla `settings`.

## Funcionalidades

### Tienda
- Catálogo dinámico por categorías: Budines, Tortas, Alfajores, Productos dulces, Productos salados, Cajas y combos y Promociones.
- Buscador, orden por precio/nombre y filtros por categoría.
- Ficha de producto con fotos, descripción, ingredientes, alergenos, tiempo de preparación, tamaños, variedades, stock y disponibilidad.
- Rutas amigables: `/p/<slug-producto>` y `/c/<slug-categoria>`.
- Carrito persistente en `localStorage`: cantidades, tamaños, variedades, observaciones, subtotales, total y vaciado.
- Checkout con retiro o envío, dirección, fecha/horario solicitado, forma de pago, cupón y notas.
- El pedido se guarda en la base **antes** de abrir WhatsApp. Si el guardado falla, no se abre WhatsApp.
- Mensaje de WhatsApp con número de pedido, cliente, productos, cantidades, precios, subtotal, envío, total, entrega, dirección, fecha, horario y notas.
- Reservas personalizadas para tortas/eventos: producto, fecha, cantidad de personas, tamaño, sabor, decoración, descripción, presupuesto y seña.
- Diseño responsive, animaciones suaves, SEO, Open Graph, favicon y página 404.

### Panel administrativo
- Login con Supabase Auth y verificación de rol `admin`.
- Dashboard con ventas del día/semana/mes, pedidos y reservas pendientes, stock bajo, ticket promedio y ganancia estimada.
- CRUD de productos y categorías, con carga de fotos a Supabase Storage.
- Gestión de pedidos: detalle, cambio de estado, confirmación de pago y descuento de stock.
- Clientes e historial de compras.
- Reservas: aceptar, rechazar, modificar, seña y notas internas.
- Promociones y cupones.
- Zonas de entrega, costos de envío, límite diario de pedidos y horarios.
- Reportes por período, productos más/menos vendidos, clientes frecuentes, ingresos por producto, gastos, ganancia estimada y exportación CSV.
- Configuración del negocio, textos del sitio, FAQ, reseñas, pagos y entregas.

## Tecnologías

- HTML5, CSS3 y JavaScript vanilla modular (sin framework pesado).
- Supabase: PostgreSQL, Auth, Storage y Row Level Security (RLS).
- Funciones RPC `create_order()` y `create_reservation()` para escrituras atómicas y validadas.
- Vercel: hosting estático + función serverless `/api/config.js` + rewrites de rutas.
- Sin build obligatorio. Los módulos se cargan directamente en el navegador.

## Estructura

```
los-caseros-de-belen/
├── index.html                 Tienda pública
├── admin/index.html           Panel administrativo
├── 404.html                   Página no encontrada
├── assets/
│   ├── css/base.css           Tokens, botones, formularios, modales
│   ├── css/store.css          Estilos de la tienda
│   ├── css/admin.css          Estilos del panel
│   ├── data/demo.json         Catálogo de demostración
│   └── js/
│       ├── store.js           Tienda, filtros, rutas, modales, carrito
│       ├── admin.js           Panel, autenticación, CRUD y reportes
│       ├── backend.js         Supabase / modo demo
│       ├── cart.js            Estado del carrito
│       ├── checkout.js        Checkout y mensaje de WhatsApp
│       └── utils.js           Dinero, fechas, CSV, toasts, WhatsApp
├── api/config.js              Entrega URL + anon key al frontend
├── supabase/schema.sql        Tablas, RLS, RPC y Storage
├── supabase/seed.sql          Categorías, settings y productos de ejemplo
├── scripts/dev-server.mjs     Servidor local con rewrites
├── vercel.json                Rewrites y cache headers
├── docs/ARQUITECTURA.md       Decisiones técnicas y flujo de pedido
└── package.json
```

## Desarrollo local

Requisitos: Node.js 18 o superior.

```bash
cd los-caseros-de-belen
npm run dev
```

Abrí `http://localhost:4173`. También podés servir la carpeta con cualquier servidor estático, pero `npm run dev` reproduce las rutas `/p/:slug` y `/c/:slug`.

### Modo demostración

Si no hay variables de entorno de Supabase, la tienda arranca en **modo demostración**:

- Catálogo de ejemplo desde `assets/data/demo.json`.
- Carrito real en `localStorage`.
- Pedidos y reservas se guardan localmente (`lcb_demo_orders` y `lcb_demo_reservations`).
- Se muestra un aviso visible en la tienda.
- El panel `/admin/` permite una **vista previa de solo lectura**; los formularios se pueden completar pero no guardan cambios.

El modo demo sirve para probar el flujo, no para vender. Para producción hay que conectar Supabase.

## Configurar Supabase

1. Crear un proyecto en https://supabase.com.
2. Ir a **SQL Editor → New query**.
3. Ejecutar completo `supabase/schema.sql`.
4. Ejecutar completo `supabase/seed.sql`.
5. Crear el usuario administrador en **Authentication → Users → Add user** (email y contraseña).
6. En **SQL Editor**, promoverlo a administrador:

```sql
select public.promote_to_admin('tu@email.com');
```

7. Copiar de **Project Settings → API**:
   - `Project URL` → `SUPABASE_URL`
   - `anon public key` → `SUPABASE_ANON_KEY`

> El `service_role key` **nunca** debe usarse en el frontend ni subirse al repositorio. La función `promote_to_admin()` solo se puede ejecutar desde el SQL Editor o con `service_role`.

El esquema crea el bucket público `product-images` y sus políticas de Storage. No hace falta crearlo a mano.

### Variables de entorno

En Vercel: **Project → Settings → Environment Variables**.

| Variable | Obligatoria | Uso |
| --- | --- | --- |
| `SUPABASE_URL` | Sí | URL del proyecto Supabase |
| `SUPABASE_ANON_KEY` | Sí | Clave pública (anon). Es pública por diseño |
| `NEXT_PUBLIC_DEMO_MODE` | No | `1` fuerza el modo demostración |

Después de cargarlas, hacer **Redeploy** para que `/api/config.js` las entregue.

Para desarrollo local con Supabase podés exportarlas antes de `npm run dev`:

```bash
export SUPABASE_URL="https://tuproyecto.supabase.co"
export SUPABASE_ANON_KEY="tu-anon-key"
npm run dev
```

`/api/config.js` detecta las variables del proceso cuando corre como función. En un servidor estático local sin variables cae en modo demo.

## Uso del panel

1. Entrar a `/admin/`.
2. Iniciar sesión con el usuario creado en Supabase Auth.
3. Si el usuario no tiene rol `admin`, el panel muestra el acceso denegado. Ejecutar `promote_to_admin()` y volver a iniciar sesión.
4. Revisar primero **Productos** y **Configuración**:
   - Precios y costos reales.
   - Fotos propias.
   - Stock y disponibilidad.
   - Alias/CBU, formas de pago, zonas y costos de envío.
   - Textos, FAQ y reseñas.

## Flujo de un pedido

1. El cliente arma el carrito en el navegador.
2. Completa el checkout.
3. El frontend llama a `create_order()`.
4. PostgreSQL valida productos, precios, stock, cupón, zona y límite diario; guarda pedido, ítems, pago pendiente y movimientos de stock en una transacción.
5. Solo si el guardado fue exitoso se abre `wa.me` con el mensaje.
6. El pedido queda en **Admin → Pedidos** como `pendiente`.

El pago **no se confirma automáticamente**. La confirmación es manual desde el panel, para transferencias, efectivo o pago al retirar. La estructura `payments` queda preparada para una pasarela futura, pero no simula pagos.

## Despliegue en Vercel

El repositorio está conectado a Vercel y publica automáticamente la rama `main`.

```bash
git add .
git commit -m "Tienda online con Supabase y panel administrativo"
git push origin main
```

Luego:

1. Verificar el deployment en Vercel.
2. Confirmar las variables de entorno.
3. Abrir el sitio público y `/admin/`.
4. Probar un pedido real y una reserva, y verificar que aparezcan en el panel.

`vercel.json` incluye:

- Rewrites de `/p/:slug` y `/c/:slug` hacia `index.html`.
- Cache para `/assets/*`.
- Cache corta para `/api/config.js`.

## Pruebas realizadas

- Compilación de todos los módulos JS con esbuild, sin errores.
- Navegación de la tienda, catálogo, filtros, buscador y rutas de producto/categoría.
- Carrito con cantidad, tamaño, variedad y observaciones.
- Checkout: pedido guardado antes de WhatsApp, mensaje con número, ítems, totales, entrega, dirección y notas.
- Reserva personalizada guardada y mensaje de WhatsApp con número `RES-`.
- Página 404, menú móvil y layout responsive.
- Panel: pantalla de configuración, vista previa demo, dashboard, ocho secciones, formularios y bloqueo de escritura en demo.
- Cero errores de consola en los flujos probados.

Pendiente de probar contra la nube hasta conectar un proyecto Supabase real: login, persistencia de pedidos/reservas, RLS, Storage y reportes con datos reales.

## Seguridad

- El frontend solo usa la **anon key**.
- RLS: catálogo público; pedidos, clientes, reservas, pagos y gastos solo para administradores.
- Las escrituras públicas pasan por funciones RPC con validaciones en SQL.
- `promote_to_admin()` está revocado para `public`, `anon` y `authenticated`.
- No hay confirmación simulada de pagos.
- No subir `.env`, claves privadas ni `service_role key`.

## Limitaciones y datos a completar

- Los productos, precios e imágenes del seed son de ejemplo.
- No se crearon promociones ni zonas de entrega inventadas.
- Alias/CBU, redes, email y textos están vacíos hasta completarlos en el panel.
- El envío de WhatsApp depende del navegador del cliente; el pedido queda guardado igual.
- La pasarela de pago online no está activa.

## Documentación adicional

- `docs/ARQUITECTURA.md`: análisis, decisiones, capas y flujo crítico.
- `LEEME.txt`: guía rápida en texto plano.
