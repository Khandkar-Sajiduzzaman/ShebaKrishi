from fastapi import Depends, FastAPI, Response
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text

from . import crops, farmers, hubs, identity, offers
from .logistics.router import router as logistics_router
from .market.router import router as market_router
from .orders.router import router as orders_router
from .jobs.router import router as jobs_router
from .lots.router import router as lots_router
from .config import settings
from .db import engine
from .deps import current_user
from .errors import ApiError, api_error_handler
from .models import User

app = FastAPI(title="ShebaKrishi API")
app.add_exception_handler(ApiError, api_error_handler)


@app.exception_handler(RequestValidationError)
async def validation_handler(_, exc: RequestValidationError):
    # same error shape as ApiError; field names only, never the submitted values
    fields = [".".join(str(p) for p in e["loc"][1:]) for e in exc.errors()]
    return JSONResponse(status_code=422, content={"error": {"code": "validation_error", "message": "validation_error",
                                                            "details": {"fields": fields}}})


app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origins.split(","),
                   allow_methods=["*"], allow_headers=["*"])
app.include_router(identity.router)
app.include_router(lots_router)
app.include_router(orders_router)
app.include_router(jobs_router)
for r in (offers.router, farmers.router, hubs.router, crops.router, market_router, logistics_router):
    app.include_router(r)


@app.get("/healthz")
def healthz(response: Response):
    # Models (ONNX, LightGBM) are not loaded yet; add their checks when they exist.
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
    except Exception:
        response.status_code = 503
        return {"status": "down", "db": False}
    return {"status": "ok", "db": True}


@app.get("/api/v1/me")
def me(user: User = Depends(current_user)):
    return {"id": f"U-{user.id}", "role": user.role, "lang": user.lang}
