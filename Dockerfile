# syntax=docker/dockerfile:1.7-labs

FROM node:22-alpine AS builder

ARG VITE_COMMIT_BRANCH=unknown
ARG VITE_COMMIT_HASH=unknown

ENV VITE_COMMIT_BRANCH=${VITE_COMMIT_BRANCH}
ENV VITE_COMMIT_HASH=${VITE_COMMIT_HASH}

WORKDIR /app

COPY airtouch_frontend .

RUN npm install turbo --global
RUN npm install

RUN echo "Building frontend with branch: ${VITE_COMMIT_BRANCH}"
RUN echo "Building frontend with commit: ${VITE_COMMIT_HASH}"
RUN turbo build


FROM python:3.11-alpine

WORKDIR /app

COPY requirements.txt .

RUN pip install -r requirements.txt

COPY --from=builder /app/dist /app/airtouch_frontend/dist

COPY *.py .

EXPOSE 5000

ENV PYTHONUNBUFFERED=1

CMD ["python", "airtouch_flask.py"]