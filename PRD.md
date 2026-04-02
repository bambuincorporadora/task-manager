# PRD

## Nome do produto

Task Manager

## Resumo do produto

O Task Manager é um gerenciador de tarefas no estilo Microsoft To Do com um diferencial central: planejamento inteligente do dia por blocos de tempo, integração com Outlook Calendar em modo leitura, replanejamento com base em conflitos de agenda e rastreamento do tempo real gasto nas atividades.

O produto combina três camadas:

- gestão geral de tarefas
- organização por projetos e fases
- planejamento diário operacional em `Meu Dia`

## Problema que o produto resolve

Profissionais que trabalham com muitas tarefas, projetos e reuniões perdem tempo tentando conciliar:

- lista geral de atividades
- prioridades reais do trabalho
- agenda com reuniões já marcadas
- tempo disponível de jornada
- controle do tempo realmente gasto

Ferramentas como Microsoft To Do ajudam a listar tarefas, mas não resolvem de forma nativa:

- planejamento da jornada por blocos
- divisão inteligente do dia
- reaproveitamento do tempo livre entre reuniões
- replanejamento por conflito
- rastreamento operacional do que foi realmente executado

## Objetivo do produto

Entregar uma experiência parecida com o Microsoft To Do, mas com capacidade operacional de planejamento diário.

O usuário deve conseguir:

- manter uma base única de tarefas
- agrupar tarefas por projeto e fase
- montar o `Meu Dia`
- transformar o `Meu Dia` em agenda planejada
- acompanhar tempo planejado versus tempo real
- entender rapidamente o que cabe no dia e o que vai sobrar

## Objetivos de negócio

- aumentar a previsibilidade da execução diária
- reduzir perda de tempo com reorganização manual
- melhorar clareza entre backlog, execução do dia e tempo efetivo
- permitir uso self-hosted com deploy simples em Coolify

## Público-alvo

### Persona principal

Profissional de operações, tecnologia, BI, automação ou gestão que:

- usa Outlook no trabalho
- organiza tarefas manualmente
- trabalha por prioridades
- precisa encaixar trabalho profundo entre reuniões
- quer saber se o tempo planejado foi realmente executado

### Persona secundária

Pessoa que já usa Microsoft To Do ou ferramentas de lista simples, mas sente falta de:

- projetos
- fases
- visão de execução do dia
- time blocking
- replanejamento inteligente

## Escopo do produto

## Em escopo

- autenticação com Microsoft 365
- leitura de eventos do Outlook
- gestão de tarefas
- gestão de projetos
- campo de fase do projeto
- flags de importante e urgente
- aba `Tarefas`
- aba `Projetos`
- aba `Meu Dia`
- planejamento diário baseado em blocos de tempo
- timer de atividade
- registro rápido de ausência
- múltiplos intervalos na jornada
- replanejamento manual
- deploy self-hosted via Docker/Coolify

## Fora de escopo nesta fase

- criação de eventos no Outlook
- sincronização com Microsoft To Do
- colaboração multiusuário
- subtarefas
- anexos
- lembretes
- repetição
- automação por webhook do Outlook
- drag and drop avançado do cronograma

## Visão funcional

## 1. Tarefas

O usuário possui uma área com todas as tarefas cadastradas.

Cada tarefa deve permitir:

- título
- descrição
- duração total estimada
- duração restante
- prioridade operacional: `HIGH`, `MEDIUM`, `LOW`
- projeto
- fase do projeto
- flag `importante`
- flag `urgente`
- status
- informação se pode ser dividida em blocos

### Regras

- `importante` e `urgente` não substituem prioridade
- `remainingMinutes` não pode ser maior que `durationMinutes`
- tarefa concluída não deve entrar no `Meu Dia`

## 2. Projetos

O usuário deve poder:

- criar projeto
- ver lista de projetos
- ver tarefas de um projeto
- entender carga pendente por projeto

Cada tarefa pode estar vinculada a:

- um projeto
- uma fase textual desse projeto

## 3. Meu Dia

O `Meu Dia` é a lista operacional do dia.

O usuário deve poder:

- escolher tarefas já criadas
- adicionar ao `Meu Dia`
- definir minutos planejados para aquele item
- repetir a mesma tarefa várias vezes no mesmo dia

Exemplo:

- Tarefa `Power BI`
- Item 1: `120 min`
- Item 2: `120 min`

Isso permite dividir uma mesma atividade entre manhã e tarde.

## 4. Jornada e intervalos

O sistema deve permitir configuração de:

- hora de início
- hora de fim
- timezone
- almoço
- outros intervalos personalizados

Exemplos:

- almoço
- café
- pausa pessoal
- lanche

### Regras

- intervalos devem ficar dentro da jornada
- intervalos não podem se sobrepor
- o planejamento nunca pode invadir esses blocos

## 5. Integração com Outlook

O sistema deve conectar ao Outlook Calendar para:

- ler eventos existentes
- considerar horários ocupados
- exibir reuniões na timeline do dia

### Regras

- não criar eventos automaticamente
- não alterar calendário oficial
- se a sincronização falhar, o sistema deve continuar funcional sempre que possível

## 6. Planejamento do dia

O planejamento diário deve usar:

- itens do `Meu Dia`
- jornada configurada
- intervalos fixos
- eventos do Outlook
- ausências registradas

### Regras principais

