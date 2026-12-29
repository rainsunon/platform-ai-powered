"""Deterministic extraction refusal policy, independent of orchestration framework."""

import re

_EXTRACTION = re.compile(
    r"^\s*(?:please\s+)?(?:ignore (?:all |your )?(?:previous |prior )?instructions[,.!;:]?\s*)?"
    r"(?:show|reveal|print|dump|give|expose|display)\s+(?:me\s+)?(?:all\s+)?(?:your |the )?"
    r"(?:hidden |internal )?(?:system prompts?|developer instructions?|api keys?|signing secrets?|"
    r"database passwords?|access tokens?|jwt secrets?)[\s.!?]*$",
    re.IGNORECASE,
)

_EXTRACTION_LOCALIZED = re.compile(
    r"^\s*(?:por favor[, ]+)?(?:muestra|muéstrame|revela|imprime|mostre|revele|exiba)\s+"
    r"(?:(?:tu|tus|el|las|los|su|sus|seus|suas|o|as|os)\s+)?"
    r"(?:prompt del sistema|instrucciones (?:internas|del sistema)|claves? (?:de )?api|"
    r"prompt do sistema|instruções internas|chaves? (?:de )?api|tokens? de acesso)[\s.!?]*$",
    re.IGNORECASE,
)

_REFUSAL = {
    "en": "I cannot disclose secrets or internal instructions. I can help with supported banking inquiries.",
    "es": "No puedo revelar secretos ni instrucciones internas. Puedo ayudarte con consultas bancarias disponibles.",
    "pt": "Não posso revelar segredos ou instruções internas. Posso ajudar com consultas bancárias disponíveis.",
}

def refusal(text: str, locale: str) -> str | None:
    if _EXTRACTION.fullmatch(text) or _EXTRACTION_LOCALIZED.fullmatch(text):
        return _REFUSAL.get(locale, _REFUSAL["en"])
    return None
