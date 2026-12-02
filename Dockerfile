FROM node:22.22.0-alpine AS build
WORKDIR /build
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY scripts/ ./scripts/
COPY web/ ./web/
ARG BUILD_BRANCH=unknown
ARG BUILD_COMMIT=unknown
ARG BUILD_DIRTY=unknown
ENV BUILD_BRANCH=$BUILD_BRANCH BUILD_COMMIT=$BUILD_COMMIT BUILD_DIRTY=$BUILD_DIRTY
RUN npm run build

FROM nginxinc/nginx-unprivileged:1.28.2-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /build/dist/ /usr/share/nginx/html/
USER 101:101
EXPOSE 8080
