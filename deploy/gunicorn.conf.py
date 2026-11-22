"""Gunicorn configuration for Tavqen (Django + SQLite).

SQLite allows one writer at a time. WAL mode + IMMEDIATE transactions + a
busy timeout (see settings.py) make a small number of processes safe; keep
the worker count low and scale with threads rather than many processes.
"""

import multiprocessing
import os

bind = os.environ.get("GUNICORN_BIND", "127.0.0.1:8000")
workers = int(os.environ.get("GUNICORN_WORKERS", min(3, multiprocessing.cpu_count())))
worker_class = "gthread"
threads = int(os.environ.get("GUNICORN_THREADS", 4))
timeout = 30
graceful_timeout = 30
keepalive = 5
max_requests = 2000
max_requests_jitter = 200
# Uploads (résumés up to 5 MB, images up to 10 MB) are buffered by nginx.
limit_request_line = 8190
accesslog = os.environ.get("GUNICORN_ACCESS_LOG", "-")
errorlog = os.environ.get("GUNICORN_ERROR_LOG", "-")
loglevel = os.environ.get("GUNICORN_LOG_LEVEL", "info")
forwarded_allow_ips = "127.0.0.1"
proxy_allow_ips = "127.0.0.1"
