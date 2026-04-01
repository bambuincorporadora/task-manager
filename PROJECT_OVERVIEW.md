# Task Manager

## Visão do projeto

O projeto evoluiu de um planejador diário simples para um produto no estilo **Microsoft To Do + planejador inteligente de jornada**.

A ideia central agora é:

- ter uma base de uso parecida com o Microsoft To Do
- manter um banco único de tarefas
- permitir organização por projetos e fases
- ter uma área de `Meu Dia` para montar o dia manualmente
- transformar o `Meu Dia` em blocos de tempo reais
- considerar Outlook, jornada, almoço e outros intervalos
- registrar tempo real trabalhado via temporizador
- registrar ausências rápidas durante o dia
- replanejar automaticamente o restante quando o tempo do dia não for suficiente

Em resumo:

> um gerenciador de tarefas no estilo Microsoft To Do, com projetos, Meu Dia, timer e um motor de time blocking integrado ao Outlook.

## Objetivo funcional

O sistema deve permitir que o usuário:

- crie e organize todas as tarefas em uma área central
- relacione tarefas a projetos
- informe em qual fase do projeto a tarefa está
- marque tarefas como importantes e/ou urgentes
- escolha quais tarefas entrarão no `Meu Dia`
- defina quanto tempo quer dedicar a cada item do `Meu Dia`
- divida a mesma atividade em mais de um bloco no dia
- acompanhe quanto tempo realmente trabalhou em cada tarefa
- registre ausências ou interrupções rápidas
- visualize o dia consolidando:
  - blocos planejados
  - reuniões do Outlook
  - pausas e intervalos
  - ausências registradas
- empurre automaticamente o que não couber no dia para o próximo dia útil

## Produto desejado

O produto tem três pilares principais.

### 1. Base estilo Microsoft To Do

O app precisa funcionar como um organizador diário moderno, com:

- lista geral de tarefas
- organização por projetos
- visão parecida com um gerenciador pessoal de tarefas
- marcações como importante e urgente
- experiência simples para adicionar, acompanhar e concluir tarefas

### 2. Meu Dia

O `Meu Dia` é a área onde o usuário escolhe o que quer fazer hoje.

Nele, o usuário:

- pega tarefas já criadas
- adiciona ao dia
- define o tempo planejado para aquela tarefa
- pode colocar a mesma tarefa mais de uma vez

Exemplo:

- Tarefa `Power BI`
- item 1 no Meu Dia: `120 min` pela manhã
- item 2 no Meu Dia: `120 min` à tarde

Ou seja, o `Meu Dia` é a camada que liga a tarefa geral ao planejamento diário.

### 3. Planejador inteligente

Com base no `Meu Dia`, o sistema:

- lê a jornada de trabalho
- lê intervalos fixos
- lê eventos do Outlook
- lê ausências registradas
- encontra janelas livres
- monta os blocos do dia
- move o excedente para o próximo dia útil

Regra importante:

- se restar apenas uma parte do tempo no dia, o planejador deve aproveitar esse tempo parcial
- o restante deve ser automaticamente levado para o próximo dia

Exemplo:

- atividade precisa de `2h`
- só resta `1h` livre hoje
- o sistema deixa `1h` hoje
- e joga `1h` para o próximo dia

## Funcionalidades do produto

### Tarefas

Cada tarefa pode ter:

- título
- descrição
- duração estimada total
- duração restante
- prioridade operacional (`HIGH`, `MEDIUM`, `LOW`)
- projeto
- fase do projeto
- importante
- urgente
- status
- divisível ou não

### Projetos

O sistema também organiza projetos.

Cada projeto tem:

- nome
- descrição
- tarefas relacionadas

Cada tarefa pode apontar para:

- um projeto
- uma fase do projeto

### Meu Dia

Itens do `Meu Dia` têm:

- tarefa associada
- data
- minutos planejados
- observação
- ordem

Isso permite:

- escolher o que entra hoje
- planejar uma mesma tarefa mais de uma vez
- separar manhã/tarde

### Jornada e intervalos

O usuário pode configurar:

- hora de início
- hora de fim
- timezone
- almoço
- outros intervalos personalizados

Exemplos:

- almoço
- café
- lanche
- intervalo pessoal

Esses blocos entram automaticamente como indisponibilidade no planejamento.

### Outlook

O Outlook continua sendo somente leitura.

O sistema:

- autentica na Microsoft
- lê eventos do calendário
- usa reuniões como bloqueios de agenda
- mostra isso junto da timeline do dia

O sistema não cria eventos no Outlook.

### Timer

O usuário pode iniciar um temporizador em uma tarefa.

Ao encerrar:

- o sistema registra o tempo gasto
- guarda isso como histórico
- reduz o tempo restante da tarefa

