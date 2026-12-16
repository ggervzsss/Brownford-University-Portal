FROM node:24-alpine AS build
WORKDIR /build
COPY package*.json .
RUN npm ci
COPY . .
RUN npm run build
FROM nginx:stable-alpine
COPY --chmod=0644 nginx.conf /etc/nginx/nginx.conf
COPY --from=build /build/dist/ /usr/share/nginx/html/
RUN chmod -R a+rX /usr/share/nginx/html
USER nginx
EXPOSE 8080
ENTRYPOINT ["nginx","-g","daemon off;"]
