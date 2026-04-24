const sentenceBoundary = /(?<=[.!?…])\s+|\n+/g;

export function ensureSentencePunctuation(sentence: string) {
  const trimmed = sentence.trim();

  if (!trimmed) {
    return "";
  }

  return /[.!?…]$/.test(trimmed) ? trimmed : `${trimmed}.`;
}

export function normalizeSentenceCase(sentence: string) {
  if (!sentence) {
    return sentence;
  }

  return sentence.charAt(0).toUpperCase() + sentence.slice(1);
}

export function splitIntoSentences(text: string) {
  return text
    .split(sentenceBoundary)
    .map((sentence) => sentence.trim())
    .filter(Boolean);
}
