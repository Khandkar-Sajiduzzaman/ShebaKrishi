from fastapi import Depends, FastAPI, Response
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text
from starlette.exceptions import HTTPException as StarletteHTTPException

from . import admin, crops, farmers, hubs, identity, offers
from .logistics.router import router as logistics_router
from .market.router import router as market_router
from .orders.router import router as orders_router
from .jobs.router import router as jobs_router
from .lots.router import router as lots_router
from .payouts.router import router as payouts_router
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


@app.exception_handler(StarletteHTTPException)
async def http_handler(_, exc: StarletteHTTPException):
    # framework 404/405 etc. use the same error shape as ApiError
    code = {404: "not_found", 405: "method_not_allowed"}.get(exc.status_code, "http_error")
    return JSONResponse(status_code=exc.status_code,
                        content={"error": {"code": code, "message": str(exc.detail), "details": {}}},
                        headers=exc.headers)


app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origins.split(","),
                   allow_methods=["*"], allow_headers=["*"])
app.include_router(identity.router)
app.include_router(lots_router)
app.include_router(orders_router)
app.include_router(jobs_router)
for r in (offers.router, farmers.router, hubs.router, crops.router, market_router, logistics_router, payouts_router,
          admin.router):
    app.include_router(r)


@app.get("/healthz")
def healthz(response: Response):
    # DB check only; the ONNX/LightGBM models load lazily elsewhere and are not verified here.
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
