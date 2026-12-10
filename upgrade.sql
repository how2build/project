alter table products
  add category text not null default 'Others' check (char_length(category) between 1 and 40),
  add image_url text not null default '' check (image_url = '' or image_url ~ '^(https://|images/)'),
  add featured boolean not null default false;
alter table settings
  add announcement text not null default '' check (char_length(announcement) <= 300),
  add hours text not null default 'Set your shop hours' check (char_length(hours) <= 100),
  add location text not null default 'Set your shop location' check (char_length(location) <= 150),
  add pickup text not null default 'Show your queue number at the counter.' check (char_length(pickup) <= 300),
  add prep_minutes int not null default 15 check (prep_minutes between 1 and 240),
  add paused boolean not null default false;
alter table orders add discount numeric(10,2) not null default 0;
create table discounts (
  code text primary key check (code ~ '^[A-Z0-9]{4,20}$'),
  percent int not null check (percent between 1 and 90),
  expires date not null
);
create table audit (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor uuid, area text not null, action text not null, ref text
);

alter table discounts enable row level security;
alter table audit enable row level security;
revoke all on discounts, audit from anon, authenticated;
grant select, insert, delete on discounts to authenticated;
grant select on audit to authenticated;
create policy d_admin on discounts to authenticated using (my_role() = 'admin') with check (my_role() = 'admin');
create policy a_read on audit for select to authenticated using (my_role() = 'admin');

grant insert (category, image_url, featured), update (category, image_url, featured) on products to authenticated;
grant update (announcement, hours, location, pickup, prep_minutes) on settings to authenticated;
grant select on products to anon;
grant select (id, announcement, hours, location, pickup, prep_minutes, paused) on settings to anon;
create policy m_public on products for select to anon using (true);
create policy s_public on settings for select to anon using (true);

create function log_change() returns trigger language plpgsql security definer set search_path = public as $$
declare r jsonb := to_jsonb(case when tg_op = 'DELETE' then old else new end);
begin
  insert into audit (actor, area, action, ref)
    values (auth.uid(), tg_table_name, tg_op, coalesce(r->>'id', r->>'code'));
  return null;
end $$;
create trigger log_products after insert or update or delete on products for each row execute function log_change();
create trigger log_settings after update on settings for each row execute function log_change();
create trigger log_discounts after insert or delete on discounts for each row execute function log_change();
create trigger log_profiles after update on profiles for each row execute function log_change();
create trigger log_orders after update on orders for each row execute function log_change();

create function set_paused(value boolean) returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_staff() then raise exception 'Not allowed'; end if;
  update settings set paused = value where id = 1;
end $$;

drop function place_order(jsonb);
create function place_order(cart jsonb, promo text default '') returns int
language plpgsql security definer set search_path = public as $$
declare line record; p products; oid bigint; num int; amount numeric := 0; pct int := 0; off numeric;
  today date := (now() at time zone 'Asia/Manila')::date;
begin
  if my_role() is distinct from 'buyer' then raise exception 'Only active buyers can order'; end if;
  perform 1 from profiles where id = auth.uid() for update;
  if (select paused from settings where id = 1) then raise exception 'Ordering is paused. Try again later.'; end if;
  if cart is null or jsonb_typeof(cart) <> 'array' or jsonb_array_length(cart) not between 1 and 20 then
    raise exception 'Your cart is empty or too large';
  end if;
  if (select count(*) from orders where buyer_id = auth.uid() and status not in ('completed','cancelled')) >= 3 then
    raise exception 'You already have 3 open orders';
  end if;
  if coalesce(trim(promo), '') <> '' then
    select percent into pct from discounts where code = upper(trim(promo)) and expires >= today;
    if not found then raise exception 'That discount code is not valid'; end if;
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
  off := round(amount * pct / 100, 2);
  update orders set total = amount - off, discount = off where id = oid;
  return num;
end $$;

revoke execute on function log_change(), set_paused(boolean), place_order(jsonb, text) from public, anon, authenticated;
grant execute on function set_paused(boolean), place_order(jsonb, text) to authenticated;
