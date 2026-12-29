/** Best-effort browser minimization; the server independently enforces privacy. */
export function redactChatText(text: string): string {
  const credential = "[REDACTED_CREDENTIAL]";
  // Structured private details must be removed before browser history is saved.
  try {
    const value: unknown = JSON.parse(text);
    if (value !== null && typeof value === "object") {
      const privateFields = new Set(["email", "phone", "telephone", "address", "street", "postal_code", "first_name", "last_name", "customer_name", "full_name", "fullname", "accountholderfullname", "username", "password", "secret", "authorization", "api_key", "access_token", "refresh_token", "client_secret", "id_token", "ssn", "document_number", "pan", "card_number", "cardnumber", "national_id", "tax_id", "bank_api_key", "jwt_secret_key", "action_encryption_key", "action_fingerprint_key", "verification_reference", "pin", "cvv"]);
      function clean(item: unknown): unknown {
        if (Array.isArray(item)) return item.map(clean);
        if (item !== null && typeof item === "object") return Object.fromEntries(Object.entries(item).map(([key, value]) => [key, privateFields.has(key.toLowerCase()) ? "[REDACTED_PERSONAL_DATA]" : clean(value)]));
        return typeof item === "string" ? redactChatText(item) : item;
      }
      const safe = clean(value);
      return JSON.stringify(safe) === JSON.stringify(value) ? text : JSON.stringify(safe);
    }
  } catch { /* Plain chat prose is handled below. */ }

  return text
    .replace(/-----BEGIN (?:RSA |EC |OPENSSH |ENCRYPTED )?PRIVATE KEY-----[\s\S]*?(?:-----END (?:RSA |EC |OPENSSH |ENCRYPTED )?PRIVATE KEY-----|$)/g, credential)
    .replace(/\b(?:postgres(?:ql)?(?:\+\w+)?|mysql|mongodb(?:\+srv)?|redis):\/\/[^\s"']+/gi, credential)
    .replace(/\b(password|passwd|contraseña|senha|secret|client_secret|refresh_token|id_token|database_url|api[_-]?key|access[_-]?token|pin|cvv|otp)\b["']?\s*(?:[=:]|is\b)\s*("[^"\n]+"|'[^'\n]+'|[^\s,;"']+)/gi, (_value, key: string) => `${key}=${credential}`)
    .replace(/(?:my name is|me llamo|meu nome é)\s+[^\n,;.!?]{2,100}/gi, "[REDACTED_PERSON]")
    .replace(/(?:my address is|new address[:=]|mi dirección es|meu endereço é)\s*[^\n;]{3,200}/gi, "[REDACTED_ADDRESS]")
    .replace(/(?<![\w-])\d(?:[ -]?\d){12,18}(?![\w-])/g, candidate => {
      const digits = candidate.replace(/[ -]/g, "");
      const groups = candidate.split(/[ -]/).map(group => group.length);
      if (groups.length > 1 && !groups.every(length => length === 4) && !["4,6,5", "4,6,4", "4,4,4,4,3"].includes(groups.join(","))) return candidate;
      let sum = 0;
      let double = false;
      for (let index = digits.length - 1; index >= 0; index--) {
        let value = Number(digits[index]);
        if (double) { value *= 2; if (value > 9) value -= 9; }
        sum += value;
        double = !double;
      }
      return sum % 10 === 0 ? `**** **** **** ${digits.slice(-4)}` : candidate;
    })
    .replace(/\beyJ[A-Za-z0-9_-]{6,}\.[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{6,}\b/g, credential)
    .replace(/\bbearer\s+[A-Za-z0-9._~+/-]+\b/gi, credential)
    .replace(/\bsk-(?:proj-)?[A-Za-z0-9_-]{12,}\b/g, credential)
    .replace(/\b(password|passwd|contraseña|senha|secret|client_secret|refresh_token|id_token|database_url|api[_-]?key|access[_-]?token|pin|cvv|otp)\b["']?\s*(?:[=:]|is\b)\s*("[^"\n]{1,}"|'[^'\n]{1,}'|[^\s,;"']{1,})/gi, (_value, key: string) => `${key}=${credential}`)
    .replace(/(?<!\d)\d{3}\.\d{3}\.\d{3}-\d{2}(?!\d)/g, "[REDACTED_GOVERNMENT_ID]")
    .replace(/(?<!\d)\d{3}-\d{2}-\d{4}(?!\d)/g, "[REDACTED_GOVERNMENT_ID]")
    .replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}\b/g, "[REDACTED_EMAIL]")
    .replace(/(?<![\w+.\d-])(?!\d{1,3}\.\d{2}\b)(?:\+\d{1,3}[ .-]?)?\(?\d{2,3}\)?[ .-]\d{2,4}[ .-]\d{2,4}(?:[ .-]\d{2,4})?(?!\d)/g, "[REDACTED_PHONE]")
    .replace(/(?<![\d.])(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(?![\d.])/g, "[REDACTED_IP]");
}
