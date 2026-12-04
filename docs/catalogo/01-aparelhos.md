# Aparelhos: o exercício sabe do que precisa

Revisão de academias e aparelhos, 04/12/2026. **Proposta: espera a aprovação
do dono**, e não tem código ainda. Protótipo:
[aparelhos.html](../redesign-3/prototipos/aparelhos.html). Revê as seções "A
academia na hora do treino" e "A carga segue a máquina" do
[00-desenho.md](00-desenho.md); o resto de lá continua valendo.

## Por que

A Fase E (02/12) pôs academias e máquinas no app, e o primeiro uso mostrou o
problema: o Supino inclinado com halteres pedia para "cadastrar a máquina", e o
cadastro só oferecia Smith, polia, pino, anilha, barra e trenó. O exercício não
tem máquina. Ele precisa de halteres e de banco regulável, e o app não sabia.

O levantamento de todos os dados do app mostrou que o problema começa antes da
tela. O app começa pela máquina, na hora da série. O começo certo é o
exercício.

## O que o levantamento achou

### O exercício não sabe do que precisa

1. O catálogo guarda um equipamento só por exercício (`eq`), deduzido do nome.
   A lista de tipos (`EQUIPAMENTOS`) não tem banco, barra W, barra fixa,
   crossover nem puxador. O desenho de 23/11 previa o banco; ele não entrou.
2. Por isso um exercício de peso livre cai em "A máquina não está na lista".
   O Supino inclinado no Smith também precisa de banco regulável, e o app
   também não sabe.
3. Os equivalentes nunca aparecem na série. `maquinaDoExercicio` lê
   `CAT[key].equiv`, que não existe; os equivalentes estão em
   `SISTEMA.ex[key].equiv`.
4. O "não trocar" do desenho de 23/11 existe na regra (`resolveExercicio`) e
   não existe no dado: o treinador não tem como marcar.
5. O programa diz "bilateral e sem carga axial na coluna", em texto livre. O
   catálogo tem unilateral (`uni`), mas não tem carga axial. Uma troca
   automática por "mesmo grupo muscular" pode desrespeitar o programa.

### A carga é lida por um rótulo por exercício, e o rótulo erra

6. **35 dos 198 exercícios do catálogo têm um tipo de carga que contradiz o
   equipamento**, e 33 estão errados (os outros dois estão certos: o goblet usa
   um halter só, e o rollout é com o peso do corpo). Quase todos são
   substitutos, que herdam o tipo do exercício que substituem
   (`EX_BASE`, `car: base.car`). Três estão no programa de hoje: Supino
   inclinado com halteres, Elevação lateral com halteres e Rosca inclinada com
   halteres são "placa" no catálogo. O dono os vê certos porque os corrigiu.
   Quem chegar depois vai vê-los errados.
7. O dono tem pelo menos 8 correções pessoais de tipo de carga. Metade
   descreve uma máquina, não um exercício: o Leg press de pino, a Panturrilha sentada
   de um lado só, o Crucifixo inclinado 45º de anilha, e o Terra romeno no
   Smith como "barra livre" (o app soma 20 kg de barra a cada série). A
   correção é uma só por exercício e relê o histórico inteiro, então não pode
   valer para o leg press de pino de uma academia e o de anilha de outra.
8. O passo da carga é fixo, e são duas regras: na progressão, o halter sobe 2
   (`proximaCarga`); no campo da série, sobe 1 (`passoDaCarga`). As cargas reais
   do dono (84, 79, 73,5, 66, 86/87) mostram pilhas que não andam de 2,5. O
   passo e o peso inicial da máquina existem no banco e não são usados
   (`cargaDaMaquina` não é chamada).
9. O app não sabe até quanto vão os halteres, e pode sugerir uma carga que a
   academia não tem.

### O treino não sabe onde foi feito

10. A sessão não grava a academia. Só a série grava a máquina (`maq`), e só
    depois do cadastro.
11. Quando a máquina de hoje é conhecida, todo o histórico de antes de 02/12
    aparece como "em outro aparelho", mesmo o feito nela.
12. Peso livre é igual em qualquer academia (um halter de 20 kg é 20 kg), mas o
    app separa a referência por máquina como se fosse máquina.
13. A foto do aparelho (`S.fotos`, 34 hoje) é por exercício e de uma academia
    só. Ela aparece em qualquer academia, e o treinador a vê sem saber de
    onde é. A foto da máquina no banco (`Maquina.foto`) não conversa com ela.

