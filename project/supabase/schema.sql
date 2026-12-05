-- =====================================================================
-- Custom Buddyfight — โครงสร้างฐานข้อมูลสำหรับซิงก์การ์ด/เด็ค (Supabase)
-- วิธีใช้: Supabase Dashboard → SQL Editor → New query → วางทั้งไฟล์นี้ → Run
-- รันซ้ำได้ปลอดภัย (ใช้ IF NOT EXISTS / CREATE OR REPLACE)
-- =====================================================================

create table if not exists public.user_items (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  kind       text        not null check (kind in ('card', 'deck', 'flag', 'keyword', 'rules')),
  item_id    text        not null,
  data       jsonb,
  deleted    boolean     not null default false,
  updated_at timestamptz not null,                    -- เวลาที่ผู้ใช้แก้ (ฝั่งเครื่อง) ใช้ตัดสินว่าใครใหม่กว่า
  synced_at  timestamptz not null default now(),      -- เวลาที่เซิร์ฟเวอร์รับ ใช้เป็นตัวนับตอนดึงข้อมูล
  primary key (user_id, kind, item_id)
);

create index if not exists user_items_synced_idx on public.user_items (user_id, synced_at);

-- สิทธิ์เข้าถึงตาราง: ให้เฉพาะผู้ที่ล็อกอินแล้ว (role authenticated) — ไม่ให้ anon
-- (โปรเจกต์ Supabase ใหม่บางโปรเจกต์ไม่ให้สิทธิ์ตารางใหม่อัตโนมัติ ถ้าไม่มีบรรทัดนี้จะขึ้น "permission denied for table user_items")
grant usage on schema public to authenticated;
grant select, insert, update, delete on table public.user_items to authenticated;
revoke all on table public.user_items from anon;

-- ความปลอดภัย: ทุกคนเห็น/แก้ได้เฉพาะแถวของตัวเอง
alter table public.user_items enable row level security;

drop policy if exists "user_items_select_own" on public.user_items;
drop policy if exists "user_items_insert_own" on public.user_items;
drop policy if exists "user_items_update_own" on public.user_items;
drop policy if exists "user_items_delete_own" on public.user_items;

create policy "user_items_select_own" on public.user_items for select using (auth.uid() = user_id);
create policy "user_items_insert_own" on public.user_items for insert with check (auth.uid() = user_id);
create policy "user_items_update_own" on public.user_items for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "user_items_delete_own" on public.user_items for delete using (auth.uid() = user_id);

-- ส่งข้อมูลขึ้นเป็นชุด: ฉบับที่ updated_at ใหม่กว่าเท่านั้นที่จะเขียนทับ (Last-Write-Wins)
create or replace function public.sync_upsert_items(items jsonb)
returns integer
language plpgsql
security invoker
set search_path = public
as $$
declare
  it jsonb;
  n integer := 0;
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;
  if jsonb_typeof(items) <> 'array' then
    raise exception 'items must be a json array';
  end if;

  for it in select * from jsonb_array_elements(items) loop
    insert into public.user_items as t (user_id, kind, item_id, data, deleted, updated_at, synced_at)
    values (
      auth.uid(),
      it ->> 'kind',
      it ->> 'item_id',
      it -> 'data',
      coalesce((it ->> 'deleted')::boolean, false),
      (it ->> 'updated_at')::timestamptz,
      now()
    )
    on conflict (user_id, kind, item_id) do update
      set data       = excluded.data,
          deleted    = excluded.deleted,
          updated_at = excluded.updated_at,
          synced_at  = now()
      where t.updated_at < excluded.updated_at;
    n := n + 1;
  end loop;

  return n;
end;
$$;

grant execute on function public.sync_upsert_items(jsonb) to authenticated;
