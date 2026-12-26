FROM node:22-slim
WORKDIR /app
COPY . .
ENV NODE_ENV=production DB_PATH=/data/kortibel.db
RUN mkdir -p /data && chown node /data
USER node
VOLUME /data
EXPOSE 3000
CMD ["node","serveur/index.js"]