### O que a academia tem, e quanto dá para confiar

14. O cadastro rápido cria uma máquina por exercício (`exercicios: [key]`). O
    mesmo Smith vira três: um para o supino, um para o agachamento, um para o
    terra.
15. "Não vi mais" é gravado e não muda nada. A pessoa não vê de onde vem uma
    informação: quem marcou, quando, quantos confirmaram.
16. O inventário só marca "tem" ou "não" no que já existe. Não dá para
    adicionar.
17. O que se cadastra sem internet mora só no `localStorage`, fora do estado e
    fora da cópia de segurança. Se o Safari limpar, a máquina some, e as
    séries ficam apontando para um id que não existe. A fila de envio para
    inteira no primeiro item recusado.
18. A parte pessoal das academias é um documento inteiro na sincronia: o que
    o celular grava apaga o que o computador gravou antes, e vice-versa.

### Para onde os dados vão

19. O treinador não sabe onde a pessoa treina nem o que tem lá. O
    `series.csv` não tem academia nem aparelho, e a unidade da carga sai do
    tipo de hoje, não do tipo com que a série foi feita.
20. A cópia de segurança não leva as máquinas cadastradas sem internet.
21. Os cinco exercícios da v2.2 que nasceram pessoais (Crucifixo na polia baixa
    para alta, Abdução de quadril na máquina e outros) dividem o histórico com
    o exercício do sistema. É a união da etapa 3, fora daqui, mas pesa na
    referência de carga.

## Por onde começa

A cadeia é: **o exercício → a academia → o treino → o registro → quem lê**. O
app começa no terceiro elo. Este desenho começa no primeiro, e cada elo usa o
que o anterior já sabe.

## 1. O exercício: do que precisa, e qual peça leva a carga

Cada exercício do catálogo ganha a lista do que precisa (`precisa`). A
primeira peça é a que leva a carga.

| Exercício | Precisa |
|---|---|
| Supino inclinado com halteres | halteres · banco regulável |
| Supino inclinado no Smith | Smith · banco regulável |
| Rosca inclinada com halteres, Encolhimento Kelso apoiado | halteres · banco regulável |
| Agachamento búlgaro com halteres | halteres · banco reto |
| Tríceps testa com barra W | barra W · banco reto |
| Tríceps acima da cabeça na polia sentado | polia · banco reto |
| Elevação lateral na polia bilateral | crossover |
| Puxada alta pegada neutra | puxador |
| Barra fixa | barra fixa |
| Cadeira extensora | a máquina dela |
| Prancha lateral, Dead bug | nada |

A lista sai do nome e do equipamento por regra, como o `eq` já sai, e a
curadoria corrige o caso que a regra errar. Na dúvida, a regra fica com
"máquina": melhor perguntar do que ler a carga errada.

**As peças**, pelo que acontece com a carga:

| Grupo | Peças | A carga |
|---|---|---|
| Peso livre | halteres (até quanto), barra e anilhas, barra W (com anilhas ou montada), kettlebell | vale em qualquer academia |
| Bancos e apoios | banco reto, banco regulável, banco Scott, barra fixa, paralelas | não levam carga |
| Estações | Smith, polia, crossover, puxador | é daquela academia |
| Máquinas | cadeira extensora, leg press… | é daquela máquina |

Banco regulável serve onde se pede banco reto; crossover serve onde se pede
polia.

**A peça que leva a carga diz como o número se lê:** halteres, em cada mão;
barra, por lado mais a barra; barra W montada, o número da barra; Smith, por
lado, com a barra dele no total quando se sabe o peso; polia, crossover e
puxador, a placa; máquina, o tipo dela (placa, anilha de cada lado, ou anilha
de um lado só); peso do corpo, nada.

**O tipo de carga certo para quem chega, sem mudar o que já foi registrado.**
O substituto passa a tirar o tipo do próprio equipamento, e não do exercício
que ele substitui. Para nenhuma leitura mudar: na primeira abertura da versão
nova, todo exercício que tem histórico, não tem correção pessoal e teria o
padrão trocado ganha uma correção pessoal com o tipo antigo (a lista dos 33
fica fixa no código, com o tipo de antes). Quem chega depois vê o tipo certo; o
dono não vê mudança nenhuma. O banco recebe a mesma correção (o moderador roda
a migração), e a regra de curadoria de 23/11 continua: depois disso, carga não
muda.

