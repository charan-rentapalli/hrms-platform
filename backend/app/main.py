from fastapi import FastAPI
from sqlalchemy import text
from app.database import engine

app = FastAPI(title="HRMS API")

@app.get("/")
def home():
    return {"message": "HRMS API is running"}

@app.get("/db-check")
def database_check():
    with engine.connect() as connection:
        connection.execute(text("SELECT 1"))
    return {"database": "Connected successfully"}
