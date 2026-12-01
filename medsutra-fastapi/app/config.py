from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    secret_key: str
    access_token_expire_minutes: int = 120
    mysql_host: str = "localhost"
    mysql_port: int = 3306
    mysql_database: str = "medsutra"
    mysql_user: str = "medsutra"
    mysql_password: str = "medsutra"
    upload_dir: str = "uploads"
    max_upload_mb: int = 10

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    @property
    def database_url(self):
        return f"mysql+pymysql://{self.mysql_user}:{self.mysql_password}@{self.mysql_host}:{self.mysql_port}/{self.mysql_database}?charset=utf8mb4"

settings = Settings()
