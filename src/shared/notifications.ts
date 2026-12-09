import { buildFormResponsesPath } from "./routing";

export interface FormCountItem {
  id: string;
  publicId?: string;
  title: string;
  status?: string;
  responseCount: number;
  updatedAt?: string;
}

export interface NewResponseAlert {
  formId: string;
  title: string;
  delta: number;
  newTotal: number;
  responsesPath: string;
}

export interface ResponseDiffResult {
  alerts: NewResponseAlert[];
  nextSnapshot: Record<string, number>;
  seededInitial: boolean;
}

/**
 * Compares live form response counts against the last persisted snapshot.
 * On first launch (empty previous snapshot), seeds counts silently without spamming old alerts.
 */
export function diffResponseCounts(
  previousSnapshot: Record<string, number> | null | undefined,
  currentItems: FormCountItem[],
): ResponseDiffResult {
  const prev = previousSnapshot ?? {};
  const hadBaseline = Object.keys(prev).length > 0;
  const nextSnapshot: Record<string, number> = { ...prev };
  const alerts: NewResponseAlert[] = [];

  for (const item of currentItems) {
    if (!item?.id) continue;
    const count = Math.max(0, Number(item.responseCount) || 0);
    const prevCount = prev[item.id];

    if (hadBaseline && typeof prevCount === "number" && count > prevCount) {
      alerts.push({
        formId: item.id,
        title: item.title?.trim() || "Untitled Form",
        delta: count - prevCount,
        newTotal: count,
        responsesPath: buildFormResponsesPath(item.id),
      });
    } else if (hadBaseline && typeof prevCount === "undefined" && count > 0) {
      // Newly created/published form that already received its first response between polls
      alerts.push({
        formId: item.id,
        title: item.title?.trim() || "Untitled Form",
        delta: count,
        newTotal: count,
        responsesPath: buildFormResponsesPath(item.id),
      });
    }

    nextSnapshot[item.id] = count;
  }

  return {
    alerts,
    nextSnapshot,
    seededInitial: !hadBaseline,
  };
}
