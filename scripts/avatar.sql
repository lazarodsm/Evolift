-- TREIMOC • executar no SQL Editor depois de setup.sql.
-- Fotos por identificador público. Sem alterações no perfil, nos treinos ou nas pontuações.
begin;

create table if not exists liftly_private.avatars (
  athlete_id uuid primary key references liftly_private.profiles(athlete_id) on delete cascade,
  jpeg bytea not null check (
    octet_length(jpeg) between 32 and 262144
    and substring(jpeg from 1 for 3) = decode('ffd8ff','hex')
    and position(decode('ffda','hex') in jpeg) > 0
    and substring(jpeg from octet_length(jpeg)-1) = decode('ffd9','hex')
  )
);
alter table liftly_private.avatars enable row level security;
revoke all on liftly_private.avatars from public, anon, authenticated, service_role;
grant select, insert, update(jpeg), delete on liftly_private.avatars to authenticated;

drop policy if exists own_avatar on liftly_private.avatars;
create policy own_avatar on liftly_private.avatars for all to authenticated
  using (athlete_id in (select p.athlete_id from liftly_private.profiles p where p.owner_id=(select auth.uid())))
  with check (athlete_id in (select p.athlete_id from liftly_private.profiles p where p.owner_id=(select auth.uid())));

-- A instalação de shared-rankings.sql completa a visibilidade entre atletas.
drop policy if exists ranked_avatar on liftly_private.avatars;
create policy ranked_avatar on liftly_private.avatars for select to authenticated
  using ((select auth.uid()) is not null and athlete_id in (
    select s.athlete_id from liftly_private.scores s where s.weeks <> '{}'::jsonb
  ));

create or replace function public.liftly_avatar_get() returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare
  who uuid := liftly_private.require_user();
  photo text;
begin
  select 'data:image/jpeg;base64,' || replace(encode(a.jpeg,'base64'),chr(10),'')
    into photo from liftly_private.avatars a
    join liftly_private.profiles p on p.athlete_id=a.athlete_id where p.owner_id=who;
  return jsonb_build_object('photo',photo);
end $$;

create or replace function public.liftly_avatar_set(p_user_id uuid,p_photo text) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  who uuid := liftly_private.require_user();
  prefix constant text := 'data:image/jpeg;base64,';
  invalid constant text := 'Envie uma foto JPEG válida de até 256 KiB.';
  bytes bytea;
begin
  if not exists (select 1 from liftly_private.profiles where owner_id=who and athlete_id=p_user_id) then
    raise sqlstate 'PT409' using message='Conta alterada. Recarregue a página para continuar.';
  end if;
  if p_photo is null then
    delete from liftly_private.avatars where athlete_id=p_user_id;
  else
    perform liftly_private.ensure(octet_length(p_photo) <= 350000 and starts_with(p_photo,prefix),invalid);
    begin
      bytes := decode(substr(p_photo,length(prefix)+1),'base64');
    exception when data_exception then
      raise sqlstate 'PT400' using message=invalid;
    end;
    -- A recodificação rejeita espaços, quebras de linha e preenchimento incorreto.
    perform liftly_private.ensure(prefix || replace(encode(bytes,'base64'),chr(10),'') = p_photo,invalid);
    begin
      insert into liftly_private.avatars(athlete_id,jpeg) values(p_user_id,bytes)
      on conflict(athlete_id) do update set jpeg=excluded.jpeg;
    exception when check_violation then
      raise sqlstate 'PT400' using message=invalid;
    end;
  end if;
  return jsonb_build_object('photo',p_photo);
end $$;

create or replace function public.liftly_rank_photos(p_athletes uuid[]) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
begin
  perform liftly_private.require_user();
  perform liftly_private.ensure(cardinality(p_athletes) between 0 and 20
    and coalesce(array_ndims(p_athletes),1)=1,'Consulte até 20 atletas de cada vez.');
  return (
    select jsonb_build_object('photos',coalesce(jsonb_object_agg(a.athlete_id,
      'data:image/jpeg;base64,' || replace(encode(a.jpeg,'base64'),chr(10),'')), '{}'::jsonb))
    from liftly_private.avatars a join liftly_private.scores s on a.athlete_id=s.athlete_id
    where a.athlete_id=any(p_athletes) and s.weeks <> '{}'::jsonb
  );
end $$;

revoke execute on function public.liftly_avatar_get(), public.liftly_avatar_set(uuid,text),
  public.liftly_rank_photos(uuid[]) from public, anon, service_role;
grant execute on function public.liftly_avatar_get(), public.liftly_avatar_set(uuid,text),
  public.liftly_rank_photos(uuid[]) to authenticated;
notify pgrst, 'reload schema';
commit;
