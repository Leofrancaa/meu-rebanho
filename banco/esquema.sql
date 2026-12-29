-- Banco do Meu Rebanho. Serve para qualquer Postgres que tenha `auth.uid()` e o
-- papel `authenticated` (Neon Data API e Supabase têm os dois).
--
-- O app nunca acessa as tabelas direto: só chama as funções deste arquivo, que
-- conferem se a pessoa participa da fazenda.

create table public.fazendas (
  id uuid primary key default gen_random_uuid(),
  nome text not null default '' check (length(nome) <= 200),
  nome_em bigint not null default 0,
  -- Aumenta a cada envio. Os aparelhos pedem só o que mudou depois da última que viram.
  versao bigint not null default 0,
  codigo_convite text not null unique default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)),
  criada_em timestamptz not null default now()
);

create table public.membros (
  -- Por enquanto cada pessoa participa de uma fazenda só.
  usuario_id uuid primary key,
  fazenda_id uuid not null references public.fazendas (id) on delete cascade,
  dono boolean not null default false,
  criado_em timestamptz not null default now()
);
create index on public.membros (fazenda_id);

-- `excluido` fica marcado, em vez de apagar a linha, para os outros aparelhos saberem.
-- A chave inclui a fazenda, então ninguém alcança linhas de outra pelo id.
create table public.animais (
  fazenda_id uuid not null references public.fazendas (id) on delete cascade,
  id uuid not null,
  numero text not null check (length(numero) between 1 and 200),
  categoria text not null
    check (categoria in ('Boi', 'Vaca', 'Touro', 'Novilho', 'Novilha', 'Bezerro', 'Bezerra')),
  raca text,
  lote text,
  observacao text,
  foto_id uuid,
  criado_em bigint not null,
  atualizado_em bigint not null,
  versao bigint not null,
  excluido boolean not null default false,
  primary key (fazenda_id, id)
);
create index on public.animais (fazenda_id, versao);

create table public.movimentos (
  fazenda_id uuid not null,
  id uuid not null,
  animal_id uuid not null,
  tipo text not null,
  motivo text not null,
  data date not null,
  peso_kg numeric,
  valor numeric,
  valor_arroba numeric,
  observacao text,
  criado_em bigint not null,
  versao bigint not null,
  excluido boolean not null default false,
  primary key (fazenda_id, id),
  foreign key (fazenda_id, animal_id) references public.animais (fazenda_id, id) on delete cascade,
  check (
    (tipo = 'entrada' and motivo in ('compra', 'nascimento', 'transferencia', 'inicial'))
    or (tipo = 'saida' and motivo in ('venda', 'abate', 'morte', 'transferencia', 'extravio'))
  )
);
create index on public.movimentos (fazenda_id, versao);
create index on public.movimentos (fazenda_id, animal_id);
create unique index uma_saida_por_animal on public.movimentos (fazenda_id, animal_id)
  where tipo = 'saida' and not excluido;

create table public.pesagens (
  fazenda_id uuid not null,
  id uuid not null,
  animal_id uuid not null,
  movimento_id uuid,
  data date not null,
  peso_kg numeric not null,
  criado_em bigint not null,
  versao bigint not null,
  excluido boolean not null default false,
  primary key (fazenda_id, id),
  foreign key (fazenda_id, animal_id) references public.animais (fazenda_id, id) on delete cascade
);
create index on public.pesagens (fazenda_id, versao);
create index on public.pesagens (fazenda_id, animal_id);

create function public.minha_fazenda() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', f.id, 'nome', f.nome, 'codigoConvite', f.codigo_convite)
  from public.membros m
  join public.fazendas f on f.id = m.fazenda_id
  where m.usuario_id = auth.uid()
$$;

-- Repetir a chamada (a resposta pode se perder no sinal ruim) não cria outra fazenda.
create function public.criar_fazenda(p_nome text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_usuario uuid := auth.uid();
  v_fazenda uuid;
begin
  if v_usuario is null then
    raise exception 'Entre na sua conta.' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(v_usuario::text, 0));
  if not exists (select 1 from public.membros where usuario_id = v_usuario) then
    insert into public.fazendas (nome) values (trim(coalesce(p_nome, ''))) returning id into v_fazenda;
    insert into public.membros (usuario_id, fazenda_id, dono) values (v_usuario, v_fazenda, true);
  end if;
  return public.minha_fazenda();
