import { z } from "zod";
import { ensureBootstrap } from "../../../lib/bootstrap";
import { createTask, listTasks, processQueue, executeTask } from "../../../lib/engine/tasks";
import { privateJson, requireViewer } from "../../../lib/security/auth";

export const dynamic = "force-dynamic";

const createSchema = z.object({
  title: z.string().min(2).max(200),
  description: z.string().max(2000).optional(),
  moduleId: z.string().max(64).optional(),
  priority: z.number().int().min(1).max(100).optional(),
  payload: z.record(z.string(), z.unknown()).optional(),
  dependsOn: z.array(z.string().uuid()).optional(),
  forceApproval: z.boolean().optional(),
});

export async function GET(request: Request) {
  const identity = await requireViewer(request);
  if (identity instanceof Response) return identity;
  await ensureBootstrap(identity.sub);
  const tasks = await listTasks(identity.sub);
  return privateJson({ tasks });
}

export async function POST(request: Request) {
  const identity = await requireViewer(request);
  if (identity instanceof Response) return identity;
  await ensureBootstrap(identity.sub);

  const json = await request.json().catch(() => null);
  const parsed = createSchema.safeParse(json);
  if (!parsed.success) {
    return privateJson({ error: "validation_failed", details: parsed.error.flatten() }, { status: 400 });
  }

  const url = new URL(request.url);
  if (url.searchParams.get("action") === "process") {
    const results = await processQueue(identity.sub, identity.sub);
    return privateJson({ results });
  }

  const result = await createTask({
    ownerSub: identity.sub,
    actorSub: identity.sub,
    ...parsed.data,
  });
  return privateJson(result, { status: 201 });
}

export async function PUT(request: Request) {
  const identity = await requireViewer(request);
  if (identity instanceof Response) return identity;
  const body = (await request.json().catch(() => ({}))) as { taskId?: string };
  if (!body.taskId) return privateJson({ error: "taskId_required" }, { status: 400 });
  const result = await executeTask(body.taskId, identity.sub, identity.sub);
  return privateJson(result);
}
