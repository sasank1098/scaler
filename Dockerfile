FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production DATA_DIR=/app/data
COPY package.json server.mjs domain.mjs accounts.mjs statement.mjs ./
COPY public ./public
RUN mkdir data && chown node:node data
USER node
EXPOSE 3000
CMD ["node","server.mjs"]
