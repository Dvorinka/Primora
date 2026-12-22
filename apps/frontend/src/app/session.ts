import { HealthService, InstanceService } from "@grille/api-client";
import { createResource } from "solid-js";
import { authClient } from "../lib/auth-client";
import { demoSession, disableDemoMode } from "../lib/demo-mode";
import { demo } from "./fetch";

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role?: string;
}

const live = demo ? undefined : authClient.useSession();

export const user = (): SessionUser | undefined => (demo ? { ...demoSession.user, role: "admin" } : (live!().data?.user as SessionUser | undefined));

/** True until the first session check answers, so the sign-in page does not flash. */
export const sessionPending = () => !demo && live!().isPending;

export function signOut(): void {
  if (demo) disableDemoMode();
  else void authClient.signOut();
}

export function createHealth() {
  const [health] = createResource(async () => {
    if (demo) return "ok";
    try {
      return (await HealthService.getReadiness()).status;
    } catch {
      return "unreachable";
    }
  });
  return () => health() ?? "checking";
}

/** What the instance offers before anyone signs in. Undefined when it cannot be reached. */
export async function loadPublicInstance() {
  if (demo) return undefined;
  return InstanceService.getInstancePublic().catch(() => undefined);
}
