alter table products add days text not null default '0123456' check (days ~ '^[0-6]{0,7}$');
grant insert (days), update (days) on products to authenticated;

create function check_day() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from products where id = new.product_id
      and position(extract(dow from now() at time zone 'Asia/Manila')::int::text in days) > 0) then
    raise exception 'An item in your cart is not sold today';
  end if;
  return new;
end $$;
create trigger sold_today before insert on order_items for each row execute function check_day();
revoke execute on function check_day() from public, anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('photos', 'photos', true, 2097152, array['image/jpeg','image/png','image/webp']);
create policy staff_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and public.is_staff());
