"""FastAPI uygulamasını kuran dosya."""
import os
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from sqlmodel import Session, SQLModel

from .api import router
from .db import engine
from .seed import seed_exercises


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Uygulama açılırken: tablolar yoksa oluştur, hazır hareketleri ekle.
    SQLModel.metadata.create_all(engine)
    with Session(engine) as session:
        seed_exercises(session)
    yield


app = FastAPI(title="Set Defteri", lifespan=lifespan)
app.include_router(router)

PUBLIC = Path(__file__).resolve().parent.parent / "public"

# Vercel'de public/ klasörünü CDN zaten sunuyor. Kendi bilgisayarında
# çalıştırırken arayüzü FastAPI sunsun diye sadece yerelde bağlıyoruz.
if not os.getenv("VERCEL") and PUBLIC.is_dir():
    from fastapi.staticfiles import StaticFiles
    app.mount("/", StaticFiles(directory=PUBLIC, html=True), name="public")
