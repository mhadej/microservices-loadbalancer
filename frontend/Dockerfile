FROM node:18-alpine as builder

WORKDIR /app

COPY package.json .
RUN npm install

COPY index.html index.js style.css ./
RUN npm run build 2>/dev/null || true

FROM nginx:alpine

COPY nginx.conf /etc/nginx/nginx.conf
COPY --from=builder /app /usr/share/nginx/html

EXPOSE 80

HEALTHCHECK --interval=5s --timeout=3s --retries=3 \
  CMD wget -q --spider http://localhost || exit 1

CMD ["nginx", "-g", "daemon off;"]
