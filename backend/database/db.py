import os
from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker
from dotenv import load_dotenv

load_dotenv()

# Get Database URL from environment variable or default to PostgreSQL
DATABASE_URL = os.getenv("DATABASE_URL", "postgresql://user:password@localhost:5432/nirnaya_db")

# Create engine with fallback to SQLite if PostgreSQL fails to connect or is unavailable
try:
    if DATABASE_URL.startswith("postgresql"):
        # Test postgres engine creation
        engine = create_engine(DATABASE_URL, pool_pre_ping=True)
        # Try a quick connection test
        with engine.connect() as conn:
            pass
    else:
        engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False})
except Exception:
    # Fallback to local SQLite database for development/testing if PostgreSQL is not active
    SQLITE_URL = "sqlite:///./nirnaya.db"
    engine = create_engine(SQLITE_URL, connect_args={"check_same_thread": False})

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def add_missing_columns(engine):
    """Adds new columns to older tables, so nobody has to delete their data (works on SQLite and Postgres)."""
    from sqlalchemy import inspect, text
    import backend.database.models  # noqa: F401  (registers every table)
    insp = inspect(engine)
    existing = set(insp.get_table_names())
    with engine.begin() as conn:
        for table in Base.metadata.sorted_tables:
            if table.name not in existing:
                continue  # create_all makes it whole
            have = {c["name"] for c in insp.get_columns(table.name)}
            for col in table.columns:
                if col.name not in have:
                    kind = col.type.compile(dialect=engine.dialect)
                    conn.execute(text(f'ALTER TABLE {table.name} ADD COLUMN "{col.name}" {kind}'))
