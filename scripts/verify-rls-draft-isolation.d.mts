export interface RlsCheckInput {
  draftRows: number;
  publishedRowsHaveOnlyPublished: boolean;
  categories: number;
  anonInsertError: string | null;
  profilesRows: number;
}
export function evaluateRlsChecks(r: RlsCheckInput): { ok: boolean; failures: string[] };
