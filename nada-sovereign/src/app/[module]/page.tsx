import { ModuleView } from "@/components/modules/ModuleView";
import { MODULES } from "@/lib/modules/catalog";
import { notFound } from "next/navigation";

export function generateStaticParams() {
  return MODULES.filter((m) => m.id !== "dashboard").map((m) => ({ module: m.id }));
}

export default async function ModulePage({
  params,
}: {
  params: Promise<{ module: string }>;
}) {
  const { module: moduleId } = await params;
  if (moduleId === "dashboard") notFound();
  if (!MODULES.some((m) => m.id === moduleId)) notFound();
  return <ModuleView moduleId={moduleId} />;
}
