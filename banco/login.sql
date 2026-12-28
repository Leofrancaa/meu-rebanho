-- Entrada por nome de usuário. O Neon Auth só conhece e-mail; aqui fica qual é o
-- e-mail de cada nome. Só a função `login` (banco/funcao-login) usa este arquivo,
-- como dona do banco: nada daqui é visível pela API.

create table public.usuarios (
  usuario text primary key check (usuario ~ '^[a-z0-9._-]{3,30}$'),
  email text not null unique check (email = lower(email)),
  criado_em timestamptz not null default now()
);

create table public.tentativas_de_login (
  usuario text primary key,
  quantas int not null,
  desde timestamptz not null
);

-- Guarda o nome antes de criar a conta. Devolve 'novo', 'repetido' (o mesmo pedido de
-- novo, porque a resposta se perdeu), 'usuario' ou 'email' (já é de outra pessoa).
create function public.reservar_usuario(p_usuario text, p_email text) returns text
language plpgsql set search_path = '' as $$
declare
  v_criado boolean;
begin
  -- Reservas que não viraram conta não prendem o nome nem o e-mail.
  delete from public.usuarios u
    where (u.usuario = p_usuario or u.email = p_email)
      and u.criado_em < now() - interval '2 minutes'
      and not exists (select 1 from neon_auth."user" c where lower(c.email) = u.email);
  insert into public.usuarios (usuario, email) values (p_usuario, p_email)
    on conflict do nothing returning true into v_criado;
  if v_criado then return 'novo'; end if;
  if exists (select 1 from public.usuarios where usuario = p_usuario and email = p_email) then
    return 'repetido';
  end if;
  if exists (select 1 from public.usuarios where usuario = p_usuario) then return 'usuario'; end if;
  return 'email';
end $$;

-- Conta a tentativa e devolve o e-mail do usuário. Depois de 10 senhas erradas,
-- o nome espera 15 minutos. Nomes que não existem se comportam igual.
create function public.tentar_login(p_usuario text) returns jsonb
language plpgsql set search_path = '' as $$
declare
  v_quantas int;
begin
  delete from public.tentativas_de_login where desde < now() - interval '15 minutes';
  insert into public.tentativas_de_login as t (usuario, quantas, desde) values (p_usuario, 1, now())
    on conflict (usuario) do update set quantas = t.quantas + 1
    returning quantas into v_quantas;
  return jsonb_build_object(
    'bloqueado', v_quantas > 10,
    'email', (select email from public.usuarios where usuario = p_usuario)
  );
end $$;

alter table public.usuarios enable row level security;
alter table public.tentativas_de_login enable row level security;

do $$
declare papel text;
begin
  for papel in
    select 'public' union all
    select quote_ident(rolname) from pg_roles where rolname in ('anon', 'anonymous', 'authenticated')
  loop
    execute format('revoke all on public.usuarios, public.tentativas_de_login from %s', papel);
    execute format(
      'revoke all on function public.reservar_usuario(text, text), public.tentar_login(text) from %s', papel
    );
  end loop;
end $$;