## 2. A academia: o que tem

Cada peça é marcada por academia: tem, não tem, ou ninguém disse. Os halteres
dizem até quanto vão; a barra W, se é com anilhas ou montada; o Smith, o peso da
barra; a polia, se é 1:1 ou 2:1 e de quanto sobe a pilha. Tudo opcional. As
máquinas são como hoje, com os exercícios que servem.

**Marcar uma peça responde por todos os exercícios que precisam dela.** "Tem
banco regulável" resolve, de uma vez, o Supino inclinado com halteres, a Rosca
inclinada, o Encolhimento Kelso e o Supino inclinado no Smith.

No programa de hoje (34 exercícios): 9 peças resolvem 14 exercícios, 4 não
precisam de nada, e as 16 máquinas são um toque cada.

**Uma estação serve todos os exercícios dela.** O Smith da academia é um só, e
serve o supino, o agachamento e o terra no Smith. Antes de criar, o app mostra o
que a academia já tem daquele tipo.

**Peso livre e bancos são uma lista fixa**, com "tem" e "não" em cada peça.
Adicionar é só para máquina (procurando o exercício que ela serve) e para mais
uma estação, quando a academia tem duas.

**De onde vem cada informação.** Cada marca diz a origem, da mais forte à mais
fraca:

1. "você usou aqui em 04/12": a pessoa treinou com aquilo ali (o app aprende
   do próprio treino);
2. "você marcou em 03/12";
3. "marcado por quem treina aqui, confirmado 6 vezes";
4. "ninguém marcou ainda".

Os halteres aprendem do mesmo jeito: o mais pesado que a pessoa usou ali é
"pelo menos 30 kg"; vira "até 40 kg" quando alguém diz.

**O uso fica só com a pessoa.** Treinar com uma peça numa academia diz ao app
dela que a peça está ali, e o banco nunca recebe isso: ninguém vê quem treina
onde (regra 3 de 25/11). Para os outros vale só o que alguém marca de
propósito: a lista da primeira vez, o inventário, o "não tem" da série. Quando
a pessoa encontra ali o que alguém marcou como "não tem", "Tem, sim" corrige
para todos em um toque.

**"Não está mais aqui"** some da lista da pessoa na hora. Sai para todos quando
outra pessoa diz o mesmo, ou quando passam 60 dias sem ninguém confirmar. Uma
confirmação traz de volta. O histórico de quem usou não muda.

## 3. O treino: resolve sozinho, pergunta só o que falta

**No Hoje, antes de começar.** Abaixo da linha da academia, uma frase: "Dá para
fazer os 6 de hoje aqui", "1 não tem aqui: Remada cavalinho apoiada", ou "Falta
saber 2 coisas". Tocar abre "O treino de hoje no Porão Iconiq": o que não tem,
com a troca, e o que falta saber, como pergunta de um toque. É o momento de
planejar; no meio da série, a pessoa já está cansada.

**Primeira vez numa academia.** A mesma folha vira uma lista curta do que o
treino de hoje precisa: as peças primeiro, depois as máquinas. Só o de hoje,
não o programa inteiro; os outros dias perguntam quando chegarem. A conta é
sempre em exercícios ("Dá para fazer 4 dos 10, falta saber 6"), nunca
misturada com o número de perguntas. "Pular" está sempre ali, e nada trava o
treino: o que a pessoa fizer, o app aprende do mesmo jeito.

**Na série,** a linha abaixo do nome:

- estação ou máquina conhecida: o nome, os ajustes da pessoa e como a carga se
  lê ("anilha por lado · barra de 15 kg");
