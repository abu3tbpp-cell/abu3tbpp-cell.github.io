import { MASTER_COMMANDS, type MasterCommand } from "../owner";
import { createTask, processQueue } from "./tasks";
import { logExecution } from "./logs";
import { writeAudit } from "../security/audit";
import { createBackup, rollbackLatest } from "../modules/backup";
import { buildExecutiveReport } from "../modules/reports";
import { scanIntegrations } from "../integrations/registry";
import { setExecutionMode, getExecutionMode } from "./mode";

export function parseCommand(raw: string): { command: MasterCommand | null; args: string } {
  const trimmed = raw.trim();
  const match = MASTER_COMMANDS.find((c) => trimmed.toUpperCase().startsWith(c));
  if (!match) return { command: null, args: trimmed };
  return { command: match, args: trimmed.slice(match.length).trim() };
}

export async function runMasterCommand(input: {
  ownerSub: string;
  actorSub: string;
  raw: string;
}) {
  const { command, args } = parseCommand(input.raw);
  await logExecution({
    ownerSub: input.ownerSub,
    command: command ?? input.raw,
    message: `أمر وارد: ${input.raw}`,
  });

  if (!command) {
    return {
      ok: false,
      message: "أمر غير معروف. الأوامر المدعومة: " + MASTER_COMMANDS.join(" "),
    };
  }

  switch (command) {
    case "/BUILD":
      await createTask({
        ownerSub: input.ownerSub,
        actorSub: input.actorSub,
        title: "فحص بنية النظام",
        description: args || "تحقق من الوحدات والمحرك الذاتي",
        moduleId: "automation",
        priority: 80,
        payload: { actionType: "system.scan" },
      });
      return { ok: true, message: "تم جدولة /BUILD وفحص البنية." };

    case "/EXECUTE": {
      const results = await processQueue(input.ownerSub, input.actorSub);
      return { ok: true, message: `تنفيذ الطابور: ${results.length} مهمة.`, data: results };
    }

    case "/SCAN": {
      const integrations = await scanIntegrations(input.ownerSub);
      await createTask({
        ownerSub: input.ownerSub,
        actorSub: input.actorSub,
        title: "مسح تكاملات وأدوات",
        moduleId: "integrations",
        priority: 70,
        payload: { actionType: "system.scan" },
      });
      return { ok: true, message: "اكتمل المسح.", data: { integrations } };
    }

    case "/AUDIT": {
      await writeAudit({
        ownerSub: input.ownerSub,
        actorSub: input.actorSub,
        action: "command.audit",
        details: { args },
      });
      return { ok: true, message: "تم تسجيل تدقيق يدوي. راجع وحدة الأمن." };
    }

    case "/REPAIR":
      await createTask({
        ownerSub: input.ownerSub,
        actorSub: input.actorSub,
        title: "إصلاح ذاتي محدود",
        description: args || "إعادة طابور المهام الفاشلة منخفضة المخاطر",
        moduleId: "automation",
        priority: 75,
        payload: { actionType: "system.health" },
      });
      return { ok: true, message: "تم جدولة /REPAIR." };

    case "/VERIFY":
      await createTask({
        ownerSub: input.ownerSub,
        actorSub: input.actorSub,
        title: "تحقق بعد التنفيذ",
        moduleId: "security",
        priority: 85,
        payload: { actionType: "system.health" },
      });
      return { ok: true, message: "تم جدولة /VERIFY." };

    case "/RESEARCH":
      await createTask({
        ownerSub: input.ownerSub,
        actorSub: input.actorSub,
        title: `بحث: ${args || "موضوع عام"}`,
        moduleId: "research",
        priority: 60,
        payload: { actionType: "research.note", query: args },
      });
      return { ok: true, message: "تم تسجيل مهمة بحث." };

    case "/OPTIMIZE":
      await createTask({
        ownerSub: input.ownerSub,
        actorSub: input.actorSub,
        title: "تحسين أولويات الطابور",
        moduleId: "tasks",
        priority: 65,
        payload: { actionType: "system.scan" },
      });
      return { ok: true, message: "تم جدولة /OPTIMIZE." };

    case "/BACKUP": {
      const backup = await createBackup(input.ownerSub, args || "manual-backup");
      return { ok: true, message: "تم إنشاء لقطة نسخ احتياطي.", data: backup };
    }

    case "/ROLLBACK": {
      const result = await rollbackLatest(input.ownerSub, input.actorSub);
      return result;
    }

    case "/MONITOR":
      await createTask({
        ownerSub: input.ownerSub,
        actorSub: input.actorSub,
        title: "مراقبة الموقع والصحة",
        moduleId: "website",
        priority: 70,
        payload: { actionType: "website.monitor" },
      });
      return { ok: true, message: "تم جدولة /MONITOR بدون تعديل الإنتاج." };

    case "/REPORT": {
      const report = await buildExecutiveReport(input.ownerSub);
      return { ok: true, message: "تم توليد تقرير تنفيذي.", data: report };
    }

    case "/STOP": {
      await setExecutionMode(input.ownerSub, "READ_ONLY");
      const mode = await getExecutionMode(input.ownerSub);
      await writeAudit({
        ownerSub: input.ownerSub,
        actorSub: input.actorSub,
        action: "command.stop",
        severity: "warn",
        details: { mode },
      });
      return { ok: true, message: "تم إيقاف التنفيذ الذاتي. الوضع: READ_ONLY." };
    }

    default:
      return { ok: false, message: "أمر غير مدعوم." };
  }
}
