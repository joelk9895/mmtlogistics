export type StatusCountGroupRow = {
  status: string;
  _count: {
    _all: number;
  };
};

export function summarizeStatusCounts(rows: StatusCountGroupRow[]): {
  total: number;
  byStatus: Record<string, number>;
} {
  let total = 0;
  const byStatus: Record<string, number> = {};

  for (const row of rows) {
    const count = row._count._all;
    total += count;
    byStatus[row.status] = (byStatus[row.status] ?? 0) + count;
  }

  return { total, byStatus };
}

export function buildYearLeaveWindow(year: number): {
  yearStart: Date;
  yearEnd: Date;
} {
  return {
    yearStart: new Date(Date.UTC(year, 0, 1, 0, 0, 0, 0)),
    yearEnd: new Date(Date.UTC(year, 11, 31, 23, 59, 59, 999)),
  };
}
