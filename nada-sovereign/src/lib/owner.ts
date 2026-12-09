export const OWNER = {
  fullNameAr: "محمد ناهض صالح بن بلعوس العتيبي",
  fullNameEn: "Mohammed Nahed Saleh Bin Balous Al Otaibi",
  brand: "BL3OS",
  system: "NADA SOVEREIGN ∞",
  version: "V1000",
  website: "https://bl3os.com/",
  repository: "https://github.com/abu3tbpp-cell/abu3tbpp-cell.github.io",
  social: {
    x: "c2shm7",
    instagram: "ap3d",
    snapchat: "zjad",
    tiktok: "9f8ed",
    youtube: "Shamzaygh",
  },
} as const;

/** Reference labels only — detail payloads stay private by default in DB. */
export const TRACKING_REFS = {
  riyadhEmirate: "603584",
  spl: ["1005981198", "1005989581"] as const,
} as const;

export type ExecutionMode = "READ_ONLY" | "ADVANCED" | "AUTONOMOUS" | "OMEGA_MAXIMUM";

export const DEFAULT_EXECUTION_MODE: ExecutionMode = "AUTONOMOUS";

export const MASTER_COMMANDS = [
  "/BUILD",
  "/EXECUTE",
  "/SCAN",
  "/AUDIT",
  "/REPAIR",
  "/VERIFY",
  "/RESEARCH",
  "/OPTIMIZE",
  "/BACKUP",
  "/ROLLBACK",
  "/MONITOR",
  "/REPORT",
  "/STOP",
] as const;

export type MasterCommand = (typeof MASTER_COMMANDS)[number];
