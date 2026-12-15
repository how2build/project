drop policy if exists "avatars own upload" on storage.objects;
create policy "avatars own upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars');
drop policy if exists "avatars own replace" on storage.objects;
create policy "avatars own replace" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

grant select on reviews to authenticated;

create or replace function rate_order(oid bigint, stars int, comment text default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  o record;
  who text;
  payload jsonb;
  cols text;
begin
  if auth.uid() is null then
    raise exception 'Log in first';
  end if;
  select id, stall_id, buyer_id, status into o from orders where id = oid;
  if not found or o.buyer_id is distinct from auth.uid() then
    raise exception 'Order not found';
  end if;
  if o.status <> 'completed' then
    raise exception 'You can rate an order after it is completed.';
  end if;
  if stars is null or stars not between 1 and 5 then
    raise exception 'Choose 1 to 5 stars.';
  end if;
  if exists (select 1 from reviews where order_id = oid) then
    raise exception 'You already rated this order.';
  end if;
  select name into who from profiles where id = auth.uid();
  payload := jsonb_build_object(
    'order_id', oid, 'stall_id', o.stall_id, 'author', coalesce(who, 'Student'),
    'stars', stars, 'note', coalesce(left(btrim(comment), 200), ''), 'buyer_id', auth.uid());
  select string_agg(quote_ident(column_name), ', ') into cols
  from information_schema.columns
  where table_schema = 'public' and table_name = 'reviews' and payload ? column_name;
  execute format('insert into reviews (%1$s) select %1$s from jsonb_populate_record(null::reviews, $1)', cols) using payload;
end
$$;

grant execute on function rate_order(bigint, int, text) to authenticated;


create or replace function respond_order_problem(oid bigint, new_status text, note text) returns void
language plpgsql security definer set search_path = public as $$
declare
  r record;
  o record;
  reply_text text := btrim(coalesce(note, ''));
begin
  if sc_role() not in ('admin', 'staff') then
    raise exception 'Not allowed';
  end if;
  if new_status not in ('resolved', 'dismissed') then
    raise exception 'Invalid status';
  end if;
  if char_length(reply_text) < 3 then
    raise exception 'Write a short response for the buyer.';
  end if;
  select * into r from reports where order_id = oid;
  if not found then
    raise exception 'Report not found';
  end if;
  select id, queue_no, stall_id, buyer_id into o from orders where id = oid;
  if not found then
    raise exception 'Order not found';
  end if;
  insert into concerns (reporter_id, reporter_name, kind, stall_id, order_ref, subject, details, status, handled_name, handled_at, reply)
  values (o.buyer_id, coalesce(to_jsonb(r) ->> 'buyer_name', 'Buyer'), 'order', o.stall_id, '#' || o.queue_no,
    'Problem with order #' || o.queue_no,
    rpad(coalesce(to_jsonb(r) ->> 'note', 'Order problem'), 10, '.'),
    new_status, (select name from profiles where id = auth.uid()), now(), left(reply_text, 300));
  delete from reports where order_id = oid;
  perform sc_log(o.buyer_id, o.stall_id, 'report', format('answered the problem report for order #%s', o.queue_no));
end
$$;

grant execute on function respond_order_problem(bigint, text, text) to authenticated;


create table if not exists announcements (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  body text not null check (char_length(body) between 3 and 300),
  sender_name text not null,
  audience text not null default 'all' check (audience in ('all', 'buyers', 'sellers'))
);
create index if not exists announcements_at on announcements (id desc);
alter table announcements enable row level security;

drop policy if exists "announcements read" on announcements;
create policy "announcements read" on announcements for select to authenticated using (
  audience = 'all'
  or sc_role() in ('admin', 'staff')
  or (audience = 'buyers' and sc_role() = 'buyer')
  or (audience = 'sellers' and sc_role() in ('seller', 'helper'))
);

grant select on announcements to authenticated;

drop trigger if exists sc_guard_text on announcements;
create trigger sc_guard_text before insert or update on announcements for each row execute function guard_text('body');

create or replace function send_announcement(body text, audience text default 'all') returns void
language plpgsql security definer set search_path = public as $$
declare
  clean text := btrim(regexp_replace(coalesce(body, ''), '\s+', ' ', 'g'));
begin
  if sc_role() <> 'admin' then
    raise exception 'Only the administrator can send announcements.';
  end if;
  if char_length(clean) not between 3 and 300 then
    raise exception 'The announcement must be 3 to 300 characters.';
  end if;
  insert into announcements (body, sender_name, audience)
  values (clean, (select name from profiles where id = auth.uid()), audience);
  perform sc_log(null, null, 'system', format('sent an announcement to %s', case audience when 'buyers' then 'all students and buyers' when 'sellers' then 'all sellers' else 'everyone' end));
end
$$;

create or replace function delete_announcement(aid bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if sc_role() <> 'admin' then
    raise exception 'Not allowed';
  end if;
  delete from announcements where id = aid;
end
$$;

grant execute on function send_announcement(text, text) to authenticated;
grant execute on function delete_announcement(bigint) to authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('prune-announcements', '30 19 * * *', $job$delete from public.announcements where at < now() - interval '45 days'$job$);
  end if;
end
$$;


create or replace function sc_check_reference() returns trigger
language plpgsql as $$
begin
  if nullif(new.reference, '') is not null and new.reference is distinct from old.reference and new.reference !~ '^[0-9]{13}$' then
    raise exception 'A GCash reference number has exactly 13 digits.';
  end if;
  return new;
end
$$;

drop trigger if exists sc_orders_reference on orders;
create trigger sc_orders_reference before update on orders for each row execute function sc_check_reference();
