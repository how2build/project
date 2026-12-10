create table allowed_domains (domain text primary key);
create table profiles (
  id uuid primary key references auth.users on delete cascade,
  name text not null,
  email text not null,
  role text not null default 'buyer' check (role in ('buyer','seller','admin')),
  active boolean not null default true
);
create table settings (
  id int primary key default 1 check (id = 1),
  gcash_name text not null default '' check (char_length(gcash_name) <= 60),
  gcash_number text not null default '' check (char_length(gcash_number) <= 20),
  qr_url text not null default '' check (qr_url = '' or qr_url = 'gcash-qr.png' or qr_url like 'https://%')
);
insert into settings default values;
create table products (
  id bigint generated always as identity primary key,
  name text not null check (char_length(trim(name)) between 1 and 60),
  description text not null default '' check (char_length(description) <= 300),
  price numeric(8,2) not null check (price > 0 and price <= 100000),
  stock int not null default 0 check (stock between 0 and 10000),
  available boolean not null default true
);
create table counters (day date primary key, last int not null);
create table orders (
  id bigint generated always as identity primary key,
  buyer_id uuid not null references profiles on delete cascade,
  buyer_name text not null,
  order_day date not null,
  queue_no int not null,
  total numeric(10,2) not null default 0,
  status text not null default 'received' check (status in ('received','confirmed','preparing','ready','completed','cancelled')),
  payment text not null default 'unpaid' check (payment in ('unpaid','submitted','paid','rejected')),
  reference text unique,
  created_at timestamptz not null default now(),
  unique (order_day, queue_no)
);
create table order_items (
  id bigint generated always as identity primary key,
  order_id bigint not null references orders on delete cascade,
  product_id bigint references products on delete set null,
  name text not null,
  price numeric(8,2) not null,
  qty int not null check (qty between 1 and 20)
);

create function my_role() returns text language sql stable security definer set search_path = public as
$$ select role from profiles where id = auth.uid() and active $$;
create function is_staff() returns boolean language sql stable security definer set search_path = public as
$$ select coalesce(my_role() in ('seller','admin'), false) $$;

create function new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from allowed_domains)
     and not exists (select 1 from allowed_domains where domain = lower(split_part(new.email, '@', 2))) then
    raise exception 'Use your school email';
  end if;
  insert into profiles (id, name, email) values (new.id,
    coalesce(nullif(left(trim(new.raw_user_meta_data->>'name'), 40), ''), 'Student'), new.email);
  return new;
end $$;
create trigger on_signup after insert on auth.users for each row execute function new_user();

create function place_order(cart jsonb) returns int language plpgsql security definer set search_path = public as $$
declare line record; p products; oid bigint; num int; amount numeric := 0;
  today date := (now() at time zone 'Asia/Manila')::date;
begin
  if my_role() is distinct from 'buyer' then raise exception 'Only active buyers can order'; end if;
  perform 1 from profiles where id = auth.uid() for update;
  if cart is null or jsonb_typeof(cart) <> 'array' or jsonb_array_length(cart) not between 1 and 20 then
    raise exception 'Your cart is empty or too large';
  end if;
  if (select count(*) from orders where buyer_id = auth.uid() and status not in ('completed','cancelled')) >= 3 then
    raise exception 'You already have 3 open orders';
  end if;
  insert into counters values (today, 1)
    on conflict (day) do update set last = counters.last + 1 returning last into num;
  insert into orders (buyer_id, buyer_name, order_day, queue_no)
    select id, name, today, num from profiles where id = auth.uid() returning id into oid;
  for line in select (x->>'id')::bigint as id, sum((x->>'qty')::int)::int as qty
              from jsonb_array_elements(cart) x group by 1 order by 1 loop
    if line.qty is null or line.qty not between 1 and 20 then raise exception 'Quantity must be 1 to 20'; end if;
    update products set stock = stock - line.qty
      where id = line.id and available and stock >= line.qty returning * into p;
    if not found then raise exception 'An item in your cart is sold out or has too little stock'; end if;
    insert into order_items (order_id, product_id, name, price, qty) values (oid, p.id, p.name, p.price, line.qty);
    amount := amount + p.price * line.qty;
  end loop;
  update orders set total = amount where id = oid;
  return num;
