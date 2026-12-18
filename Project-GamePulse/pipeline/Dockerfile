FROM python:3.12-slim-bookworm

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

RUN apt-get update && \
    apt-get install -y --no-install-recommends \
        ca-certificates curl git  \
    && install -d /usr/share/postgresql-common/pgdg \
    && curl -fsSL \
        https://www.postgresql.org/media/keys/ACCC4CF8.asc \
        -o /usr/share/postgresql-common/pgdg/apt.postgresql.org.asc \
    && echo "deb [signed-by=/usr/share/postgresql-common/pgdg/apt.postgresql.org.asc] https://apt.postgresql.org/pub/repos/apt bookworm-pgdg main" \
        > /etc/apt/sources.list.d/pgdg.list \
    && apt-get update \
    && apt-get install -y --no-install-recommends \
        postgresql-client-16 \
    && rm -rf /var/lib/apt/lists/*

COPY pipeline/ ./pipeline/
COPY dbt/ ./dbt/

RUN pip install -e "./pipeline[dbt]"

RUN cp dbt/profiles.yml.example dbt/profiles.yml

RUN groupadd --gid 10001 gamepulse && \
    useradd --uid 10001 --gid 10001 \
        --create-home gamepulse && \
    mkdir -p /app/data/raw /app/pipeline/logs && \
    chown -R gamepulse:gamepulse /app

USER gamepulse

WORKDIR /app/pipeline

CMD ["python", "-m", "gamepulse_pipeline.scheduler"]