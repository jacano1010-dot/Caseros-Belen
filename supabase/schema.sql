-- Los Caseros de Belén — esquema Supabase / PostgreSQL
-- Ejecutar en Supabase → SQL Editor → New query → Run
-- Seguro de reejecutar: usa IF NOT EXISTS / DROP POLICY IF EXISTS donde aplica.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Utilidades
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end; $$;

-- Devuelve true si el usuario autenticado es administrador.
-- SECURITY DEFINER evita recursion con las políticas RLS de profiles.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'admin'
  );
$$;

grant execute on function public.is_admin() to anon, authenticated;

-- Solo para ejecutar desde SQL Editor (service role), nunca desde el frontend.
create or replace function public.promote_to_admin(p_email text)
returns text
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_user auth.users%rowtype;
begin
  select * into v_user from auth.users where lower(email) = lower(btrim(p_email));
  if not found then
    raise exception 'No existe un usuario de Auth con ese email: %', p_email;
  end if;

  insert into public.profiles (id, email, full_name, role)
  values (v_user.id, v_user.email, coalesce(v_user.raw_user_meta_data->>'full_name', split_part(v_user.email,'@',1)), 'admin')
  on conflict (id) do update set role = 'admin', email = excluded.email;

  return 'Usuario ' || v_user.email || ' promovido a administrador.';
end; $$;

