FROM node:22-bookworm-slim
WORKDIR /app
COPY --chown=node:node multiplayer ./multiplayer
COPY --chown=node:node memory ./memory
COPY --chown=node:node universal ./universal
RUN mkdir -p /app/data && chown node:node /app/data
USER node
ENV POKENEXUS_BIND=0.0.0.0 POKENEXUS_DATA_DIR=/app/data PORT=18768
EXPOSE 18768
CMD ["node","multiplayer/managed-host.mjs"]
