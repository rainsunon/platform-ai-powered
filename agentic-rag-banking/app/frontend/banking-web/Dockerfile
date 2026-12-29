FROM node:22-slim AS build
WORKDIR /web
COPY app/frontend/banking-web/package*.json ./
RUN npm ci
COPY app/frontend/banking-web ./
ARG NEXT_PUBLIC_RESPONSES_BFF_URL
ARG NEXT_PUBLIC_RESPONSES_API_URL
ARG NEXT_PUBLIC_ACCOUNT_API_URL
ARG NEXT_PUBLIC_TRANSACTION_API_URL
ENV NEXT_PUBLIC_RESPONSES_BFF_URL=$NEXT_PUBLIC_RESPONSES_BFF_URL
ENV NEXT_PUBLIC_RESPONSES_API_URL=$NEXT_PUBLIC_RESPONSES_API_URL
ENV NEXT_PUBLIC_ACCOUNT_API_URL=$NEXT_PUBLIC_ACCOUNT_API_URL
ENV NEXT_PUBLIC_TRANSACTION_API_URL=$NEXT_PUBLIC_TRANSACTION_API_URL
RUN npm run build

FROM node:22-slim
WORKDIR /web
ENV NODE_ENV=production PORT=5170 HOSTNAME=0.0.0.0
COPY --from=build --chown=node:node /web/.next/standalone ./
COPY --from=build --chown=node:node /web/.next/static ./.next/static
COPY --from=build --chown=node:node /web/public ./public
USER node
EXPOSE 5170
CMD ["node", "server.js"]
