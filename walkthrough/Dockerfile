FROM node:24-bookworm-slim
WORKDIR /site
COPY serve.mjs ./
COPY runtime/ ./runtime/
COPY dist/ ./dist/
USER node
EXPOSE 3400
CMD ["node","--dns-result-order=ipv4first","serve.mjs"]
