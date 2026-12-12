FROM node:22-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY . .
RUN npm run build
ENV NODE_ENV=production
ENV PORT=4310
ENV PAID_X_API_ENABLED=
ENV LIVE_DELETES_ENABLED=
EXPOSE 4310
CMD ["npm", "run", "start"]
