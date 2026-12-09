# Imagen para desplegar el servidor (web + relay WebSocket + cuentas) en Fly.io.
# Etapa 1: compilar el frontend (React/Vite -> dist/)
FROM node:20-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

# Etapa 2: solo lo necesario para servir
FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY server ./server
COPY --from=build /app/dist ./dist
EXPOSE 8080
CMD ["npm", "start"]
