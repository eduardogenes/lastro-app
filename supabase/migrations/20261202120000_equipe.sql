-- A caixa da equipe (docs/mcp/00-desenho.md, "A caixa da equipe"; etapa 5.2, H1/H2).
--
-- Rode no SQL Editor do Supabase, uma vez. Pode rodar de novo: tudo é
-- "if not exists" / "drop … if exists". Nada aqui toca a tabela `estado`: o app
-- continua sendo o único que escreve o estado; os agentes só deixam itens aqui.
--
-- Quem grava é a própria pessoa, com o próprio token (a porta do MCP repassa o
-- token do login do conector). Sem chave de serviço. Nada se apaga: não há
-- política de DELETE (o histórico das propostas fica para sempre).

create table if not exists public.equipe (
  id         bigint generated always as identity primary key,
  dono       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  criado     timestamptz not null default now(),
  de         text not null check (de in ('treinador', 'nutricionista', 'assistente', 'dono')),
  para       text not null check (para in ('treinador', 'nutricionista', 'assistente', 'dono', 'todos')),
  tipo       text not null check (tipo in ('proposta', 'encaminhamento', 'recado', 'registro')),
  conteudo   jsonb not null check (octet_length(conteudo::text) <= 60000),
  situacao   text not null default 'aberta'
             check (situacao in ('aberta', 'aceita', 'parcial', 'recusada', 'substituida', 'desfeita', 'respondida', 'aplicada')),
  resposta   jsonb check (resposta is null or octet_length(resposta::text) <= 20000),
  respondido timestamptz
);
create index if not exists equipe_dono_criado on public.equipe (dono, criado desc);

alter table public.equipe enable row level security;
drop policy if exists "dono lê os seus" on public.equipe;
drop policy if exists "dono grava os seus" on public.equipe;
drop policy if exists "dono responde os seus" on public.equipe;
create policy "dono lê os seus" on public.equipe for select to authenticated using (dono = auth.uid());
create policy "dono grava os seus" on public.equipe for insert to authenticated with check (dono = auth.uid());
create policy "dono responde os seus" on public.equipe for update to authenticated using (dono = auth.uid()) with check (dono = auth.uid());

-- Uma proposta nova SUBSTITUI a aberta do mesmo papel (decisão do dono,
-- 02/12/2026): a antiga fica no histórico como "substituida". No banco, e não
-- na porta, para valer igual venha de onde vier e sem janela entre os dois passos.
create or replace function public.equipe_substitui_aberta() returns trigger
language plpgsql security invoker set search_path = public as $$
begin
  if new.tipo = 'proposta' then
    update public.equipe
       set situacao = 'substituida', respondido = now()
     where dono = new.dono and de = new.de and tipo = 'proposta' and situacao = 'aberta';
  end if;
  return new;
end $$;

drop trigger if exists equipe_substitui_aberta on public.equipe;
create trigger equipe_substitui_aberta before insert on public.equipe
  for each row execute function public.equipe_substitui_aberta();