end $$;

create function public.entrar_na_fazenda(p_codigo text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_usuario uuid := auth.uid();
  v_fazenda uuid;
  v_atual uuid;
begin
  if v_usuario is null then
    raise exception 'Entre na sua conta.' using errcode = '42501';
  end if;
  select id into v_fazenda from public.fazendas where codigo_convite = upper(trim(p_codigo));
  if v_fazenda is null then
    raise exception 'Código não encontrado.' using errcode = 'P0001';
  end if;
  insert into public.membros (usuario_id, fazenda_id) values (v_usuario, v_fazenda)
    on conflict (usuario_id) do nothing;
  select fazenda_id into v_atual from public.membros where usuario_id = v_usuario;
  if v_atual <> v_fazenda then
    raise exception 'Sua conta já participa de outra fazenda.' using errcode = 'P0001';
  end if;
  return public.minha_fazenda();
end $$;

-- Recebe o que mudou no aparelho e devolve o que mudou na fazenda desde `p_desde`.
--
-- p_mudancas: { nomeFazenda?: { nome, em }, animais: [], movimentos: [], pesagens: [] }
-- Cada item é a linha do app, ou { id, excluido: true }. Animais levam `atualizadoEm`.
--
-- Quando dois aparelhos mexem na mesma coisa:
--   * exclusão ganha de edição;
--   * entre duas edições do mesmo animal, vale a mais recente;
--   * vale a primeira saída que chegar; a segunda volta como excluída.
-- Toda linha recebida ganha a versão nova, mesmo se perder, para a resposta corrigir o aparelho.
create function public.sincronizar(p_fazenda uuid, p_desde bigint, p_mudancas jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v bigint;
  v_agora bigint := floor(extract(epoch from clock_timestamp()) * 1000);
  v_recusados jsonb := '[]';
  v_excluido boolean;
  r jsonb;
begin
  if not exists (
    select 1 from public.membros where usuario_id = auth.uid() and fazenda_id = p_fazenda
  ) then
    raise exception 'Você não participa desta fazenda.' using errcode = '42501';
  end if;

  if jsonb_path_exists(p_mudancas, '$.nomeFazenda')
    or jsonb_path_exists(p_mudancas, '$.*[*] ? (exists(@.id))')
  then
    -- Um envio por vez em cada fazenda: sem isso um aparelho poderia pular uma versão.
    update public.fazendas set versao = versao + 1 where id = p_fazenda returning versao into v;

    update public.fazendas
      set nome = left(p_mudancas #>> '{nomeFazenda,nome}', 200),
          nome_em = least((p_mudancas #>> '{nomeFazenda,em}')::bigint, v_agora)
      where id = p_fazenda
        and p_mudancas #>> '{nomeFazenda,nome}' is not null
        and nome_em <= least((p_mudancas #>> '{nomeFazenda,em}')::bigint, v_agora);

    -- Exclusões primeiro: desfazer uma saída e registrar outra chega no mesmo envio.
    update public.animais a set excluido = true, versao = v
      from jsonb_array_elements(coalesce(p_mudancas -> 'animais', '[]')) x
      where a.fazenda_id = p_fazenda and (x ->> 'excluido')::boolean and a.id = (x ->> 'id')::uuid;
    update public.movimentos m set excluido = true, versao = v
      where m.fazenda_id = p_fazenda and (
        m.id in (
          select (x ->> 'id')::uuid from jsonb_array_elements(coalesce(p_mudancas -> 'movimentos', '[]')) x
          where (x ->> 'excluido')::boolean
        )
        or (not m.excluido and m.animal_id in (
          select id from public.animais where fazenda_id = p_fazenda and versao = v and excluido
        ))
      );
    update public.pesagens p set excluido = true, versao = v
      where p.fazenda_id = p_fazenda and (
        p.id in (
          select (x ->> 'id')::uuid from jsonb_array_elements(coalesce(p_mudancas -> 'pesagens', '[]')) x
          where (x ->> 'excluido')::boolean
        )
        or (not p.excluido and p.animal_id in (
          select id from public.animais where fazenda_id = p_fazenda and versao = v and excluido
        ))
        or (not p.excluido and p.movimento_id in (
          select id from public.movimentos where fazenda_id = p_fazenda and versao = v and excluido
        ))
      );

    -- Uma linha com defeito é recusada sozinha, sem travar o envio das outras.
    for r in select x from jsonb_array_elements(coalesce(p_mudancas -> 'animais', '[]')) x
      where not coalesce((x ->> 'excluido')::boolean, false)
    loop
      begin
        insert into public.animais as a
          (fazenda_id, id, numero, categoria, raca, lote, observacao, foto_id, criado_em, atualizado_em, versao)
        values (
          p_fazenda, (r ->> 'id')::uuid, r ->> 'numero', r ->> 'categoria', r ->> 'raca', r ->> 'lote',
          r ->> 'observacao', (r ->> 'fotoId')::uuid, (r ->> 'criadoEm')::bigint,
          least((r ->> 'atualizadoEm')::bigint, v_agora), v
        )
        on conflict (fazenda_id, id) do update set
          (numero, categoria, raca, lote, observacao, foto_id, atualizado_em) = (
            select n.numero, n.categoria, n.raca, n.lote, n.observacao, n.foto_id, n.atualizado_em
            from (values
              (true, excluded.numero, excluded.categoria, excluded.raca, excluded.lote,
                excluded.observacao, excluded.foto_id, excluded.atualizado_em),
              (false, a.numero, a.categoria, a.raca, a.lote, a.observacao, a.foto_id, a.atualizado_em)
            ) n (novo, numero, categoria, raca, lote, observacao, foto_id, atualizado_em)
            where n.novo = (not a.excluido and excluded.atualizado_em >= a.atualizado_em)
          ),
          versao = v;
      exception when data_exception or integrity_constraint_violation then
        v_recusados := v_recusados
          || jsonb_build_object('tabela', 'animais', 'id', r ->> 'id', 'motivo', sqlerrm);
      end;
    end loop;

    for r in select x from jsonb_array_elements(coalesce(p_mudancas -> 'movimentos', '[]')) x
      where not coalesce((x ->> 'excluido')::boolean, false)
    loop
      begin
        select excluido into v_excluido from public.animais
          where fazenda_id = p_fazenda and id = (r ->> 'animalId')::uuid;
        if r ->> 'tipo' = 'saida' and exists (
          select 1 from public.movimentos
          where fazenda_id = p_fazenda and animal_id = (r ->> 'animalId')::uuid
            and tipo = 'saida' and not excluido and id <> (r ->> 'id')::uuid
        ) then
          v_excluido := true;
        end if;
        insert into public.movimentos
          (fazenda_id, id, animal_id, tipo, motivo, data, peso_kg, valor, valor_arroba, observacao,
            criado_em, versao, excluido)
        values (
          p_fazenda, (r ->> 'id')::uuid, (r ->> 'animalId')::uuid, r ->> 'tipo', r ->> 'motivo',
          (r ->> 'data')::date, (r ->> 'pesoKg')::numeric, (r ->> 'valor')::numeric,
          (r ->> 'valorArroba')::numeric, r ->> 'observacao', (r ->> 'criadoEm')::bigint, v, coalesce(v_excluido, false)
        )
        on conflict (fazenda_id, id) do update set versao = v;
      exception when data_exception or integrity_constraint_violation then
        v_recusados := v_recusados
          || jsonb_build_object('tabela', 'movimentos', 'id', r ->> 'id', 'motivo', sqlerrm);
      end;
    end loop;

    for r in select x from jsonb_array_elements(coalesce(p_mudancas -> 'pesagens', '[]')) x
      where not coalesce((x ->> 'excluido')::boolean, false)
    loop
      begin
        v_excluido := exists (
          select 1 from public.animais
          where fazenda_id = p_fazenda and id = (r ->> 'animalId')::uuid and excluido
        ) or exists (
          select 1 from public.movimentos
          where fazenda_id = p_fazenda and id = (r ->> 'movimentoId')::uuid and excluido
        );
        insert into public.pesagens
          (fazenda_id, id, animal_id, movimento_id, data, peso_kg, criado_em, versao, excluido)
        values (
          p_fazenda, (r ->> 'id')::uuid, (r ->> 'animalId')::uuid, (r ->> 'movimentoId')::uuid,
          (r ->> 'data')::date, (r ->> 'pesoKg')::numeric, (r ->> 'criadoEm')::bigint, v, v_excluido
        )
        on conflict (fazenda_id, id) do update set versao = v;
      exception when data_exception or integrity_constraint_violation then
        v_recusados := v_recusados
          || jsonb_build_object('tabela', 'pesagens', 'id', r ->> 'id', 'motivo', sqlerrm);
      end;
    end loop;
  else
    select versao into v from public.fazendas where id = p_fazenda;
  end if;

  -- `versao <= v`: o que outro aparelho gravar durante a leitura fica para a próxima.
  return jsonb_build_object(
    'versao', v,
    'nomeFazenda', (select nome from public.fazendas where id = p_fazenda),
    'recusados', v_recusados,
    'animais', (
      select coalesce(jsonb_agg(
        case when excluido then jsonb_build_object('id', id, 'excluido', true)
        else jsonb_strip_nulls(jsonb_build_object(
          'id', id, 'numero', numero, 'categoria', categoria, 'raca', raca, 'lote', lote,
          'observacao', observacao, 'fotoId', foto_id, 'criadoEm', criado_em
        )) end), '[]')
      from public.animais where fazenda_id = p_fazenda and versao > p_desde and versao <= v
    ),
    'movimentos', (
      select coalesce(jsonb_agg(
        case when excluido then jsonb_build_object('id', id, 'excluido', true)
        else jsonb_strip_nulls(jsonb_build_object(
          'id', id, 'animalId', animal_id, 'tipo', tipo, 'motivo', motivo, 'data', data,
          'pesoKg', peso_kg, 'valor', valor, 'valorArroba', valor_arroba, 'observacao', observacao,
          'criadoEm', criado_em
        )) end), '[]')
      from public.movimentos where fazenda_id = p_fazenda and versao > p_desde and versao <= v
    ),
    'pesagens', (
      select coalesce(jsonb_agg(
        case when excluido then jsonb_build_object('id', id, 'excluido', true)
        else jsonb_strip_nulls(jsonb_build_object(
          'id', id, 'animalId', animal_id, 'movimentoId', movimento_id, 'data', data,
          'pesoKg', peso_kg, 'criadoEm', criado_em
        )) end), '[]')
      from public.pesagens where fazenda_id = p_fazenda and versao > p_desde and versao <= v
    )
  );
end $$;

-- Tabelas fechadas para todos os papéis da API; funções só para quem fez login.
alter table public.fazendas enable row level security;
alter table public.membros enable row level security;
alter table public.animais enable row level security;
alter table public.movimentos enable row level security;
alter table public.pesagens enable row level security;

do $$
declare papel text;
begin
  for papel in
    select 'public' union all
    select quote_ident(rolname) from pg_roles where rolname in ('anon', 'anonymous', 'authenticated')
  loop
    execute format(
      'revoke all on public.fazendas, public.membros, public.animais, public.movimentos, public.pesagens from %s',
      papel
    );
    execute format(
      'revoke all on function public.minha_fazenda(), public.criar_fazenda(text),
        public.entrar_na_fazenda(text), public.sincronizar(uuid, bigint, jsonb) from %s',
      papel
    );
  end loop;
end $$;
grant usage on schema public to authenticated;
grant execute on function public.minha_fazenda(), public.criar_fazenda(text),
  public.entrar_na_fazenda(text), public.sincronizar(uuid, bigint, jsonb) to authenticated;
