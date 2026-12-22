FROM node:20-alpine
WORKDIR /workspace

COPY package.json package-lock.json tsconfig.base.json ./
COPY apps/auth/package.json ./apps/auth/package.json
COPY apps/cli/package.json ./apps/cli/package.json
COPY apps/desktop/package.json ./apps/desktop/package.json
COPY apps/frontend/package.json ./apps/frontend/package.json
COPY apps/mcp/package.json ./apps/mcp/package.json
COPY packages/api-client/package.json ./packages/api-client/package.json
COPY packages/client/package.json ./packages/client/package.json
COPY packages/shared-types/package.json ./packages/shared-types/package.json

RUN npm ci

COPY . .

RUN npm run build --workspace @grille/auth

EXPOSE 3001

CMD ["node", "apps/auth/dist/index.js"]

