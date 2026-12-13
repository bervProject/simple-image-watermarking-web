FROM node:lts-alpine AS build
# Create app directory
WORKDIR /app
# Recent node images no longer bundle Yarn or Corepack.
RUN npm install -g yarn@1.22.19
COPY package.json yarn.lock ./
COPY apps/api/package.json apps/api/package.json
COPY apps/ui/package.json apps/ui/package.json
RUN yarn install --frozen-lockfile
COPY apps/api apps/api
RUN yarn workspace simple-image-watermarking-web-api build

FROM node:lts-alpine AS runtime
WORKDIR /app
# Recent node images no longer bundle Yarn or Corepack.
RUN npm install -g yarn@1.22.19
ENV NODE_ENV=production
COPY package.json yarn.lock ./
COPY apps/api/package.json apps/api/package.json
# The UI is not part of the runtime image. Yarn 1 needs every workspace listed
# in the root package.json to exist, so install against a stripped manifest
# with no dependencies. `--frozen-lockfile` accepts this because the lockfile
# does not need to change. If a future Yarn rejects it, drop `--frozen-lockfile`
# here and rely on the build stage having validated yarn.lock.
RUN mkdir -p apps/ui \
    && echo '{"name":"siwb-ui","version":"0.0.0","private":true}' > apps/ui/package.json
RUN yarn install --production --frozen-lockfile && yarn cache clean
COPY --from=build /app/apps/api/dist apps/api/dist
# The API writes uploads relative to its working directory (apps/api).
RUN adduser -D siwb \
    && mkdir -p apps/api/uploads \
    && chown -R siwb /app
USER siwb
EXPOSE 8888
CMD [ "yarn", "workspace", "simple-image-watermarking-web-api", "start-linux" ]
