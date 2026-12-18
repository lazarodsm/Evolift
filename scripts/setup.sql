-- TREIMOC • instalação pelo SQL Editor do Supabase. Execute o arquivo inteiro.
-- Mantenha liftly_private fora dos schemas expostos pela Data API.
-- Pode ser executado novamente. Nenhuma conta ou ficha é apagada.
begin;

create schema if not exists liftly_private;
revoke all on schema liftly_private from public, anon, authenticated;
grant usage on schema liftly_private to authenticated;

create table if not exists liftly_private.profiles (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  athlete_id uuid unique not null default gen_random_uuid(),
  display_name text not null check (length(btrim(display_name)) between 1 and 80 and display_name !~ '[<>[:cntrl:]]'),
  revision integer not null default 0 check (revision >= 0),
  data jsonb not null default '{"gyms":[],"weights":[],"sessions":[],"active":null,"selected":null}'
);

-- Só agregados. Este quadro não contém o identificador de login, o e-mail,
-- datas individuais, pesagens corporais, nomes de academias ou fichas.
create table if not exists liftly_private.scores (
  athlete_id uuid primary key references liftly_private.profiles(athlete_id) on delete cascade,
  display_name text not null,
  loads jsonb not null,
  weeks jsonb not null
);

alter table liftly_private.profiles enable row level security;
alter table liftly_private.scores enable row level security;
revoke all on liftly_private.profiles, liftly_private.scores from public, anon, authenticated;
grant select, insert(owner_id,display_name), update(data,revision) on liftly_private.profiles to authenticated;
grant select, insert, update(loads,weeks) on liftly_private.scores to authenticated;

drop policy if exists own_profile on liftly_private.profiles;
create policy own_profile on liftly_private.profiles for all to authenticated
  using ((select auth.uid()) = owner_id and (select auth.jwt()->>'is_anonymous') is distinct from 'true')
  with check ((select auth.uid()) = owner_id and (select auth.jwt()->>'is_anonymous') is distinct from 'true');

drop policy if exists read_scores on liftly_private.scores;
-- Só o titular pode ler as pontuações brutas. Os rankings filtrados ficam em shared-rankings.sql.
drop policy if exists own_scores on liftly_private.scores;
create policy own_scores on liftly_private.scores for all to authenticated
  using (athlete_id in (select p.athlete_id from liftly_private.profiles p where p.owner_id = (select auth.uid())))
  with check (athlete_id in (select p.athlete_id from liftly_private.profiles p where p.owner_id = (select auth.uid())));

create or replace function liftly_private.require_user() returns uuid
language plpgsql stable security invoker set search_path = '' as $$
begin
  if auth.uid() is null or auth.jwt()->>'is_anonymous' = 'true' or nullif(auth.jwt()->>'email','') is null then
    raise sqlstate 'PT401' using message = 'Entre com sua conta de e-mail para continuar.';
  end if;
  return auth.uid();
end $$;

create or replace function liftly_private.ensure(ok boolean, msg text default 'Dados de treino inválidos.') returns void
language plpgsql immutable security invoker set search_path = '' as $$
begin
  if ok is not true then raise sqlstate 'PT400' using message = msg; end if;
end $$;

create or replace function liftly_private.shape(v jsonb, fields text) returns boolean
language sql immutable security invoker set search_path = '' as $$
  select jsonb_typeof(v) = 'object' and v ?& string_to_array(fields,' ')
    and v - string_to_array(fields,' ') = '{}'::jsonb
$$;

create or replace function liftly_private.items(v jsonb, lo int, hi int, unique_field text default null) returns void
language plpgsql immutable security invoker set search_path = '' as $$
begin
  perform liftly_private.ensure(jsonb_typeof(v) = 'array' and jsonb_array_length(v) between lo and hi);
  if unique_field is not null then
    perform liftly_private.ensure(jsonb_array_length(v) = (
      select count(distinct elem->>unique_field) from jsonb_array_elements(v) elem
    ), 'Há dados repetidos ou sem identificação.');
  end if;
end $$;