### Ausência rápida

Quando surgir uma interrupção fora do planejado, o usuário pode registrar:

- motivo
- horário de início
- duração
- observação

Isso entra como um bloco de ausência no dia e ajuda o sistema a entender que houve perda de tempo útil.

### Replanejamento

O replanejamento continua manual nesta fase.

Quando acionado:

- o sistema relê o Outlook
- considera os blocos do `Meu Dia`
- considera os intervalos
- considera ausências
- recalcula o dia
- empurra sobra para dias futuros

## Estado atual da implementação

## O que já foi feito

### Base técnica

Já existe uma aplicação funcional usando:

- `Next.js 15`
- `React 19`
- `Prisma`
- `PostgreSQL`
- `Microsoft Graph API`
- `Docker`
- `Coolify`

### Autenticação

Já foi implementado:

- login com Microsoft 365
- callback OAuth
- persistência da conta Microsoft
- sessão local via cookie

Arquivos:

- [app/api/auth/microsoft/start/route.ts](/c:/Users/victtor.monteiro/Documents/Tarefas/app/api/auth/microsoft/start/route.ts)
- [app/api/auth/microsoft/callback/route.ts](/c:/Users/victtor.monteiro/Documents/Tarefas/app/api/auth/microsoft/callback/route.ts)
- [lib/auth.ts](/c:/Users/victtor.monteiro/Documents/Tarefas/lib/auth.ts)
- [lib/graph.ts](/c:/Users/victtor.monteiro/Documents/Tarefas/lib/graph.ts)

### Banco de dados

O banco já suporta:

- usuários
- sessões
- conta Microsoft
- tarefas
- jornada
- intervalos
- dias planejados
- blocos planejados
- eventos ocupados do Outlook
- projetos
- itens do Meu Dia
- registros de tempo
- timer ativo

Arquivos:

- [prisma/schema.prisma](/c:/Users/victtor.monteiro/Documents/Tarefas/prisma/schema.prisma)
- [prisma/migrations/0001_init/migration.sql](/c:/Users/victtor.monteiro/Documents/Tarefas/prisma/migrations/0001_init/migration.sql)
- [prisma/migrations/0002_todo_projects_my_day/migration.sql](/c:/Users/victtor.monteiro/Documents/Tarefas/prisma/migrations/0002_todo_projects_my_day/migration.sql)
- [database/create_tables.sql](/c:/Users/victtor.monteiro/Documents/Tarefas/database/create_tables.sql)

### Tarefas e projetos

Já foi implementado:

- criação de tarefas
- atualização de tarefas
- criação de projetos
- associação de tarefa a projeto
- campo de fase do projeto
- flags de importante e urgente

Arquivos:

- [app/api/tasks/route.ts](/c:/Users/victtor.monteiro/Documents/Tarefas/app/api/tasks/route.ts)
- [app/api/tasks/[id]/route.ts](/c:/Users/victtor.monteiro/Documents/Tarefas/app/api/tasks/[id]/route.ts)
- [app/api/projects/route.ts](/c:/Users/victtor.monteiro/Documents/Tarefas/app/api/projects/route.ts)
- [app/api/projects/[id]/route.ts](/c:/Users/victtor.monteiro/Documents/Tarefas/app/api/projects/[id]/route.ts)

### Meu Dia

Já foi implementado:

- inclusão de tarefas no Meu Dia
- definição de minutos planejados
- remoção de itens do Meu Dia
- uso do Meu Dia como base do planejamento

Arquivos:

- [app/api/my-day/items/route.ts](/c:/Users/victtor.monteiro/Documents/Tarefas/app/api/my-day/items/route.ts)
- [app/api/my-day/items/[id]/route.ts](/c:/Users/victtor.monteiro/Documents/Tarefas/app/api/my-day/items/[id]/route.ts)

### Planejamento

O motor de planejamento foi adaptado para:

- planejar a partir dos itens do `Meu Dia`
- considerar reuniões do Outlook
- considerar intervalos fixos
- considerar ausências registradas
- quebrar blocos quando permitido
- empurrar sobra para o próximo dia útil

Arquivo principal:

- [lib/planner.ts](/c:/Users/victtor.monteiro/Documents/Tarefas/lib/planner.ts)

### Timer e tempo real

Já foi implementado:

- iniciar timer
- encerrar timer
- gerar entrada de tempo
- manter timer ativo salvo no banco
- registrar ausência rápida manual

Arquivos:

- [app/api/timer/start/route.ts](/c:/Users/victtor.monteiro/Documents/Tarefas/app/api/timer/start/route.ts)
- [app/api/timer/stop/route.ts](/c:/Users/victtor.monteiro/Documents/Tarefas/app/api/timer/stop/route.ts)
- [app/api/time-entries/quick/route.ts](/c:/Users/victtor.monteiro/Documents/Tarefas/app/api/time-entries/quick/route.ts)

