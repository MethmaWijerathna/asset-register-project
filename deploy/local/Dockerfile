# syntax=docker/dockerfile:1
FROM node:24.21.0-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=secret,id=npm_ca if [ -f /run/secrets/npm_ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/npm_ca; fi; npm ci --no-audit --no-fund
COPY . .
RUN npm run build
USER node
EXPOSE 3443
CMD ["node", "server/app/index.js"]
