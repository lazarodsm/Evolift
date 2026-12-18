-- TREIMOC • executar no SQL Editor após setup.sql e avatar.sql.
-- Calcula os grupos diretamente das fichas atuais. O histórico só fornece a carga.
begin;

-- A leitura entre perfis fica confinada à interseção com o plano de auth.uid().
-- Sem parâmetros de identidade ou filtros que possam revelar planos de terceiros.
create or replace function liftly_private.shared_members()
returns table(exercise text, unilateral boolean, athlete_id uuid, display_name text)
language plpgsql stable security definer set search_path = '' as $$
declare
  who uuid := liftly_private.require_user();
begin
  return query
    with planned as materialized (
      select distinct p.owner_id, p.athlete_id, p.display_name, ex->>'id' as ex_id,
        (ex->>'unilateral')::boolean as one_side
      from liftly_private.profiles p
      cross join lateral jsonb_array_elements(p.data->'gyms') gym
      cross join lateral jsonb_each(gym->'plans') plan
      cross join lateral jsonb_array_elements(plan.value->'exercises') ex
    ), shared as (
      select p.ex_id, p.one_side from planned p group by p.ex_id,p.one_side
      having bool_or(p.owner_id=who) and count(*) > 1
    )
    select p.ex_id, p.one_side, p.athlete_id, p.display_name
    from planned p join shared g on g.ex_id=p.ex_id and g.one_side=p.one_side;
end $$;
revoke execute on function liftly_private.shared_members() from public, anon, service_role;
grant execute on function liftly_private.shared_members() to authenticated;

-- O recorde leva em conta somente séries concluídas na mesma modalidade.
-- A ausência de série é NULL e uma série com carga zero continua valendo zero.
create or replace function liftly_private.shared_athletes()
returns table(exercise text, unilateral boolean, athlete_id uuid, display_name text, kg numeric)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform liftly_private.require_user();
  return query
    with members as materialized (
      select * from liftly_private.shared_members()
    ), best as (
      select p.athlete_id, ex->>'id' as ex_id, (ex->>'unilateral')::boolean as one_side,
        max((s->>'kg')::numeric) as kg
      from liftly_private.profiles p
      cross join lateral jsonb_array_elements(p.data->'sessions') w
      cross join lateral jsonb_array_elements(w->'exercises') ex
      cross join lateral jsonb_array_elements(ex->'sets') s
      where p.athlete_id in (select m.athlete_id from members m)
      group by 1,2,3
    )
    select m.exercise, m.unilateral, m.athlete_id, m.display_name, b.kg
    from members m left join best b on b.athlete_id=m.athlete_id
      and b.ex_id=m.exercise and b.one_side=m.unilateral;
end $$;
revoke execute on function liftly_private.shared_athletes() from public, anon, service_role;
grant execute on function liftly_private.shared_athletes() to authenticated;

create or replace function public.liftly_shared_rankings() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object('groups',coalesce(jsonb_agg(g order by g.exercise,g.unilateral),'[]'::jsonb))
  from (
    select a.exercise, a.unilateral, jsonb_agg(
      jsonb_build_object('id',a.athlete_id,'name',a.display_name,'kg',a.kg)
      order by a.kg desc nulls last, a.display_name, a.athlete_id
    ) as athletes
    from liftly_private.shared_athletes() a group by a.exercise,a.unilateral
  ) g
$$;

-- Não liberar o histórico bruto para calcular a constância. Sem uma data, a
-- consulta só identifica os atletas que participaram do ranking em alguma semana.
drop policy if exists read_scores on liftly_private.scores;
create or replace function liftly_private.attendance(p_date text)
returns table(athlete_id uuid, display_name text, days int)
language plpgsql stable security definer set search_path = '' as $$
declare monday text;
begin
  perform liftly_private.require_user();
  if p_date is not null then
    perform liftly_private.ensure(liftly_private.valid_date(to_jsonb(p_date)));
    monday := to_char(date_trunc('week',p_date::date::timestamp),'YYYY-MM-DD');
  end if;
  return query
    select s.athlete_id, case when monday is not null then s.display_name end, (s.weeks->>monday)::int
    from liftly_private.scores s
    where (monday is null and s.weeks <> '{}'::jsonb) or s.weeks ? monday;
end $$;
revoke execute on function liftly_private.attendance(text) from public, anon, service_role;
grant execute on function liftly_private.attendance(text) to authenticated;

revoke all on liftly_private.avatars from public, anon, service_role;
drop policy if exists ranked_avatar on liftly_private.avatars;
create policy ranked_avatar on liftly_private.avatars for select to authenticated
  using (athlete_id in (select a.athlete_id from liftly_private.attendance(null) a));
drop policy if exists shared_avatar on liftly_private.avatars;
create policy shared_avatar on liftly_private.avatars for select to authenticated
  using (athlete_id in (select a.athlete_id from liftly_private.shared_members() a));

-- A foto do próprio usuário é privada quando ele não participa de nenhum
-- ranking. A RPC de perfil permanece disponível para visualização pelo titular.
create or replace function public.liftly_rank_photos(p_athletes uuid[]) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
begin
  perform liftly_private.require_user();
  perform liftly_private.ensure(cardinality(p_athletes) between 0 and 20
    and coalesce(array_ndims(p_athletes),1)=1,'Consulte até 20 atletas de cada vez.');
  return (
    select jsonb_build_object('photos',coalesce(jsonb_object_agg(a.athlete_id,
      'data:image/jpeg;base64,' || replace(encode(a.jpeg,'base64'),chr(10),'')), '{}'::jsonb))
    from liftly_private.avatars a
    where a.athlete_id=any(p_athletes) and (
      a.athlete_id in (select s.athlete_id from liftly_private.attendance(null) s)
      or a.athlete_id in (select c.athlete_id from liftly_private.shared_members() c)
    )
  );
end $$;

create or replace function public.liftly_weekly(p_date text) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
begin
  perform liftly_private.ensure(p_date is not null);
  return (
    select jsonb_build_object('weekly',coalesce(jsonb_agg(jsonb_build_object(
      'id',athlete_id,'name',display_name,'days',days
    ) order by days desc,athlete_id),'[]'::jsonb))
    from liftly_private.attendance(p_date)
  );
end $$;

revoke execute on function public.liftly_shared_rankings(), public.liftly_rank_photos(uuid[]), public.liftly_weekly(text)
  from public, anon, service_role;
grant execute on function public.liftly_shared_rankings(), public.liftly_rank_photos(uuid[]), public.liftly_weekly(text)
  to authenticated;
revoke execute on function public.liftly_ranking(text,text) from public, anon, authenticated, service_role;
notify pgrst, 'reload schema';
commit;
