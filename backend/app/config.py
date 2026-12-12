from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    database_url: str = "postgresql+psycopg://postgres:postgres@localhost:5432/shebakrishi"
    jwt_secret: str = "dev-only-change-me"  # set a long random value on Render
    otp_demo_mode: bool = False  # true: code is returned in the response and logged (no SMS gateway)
    cors_origins: str = "http://localhost:5173"  # comma-separated; the Vercel URL in production


settings = Settings()
