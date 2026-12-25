FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production UPLOADS_DIR=/uploads
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY src ./src
COPY data ./data
RUN mkdir /uploads && chown node:node /uploads
USER node
EXPOSE 3000
CMD ["node", "src/main.ts"]
