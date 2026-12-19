from functools import lru_cache
from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    APP_NAME: str = "Aegis AI Workspace"
    ENVIRONMENT: str = "development"
    API_V1_PREFIX: str = "/api/v1"
    DATABASE_URL: str = "sqlite:///./aegis.db"
    SECRET_KEY: str = Field(default="dev-only-change-me", min_length=8)
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60
    # Match Nexus OMS demo credentials. These are for local demo accounts only.
    DEMO_ADMIN_PASSWORD: str = Field(default="NexusAdmin123!", min_length=12)
    DEMO_OPERATOR_PASSWORD: str = Field(default="NexusOperator123!", min_length=12)
    DEMO_VIEWER_PASSWORD: str = Field(default="NexusViewer123!", min_length=12)
    SERVICE_CLIENTS_JSON: str = "{}"
    SERVICE_TOKEN_SIGNING_KEY: str = ""
    SERVICE_TOKEN_TTL_SECONDS: int = Field(default=900, ge=60, le=3600)
    CORS_ORIGINS: str = "http://localhost:3000"
    MAX_UPLOAD_BYTES: int = 1_048_576
    TEST_DATABASE_URL: str = ""

    @property
    def cors_origins(self) -> list[str]:
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]

    @property
    def is_production(self) -> bool:
        return self.ENVIRONMENT.lower() == "production"


@lru_cache
def get_settings() -> Settings:
    settings = Settings()
    insecure_placeholders = {
        "dev-only-change-me",
        "replace-this-with-a-long-random-string-in-production",
    }
    if settings.is_production and (
        settings.SECRET_KEY in insecure_placeholders or len(settings.SECRET_KEY) < 32
    ):
        raise RuntimeError(
            "SECRET_KEY must be a unique random value of at least 32 characters in production"
        )
    return settings
