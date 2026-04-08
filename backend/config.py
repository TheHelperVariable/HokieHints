from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    arc_api_key: str
    arc_api_base: str = "https://llm-api.arc.vt.edu/v1"
    arc_model: str = "gpt-oss-120b"
    database_url: str = "sqlite:///./hokiehints.db"

    # Cooldown defaults (seconds)
    tier2_cooldown: int = 300  # 5 minutes
    tier3_cooldown: int = 480  # 8 minutes

    model_config = {"env_file": "../.env"}


settings = Settings()
