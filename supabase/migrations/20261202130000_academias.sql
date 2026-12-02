-- Academias e máquinas, a camada COLETIVA (docs/catalogo/00-desenho.md, etapa 2;
-- Fase E3 do checklist; protótipo G8AiesYv58NPRhijxQza68, aprovado em 25/11/2026).
--
-- Rode no SQL Editor do Supabase, uma vez, DEPOIS do catálogo
-- (20261123120000_catalogo.sql, que cria `eh_moderador` e `catalogo_equipamento`).
-- Pode rodar de novo: tudo é "if not exists" / "or replace" / "drop … if exists".
-- Nada aqui toca a tabela `estado`.
--
-- As regras que o banco garante:
--   1. Todo usuário autenticado LÊ academias, modelos e máquinas.
--   2. Ninguém GRAVA direto nas tabelas: só pelas funções abaixo (security
--      definer), que conferem os campos e registram a edição em `edicao`.
--   3. Ninguém vê quem cadastrou nem quem treina onde: o autor fica só em
--      `edicao` e `confirmacao`, que o usuário comum não lê (só o moderador).
--   4. Nada se apaga. Academia que fechou fica `fechou`; máquina que saiu fica
--      `saiu`; unir é redirecionar (`unida_em`), só pelo moderador (etapa 3).
--   5. Uma confirmação de OUTRA pessoa tira o "nova" (decisão do dono, 25/11).
--
-- Localização (decisão do dono, 25/11: ponto no mapa): só o ponto da ACADEMIA,
-- arredondado a ~10 m (4 casas decimais). Onde a pessoa está nunca é gravado:
-- `academias_perto` recebe o ponto e não guarda nada.

-- ---------------------------------------------------------------------------
-- As tabelas.

create table if not exists public.academia (
  id        uuid primary key default gen_random_uuid(),
  nome      text not null check (length(nome) between 2 and 80),
  bairro    text check (bairro is null or length(bairro) <= 60),
  cidade    text check (cidade is null or length(cidade) <= 60),
  lat       numeric(7,4) check (lat is null or lat between -90 and 90),
  lng       numeric(7,4) check (lng is null or lng between -180 and 180),
  situacao  text not null default 'aberta' check (situacao in ('aberta', 'fechou')),
  nova      boolean not null default true,
  unida_em  uuid references public.academia(id),
  criada    timestamptz not null default now(),
  editada   timestamptz not null default now()
);
create index if not exists academia_nome on public.academia (lower(nome));
create index if not exists academia_ponto on public.academia (lat, lng);

-- O modelo (marca e modelo), quando alguém sabe: os dados de carga valem para
-- toda máquina do mesmo modelo, em qualquer academia.
create table if not exists public.maquina_modelo (
  id           uuid primary key default gen_random_uuid(),
  marca        text not null check (length(marca) between 1 and 60),
  modelo       text not null check (length(modelo) between 1 and 80),
  equipamento  text not null references public.catalogo_equipamento(id),
  passo        numeric check (passo is null or passo between 0.25 and 50),
  peso_inicial numeric check (peso_inicial is null or peso_inicial between 0 and 200),
  polia        text check (polia is null or polia in ('1:1', '2:1')),
  unido_em     uuid references public.maquina_modelo(id),
  criado       timestamptz not null default now(),
  editado      timestamptz not null default now(),
  unique (marca, modelo)
);

create table if not exists public.maquina (
  id           uuid primary key default gen_random_uuid(),
  academia     uuid not null references public.academia(id),
  modelo       uuid references public.maquina_modelo(id),
  equipamento  text not null references public.catalogo_equipamento(id),
  apelido      text not null check (length(apelido) between 2 and 60),
  quantidade   int not null default 1 check (quantidade between 1 and 20),
  foto         text check (foto is null or length(foto) <= 200),
  -- o que muda a carga: barra do Smith, passo do pino, polia, peso inicial
  barra        numeric check (barra is null or barra between 0 and 60),
  passo        numeric check (passo is null or passo between 0.25 and 50),
  polia        text check (polia is null or polia in ('1:1', '2:1')),
  peso_inicial numeric check (peso_inicial is null or peso_inicial between 0 and 200),
  -- os exercícios do catálogo que ela serve
  exercicios   text[] not null default '{}' check (cardinality(exercicios) <= 30),
  situacao     text not null default 'ativa' check (situacao in ('ativa', 'saiu')),
  nova         boolean not null default true,
  unida_em     uuid references public.maquina(id),
  criada       timestamptz not null default now(),
  editada      timestamptz not null default now()
);
create index if not exists maquina_academia on public.maquina (academia);