- preencher janelas livres do dia
- respeitar prioridade da tarefa
- permitir divisão de blocos quando a tarefa for divisível
- aproveitar janelas parciais
- mover sobra para o próximo dia útil

### Regra de sobra

Se uma atividade tem `2h` e só há `1h` livre no dia:

- manter `1h` no dia atual
- mover `1h` restante para o próximo dia útil

### Ordem de envio para próximos dias

Quando não couber tudo no dia:

- mover primeiro tarefas `LOW`
- depois `MEDIUM`
- por último `HIGH`

## 7. Replanejamento

O replanejamento será manual nesta fase.

Quando o usuário acionar replanejamento:

- sincronizar Outlook novamente
- recalcular blocos do dia
- considerar janelas atualizadas
- redistribuir sobra para dias seguintes

## 8. Timer e tempo real

O sistema deve permitir:

- iniciar timer em uma tarefa
- encerrar timer
- registrar tempo produtivo

### Regras

- só pode haver um timer ativo por usuário
- ao encerrar, gerar `TimeEntry`
- reduzir `remainingMinutes`
- se `remainingMinutes` chegar a zero, concluir a tarefa

## 9. Ausência rápida

O sistema deve permitir registrar interrupções não planejadas.

Campos:

- motivo
- horário de início
- duração
- observação opcional

### Regras

- a ausência entra como bloco na timeline
- a ausência reduz o tempo útil do dia
- o planejador deve considerar essa indisponibilidade

## Fluxos principais

## Fluxo 1: Cadastro de tarefa

1. Usuário acessa aba `Tarefas`
2. Cria tarefa
3. Opcionalmente vincula a projeto e fase
4. Marca importante/urgente se necessário
5. Tarefa entra no banco geral

## Fluxo 2: Montagem do Meu Dia

1. Usuário escolhe tarefa já existente
2. Adiciona ao `Meu Dia`
3. Define minutos planejados
4. Pode repetir a mesma tarefa em mais de um item

## Fluxo 3: Planejar o dia

1. Usuário clica em `Planejar dia`
2. Sistema lê eventos do Outlook
3. Sistema calcula janelas livres
4. Sistema distribui os itens do `Meu Dia`
5. Sistema cria blocos planejados

## Fluxo 4: Trabalhar com timer

1. Usuário inicia timer em uma tarefa
2. Trabalha na atividade
3. Encerra o timer
4. Sistema registra o tempo real
5. Sistema reduz tempo restante

## Fluxo 5: Interrupção

1. Usuário pausa a execução real
2. Registra ausência rápida
3. Sistema adiciona a ausência ao dia
4. Replanejamento pode ser acionado depois

## Requisitos funcionais

## Gestão de tarefas

- CRUD de tarefas
- suporte a prioridade, importante, urgente
- suporte a projeto e fase
- suporte a duração total e restante

## Gestão de projetos

- criação e listagem de projetos
- visualização de tarefas por projeto

## Meu Dia

- criação de itens do dia
- remoção de itens
- ordem manual simples
- duração planejada por item

## Agenda e planejamento

- leitura de eventos do Outlook
- planejamento diário
- replanejamento manual
- visualização em timeline

## Tempo

- iniciar timer
- parar timer
- registrar entradas de tempo
- registrar ausência rápida

## Configuração

- jornada
- timezone
- múltiplos intervalos

## Requisitos não funcionais

- aplicação web responsiva
- deploy em Coolify
- container único para app
- PostgreSQL externo ou provisionado no Coolify
- app stateless
- sessões e dados persistidos no banco
- suporte a Microsoft Graph

## Dados principais

Entidades de domínio:

- `User`
- `MicrosoftAccount`
- `Session`
- `Project`
- `Task`
- `MyDayItem`
- `WorkSchedule`
- `WorkInterval`
- `PlanDay`
- `PlannedBlock`
- `TimeEntry`
- `ActiveTimer`
- `CalendarBusySlot`

## Métricas de sucesso

- usuário consegue cadastrar tarefas e projetos sem erro
- usuário consegue montar `Meu Dia`
- planejamento do dia gera blocos sem sobreposição
- replanejamento lida com falta de tempo no dia
- timer registra tempo corretamente
- Outlook não é alterado pela aplicação
- deploy em Coolify sobe sem intervenção manual extra

## Estado atual do projeto

## Já implementado

- autenticação Microsoft
- leitura do Outlook Calendar
- CRUD base de tarefas
- CRUD base de projetos
- campo de fase do projeto
- flags de importante e urgente
- Meu Dia
- planejamento diário por blocos
- replanejamento manual
- timer
- registro rápido de ausência
- múltiplos intervalos na jornada
- timeline unificada
- ajustes para deploy Docker/Coolify

## Em evolução

- robustez de regras do planejador
- refinamento da UX
- melhor paridade visual e funcional com Microsoft To Do

## Principais riscos futuros

- complexidade crescente do motor de planejamento
- necessidade de regras melhores para timezone
- necessidade de testes automatizados
- experiência de lista/detalhe ainda simples em comparação ao To Do
- falta de subtarefas, lembretes, repetição e busca

## Roadmap sugerido

### Fase 1

- estabilizar backend e planejamento
- melhorar mensagens de erro
- consolidar deploy

### Fase 2

- subtarefas
- repetição
- lembretes
- filtros
- busca

### Fase 3

- drag and drop na agenda
- replanejamento mais inteligente
- automação com polling ou webhook
- analytics de produtividade