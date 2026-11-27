# Stage 1: Build production React application
FROM node:22-slim AS builder

WORKDIR /app

COPY package*.json ./
COPY node_modules ./node_modules/

COPY . .
RUN npm run build

# Stage 2: Serve via Nginx reverse proxy
FROM nginx:alpine

COPY --from=builder /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 3000

CMD ["nginx", "-g", "daemon off;"]
