FROM node:22-slim

WORKDIR /app

# Install openssl and curl for Prisma engine and healthchecks
RUN apt-get update && apt-get install -y openssl curl && rm -rf /var/lib/apt/lists/*

# Copy dependency manifests, pre-installed node_modules, and Prisma schema
COPY package*.json ./
COPY prisma ./prisma/
COPY node_modules ./node_modules/

# Generate Prisma client for container environment
RUN npx prisma generate

# Copy application source and build NestJS
COPY tsconfig*.json nest-cli.json ./
COPY src/ ./src/

RUN npm run build

EXPOSE 3001

CMD ["sh", "-c", "npx prisma migrate deploy && node dist/main.js"]
