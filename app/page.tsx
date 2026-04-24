import { getPromptForDate } from "@/lib/practice-prompts";
import { PracticeWorkspace } from "@/components/practice/practice-workspace";

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string }>;
}) {
  const params = await searchParams;
  const initialMode =
    params.mode === "writing" || params.mode === "speaking" ? params.mode : null;
  const initialPrompt = getPromptForDate(new Date());

  return <PracticeWorkspace initialMode={initialMode} initialPrompt={initialPrompt} />;
}
