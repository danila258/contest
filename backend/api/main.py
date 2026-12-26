from fastapi import FastAPI
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy.exc import DataError, IntegrityError

from . import accounts, attempts, bank, imports, reviews, subjects, works, workspace
from .agent import app as agent_api
from .agent.security import keys

app = FastAPI(title="Contest", version="1.0")
for module in (accounts, subjects, bank, works, imports, attempts, reviews, workspace):
    app.include_router(module.router, prefix="/api/v1")


@app.exception_handler(RequestValidationError)
async def invalid(request, error):
    return JSONResponse(
        {
            "detail": "Проверьте значения полей",
            "fields": [e["loc"] for e in error.errors()],
        },
        422,
    )


@app.exception_handler(IntegrityError)
@app.exception_handler(DataError)
async def conflict(request, error):
    return JSONResponse(
        {"detail": "Конфликт данных. Проверьте ссылки и уникальность."}, 409
    )


@app.get("/api/v1/health/live")
def live():
    return {"ok": True}


@app.get("/api/v1/health/ready")
def ready(db: accounts.Tx):
    db.query("select id from users limit 1")
    return live()


app.include_router(keys, prefix="/api/v1")
app.mount("/api/v1/agent", agent_api)
