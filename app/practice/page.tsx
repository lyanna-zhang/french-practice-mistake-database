import { redirect } from "next/navigation";

export default async function PracticePage({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string }>;
}) {
  const params = await searchParams;
  const mode =
    params.mode === "speaking"
      ? "speaking"
      : params.mode === "writing"
        ? "writing"
        : undefined;

  redirect(mode ? `/?mode=${mode}` : "/");
}
