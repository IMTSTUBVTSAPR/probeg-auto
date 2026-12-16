FROM node:24-alpine
WORKDIR /srv
COPY app.mjs server.mjs model.mjs style.css index.html ./
RUN mkdir -p /srv/data && chown node:node /srv/data
ENV HOST=0.0.0.0 DATA_DIR=/srv/data TZ=Europe/Moscow
USER node
HEALTHCHECK --interval=30s --timeout=8s --start-period=20s CMD node -e "fetch('http://127.0.0.1:3087/api').then(r=>process.exit(r.ok?0:1))"
CMD ["node","server.mjs"]
