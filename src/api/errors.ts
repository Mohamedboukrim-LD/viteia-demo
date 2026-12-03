/* Errors of the API calls. Shared by the client and the sign-in, so a refused
   token exchange reads like any other refused call. */

export class ApiError extends Error {
  status: number;
  problem?: unknown;
  constructor(status: number, message: string, problem?: unknown) {
    super(message);
    this.status = status;
    this.problem = problem;
  }
}

/* The message a scene shows when a call fails. An ApiError means the API
   answered; anything else (a fetch TypeError) means it could not be reached. */
export function errorMessage(e: unknown): string {
  return e instanceof ApiError ? e.message : "The API is not reachable. Start the mock with `npm run mock`.";
}

export async function readError(res: Response, method: string, path: string): Promise<ApiError> {
  let problem: unknown;
  try {
    problem = await res.json();
  } catch {
    problem = undefined;
  }
  return new ApiError(res.status, `${res.status} ${res.statusText} on ${method} ${path}`, problem);
}
