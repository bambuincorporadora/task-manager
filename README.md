# Time Blocking Planner

Aplicação `Next.js` self-hosted para planejamento diário por blocos de tempo com leitura do Outlook via Microsoft Graph.

## Stack

- `Next.js`
- `Prisma`
- `PostgreSQL`
- `Microsoft Graph Calendar API`

## Rodando localmente

1. Instale as dependências: `npm install`
2. Configure variáveis a partir de `.env.example`
3. Rode migrations: `npx prisma migrate deploy`
4. Inicie: `npm run dev`

## Deploy no Coolify

1. Crie um serviço `PostgreSQL`.
2. Crie uma aplicação via `Dockerfile`.
3. Configure as variáveis do `.env.example`.
4. Defina a URL pública em `APP_URL`.
5. Em `Microsoft Entra ID`, configure o callback:
   - `{APP_URL}/api/auth/microsoft/callback`

O container executa `prisma migrate deploy` na inicialização e depois sobe a aplicação em uma única porta HTTP.
