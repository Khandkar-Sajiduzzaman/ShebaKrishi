from pydantic import Field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    # .env is read from the folder you start the app in (backend/). Real environment variables win over it.
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql+psycopg://postgres:postgres@localhost:5432/shebakrishi"
    jwt_secret: str = Field(min_length=32)  # no default: startup fails if unset. python -c "import secrets;print(secrets.token_urlsafe(32))"
    otp_demo_mode: bool = False  # true: code is returned in the response and logged (no SMS gateway)
    env: str = "development"  # ENV=production forbids demo mode; the Render demo deploy runs staging
    photo_dir: str = "photo_store"  # local dev photo folder; production uses Supabase Storage
    job_token: str = ""  # X-Job-Token for /internal/jobs/*; empty = jobs refuse every call. Set a 32+ char secret on Render
    cors_origins: str = "http://localhost:5173"  # comma-separated; the Vercel URL in production

    @model_validator(mode="after")
    def _no_demo_in_production(self):
        if self.otp_demo_mode and self.env not in {"development", "staging"}:  # fail closed: a typo'd ENV must not leak codes
            raise ValueError("OTP_DEMO_MODE is only allowed when ENV is development or staging")
        if self.job_token and len(self.job_token) < 32:  # empty is fine (jobs off); a short token is guessable
            raise ValueError("JOB_TOKEN must be at least 32 characters (or empty to disable jobs)")
        return self


settings = Settings()


# Dec 15 contract (notes/dec15-contracts.md): van depot and size. DEPOT is an assumption: Saturia Hub, confirm with ops.
DEPOT = (23.937, 90.035)
VAN_CAPACITY_G = 1_000_000
