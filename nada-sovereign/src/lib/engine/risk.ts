const SENSITIVE_PATTERNS = [
  /publish/i,
  /post/i,
  /payment/i,
  /delete/i,
  /destroy/i,
  /overwrite/i,
  /production/i,
  /legal/i,
  /commit/i,
  /deploy/i,
  /credential/i,
  /token/i,
  /secret/i,
  /transfer/i,
  /irreversible/i,
];

export type RiskLevel = "low" | "medium" | "high" | "critical";

export function classifyRisk(input: {
  title: string;
  description?: string;
  actionType?: string;
  moduleId?: string;
}): { riskLevel: RiskLevel; requiresApproval: boolean; reasons: string[] } {
  const haystack = `${input.title} ${input.description ?? ""} ${input.actionType ?? ""} ${input.moduleId ?? ""}`;
  const reasons: string[] = [];

  for (const pattern of SENSITIVE_PATTERNS) {
    if (pattern.test(haystack)) {
      reasons.push(`matched:${pattern.source}`);
    }
  }

  if (input.moduleId === "ads" || input.moduleId === "email") {
    reasons.push("module_sensitive");
  }

  if (reasons.length === 0) {
    return { riskLevel: "low", requiresApproval: false, reasons };
  }

  if (reasons.some((r) => /payment|delete|destroy|overwrite|irreversible|legal/i.test(r))) {
    return { riskLevel: "critical", requiresApproval: true, reasons };
  }

  if (reasons.some((r) => /publish|post|deploy|production|credential|token|secret/i.test(r))) {
    return { riskLevel: "high", requiresApproval: true, reasons };
  }

  return { riskLevel: "medium", requiresApproval: true, reasons };
}

export function canAutonomousExecute(mode: string, requiresApproval: boolean, riskLevel: RiskLevel) {
  if (mode === "READ_ONLY") return false;
  if (requiresApproval) return false;
  if (mode === "AUTONOMOUS" || mode === "OMEGA_MAXIMUM") {
    return riskLevel === "low";
  }
  if (mode === "ADVANCED") return false;
  return false;
}