-- O histórico de edições (como numa wiki): quem, quando, antes e depois. Só o
-- moderador lê; as funções gravam.
create table if not exists public.edicao (
  id        bigint generated always as identity primary key,
  alvo_tipo text not null check (alvo_tipo in ('academia', 'modelo', 'maquina')),
  alvo      uuid not null,
  acao      text not null check (acao in ('cria', 'edita', 'fechou', 'reabriu', 'saiu')),
  autor     uuid not null references auth.users(id) on delete cascade,
  antes     jsonb,
  depois    jsonb,
  em        timestamptz not null default now()
);
create index if not exists edicao_alvo on public.edicao (alvo_tipo, alvo, em desc);

-- Confirmar, "não vi mais", "isso está errado": uma marca por pessoa e tipo.
create table if not exists public.confirmacao (
  alvo_tipo text not null check (alvo_tipo in ('academia', 'maquina')),
  alvo      uuid not null,
  tipo      text not null check (tipo in ('confirma', 'nao_vi', 'errado')),
  autor     uuid not null references auth.users(id) on delete cascade,
  nota      text check (nota is null or length(nota) <= 300),
  em        timestamptz not null default now(),
  primary key (alvo_tipo, alvo, tipo, autor)
);

-- ---------------------------------------------------------------------------
-- RLS: ler é para todos; gravar, ninguém direto (sem política de escrita).

alter table public.academia enable row level security;
alter table public.maquina_modelo enable row level security;
alter table public.maquina enable row level security;
alter table public.edicao enable row level security;
alter table public.confirmacao enable row level security;

drop policy if exists "autenticado lê" on public.academia;
drop policy if exists "autenticado lê" on public.maquina_modelo;
drop policy if exists "autenticado lê" on public.maquina;
create policy "autenticado lê" on public.academia for select to authenticated using (true);
create policy "autenticado lê" on public.maquina_modelo for select to authenticated using (true);
create policy "autenticado lê" on public.maquina for select to authenticated using (true);

drop policy if exists "moderador lê" on public.edicao;
create policy "moderador lê" on public.edicao for select to authenticated using (public.eh_moderador());
drop policy if exists "moderador lê" on public.confirmacao;
drop policy if exists "dono lê as suas" on public.confirmacao;
create policy "moderador lê" on public.confirmacao for select to authenticated using (public.eh_moderador());
create policy "dono lê as suas" on public.confirmacao for select to authenticated using (autor = auth.uid());

-- ---------------------------------------------------------------------------
-- As funções que gravam. Todas: security definer, search_path vazio, conferem
-- o login, registram a edição e devolvem o id.

-- Os campos editáveis de uma academia, já conferidos: o que vier fora disso é ignorado.
create or replace function public.academia_cria(p_nome text, p_bairro text, p_cidade text, p_lat numeric, p_lng numeric)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_quem uuid := auth.uid();
begin
  if v_quem is null then raise exception 'precisa entrar'; end if;
  insert into public.academia (nome, bairro, cidade, lat, lng)
  values (btrim(p_nome), nullif(btrim(p_bairro), ''), nullif(btrim(p_cidade), ''), round(p_lat, 4), round(p_lng, 4))
  returning id into v_id;
  insert into public.edicao (alvo_tipo, alvo, acao, autor, depois)
  select 'academia', v_id, 'cria', v_quem, to_jsonb(a) from public.academia a where a.id = v_id;
  return v_id;
end $$;

