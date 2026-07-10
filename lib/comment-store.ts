/** UI-only citizen comments — persisted in sessionStorage for the demo. */

export interface CitizenComment {
  id: string;
  citizenId: string;
  citizenName: string;
  text: string;
  createdAt: number;
}

const KEY = "beacon-comments";

function read(): CitizenComment[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = sessionStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as CitizenComment[]) : [];
  } catch {
    return [];
  }
}

function write(comments: CitizenComment[]) {
  sessionStorage.setItem(KEY, JSON.stringify(comments));
}

export function getComments(): CitizenComment[] {
  return read().sort((a, b) => b.createdAt - a.createdAt);
}

export function getCommentsForCitizen(citizenId: string): CitizenComment[] {
  return getComments().filter((c) => c.citizenId === citizenId);
}

export function addComment(citizenId: string, citizenName: string, text: string): CitizenComment {
  const entry: CitizenComment = {
    id: `cmt-${Date.now()}`,
    citizenId,
    citizenName,
    text: text.trim(),
    createdAt: Date.now(),
  };
  write([entry, ...read()]);
  return entry;
}