- peso livre resolvido: "Dá para fazer aqui", com as peças ("halteres até
  40 kg · banco regulável");
- uma peça que ninguém marcou: nada a responder. Se a peça está ali, é só
  fazer, e a série conta como "tem" para a pessoa, valendo para todos os
  exercícios que usam a peça. "Não tem aqui" marca para todos e leva à troca;
- uma peça que não tem: a troca, filtrada pelo que existe ali;
- duas estações iguais: "Em qual?", uma vez, e fica lembrado (como hoje).

**A troca.** A folha de trocar que já existe passa a dizer, em cada opção, se
tem aqui, se não tem, ou se ninguém disse, e põe primeiro o que dá para fazer;
o que não tem aqui fica apagado, no fim, e ainda se escolhe. "Pular hoje"
continua ali.
A ordem continua: primeiro o que o treinador indicou, depois os equivalentes
do catálogo. "Mesmo grupo muscular" nunca é oferecido sozinho; continua na
lista, para a pessoa escolher. Escolher grava a mesma troca do dia que existe
hoje, e o treinador a vê em "mudanças". "Da próxima vez aqui, sugerir esta
troca" faz a oferta voltar naquela academia, nunca a troca sozinha.

A regra das peças vale para os equivalentes: sem banco regulável, o app não
oferece o supino inclinado no Smith no lugar do com halteres, porque ele
também precisa do banco.

**O "não trocar" do treinador** espera um formato combinado com ele no texto
do programa. Até lá, a oferta vem só dos indicados por ele e dos equivalentes
curados.

**A carga na série:**

- **o passo vem da peça:** o dos halteres daquela academia, o da pilha quando
  se sabe, 2,5 por padrão. Uma regra só para o campo e para a sugestão;
- **halteres têm teto:** no mais pesado, o "+" não sugere o que não existe, e
  a progressão passa para as repetições;
- **pilha desconhecida:** quando é hora de subir e ninguém disse de quanto sobe
  a pilha, o app pergunta uma vez ("De quanto sobe a pilha desta máquina?") em
  vez de inventar 2,5. A resposta fica na máquina, para todos.

## 4. O registro: onde foi, e como se lê

- **A sessão grava a academia** (`acad`), ao fechar. Dá para corrigir na
  sessão passada ("Foi em outra academia").
- **A série grava o aparelho** quando é estação ou máquina (`maq`, como hoje).
  Peso livre não grava aparelho: vale em qualquer lugar.
- **A pessoa guarda a própria leitura de cada aparelho que usou**: academia,
  nome, tipo de carga, passo, peso da barra. Grava na primeira série nele. O
  histórico se lê por ela, então a edição de outra pessoa nunca muda como o
  passado de alguém se lê. Ela vai na sincronia, na cópia de segurança e para o
  treinador.

**A referência de carga** (a linha "da última vez" e a sugestão):

| A peça | De onde vem |
|---|---|
| peso livre, peso do corpo | todo o histórico, de qualquer academia |
| estação ou máquina | o histórico neste aparelho; sem ele, nesta academia; sem ele, no mesmo modelo; sem nada disso, o de outra academia, dito assim ("da última vez, no Porão Iconiq"), e a sugestão não sobe sozinha |

**O histórico de antes, numa pergunta só.** "Seus treinos até 02/12 foram no
Porão Iconiq?", com "Foram todos" e "Nem todos". Com "Foram todos", o que foi
registrado antes passa a contar como do Porão: as sessões, as fotos dos
aparelhos e as correções de carga de máquina, que viram a leitura das máquinas
de lá na primeira vez que forem usadas. Uma correção que discorda da máquina
(o Terra romeno no Smith como barra livre, com o Smith de lá marcado com barra
de 15 kg) aparece para a pessoa conferir, e não é decidida em silêncio. Com
"Nem todos", o de antes fica como "antes das academias", e a referência diz
isso, nunca "outro aparelho". A pergunta aparece uma vez, na primeira escolha de
academia (para o dono, ao abrir a versão nova), e se desfaz em Ajustes.

**A foto do aparelho** passa a saber de que academia é. Em outra academia ela
não aparece como se fosse daquele aparelho. "Usar para todos" a oferece como a
foto da máquina no banco, por escolha da pessoa.

## 5. Para onde vai

- **Treinador (MCP e espelho):** um arquivo novo, `treino/academias.md`: onde a
  pessoa treina (quantas vezes, a última), o que cada academia tem (peças e
  máquinas, com como a carga se lê) e quais exercícios do programa dão para
  fazer ali, não dão, ou ninguém disse. O `series.csv` ganha `academia`,
  `aparelho` e `carregamento`, por série. A ferramenta `academias` entra para o
  papel de treinador. A porta do MCP lê as linhas coletivas das academias da
  pessoa (a regra de acesso já deixa ler).
- **Cópia de segurança e sincronia:** tudo o que é da pessoa fica no estado (a
  leitura de cada aparelho, a resposta sobre o histórico de antes, as trocas
  lembradas, os cadastros que esperam internet). A cópia coletiva guardada no
  celular continua sendo só cópia.
- **Sem internet:** o cadastro espera numa fila que mora no estado. Um item
  recusado não trava os outros. O banco ignora um cadastro que já recebeu
  (uma chave gerada no celular), e o celular e o computador não criam a mesma
  academia duas vezes.
- **A leitura dos aparelhos e a fila são coleções** (fusão item a item, com
  lápide, como os apelidos), e não entram no documento `academias`. O
  documento fica com o que se decide inteiro: a academia de hoje, as da pessoa,
  a resposta sobre o histórico de antes.

## O que muda no dado

Tudo opcional, sem subir o `plano`, com migração idempotente e testada contra a
fusão congelada do build anterior (regra da etapa 0).

| Onde | O quê |
|---|---|
| Catálogo (código) | `precisa` por regra, mais a curadoria; as peças novas em `EQUIPAMENTOS`; o substituto tira o tipo de carga do próprio equipamento; a correção protetora dos 33 |
| Banco | as peças novas em `catalogo_equipamento`; `maquina.peso_maximo` (halteres); uma chave gerada no celular em `maquina_cria` e `academia_cria`, para o banco ignorar o repetido; o tipo de carga dos 33 em `catalogo_exercicio` (migração do moderador); "não vi" que tira a máquina pela regra da seção 2 |
| Estado | `Sessao.acad`; `Log.maq` declarado no tipo; as coleções da leitura dos aparelhos, das trocas lembradas e da fila; `academias.antes` (a resposta sobre o histórico de antes); `FotoRef.acad` |
| Espelho e MCP | `treino/academias.md`, as colunas novas do `series.csv`, a ferramenta `academias` |

## O que fica igual

- O programa é um só, sem máquina (decisão de 23/11).
- O histórico continua por id de exercício; nenhuma chave muda.
- O app nunca converte carga, só rotula.
- Ninguém vê quem treina onde: o uso não vai para o banco, só o que a pessoa
  marca.
- Sem academia escolhida, tudo funciona como antes.

## Decisões do dono

As recomendações estão no protótipo; cada uma pode mudar.

1. **"Não está mais aqui":** some para a pessoa na hora; para todos com mais
   uma pessoa, ou 60 dias sem confirmação.
2. **A troca numa academia:** só hoje, com "da próxima vez aqui, sugerir"
   oferecendo de novo em um toque. Nunca troca sozinha.
3. **O histórico de antes:** perguntar uma vez, com "Foram todos" e "Nem
   todos".
4. **O tipo de carga do catálogo:** corrigir os 33 para quem chega, com a
   correção protetora para quem já registrou.
5. **O "não trocar":** combinar o formato com o treinador; até lá, a troca
   oferece só o que ele indicou e os equivalentes curados.

A pergunta de antes, "banco cadastrado ou só ajuste?", fica resolvida pelo
desenho: o banco é uma peça da academia, e o ângulo é ajuste da pessoa.

## Ordem da implementação

Em poucos commits, como o dono pediu:

1. **Dado e regra:** as peças e o `precisa`, o tipo de carga com a correção
   protetora, a academia na sessão, a leitura pessoal dos aparelhos, a resposta
   sobre o histórico de antes, a referência por lugar, o passo da peça, a fila
   no estado, a fusão. Com testes, e revisão de dado antes do commit.
2. **Telas e banco:** o Hoje, a série, a troca, o inventário e as folhas; a
   migração do banco. Com revisão de design.
3. **Treinador:** o espelho e o MCP; os documentos.

## Riscos

- **Celular ou computador com o build antigo:** ele funde pelo estado inteiro
  um campo que não conhece, e pode trazer de volta a versão de antes das coleções novas até ser
  atualizado. Mesmo cuidado da etapa 0.
- **Ordem do banco e do app:** se o banco receber o tipo de carga corrigido
  antes do app novo, o app antigo recusa a cópia baixada do catálogo e fica com
  a embutida (é o que `validaCatalogo` faz); se o app chegar antes, o novo é que
  fica com a embutida até a migração do banco. Nos dois casos, nada se lê
  errado.
- **A regra do `precisa` erra num nome.** Por isso, na dúvida, "máquina", e a
  curadoria corrige.
- **A pergunta do histórico de antes respondida errado** muda só de onde vem a
  referência, nunca um número; desfaz em Ajustes.