create or replace function public.academia_edita(p_id uuid, p_campos jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare v_quem uuid := auth.uid(); v_antes jsonb; v_acao text := 'edita';
begin
  if v_quem is null then raise exception 'precisa entrar'; end if;
  select to_jsonb(a) into v_antes from public.academia a where a.id = p_id;
  if v_antes is null then raise exception 'academia não existe'; end if;
  if p_campos ? 'situacao' and p_campos->>'situacao' is distinct from v_antes->>'situacao' then
    v_acao := case when p_campos->>'situacao' = 'fechou' then 'fechou' else 'reabriu' end;
  end if;
  update public.academia set
    nome     = case when p_campos ? 'nome' then btrim(p_campos->>'nome') else nome end,
    bairro   = case when p_campos ? 'bairro' then nullif(btrim(p_campos->>'bairro'), '') else bairro end,
    cidade   = case when p_campos ? 'cidade' then nullif(btrim(p_campos->>'cidade'), '') else cidade end,
    lat      = case when p_campos ? 'lat' then round((p_campos->>'lat')::numeric, 4) else lat end,
    lng      = case when p_campos ? 'lng' then round((p_campos->>'lng')::numeric, 4) else lng end,
    situacao = case when p_campos ? 'situacao' then p_campos->>'situacao' else situacao end,
    editada  = now()
  where id = p_id;
  insert into public.edicao (alvo_tipo, alvo, acao, autor, antes, depois)
  select 'academia', p_id, v_acao, v_quem, v_antes, to_jsonb(a) from public.academia a where a.id = p_id;
end $$;

create or replace function public.modelo_cria(p_marca text, p_modelo text, p_equipamento text, p_passo numeric, p_peso_inicial numeric, p_polia text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_quem uuid := auth.uid();
begin
  if v_quem is null then raise exception 'precisa entrar'; end if;
  -- o mesmo modelo já cadastrado: devolve o que existe (sem duplicar)
  select id into v_id from public.maquina_modelo where lower(marca) = lower(btrim(p_marca)) and lower(modelo) = lower(btrim(p_modelo));
  if v_id is not null then return v_id; end if;
  insert into public.maquina_modelo (marca, modelo, equipamento, passo, peso_inicial, polia)
  values (btrim(p_marca), btrim(p_modelo), p_equipamento, p_passo, p_peso_inicial, p_polia)
  returning id into v_id;
  insert into public.edicao (alvo_tipo, alvo, acao, autor, depois)
  select 'modelo', v_id, 'cria', v_quem, to_jsonb(m) from public.maquina_modelo m where m.id = v_id;
  return v_id;
end $$;

create or replace function public.maquina_cria(p_academia uuid, p_equipamento text, p_apelido text, p_campos jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_quem uuid := auth.uid();
begin
  if v_quem is null then raise exception 'precisa entrar'; end if;
  if not exists (select 1 from public.academia where id = p_academia) then raise exception 'academia não existe'; end if;
  insert into public.maquina (academia, equipamento, apelido, modelo, quantidade, barra, passo, polia, peso_inicial, exercicios, foto)
  values (p_academia, p_equipamento, btrim(p_apelido),
          nullif(p_campos->>'modelo', '')::uuid,
          coalesce((p_campos->>'quantidade')::int, 1),
          (p_campos->>'barra')::numeric, (p_campos->>'passo')::numeric, p_campos->>'polia',
          (p_campos->>'peso_inicial')::numeric,
          coalesce(array(select jsonb_array_elements_text(coalesce(p_campos->'exercicios', '[]'::jsonb))), '{}'),
          p_campos->>'foto')
  returning id into v_id;
  insert into public.edicao (alvo_tipo, alvo, acao, autor, depois)
  select 'maquina', v_id, 'cria', v_quem, to_jsonb(m) from public.maquina m where m.id = v_id;
  return v_id;
end $$;

create or replace function public.maquina_edita(p_id uuid, p_campos jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare v_quem uuid := auth.uid(); v_antes jsonb; v_acao text := 'edita';
begin
  if v_quem is null then raise exception 'precisa entrar'; end if;
  select to_jsonb(m) into v_antes from public.maquina m where m.id = p_id;
  if v_antes is null then raise exception 'máquina não existe'; end if;
  if p_campos->>'situacao' = 'saiu' and v_antes->>'situacao' <> 'saiu' then v_acao := 'saiu'; end if;
  update public.maquina set
    apelido      = case when p_campos ? 'apelido' then btrim(p_campos->>'apelido') else apelido end,
    modelo       = case when p_campos ? 'modelo' then nullif(p_campos->>'modelo', '')::uuid else modelo end,
    quantidade   = case when p_campos ? 'quantidade' then (p_campos->>'quantidade')::int else quantidade end,
    barra        = case when p_campos ? 'barra' then (p_campos->>'barra')::numeric else barra end,
    passo        = case when p_campos ? 'passo' then (p_campos->>'passo')::numeric else passo end,
    polia        = case when p_campos ? 'polia' then p_campos->>'polia' else polia end,
    peso_inicial = case when p_campos ? 'peso_inicial' then (p_campos->>'peso_inicial')::numeric else peso_inicial end,
    exercicios   = case when p_campos ? 'exercicios' then array(select jsonb_array_elements_text(p_campos->'exercicios')) else exercicios end,
    foto         = case when p_campos ? 'foto' then p_campos->>'foto' else foto end,
    situacao     = case when p_campos ? 'situacao' then p_campos->>'situacao' else situacao end,
    editada      = now()
  where id = p_id;
  insert into public.edicao (alvo_tipo, alvo, acao, autor, antes, depois)
  select 'maquina', p_id, v_acao, v_quem, v_antes, to_jsonb(m) from public.maquina m where m.id = p_id;
end $$;

-- Confirmar / "não vi mais" / "isso está errado". Uma confirmação de quem NÃO
-- criou tira o "nova" (decisão do dono, 25/11: uma basta).
create or replace function public.confirma(p_alvo_tipo text, p_alvo uuid, p_tipo text, p_nota text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_quem uuid := auth.uid(); v_criou uuid;
begin
  if v_quem is null then raise exception 'precisa entrar'; end if;
  insert into public.confirmacao (alvo_tipo, alvo, tipo, autor, nota)
  values (p_alvo_tipo, p_alvo, p_tipo, v_quem, nullif(btrim(p_nota), ''))
  on conflict (alvo_tipo, alvo, tipo, autor) do update set em = now(), nota = excluded.nota;
  if p_tipo = 'confirma' then
    select autor into v_criou from public.edicao
     where alvo_tipo = p_alvo_tipo and alvo = p_alvo and acao = 'cria' order by em limit 1;
    if v_criou is distinct from v_quem then
      if p_alvo_tipo = 'academia' then update public.academia set nova = false where id = p_alvo;
      else update public.maquina set nova = false where id = p_alvo; end if;
    end if;
  end if;
end $$;

-- As academias perto de um ponto, a mais perto primeiro. O ponto não é gravado.
-- Distância pela fórmula de haversine (sem PostGIS), em metros.
create or replace function public.academias_perto(p_lat numeric, p_lng numeric, p_raio_m int default 5000)
returns table (id uuid, nome text, bairro text, cidade text, lat numeric, lng numeric, situacao text, nova boolean, unida_em uuid, distancia_m int, maquinas int)
language sql stable security invoker set search_path = '' as $$
  select a.id, a.nome, a.bairro, a.cidade, a.lat, a.lng, a.situacao, a.nova, a.unida_em,
         round(6371000 * 2 * asin(sqrt(power(sin(radians(a.lat - p_lat) / 2), 2) +
           cos(radians(p_lat)) * cos(radians(a.lat)) * power(sin(radians(a.lng - p_lng) / 2), 2))))::int as distancia_m,
         (select count(*)::int from public.maquina m where m.academia = a.id and m.situacao = 'ativa' and m.unida_em is null) as maquinas
    from public.academia a
   where a.lat is not null and a.unida_em is null
     and a.lat between p_lat - (p_raio_m / 111000.0) and p_lat + (p_raio_m / 111000.0)
   order by distancia_m
   limit 30;
$$;

revoke all on function public.academia_cria(text, text, text, numeric, numeric) from public;
revoke all on function public.academia_edita(uuid, jsonb) from public;
revoke all on function public.modelo_cria(text, text, text, numeric, numeric, text) from public;
revoke all on function public.maquina_cria(uuid, text, text, jsonb) from public;
revoke all on function public.maquina_edita(uuid, jsonb) from public;
revoke all on function public.confirma(text, uuid, text, text) from public;
revoke all on function public.academias_perto(numeric, numeric, int) from public;
grant execute on function public.academia_cria(text, text, text, numeric, numeric) to authenticated;
grant execute on function public.academia_edita(uuid, jsonb) to authenticated;
grant execute on function public.modelo_cria(text, text, text, numeric, numeric, text) to authenticated;
grant execute on function public.maquina_cria(uuid, text, text, jsonb) to authenticated;
grant execute on function public.maquina_edita(uuid, jsonb) to authenticated;
grant execute on function public.confirma(text, uuid, text, text) to authenticated;
grant execute on function public.academias_perto(numeric, numeric, int) to authenticated;
