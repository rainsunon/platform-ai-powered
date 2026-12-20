"""Token-aware chunking via LangChain RecursiveCharacterTextSplitter (the de
facto standard for RAG ingestion). Token counting uses tiktoken cl100k_base,
matching the text-embedding-3 model family."""

from __future__ import annotations

from langchain_core.documents import Document
from langchain_text_splitters import RecursiveCharacterTextSplitter

CHUNK_TOKENS = 500
CHUNK_OVERLAP = 80

_ENCODER = None


def _get_encoder():
    global _ENCODER
    if _ENCODER is None:
        import tiktoken

        _ENCODER = tiktoken.get_encoding("cl100k_base")
    return _ENCODER


def token_length(text: str) -> int:
    return len(_get_encoder().encode(text, disallowed_special=()))


def chunk_documents(
    text: str, chunk_tokens: int = CHUNK_TOKENS, overlap: int = CHUNK_OVERLAP
) -> list[Document]:
    splitter = RecursiveCharacterTextSplitter(
        chunk_size=chunk_tokens,
        chunk_overlap=overlap,
        length_function=token_length,
        separators=["\n\n", "\n", ". ", " ", ""],
    )
    docs = splitter.create_documents([text])
    position = 0
    for doc in docs:
        idx = text.find(doc.page_content, position)
        if idx == -1:
            idx = text.find(doc.page_content)
        doc.metadata["start_index"] = idx
        if idx >= 0:
            position = idx + 1
    return docs
