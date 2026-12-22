import { ApiError, FunctionsService, type FunctionRun } from "@grille/api-client";
import { api } from "../app/fetch";

/** Runs a function. A failed run comes back as 502 with the run in the body, so it is a result too. */
export async function invokeFunction(projectId: string, functionId: string, payload: unknown): Promise<FunctionRun> {
  try {
    return await api(FunctionsService).invokeFunction({ projectId, functionId, requestBody: { payload } });
  } catch (cause) {
    if (cause instanceof ApiError && cause.body && typeof cause.body === "object" && "duration_ms" in cause.body) {
      return cause.body as FunctionRun;
    }
    throw cause;
  }
}
