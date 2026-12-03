-- Los Caseros de Belén — datos iniciales configurables
-- Ejecutar DESPUÉS de schema.sql. Reejecutable: no sobrescribe lo que ya exista.

insert into public.categories (slug, name, description, sort_order, active) values
  ('budines', 'Budines', 'Budines caseros recién hechos.', 1, true),
  ('tortas', 'Tortas', 'Tortas para compartir y eventos.', 2, true),
  ('alfajores', 'Alfajores', 'Alfajores de maicena y variedades.', 3, true),
  ('dulces', 'Productos dulces', 'Preparaciones dulces artesanales.', 4, true),
  ('salados', 'Productos salados', 'Preparaciones saladas caseras.', 5, true),
  ('cajas-combos', 'Cajas y combos', 'Presentaciones para regalar o compartir.', 6, true),
  ('promociones', 'Promociones', 'Ofertas y combos vigentes.', 7, true)
on conflict (slug) do nothing;

insert into public.settings (key, value) values
  ('whatsapp_number', '"5493835402279"'),
  ('business_name', '"Los Caseros de Belén"'),
  ('address', '"General Roca 390, Belén, Catamarca"'),
  ('hours', '"Lunes a domingo, 9:00 a 13:00 y 17:00 a 21:00"'),
  ('daily_order_limit', '"20"'),
  ('default_shipping_cost', '"0"'),
  ('low_stock_threshold', '"5"'),
  ('bank_alias', '""'),
  ('bank_cbu', '""'),
  ('cash_enabled', '"true"'),
  ('pickup_payment_enabled', '"true"'),
  ('deposit_percent', '"30"'),
  ('online_gateway_enabled', '"false"'),
  ('instagram_url', '""'),
  ('facebook_url', '""'),
  ('contact_email', '""')
on conflict (key) do nothing;

insert into public.site_content (key, value) values
  ('about', ''),
  ('history', ''),
  ('elaboration', ''),
  ('faq', ''),
  ('reviews', ''),
  ('delivery_info', ''),
  ('payment_info', '')
on conflict (key) do nothing;

-- Productos de ejemplo tomados del catálogo orientativo ya publicado.
-- Revisá precios, fotos y disponibilidad en el panel antes de vender.
insert into public.products
  (slug, name, description, category_id, price_c, cost_c, image_url, images, sizes,
   varieties, ingredients, allergens, prep_time, stock, track_stock, available, featured)
values
  ('budin-casero',
   'Budín casero',
   'Esponjoso y recién hecho. Consultá sabores disponibles al reservar.',
   (select id from public.categories where slug = 'budines'),
   4500, 0,
   'https://images.unsplash.com/photo-1607958996333-41aef7caefaa?auto=format&fit=crop&w=900&q=80',
   '{}', '{"chico","grande"}', '{"limón","vainilla","marmolado","naranja"}',
   'Harina, huevos, azúcar, manteca, leche, polvo de hornear.',
   'Gluten, huevo, lácteos.',
   '24 hs', 10, true, true, true),

  ('alfajores-de-maicena',
   'Alfajores de maicena',
   'Suaves, con dulce de leche y coco en los bordes. Ideales para la merienda.',
   (select id from public.categories where slug = 'alfajores'),
   6000, 0,
   'https://images.unsplash.com/photo-1558961363-fa8fdf82db35?auto=format&fit=crop&w=900&q=80',
   '{}', '{"docena","media docena"}', '{"clásico","chocolate"}',
   'Maicena, harina, manteca, azúcar, huevos, dulce de leche, coco.',
   'Gluten, huevo, lácteos.',
   '24 hs', 12, true, true, true),

  ('torta-casera',
   'Torta casera',
   'Para compartir en familia o en una reunión. Consultá tamaños y sabores.',
   (select id from public.categories where slug = 'tortas'),
   12000, 0,
   'https://images.unsplash.com/photo-1578985545062-69928b1d9587?auto=format&fit=crop&w=900&q=80',
   '{}', '{"chica","mediana","grande"}', '{"chocolate","vainilla","limón","marmolado"}',
   'Harina, huevos, azúcar, manteca, leche, cacao o esencia.',
   'Gluten, huevo, lácteos.',
   '48 hs', 4, true, true, false),

  ('caja-surtida',
   'Caja surtida',
   'Selección de productos caseros armada a pedido. Perfecta para regalar.',
   (select id from public.categories where slug = 'cajas-combos'),
   9500, 0,
   'https://images.unsplash.com/photo-1499636136210-6f4ee915583e?auto=format&fit=crop&w=900&q=80',
   '{}', '{"chica","grande"}', '{"dulce","mixta"}',
   'Según la selección elegida.',
   'Según los productos incluidos.',
   '48 hs', 6, true, true, true)
on conflict (slug) do nothing;

-- Nota: no se crean promociones ni zonas de entrega con datos inventados.
-- Agregalas desde el panel admin con los valores reales del negocio.