-- ---------------------------------------------------------------------------
-- Tablas
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  full_name text,
  role text not null default 'customer' check (role in ('customer','admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  description text,
  sort_order integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  description text not null default '',
  category_id uuid references public.categories(id) on delete set null,
  price_c numeric(12,2) not null default 0 check (price_c >= 0),
  cost_c numeric(12,2) not null default 0 check (cost_c >= 0),
  image_url text,
  images text[] not null default '{}',
  sizes text[] not null default '{}',
  varieties text[] not null default '{}',
  ingredients text,
  allergens text,
  prep_time text,
  stock integer not null default 0 check (stock >= 0),
  track_stock boolean not null default true,
  available boolean not null default true,
  featured boolean not null default false,
  is_custom boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text not null unique,
  email text,
  address text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Debe existir antes de orders por la clave foránea delivery_zone_id.
create table if not exists public.delivery_zones (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  cost_c numeric(12,2) not null default 0 check (cost_c >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique,
  customer_id uuid references public.customers(id) on delete set null,
  customer_name text not null,
  customer_phone text not null,
  status text not null default 'pendiente'
    check (status in ('pendiente','confirmado','preparando','listo','entregado','cancelado')),
  delivery_type text not null default 'retiro' check (delivery_type in ('retiro','envio')),
  address text,
  delivery_zone_id uuid references public.delivery_zones(id) on delete set null,
  delivery_date date,
  delivery_time text,
  subtotal_c numeric(12,2) not null default 0,
  discount_c numeric(12,2) not null default 0,
  shipping_cost_c numeric(12,2) not null default 0,
  total_c numeric(12,2) not null default 0 check (total_c >= 0),
  coupon_code text,
  notes text,
  requested_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  product_name text not null,
  size text,
  variety text,
  quantity integer not null check (quantity > 0),
  unit_price_c numeric(12,2) not null check (unit_price_c >= 0),
  discount_c numeric(12,2) not null default 0,
  notes text,
  line_total_c numeric(12,2) not null check (line_total_c >= 0),
  created_at timestamptz not null default now()
);

create table if not exists public.reservations (
  id uuid primary key default gen_random_uuid(),
  reservation_number text not null unique,
  customer_id uuid references public.customers(id) on delete set null,
  customer_name text not null,
  phone text not null,
  product_requested text not null,
  event_date date,
  people_count integer,
  size text,
  flavor text,
  decoration text,
  description text,
  estimated_budget_c numeric(12,2),
  deposit_c numeric(12,2) not null default 0,
  deposit_status text not null default 'pendiente'
    check (deposit_status in ('pendiente','recibida','rechazada','devuelta')),
  status text not null default 'pendiente'
    check (status in ('pendiente','aceptada','modificada','rechazada','entregada')),
  admin_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.promotions (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  type text not null default 'descuento'
    check (type in ('descuento','combo','cupon','temporada','destacado')),
  description text,
  discount_percent numeric(5,2) not null default 0 check (discount_percent >= 0 and discount_percent <= 100),
  discount_amount_c numeric(12,2) not null default 0 check (discount_amount_c >= 0),
  coupon_code text unique,
  min_quantity integer not null default 1 check (min_quantity >= 1),
  product_ids uuid[] not null default '{}',
  active boolean not null default true,
  starts_at timestamptz,
  ends_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  method text not null default 'consultar',
  amount_c numeric(12,2) not null default 0 check (amount_c >= 0),
  status text not null default 'pendiente'
    check (status in ('pendiente','confirmado','rechazado')),
  reference text,
  confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  concept text not null,
  amount_c numeric(12,2) not null default 0 check (amount_c >= 0),
  category text,
  expense_date date not null default current_date,
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  delta integer not null,
  reason text not null,
  reference text,
  created_at timestamptz not null default now()
);

create table if not exists public.settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.site_content (
  key text primary key,
  value text not null default '',
  updated_at timestamptz not null default now()
);

-- updated_at automático
drop trigger if exists trg_products_updated on public.products;
create trigger trg_products_updated before update on public.products for each row execute function public.set_updated_at();
drop trigger if exists trg_orders_updated on public.orders;
create trigger trg_orders_updated before update on public.orders for each row execute function public.set_updated_at();
drop trigger if exists trg_reservations_updated on public.reservations;
create trigger trg_reservations_updated before update on public.reservations for each row execute function public.set_updated_at();
drop trigger if exists trg_promotions_updated on public.promotions;
create trigger trg_promotions_updated before update on public.promotions for each row execute function public.set_updated_at();
drop trigger if exists trg_payments_updated on public.payments;
create trigger trg_payments_updated before update on public.payments for each row execute function public.set_updated_at();
drop trigger if exists trg_customers_updated on public.customers;
create trigger trg_customers_updated before update on public.customers for each row execute function public.set_updated_at();
drop trigger if exists trg_profiles_updated on public.profiles;
create trigger trg_profiles_updated before update on public.profiles for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Funciones RPC: pedidos y reservas (escrituras atómicas y validadas)
-- ---------------------------------------------------------------------------
create or replace function public.create_order(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_items jsonb := coalesce(p_payload->'items', '[]'::jsonb);
  v_item jsonb;
  v_product public.products%rowtype;
  v_promo public.promotions%rowtype;
  v_customer_id uuid;
  v_order_id uuid;
  v_order_number text;
  v_name text := nullif(btrim(coalesce(p_payload->>'customer_name','')),'');
  v_phone text := nullif(btrim(coalesce(p_payload->>'customer_phone','')),'');
  v_email text := nullif(btrim(coalesce(p_payload->>'customer_email','')),'');
  v_address text := nullif(btrim(coalesce(p_payload->>'address','')),'');
  v_delivery text := coalesce(p_payload->>'delivery_type','retiro');
  v_date date;
  v_limit integer;
  v_orders_today integer;
  v_qty integer;
  v_size text;
  v_variety text;
  v_line numeric(12,2);
  v_item_discount numeric(12,2);
  v_subtotal numeric(12,2) := 0;
  v_discount numeric(12,2) := 0;
  v_shipping numeric(12,2) := 0;
  v_total numeric(12,2);
  v_coupon text := nullif(lower(btrim(coalesce(p_payload->>'coupon',''))),'');
  v_zone_id uuid;
  v_whatsapp text;
begin
  if jsonb_typeof(v_items) <> 'array' or jsonb_array_length(v_items) = 0 then
    raise exception 'El carrito está vacío.';
  end if;
  if v_name is null then raise exception 'Ingresá tu nombre.'; end if;
  if v_phone is null then raise exception 'Ingresá tu teléfono.'; end if;
  if v_delivery not in ('retiro','envio') then raise exception 'Modalidad de entrega inválida.'; end if;
  if v_delivery = 'envio' and v_address is null then
    raise exception 'La dirección es obligatoria para envíos a domicilio.';
  end if;

  if nullif(coalesce(p_payload->>'delivery_date',''),'') is not null then
    begin
      v_date := (p_payload->>'delivery_date')::date;
    exception when others then
      raise exception 'La fecha solicitada no es válida.';
    end;
    if v_date < current_date then raise exception 'La fecha solicitada no puede ser pasada.'; end if;

    select coalesce((value#>>'{}')::integer, 20) into v_limit
      from public.settings where key = 'daily_order_limit';
    v_limit := coalesce(v_limit, 20);
    select count(*) into v_orders_today
      from public.orders
      where delivery_date = v_date and status <> 'cancelado';
    if v_orders_today >= v_limit then
      raise exception 'Ya se completaron los pedidos disponibles para esa fecha. Elegí otra.';
    end if;
  end if;

  select id into v_customer_id from public.customers where phone = v_phone limit 1;
  if v_customer_id is null then
    insert into public.customers (name, phone, email, address)
    values (v_name, v_phone, v_email, case when v_delivery = 'envio' then v_address else null end)
    returning id into v_customer_id;
  else
    update public.customers
       set name = v_name,
           email = coalesce(v_email, email),
           address = coalesce(case when v_delivery = 'envio' then v_address else null end, address)
     where id = v_customer_id;
  end if;

  v_order_id := gen_random_uuid();
  v_order_number := 'LCB-' || to_char(now() at time zone 'America/Argentina/Buenos_Aires','YYYYMMDD')
    || '-' || upper(substring(replace(gen_random_uuid()::text,'-','') from 1 for 6));

  for v_item in select value from jsonb_array_elements(v_items)
  loop
    v_qty := coalesce((v_item->>'quantity')::integer, 0);
    if v_qty < 1 or v_qty > 99 then raise exception 'Cantidad inválida en el carrito.'; end if;

    select * into v_product
      from public.products
     where id = (v_item->>'product_id')::uuid and available = true
     for update;

    if not found then raise exception 'Uno de los productos ya no está disponible.'; end if;
    if v_product.track_stock and v_product.stock < v_qty then
      raise exception 'No hay stock suficiente de %. Consultá por WhatsApp.', v_product.name;
    end if;

    v_size := nullif(btrim(coalesce(v_item->>'size','')),'');
    if v_size is not null and coalesce(cardinality(v_product.sizes),0) > 0
       and not (v_size = any(v_product.sizes)) then
      raise exception 'El tamaño elegido para % no está disponible.', v_product.name;
    end if;
    v_variety := nullif(btrim(coalesce(v_item->>'variety','')),'');
    if v_variety is not null and coalesce(cardinality(v_product.varieties),0) > 0
       and not (v_variety = any(v_product.varieties)) then
      raise exception 'La variedad elegida para % no está disponible.', v_product.name;
    end if;

    v_line := round(v_product.price_c * v_qty, 2);
    v_item_discount := 0;

    select * into v_promo
      from public.promotions
     where active = true
       and type in ('descuento','combo','temporada')
       and min_quantity <= v_qty
       and (coalesce(cardinality(product_ids),0) = 0 or v_product.id = any(product_ids))
       and (starts_at is null or starts_at <= now())
       and (ends_at is null or ends_at >= now())
     order by greatest(coalesce(discount_percent,0), coalesce(discount_amount_c,0)) desc
     limit 1;

    if found then
      v_item_discount := round(
        v_line * coalesce(v_promo.discount_percent,0) / 100
        + coalesce(v_promo.discount_amount_c,0) * v_qty, 2);
      if v_item_discount > v_line then v_item_discount := v_line; end if;
      v_line := v_line - v_item_discount;
    end if;

    insert into public.order_items
      (order_id, product_id, product_name, size, variety, quantity, unit_price_c, discount_c, notes, line_total_c)
    values
      (v_order_id, v_product.id, v_product.name, v_size, v_variety, v_qty,
       v_product.price_c, v_item_discount, nullif(btrim(coalesce(v_item->>'notes','')),''), v_line);

    if v_product.track_stock then
      update public.products set stock = stock - v_qty where id = v_product.id;
      insert into public.stock_movements (product_id, delta, reason, reference)
      values (v_product.id, -v_qty, 'pedido', v_order_number);
    end if;

    v_subtotal := v_subtotal + v_line;
  end loop;

  if v_coupon is not null then
    select * into v_promo
      from public.promotions
     where active = true and type = 'cupon' and lower(btrim(coalesce(coupon_code,''))) = v_coupon
       and (starts_at is null or starts_at <= now())
       and (ends_at is null or ends_at >= now())
     limit 1;
    if not found then raise exception 'El cupón no es válido o no está activo.'; end if;
    v_discount := round(v_subtotal * coalesce(v_promo.discount_percent,0) / 100
                        + coalesce(v_promo.discount_amount_c,0), 2);
    if v_discount > v_subtotal then v_discount := v_subtotal; end if;
  end if;

  if v_delivery = 'envio' then
    begin
      v_zone_id := (p_payload->>'delivery_zone_id')::uuid;
    exception when others then
      v_zone_id := null;
    end;
    if v_zone_id is not null then
      select coalesce(cost_c,0) into v_shipping
        from public.delivery_zones where id = v_zone_id and active = true;
      if not found then raise exception 'La zona de entrega no está disponible.'; end if;
    else
      select coalesce((value#>>'{}')::numeric, 0) into v_shipping
        from public.settings where key = 'default_shipping_cost';
      v_shipping := coalesce(v_shipping, 0);
    end if;
  end if;

  v_total := round(v_subtotal - v_discount + v_shipping, 2);

  insert into public.orders
    (order_number, customer_id, customer_name, customer_phone, status, delivery_type,
     address, delivery_zone_id, delivery_date, delivery_time, subtotal_c, discount_c,
     shipping_cost_c, total_c, coupon_code, notes, requested_at)
  values
    (v_order_number, v_customer_id, v_name, v_phone, 'pendiente', v_delivery,
     case when v_delivery = 'envio' then v_address else null end, v_zone_id, v_date,
     nullif(btrim(coalesce(p_payload->>'delivery_time','')),''),
     v_subtotal, v_discount, v_shipping, v_total, v_coupon,
     nullif(btrim(coalesce(p_payload->>'notes','')),''),
     case when nullif(btrim(coalesce(p_payload->>'requested_at','')),'') is not null
          then (p_payload->>'requested_at')::timestamptz else now() end);

  insert into public.payments (order_id, method, amount_c, status)
  values (v_order_id, coalesce(nullif(btrim(coalesce(p_payload->>'payment_method','')),''),'consultar'), v_total, 'pendiente');

  select coalesce(value#>>'{}', '5493835402279') into v_whatsapp
    from public.settings where key = 'whatsapp_number';

  return jsonb_build_object(
    'ok', true,
    'order_id', v_order_id,
    'order_number', v_order_number,
    'subtotal', v_subtotal,
    'discount', v_discount,
    'shipping', v_shipping,
    'total', v_total,
    'whatsapp_number', coalesce(v_whatsapp, '5493835402279')
  );
end; $$;

create or replace function public.create_reservation(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text := nullif(btrim(coalesce(p_payload->>'customer_name','')),'');
  v_phone text := nullif(btrim(coalesce(p_payload->>'phone','')),'');
  v_product text := nullif(btrim(coalesce(p_payload->>'product_requested','')),'');
  v_customer_id uuid;
  v_reservation_id uuid := gen_random_uuid();
  v_number text;
  v_whatsapp text;
  v_date date;
begin
  if v_name is null then raise exception 'Ingresá tu nombre.'; end if;
  if v_phone is null then raise exception 'Ingresá tu teléfono.'; end if;
  if v_product is null then raise exception 'Indicá el producto o tipo de pedido.'; end if;

  if nullif(coalesce(p_payload->>'event_date',''),'') is not null then
    begin v_date := (p_payload->>'event_date')::date; exception when others then raise exception 'Fecha de evento inválida.'; end;
    if v_date < current_date then raise exception 'La fecha del evento no puede ser pasada.'; end if;
  end if;

  select id into v_customer_id from public.customers where phone = v_phone limit 1;
  if v_customer_id is null then
    insert into public.customers (name, phone, email)
    values (v_name, v_phone, nullif(btrim(coalesce(p_payload->>'email','')),''))
    returning id into v_customer_id;
  else
    update public.customers set name = v_name where id = v_customer_id;
  end if;

  v_number := 'RES-' || to_char(now() at time zone 'America/Argentina/Buenos_Aires','YYYYMMDD')
    || '-' || upper(substring(replace(gen_random_uuid()::text,'-','') from 1 for 5));

  insert into public.reservations
    (id, reservation_number, customer_id, customer_name, phone, product_requested, event_date,
     people_count, size, flavor, decoration, description, estimated_budget_c, deposit_c, status)
  values
    (v_reservation_id, v_number, v_customer_id, v_name, v_phone, v_product, v_date,
     nullif((p_payload->>'people_count')::text,'')::integer,
     nullif(btrim(coalesce(p_payload->>'size','')),''),
     nullif(btrim(coalesce(p_payload->>'flavor','')),''),
     nullif(btrim(coalesce(p_payload->>'decoration','')),''),
     nullif(btrim(coalesce(p_payload->>'description','')),''),
     case when btrim(coalesce(p_payload->>'estimated_budget','')) <> ''
          then (p_payload->>'estimated_budget')::numeric else null end,
     case when btrim(coalesce(p_payload->>'deposit','')) <> ''
          then (p_payload->>'deposit')::numeric else 0 end,
     'pendiente');

  select coalesce(value#>>'{}', '5493835402279') into v_whatsapp
    from public.settings where key = 'whatsapp_number';

  return jsonb_build_object(
    'ok', true,
    'reservation_id', v_reservation_id,
    'reservation_number', v_number,
    'whatsapp_number', coalesce(v_whatsapp, '5493835402279')
  );
end; $$;

grant execute on function public.create_order(jsonb) to anon, authenticated;
grant execute on function public.create_reservation(jsonb) to anon, authenticated;

-- promote_to_admin es una función administrativa: solo service_role o SQL Editor.
-- Sin estos revoke, PostgreSQL la deja ejecutable por PUBLIC (incluido anon).
revoke all on function public.promote_to_admin(text) from public;
revoke all on function public.promote_to_admin(text) from anon, authenticated;
grant execute on function public.promote_to_admin(text) to service_role;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.customers enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.reservations enable row level security;
alter table public.promotions enable row level security;
alter table public.delivery_zones enable row level security;
alter table public.payments enable row level security;
alter table public.expenses enable row level security;
alter table public.stock_movements enable row level security;
alter table public.settings enable row level security;
alter table public.site_content enable row level security;

-- Lectura pública de catálogo y configuración no sensible
drop policy if exists "public read categories" on public.categories;
create policy "public read categories" on public.categories for select using (active or public.is_admin());

drop policy if exists "public read products" on public.products;
create policy "public read products" on public.products for select using (available or public.is_admin());

drop policy if exists "public read promotions" on public.promotions;
create policy "public read promotions" on public.promotions for select using (active or public.is_admin());

drop policy if exists "public read delivery zones" on public.delivery_zones;
create policy "public read delivery zones" on public.delivery_zones for select using (active or public.is_admin());

drop policy if exists "public read settings" on public.settings;
create policy "public read settings" on public.settings for select using (true);

drop policy if exists "public read site content" on public.site_content;
create policy "public read site content" on public.site_content for select using (true);

-- Escritura solo administradores
drop policy if exists "admin write categories" on public.categories;
create policy "admin write categories" on public.categories for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admin write products" on public.products;
create policy "admin write products" on public.products for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admin write promotions" on public.promotions;
create policy "admin write promotions" on public.promotions for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admin write delivery zones" on public.delivery_zones;
create policy "admin write delivery zones" on public.delivery_zones for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admin write settings" on public.settings;
create policy "admin write settings" on public.settings for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admin write site content" on public.site_content;
create policy "admin write site content" on public.site_content for all using (public.is_admin()) with check (public.is_admin());

-- Perfiles: cada usuario ve el suyo; admin ve y edita todos
drop policy if exists "users read own profile" on public.profiles;
create policy "users read own profile" on public.profiles for select using (id = auth.uid() or public.is_admin());
drop policy if exists "admin write profiles" on public.profiles;
create policy "admin write profiles" on public.profiles for all using (public.is_admin()) with check (public.is_admin());

-- Datos privados: solo admin (los clientes los crean vía RPC)
drop policy if exists "admin full customers" on public.customers;
create policy "admin full customers" on public.customers for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admin full orders" on public.orders;
create policy "admin full orders" on public.orders for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admin full order items" on public.order_items;
create policy "admin full order items" on public.order_items for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admin full reservations" on public.reservations;
create policy "admin full reservations" on public.reservations for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admin full payments" on public.payments;
create policy "admin full payments" on public.payments for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admin full expenses" on public.expenses;
create policy "admin full expenses" on public.expenses for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admin read stock movements" on public.stock_movements;
create policy "admin read stock movements" on public.stock_movements for select using (public.is_admin());

-- ---------------------------------------------------------------------------
-- Permisos
-- ---------------------------------------------------------------------------
grant usage on schema public to anon, authenticated;
grant select on public.categories, public.products, public.promotions,
  public.delivery_zones, public.settings, public.site_content to anon, authenticated;
grant all on all tables in schema public to authenticated;
grant all on all tables in schema public to service_role;

-- ---------------------------------------------------------------------------
-- Storage de fotografías
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do nothing;

drop policy if exists "public reads product images" on storage.objects;
create policy "public reads product images" on storage.objects
  for select using (bucket_id = 'product-images');

drop policy if exists "admins manage product images" on storage.objects;
create policy "admins manage product images" on storage.objects
  for all using (bucket_id = 'product-images' and public.is_admin())
  with check (bucket_id = 'product-images' and public.is_admin());

-- Fin del esquema.
