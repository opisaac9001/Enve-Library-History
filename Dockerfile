FROM node:26-alpine
WORKDIR /app
COPY --chown=node:node package.json server.mjs LICENSE README.md ./
COPY lib/ lib/
COPY web/ web/
COPY vendor/club/ vendor/club/
COPY vendor/grimmory/NOTICE vendor/grimmory/LICENSE ./vendor/grimmory/
RUN mkdir data && chown node:node data
USER node
ENV HOST=0.0.0.0 PORT=8090 DATA_DIR=/app/data
EXPOSE 8090
CMD ["node", "server.mjs"]