create or replace function liftly_private.slug(v jsonb) returns boolean
language sql immutable security invoker set search_path = '' as $$
  select jsonb_typeof(v) = 'string' and (v#>>'{}') ~ '^[a-zA-Z0-9_-]{1,128}$'
$$;

create or replace function liftly_private.label(v jsonb) returns boolean
language sql immutable security invoker set search_path = '' as $$
  select jsonb_typeof(v) = 'string' and length(v#>>'{}') between 1 and 80
    and btrim(v#>>'{}') <> '' and (v#>>'{}') !~ '[<>[:cntrl:]]'
$$;

create or replace function liftly_private.valid_date(v jsonb) returns boolean
language sql stable security invoker set search_path = '' as $$
  select jsonb_typeof(v) = 'string' and (v#>>'{}') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
    and (v#>>'{}')::date <= ((now() at time zone 'UTC') + interval '14 hours')::date
$$;

create or replace function liftly_private.bounded(v jsonb, lo numeric, hi numeric, places int default 0)
returns boolean language sql immutable security invoker set search_path = '' as $$
  select jsonb_typeof(v) = 'number' and v::numeric between lo and hi and v::numeric = round(v::numeric,places)
$$;

create or replace function liftly_private.check_workout(w jsonb, kind text) returns void
language plpgsql stable security invoker set search_path = '' as $$
declare ex jsonb; s jsonb;
begin
  perform liftly_private.ensure(liftly_private.shape(w,case kind
    when 'plan' then 'name exercises'
    when 'active' then 'id gymId date startedAt name exercises'
    else 'id gymId date duration name exercises' end) and liftly_private.label(w->'name'));
  if kind <> 'plan' then
    perform liftly_private.ensure(liftly_private.slug(w->'id') and liftly_private.slug(w->'gymId')
      and liftly_private.valid_date(w->'date'));
    if kind = 'active' then
      perform liftly_private.ensure(liftly_private.bounded(w->'startedAt',0,9007199254740991));
    else
      perform liftly_private.ensure(liftly_private.bounded(w->'duration',0,604800));
    end if;
  end if;
  perform liftly_private.items(w->'exercises',1,60,'id');
  for ex in select value from jsonb_array_elements(w->'exercises') loop
    perform liftly_private.ensure(liftly_private.slug(ex->'id') and jsonb_typeof(ex->'unilateral') = 'boolean');
    if kind = 'plan' then
      perform liftly_private.ensure(liftly_private.shape(ex,'id kg reps sets unilateral')
        and liftly_private.bounded(ex->'kg',0,2000,2) and liftly_private.bounded(ex->'reps',1,999)
        and liftly_private.bounded(ex->'sets',1,30));
    else
      perform liftly_private.ensure(liftly_private.shape(ex,'id sets unilateral'));
      perform liftly_private.items(ex->'sets',1,30);
      for s in select value from jsonb_array_elements(ex->'sets') loop
        perform liftly_private.ensure(liftly_private.shape(s,case when kind='active' then 'kg reps done' else 'kg reps' end)
          and (kind <> 'active' or jsonb_typeof(s->'done') = 'boolean')
          and liftly_private.bounded(s->'kg',0,2000,2) and liftly_private.bounded(s->'reps',1,999));
      end loop;
    end if;
  end loop;
end $$;

create or replace function liftly_private.validate_data(d jsonb, previous_data jsonb) returns void
language plpgsql stable security invoker set search_path = '' as $$
declare g jsonb; p record; v jsonb;
begin
  perform liftly_private.ensure(liftly_private.shape(d,'gyms weights sessions active selected'));
  perform liftly_private.items(d->'gyms',0,100,'id');
  for g in select value from jsonb_array_elements(d->'gyms') loop
    perform liftly_private.ensure(liftly_private.shape(g,'id name plans') and liftly_private.slug(g->'id')
      and liftly_private.label(g->'name') and jsonb_typeof(g->'plans') = 'object');
    for p in select * from jsonb_each(g->'plans') loop
      perform liftly_private.ensure(p.key ~ '^[0-6]$');
      perform liftly_private.check_workout(p.value,'plan');
    end loop;
  end loop;
  v := d->'selected';
  if v <> 'null'::jsonb then
    perform liftly_private.ensure(liftly_private.shape(v,'date gymId') and liftly_private.valid_date(v->'date')
      and liftly_private.slug(v->'gymId') and exists (
        select 1 from jsonb_array_elements(d->'gyms') gym where gym->>'id'=v->>'gymId'
      ));
  end if;
  if d->'active' <> 'null'::jsonb then
    perform liftly_private.check_workout(d->'active','active');
    perform liftly_private.ensure(exists (
      select 1 from jsonb_array_elements(d->'gyms') gym where gym->>'id'=d->'active'->>'gymId'
    ));
  end if;
  if d->'weights' is distinct from previous_data->'weights' then
    perform liftly_private.items(d->'weights',0,10000,'date');
    for v in select value from jsonb_array_elements(d->'weights') loop
      perform liftly_private.ensure(liftly_private.shape(v,'date kg') and liftly_private.valid_date(v->'date')
        and liftly_private.bounded(v->'kg',1,600,2), 'Data ou peso corporal inválido.');
    end loop;
  end if;
  if d->'sessions' is distinct from previous_data->'sessions' then
    perform liftly_private.items(d->'sessions',0,10000,'id');
    -- Treinos finalizados continuam no histórico após a remoção da academia.
    for v in select value from jsonb_array_elements(d->'sessions') loop
      perform liftly_private.check_workout(v,'session');
    end loop;
  end if;
end $$;

create or replace function public.liftly_me() returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  who uuid := liftly_private.require_user();
  profile liftly_private.profiles%rowtype;
  -- Metadado editável usado somente como sugestão inicial de nome público.
  proposed jsonb := auth.jwt()->'user_metadata'->'name';
begin
  insert into liftly_private.profiles(owner_id,display_name)
    values (who,case when liftly_private.label(proposed) then btrim(proposed#>>'{}') else 'Atleta' end)
    on conflict(owner_id) do nothing;
  select * into strict profile from liftly_private.profiles where owner_id = who;
  return jsonb_build_object(
    'user',jsonb_build_object('id',profile.athlete_id,'name',profile.display_name,'email',auth.jwt()->>'email'),
    'data',profile.data,'revision',profile.revision);
end $$;

create or replace function public.liftly_save(p_user_id uuid, p_revision int, p_data jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  who uuid := liftly_private.require_user();
  prior liftly_private.profiles%rowtype;
  best jsonb; weekly jsonb;
begin
  perform liftly_private.ensure(octet_length(p_data::text) <= 8388608, 'Limite de dados excedido.');
  select * into prior from liftly_private.profiles where owner_id=who and athlete_id=p_user_id
    and revision=p_revision for update;
  if not found then
    raise sqlstate 'PT409' using message='Conta ou versão alterada. Recarregue a página antes de continuar.';
  end if;
  perform liftly_private.validate_data(p_data,prior.data);
  update liftly_private.profiles set data=p_data, revision=revision+1 where owner_id=who;
  if p_data->'sessions' is distinct from prior.data->'sessions' then
    select coalesce(jsonb_object_agg(exercise,kg),'{}'::jsonb) into best from (
      select ex->>'id' as exercise, max((s->>'kg')::numeric) as kg
      from jsonb_array_elements(p_data->'sessions') w
      cross join lateral jsonb_array_elements(w->'exercises') ex
      cross join lateral jsonb_array_elements(ex->'sets') s
      group by 1
    ) as peaks;
    select coalesce(jsonb_object_agg(monday,days),'{}'::jsonb) into weekly from (
      select to_char(date_trunc('week',(w->>'date')::date::timestamp),'YYYY-MM-DD') as monday,
        count(distinct w->>'date') as days from jsonb_array_elements(p_data->'sessions') w group by 1
    ) as attendance;
    insert into liftly_private.scores(athlete_id,display_name,loads,weeks)
      values (prior.athlete_id,prior.display_name,best,weekly)
      on conflict (athlete_id) do update set loads=excluded.loads,weeks=excluded.weeks;
  end if;
  return jsonb_build_object('revision',p_revision+1);
end $$;

create or replace function public.liftly_ranking(p_exercise text,p_date text) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare monday text;
begin
  perform liftly_private.require_user();
  perform liftly_private.ensure(liftly_private.slug(to_jsonb(p_exercise)) and liftly_private.valid_date(to_jsonb(p_date)));
  monday := to_char(date_trunc('week',p_date::date::timestamp),'YYYY-MM-DD');
  return (
    select jsonb_build_object(
      'weight',coalesce(jsonb_agg(jsonb_build_object('id',athlete_id,'name',display_name,'kg',loads->p_exercise)
        order by (loads->>p_exercise)::numeric desc, athlete_id) filter (where loads ? p_exercise),'[]'::jsonb),
      'weekly',coalesce(jsonb_agg(jsonb_build_object('id',athlete_id,'name',display_name,'days',weeks->monday)
        order by (weeks->>monday)::int desc, athlete_id) filter (where weeks ? monday),'[]'::jsonb)
    ) from liftly_private.scores
  );
end $$;

revoke execute on all functions in schema liftly_private from public, anon;
grant execute on all functions in schema liftly_private to authenticated;
revoke execute on function public.liftly_me(), public.liftly_save(uuid,int,jsonb) from public, anon;
grant execute on function public.liftly_me(), public.liftly_save(uuid,int,jsonb) to authenticated;
-- A RPC antiga reunia modalidades diferentes. Reaplicar este script não deve reativá-la.
revoke execute on function public.liftly_ranking(text,text) from public, anon, authenticated, service_role;
notify pgrst, 'reload schema';
commit;
