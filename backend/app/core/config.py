"""Application configuration using Pydantic Settings."""

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="ignore",
    )

    # Application
    APP_NAME: str = "LifeLink"
    DEBUG: bool = False
    API_V1_PREFIX: str = "/api/v1"

    # Database
    DATABASE_URL: str = Field(
        default="postgresql+asyncpg://lifelink:lifelink@localhost:5432/lifelink",
        description="PostgreSQL async connection URL",
    )
    DATABASE_POOL_SIZE: int = 10
    DATABASE_MAX_OVERFLOW: int = 20

    # RabbitMQ
    RABBITMQ_URL: str = Field(
        default="amqp://lifelink:lifelink@localhost:5672/",
        description="RabbitMQ connection URL",
    )

    # Security
    SECRET_KEY: str = Field(
        default="dev-secret-key-change-in-production",
        description="Secret key for JWT signing",
    )
    JWT_ALGORITHM: str = "RS256"
    JWT_PRIVATE_KEY: str | None = Field(
        default=None,
        description="RSA private key for JWT signing (PEM format)",
    )
    JWT_PUBLIC_KEY: str | None = Field(
        default=None,
        description="RSA public key for JWT verification (PEM format)",
    )
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 15
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7
    BCRYPT_ROUNDS: int = 12

    # CORS
    CORS_ORIGINS: list[str] = Field(
        default=["http://localhost:3000"],
        description="Allowed CORS origins",
    )

    # Rate Limiting
    RATE_LIMIT_DEFAULT: str = "100/minute"
    RATE_LIMIT_AUTH: str = "10/minute"

    # External Services
    MAPBOX_TOKEN: str | None = None
    MAPBOX_GEOCODING_URL: str = "https://api.mapbox.com/geocoding/v5/mapbox.places"
    MAPBOX_DIRECTIONS_URL: str = "https://api.mapbox.com/directions/v5/mapbox/driving"
    OSRM_URL: str = "https://router.project-osrm.org"
    MOCK_ROUTING: bool = False
    REAL_GPS_ENABLED: bool = False


    # Prototype staff registration auto-approval (disabled in production)
    AUTO_APPROVE_STAFF_REGISTRATION: bool = True
    # Demo OTP delivery toggle (avoids SMS/DLT billing during buildathon demos)
    DEMO_OTP_MODE: bool = Field(
        default=True,
        description="Return generated OTP in auth response when true",
    )

    # Email (optional; verification emails require these to be set)

    # Email (optional; verification emails require these to be set)
    SMTP_HOST: str | None = None
    SMTP_PORT: int = 587
    SMTP_USERNAME: str | None = None
    SMTP_PASSWORD: str | None = None
    SMTP_FROM_EMAIL: str | None = None

    # Encryption
    ENCRYPTION_KEY: str | None = Field(
        default=None,
        description="Base64-encoded 32-byte key for field-level encryption",
    )

    # Pagination
    DEFAULT_PAGE_SIZE: int = 20
    MAX_PAGE_SIZE: int = 100


settings = Settings()
