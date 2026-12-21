FROM python:3.12-slim
WORKDIR /srv
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt \
    && useradd --system --no-create-home app
COPY . .
RUN mkdir -p /srv/models && chown app:app /srv/models
USER app
CMD ["sh", "-c", "python scripts/fetch_grader.py && uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
