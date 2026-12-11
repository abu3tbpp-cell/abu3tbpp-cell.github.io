import { describe, expect, it } from "vitest";
import { canAutonomousExecute, classifyRisk } from "./risk";

describe("classifyRisk", () => {
  it("marks low-risk operational tasks as autonomous-eligible", () => {
    const risk = classifyRisk({ title: "فحص صحة النظام", description: "health check" });
    expect(risk.requiresApproval).toBe(false);
    expect(risk.riskLevel).toBe("low");
    expect(canAutonomousExecute("AUTONOMOUS", false, "low")).toBe(true);
  });

  it("requires approval for publish and payment actions", () => {
    const publish = classifyRisk({ title: "publish post to X", actionType: "publish" });
    expect(publish.requiresApproval).toBe(true);
    expect(publish.riskLevel).toBe("high");

    const payment = classifyRisk({ title: "payment transfer", actionType: "payment" });
    expect(payment.requiresApproval).toBe(true);
    expect(payment.riskLevel).toBe("critical");
    expect(canAutonomousExecute("AUTONOMOUS", true, "critical")).toBe(false);
  });

  it("blocks autonomous execution in READ_ONLY mode", () => {
    expect(canAutonomousExecute("READ_ONLY", false, "low")).toBe(false);
  });
});
