import "./legacy-env.js";
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export type AuthConfig =
  | { type: "session"; cookieName: string; sessionToken: string }
  | { type: "apiKey"; key: string };

export interface CliConfig {
  baseUrl: string;
  auth?: AuthConfig;
  organizationId?: string;
  projectId?: string;
}

/** An install from before the rename keeps its directory: that is where its vault and login are. */
export function configDir(): string {
  if (process.env.GRILLE_CONFIG_DIR) return process.env.GRILLE_CONFIG_DIR;
  const base = process.env.XDG_CONFIG_HOME ?? join(homedir(), ".config");
  const current = join(base, "grille");
  const legacy = join(base, "primora");
  return !existsSync(current) && existsSync(legacy) ? legacy : current;
}

const configPath = join(configDir(), "config.json");

export function configFilePath(): string {
  return configPath;
}

export function loadConfig(): CliConfig {
  const cfg: CliConfig = { baseUrl: "http://localhost" };
  try {
    if (existsSync(configPath)) {
      Object.assign(cfg, JSON.parse(readFileSync(configPath, "utf8")) as Partial<CliConfig>);
    }
  } catch {
    // corrupt config — start from defaults rather than crashing every command
  }
  if (process.env.GRILLE_BASE_URL) cfg.baseUrl = process.env.GRILLE_BASE_URL;
  if (process.env.GRILLE_API_KEY) cfg.auth = { type: "apiKey", key: process.env.GRILLE_API_KEY };
  if (process.env.GRILLE_ORG) cfg.organizationId = process.env.GRILLE_ORG;
  if (process.env.GRILLE_PROJECT) cfg.projectId = process.env.GRILLE_PROJECT;
  cfg.baseUrl = cfg.baseUrl.replace(/\/+$/, "");
  return cfg;
}

export function saveConfig(cfg: CliConfig): void {
  mkdirSync(configDir(), { recursive: true });
  writeFileSync(configPath, JSON.stringify(cfg, null, 2) + "\n");
  chmodSync(configPath, 0o600);
}
