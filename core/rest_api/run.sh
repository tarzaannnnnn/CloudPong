#!/bin/bash
set -e

set -a
source /run/secrets/api-credentials
source /run/secrets/database-credentials
set +a

export PYTHONUNBUFFERED=1
export DJANGO_SETTINGS_MODULE=transcendence.settings

echo "[=] - waiting for database to start"
until nc -z "$PG_HOST" "$PG_PORT"; do
    echo "[=] - still waiting..."
    sleep 5
done

echo "[_] - running migrations & collectstatic"
mkdir -p /app/media/profile_pics/
python manage.py collectstatic --noinput --clear
python manage.py makemigrations --noinput
python manage.py migrate --noinput

echo "[+] - starting the rest api server"
exec daphne -b 0.0.0.0 -p 8000 transcendence.asgi:application
