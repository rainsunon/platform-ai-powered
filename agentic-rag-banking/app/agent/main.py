"""FastAPI/LangGraph application entrypoint."""

import uvicorn
from app.runtime.server import create_app

app = create_app()


def main() -> None:
    uvicorn.run("main:app", host="0.0.0.0", port=8088)


if __name__ == "__main__":
    main()
