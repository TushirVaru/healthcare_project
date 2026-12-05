FROM node:22-bookworm-slim

RUN apt-get update \
  && apt-get install -y --no-install-recommends ffmpeg ca-certificates \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package.json package-lock.json ./
COPY packages/contracts/package.json ./packages/contracts/
COPY backend/package.json ./backend/

RUN npm ci --omit=dev --workspace=@healthcare/contracts --workspace=@healthcare/backend

COPY packages/contracts ./packages/contracts
COPY backend ./backend

RUN npm run build --workspace=@healthcare/contracts \
  && npm run build --workspace=@healthcare/backend

ENV NODE_ENV=production
ENV PORT=3000
ENV HOST=0.0.0.0

EXPOSE 3000

CMD ["node", "backend/dist/server.js"]
