import type { BoardState } from "./types";

export async function request<T>(
  path: string,
  body?: object,
  credential?: { hostPin?: string; playerToken?: string }
): Promise<T> {
  const response = await fetch(`/api/${path}`, {
    method: body ? "POST" : "GET",
    headers: {
      "Content-Type": "application/json",
      ...(credential?.hostPin ? { "x-host-pin": credential.hostPin } : {}),
      ...(credential?.playerToken
        ? { "x-player-token": credential.playerToken }
        : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Something went wrong.");
  return data as T;
}

export const getState = () => request<BoardState>("state");
