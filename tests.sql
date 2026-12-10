begin;
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000001', 'one@test.local', '{"name":"One","role":"admin"}'),
  ('00000000-0000-0000-0000-000000000002', 'two@test.local', '{"name":"Two"}');
insert into products (name, price, stock) values ('TEST ITEM', 100, 2);
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001"}', true);
do $$
declare pid bigint; oid bigint; n int;
begin
  select id into pid from products where name = 'TEST ITEM';
  assert my_role() = 'buyer', 'signup must not grant roles';
  update profiles set role = 'admin' where id = auth.uid();
  assert my_role() = 'buyer', 'buyer changed own role';
  begin
    insert into products (name, price, stock) values ('HACK', 1, 1);
    raise exception 'FAIL: buyer added a product';
  exception when insufficient_privilege then null;
  end;
  begin
    perform place_order(jsonb_build_array(jsonb_build_object('id', pid, 'qty', 3)));
    raise exception 'FAIL: oversold';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;
  perform place_order(jsonb_build_array(jsonb_build_object('id', pid, 'qty', 2)));
  select id into oid from orders;
  assert (select total from orders where id = oid) = 200, 'wrong total';
  assert (select stock from products where id = pid) = 0, 'stock not reduced';
  begin
    perform update_order(oid, 'paid');
    raise exception 'FAIL: buyer marked own order paid';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002"}', true);
  select count(*) into n from orders;
  assert n = 0, 'buyer can see another buyer order';
end $$;
select 'All tests passed' as result;
rollback;
