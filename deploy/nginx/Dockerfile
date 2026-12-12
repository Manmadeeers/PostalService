FROM node:22-alpine AS web-build

WORKDIR /app

COPY Web/package.json Web/package-lock.json ./
RUN npm ci

COPY Web ./

ARG VITE_API_URL=/api
ENV VITE_API_URL=${VITE_API_URL}
RUN npm run build

FROM nginx:stable-alpine AS runtime

RUN apk add --no-cache openssl

COPY deploy/nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY deploy/nginx/10-generate-self-signed-certificate.sh \
  /docker-entrypoint.d/10-generate-self-signed-certificate.sh
COPY --from=web-build /app/dist /usr/share/nginx/html

RUN chmod 755 /docker-entrypoint.d/10-generate-self-signed-certificate.sh

EXPOSE 80 443
