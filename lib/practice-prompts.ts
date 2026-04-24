import type { PracticePrompt } from "@/types/practice";

export const practicePrompts: PracticePrompt[] = [
  {
    id: "weekend-plan",
    title: "Describe your ideal weekend in France",
    prompt:
      "Explain what you would do during an ideal weekend in France, where you would go, who you would go with, and why that weekend would make you happy.",
    suggestedLength: "4-6 sentences",
    speakingHint: "Aim for a 30-45 second answer with one concrete detail.",
  },
  {
    id: "learning-routine",
    title: "Talk about your language routine",
    prompt:
      "Describe how you currently study French, which habits help you the most, and what you want to improve over the next month.",
    suggestedLength: "4-5 sentences",
    speakingHint: "Use one example from your real daily routine.",
  },
  {
    id: "difficult-decision",
    title: "Explain a difficult decision",
    prompt:
      "Describe a decision you had to make recently, what made it difficult, and what you finally chose to do.",
    suggestedLength: "5-6 sentences",
    speakingHint: "Mention the reason for your final choice.",
  },
  {
    id: "city-comparison",
    title: "Compare two cities you know",
    prompt:
      "Compare two cities you know well. Explain the atmosphere, the pace of life, and which one you prefer for daily life.",
    suggestedLength: "4-6 sentences",
    speakingHint: "Give one clear contrast between the two places.",
  },
  {
    id: "favorite-meal",
    title: "Describe a meal you really enjoy",
    prompt:
      "Describe a meal you love to eat, when you usually eat it, and why it feels special or comforting to you.",
    suggestedLength: "4-5 sentences",
    speakingHint: "Include one sensory detail like taste, smell, or texture.",
  },
];

export function getPromptForDate(date: Date) {
  const numericKey =
    date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();
  const index = numericKey % practicePrompts.length;

  return practicePrompts[index]!;
}

export function getNextPrompt(currentId: string) {
  const currentIndex = practicePrompts.findIndex((prompt) => prompt.id === currentId);

  if (currentIndex === -1) {
    return practicePrompts[0]!;
  }

  return practicePrompts[(currentIndex + 1) % practicePrompts.length]!;
}
