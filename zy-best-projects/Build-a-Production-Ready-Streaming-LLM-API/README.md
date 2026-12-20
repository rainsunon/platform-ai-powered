# Build-a-Production-Ready-Streaming-LLM-API

A beginner-friendly FastAPI project showing how a simple AI API can become more production-ready.

## Concepts Included

- FastAPI
- Jinja2 templates
- HTML + CSS + small JavaScript
- Pydantic validation
- API-key authentication
- Rate limiting
- Async AI workloads
- Retry structure
- Timeout protection
- Background logging
- Idempotency
- SSE streaming
- Environment configuration

> The LLM is simulated, so you do not need a paid API key.

---

## Project Structure

```text
production_streaming_llm_api/
│
├── src/
│   ├── __init__.py
│   ├── config.py
│   ├── models.py
│   ├── security.py
│   ├── rate_limiter.py
│   └── services/
│       ├── __init__.py
│       └── llm_service.py
│
├── templates/
│   └── index.html
│
├── static/
│   ├── style.css
│   └── app.js
│
├── app.py
├── chat_logs.txt
├── requirements.txt
└── README.md
```

---

## Step 1: Open the Project

Open the folder in Visual Studio Code.

---

## Step 2: Create Virtual Environment

### Windows

```bash
python -m venv venv
venv\Scripts\activate
```

### macOS/Linux

```bash
python -m venv venv
source venv/bin/activate
```

---

## Step 3: Install Dependencies

```bash
pip install -r requirements.txt
```

---

## Step 4: Create `.env`

Copy `.env.example` to `.env`.

### Windows Command Prompt

```bash
copy .env.example .env
```

### macOS/Linux

```bash
cp .env.example .env
```

The default demo API key is:

```text
course-secret
```

---

## Step 5: Run the Application

```bash
uvicorn app:app --reload
```

Open the web interface:

```text
http://127.0.0.1:8000
```

Open Swagger:

```text
http://127.0.0.1:8000/docs
```

---

## Step 6: Use the Web UI

API key:

```text
course-secret
```

Question example:

```text
Explain RAG in simple words
```

Click:

```text
Normal Response
```

or:

```text
Stream Response
```

---

## Beginner Mental Model

```text
Browser
   ↓
FastAPI
   ↓
API Key Authentication
   ↓
Rate Limiting
   ↓
Pydantic Validation
   ↓
Retry + Timeout
   ↓
Fake LLM
   ↓
Normal Response OR Streaming Response

+ Background Logging
+ Idempotency
+ Environment Configuration
```

---

## Important Production Note

This project deliberately keeps two features in memory:

- Rate limiting
- Idempotency

That makes the code easier to understand.

In a real distributed production application, these would normally use shared storage such as Redis or a database.

---

## Replacing the Fake LLM Later

When you understand the architecture, replace the functions in:

```text
src/services/llm_service.py
```

with a real model provider (OpenAI, Anthropic, etc.).

The rest of the project structure can remain almost the same.