### Dashboard

O frontend principal já foi remodelado para três áreas:

- `Tarefas`
- `Projetos`
- `Meu Dia`

Também já exibe:

- métricas rápidas
- timer ativo
- timeline do dia
- registros de tempo

Arquivos:

- [components/dashboard.tsx](/c:/Users/victtor.monteiro/Documents/Tarefas/components/dashboard.tsx)
- [app/page.tsx](/c:/Users/victtor.monteiro/Documents/Tarefas/app/page.tsx)
- [lib/dashboard.ts](/c:/Users/victtor.monteiro/Documents/Tarefas/lib/dashboard.ts)
- [app/api/dashboard/route.ts](/c:/Users/victtor.monteiro/Documents/Tarefas/app/api/dashboard/route.ts)

### Estilo visual

A interface foi atualizada para um layout com:

- sidebar fixa
- cards
- navegação por abas
- timeline visual
- painéis por contexto

Arquivo:

- [app/globals.css](/c:/Users/victtor.monteiro/Documents/Tarefas/app/globals.css)

## O que ainda precisa evoluir

Embora a base nova já esteja pronta, ainda há várias evoluções para ficar mais próxima do Microsoft To Do real.

### Funcionalidades ainda não implementadas

- subtarefas
- lembretes
- repetição de tarefa
- notas detalhadas por checklist
- anexos
- busca
- filtros avançados
- tela detalhada de projeto com analytics
- drag and drop de blocos no planejamento
- replanejamento automático por polling ou webhook
- sincronização com Microsoft To Do
- conclusão parcial guiada por blocos

### Melhorias de regra

O motor atual já replaneja por sobra, mas ainda pode evoluir em:

- pesos mais refinados entre prioridade, urgência e importância
- política mais sofisticada de fragmentação de blocos
- regras diferentes por tipo de tarefa
- estimativa x tempo real com feedback de produtividade

## Endpoints atuais

### Autenticação

- `GET /api/auth/microsoft/start`
- `GET /api/auth/microsoft/callback`
- `GET /api/auth/logout`

### Dashboard

- `GET /api/dashboard?date=YYYY-MM-DD`

### Tarefas

- `GET /api/tasks`
- `POST /api/tasks`
- `PATCH /api/tasks/:id`

### Projetos

- `GET /api/projects`
- `POST /api/projects`
- `PATCH /api/projects/:id`

### Meu Dia

- `GET /api/my-day/items?date=YYYY-MM-DD`
- `POST /api/my-day/items`
- `PATCH /api/my-day/items/:id`
- `DELETE /api/my-day/items/:id`

### Jornada

- `GET /api/schedule`
- `PUT /api/schedule`

### Calendário

- `GET /api/calendar/events?date=YYYY-MM-DD`

### Planejamento

- `POST /api/plan/generate?date=YYYY-MM-DD`
- `POST /api/plan/replan?date=YYYY-MM-DD`
- `GET /api/plan/day?date=YYYY-MM-DD`

### Timer e tempo

- `POST /api/timer/start`
- `POST /api/timer/stop`
- `POST /api/time-entries/quick`

## Variáveis de ambiente

As variáveis atuais continuam em:

- [`.env.example`](/c:/Users/victtor.monteiro/Documents/Tarefas/.env.example)

Principais:

- `DATABASE_URL`
- `APP_URL`
- `APP_TIMEZONE`
- `SESSION_SECRET`
- `MICROSOFT_CLIENT_ID`
- `MICROSOFT_CLIENT_SECRET`
- `MICROSOFT_TENANT_ID`
- `MICROSOFT_SCOPE`

## Deploy

O projeto continua preparado para:

- build em `Docker`
- deploy via `Coolify`
- migrations automáticas no startup

Arquivos:

- [Dockerfile](/c:/Users/victtor.monteiro/Documents/Tarefas/Dockerfile)
- [docker-entrypoint.sh](/c:/Users/victtor.monteiro/Documents/Tarefas/docker-entrypoint.sh)

O entrypoint ainda faz:

1. `prisma migrate deploy`
2. `npm run start`

## Situação atual resumida

Hoje o projeto já é:

- um app autenticado com Microsoft
- com banco estruturado
- com tarefas e projetos
- com Meu Dia
- com timer
- com ausência rápida
- com planejamento visual do dia
- com integração Outlook em leitura

O próximo estágio é aprofundar a paridade com o Microsoft To Do:

- detalhes ricos de tarefa
- subtarefas
- lembretes
- repetição
- filtros e busca
- experiência mais polida de lista e detalhe
