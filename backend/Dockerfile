FROM python:3.12.12-slim
WORKDIR /app
COPY backend/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY alembic.ini .
COPY backend backend
USER 65534
CMD ["uvicorn","backend.api.main:app","--host","0.0.0.0"]
