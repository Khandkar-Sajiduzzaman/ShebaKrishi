from fastapi import Request
from fastapi.responses import JSONResponse


class ApiError(Exception):
    """Renders as {"error": {"code", "message", "details"}} (architecture.md section 4)."""

    def __init__(self, status: int, code: str, message: str = "", details: dict | None = None):
        self.status, self.code, self.message, self.details = status, code, message or code, details or {}


async def api_error_handler(_: Request, exc: ApiError):
    return JSONResponse(status_code=exc.status,
                        content={"error": {"code": exc.code, "message": exc.message, "details": exc.details}})