end $$;

create function submit_payment(oid bigint, ref text) returns void language plpgsql security definer set search_path = public as $$
begin
  if my_role() is null then raise exception 'Account inactive'; end if;
  if ref is null or ref !~ '^[0-9]{13}$' then raise exception 'Enter the 13-digit GCash reference number'; end if;
  update orders set reference = ref, payment = 'submitted'
    where id = oid and buyer_id = auth.uid() and payment in ('unpaid','rejected') and status = 'received';
  if not found then raise exception 'This order cannot accept a payment'; end if;
end $$;

create function update_order(oid bigint, action text) returns void language plpgsql security definer set search_path = public as $$
declare o orders;
begin
  if my_role() is null then raise exception 'Account inactive'; end if;
  select * into o from orders where id = oid for update;
  if not found or not (is_staff() or o.buyer_id = auth.uid()) then raise exception 'Order not found'; end if;
  if action = 'cancelled' and o.status not in ('completed','cancelled')
     and (is_staff() and o.status <> 'ready' or o.status = 'received' and o.payment in ('unpaid','rejected')) then
    update products p set stock = least(p.stock + i.qty, 10000)
      from order_items i where i.order_id = oid and i.product_id = p.id;
    update orders set status = 'cancelled' where id = oid;
  elsif not is_staff() then raise exception 'Not allowed';
  elsif action = 'paid' and o.status = 'received' and o.payment <> 'paid' then
    update orders set payment = 'paid', status = 'confirmed' where id = oid;
  elsif action = 'rejected' and o.payment = 'submitted' and o.status = 'received' then
    update orders set payment = 'rejected', reference = null where id = oid;
  elsif (o.status, action) in (('confirmed','preparing'), ('preparing','ready'), ('ready','completed')) then
    update orders set status = action where id = oid;
  else raise exception 'That change is not allowed. Refresh and try again.';
  end if;
end $$;

alter table allowed_domains enable row level security;
alter table profiles enable row level security;
alter table settings enable row level security;
alter table products enable row level security;
alter table counters enable row level security;
alter table orders enable row level security;
alter table order_items enable row level security;

revoke all on allowed_domains, profiles, settings, products, counters, orders, order_items from anon, authenticated;
grant select on profiles, settings, products, orders, order_items to authenticated;
grant update (role, active) on profiles to authenticated;
grant update (gcash_name, gcash_number, qr_url) on settings to authenticated;
grant insert (name, description, price, stock, available), update (name, description, price, stock, available), delete on products to authenticated;

create policy p_read on profiles for select to authenticated using (id = auth.uid() or my_role() = 'admin');
create policy p_admin on profiles for update to authenticated using (my_role() = 'admin' and id <> auth.uid());
create policy s_read on settings for select to authenticated using (my_role() is not null);
create policy s_admin on settings for update to authenticated using (my_role() = 'admin');
create policy m_read on products for select to authenticated using (my_role() is not null);
create policy m_add on products for insert to authenticated with check (is_staff());
create policy m_edit on products for update to authenticated using (is_staff());
create policy m_delete on products for delete to authenticated using (is_staff());
create policy o_read on orders for select to authenticated using (my_role() is not null and (buyer_id = auth.uid() or is_staff()));
create policy i_read on order_items for select to authenticated using (exists (select 1 from orders o where o.id = order_id));

revoke execute on function new_user(), place_order(jsonb), submit_payment(bigint, text), update_order(bigint, text) from public, anon, authenticated;
grant execute on function place_order(jsonb), submit_payment(bigint, text), update_order(bigint, text) to authenticated;

insert into products (name, description, price, stock) values
  ('STI ID lace', 'Replacement lanyard for your school ID.', 80, 50),
  ('Yellow pad', '80-leaf writing pad.', 45, 100),
  ('Black ballpen', '0.5 mm, smooth ink.', 15, 200),
  ('PE shirt', 'Cotton shirt. Confirm your size at pickup.', 280, 30),
  ('Bottled water', '500 ml.', 20, 80),
  ('Cheese sandwich', 'Made fresh daily.', 35, 25);
