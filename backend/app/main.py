from fastapi import Depends, FastAPI, Response
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from . import identity
from .config import settings
from .db import engine
from .deps import current_user
from .errors import ApiError, api_error_handler
from .models import User

app = FastAPI(title="ShebaKrishi API")
app.add_exception_handler(ApiError, api_error_handler)
app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origins.split(","),
                   allow_methods=["*"], allow_headers=["*"])
app.include_router(identity.router)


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
