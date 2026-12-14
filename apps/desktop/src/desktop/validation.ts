/** Valida o endereço digitado na janela de Configurações. Devolve a mensagem de erro ou null. */
export function validateApiUrl(value: string): string | null {
  const text = value.trim();
  if (!text) return "Informe o endereço da API.";
  if (!/^https?:\/\//i.test(text))
    return "O endereço precisa começar com http:// ou https://";
  try {
    const url = new URL(text);
    if (!url.hostname) return "Endereço inválido.";
  } catch {
    return "Endereço inválido. Exemplo: http://localhost:3000";
  }
  if (text.length > 200) return "O endereço pode ter no máximo 200 caracteres.";
  return null;
}
