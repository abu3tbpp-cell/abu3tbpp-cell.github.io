const SECRET_KEYS = [
  "X_BEARER_TOKEN",
  "GITHUB_TOKEN",
  "YOUTUBE_API_KEY",
  "META_ACCESS_TOKEN",
  "ADS_API_TOKEN",
  "EMAIL_API_TOKEN",
  "GOOGLE_SEARCH_CONSOLE_TOKEN",
  "BING_WEBMASTER_TOKEN",
] as const;

export type SecretKey = (typeof SECRET_KEYS)[number];

export function secretPresent(key: SecretKey | string): boolean {
  const value = process.env[key];
  return typeof value === "string" && value.trim().length > 0;
}

export function configuredSecrets(keys: string[]): string[] {
  return keys.filter((key) => secretPresent(key));
}

export function missingSecrets(keys: string[]): string[] {
  return keys.filter((key) => !secretPresent(key));
}

/** Never return secret values — only presence. */
export function secretsInventory(): Record<SecretKey, boolean> {
  return Object.fromEntries(SECRET_KEYS.map((key) => [key, secretPresent(key)])) as Record<
    SecretKey,
    boolean
  >;
}

export { SECRET_KEYS };
