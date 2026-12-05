export type Value = boolean | string | number;

export type Serve = { value: Value } | { percent: number; value: Value; otherwise: Value };

export interface Rule {
  attribute: string;
  operator: 'equals' | 'endsWith';
  value: string | number | boolean;
  serve: Serve;
}

export interface Flag {
  key: string;
  enabled: boolean;
  offValue: Value;
  rules: Rule[];
  fallthrough: Serve;
}

export interface ValidationIssue {
  path: string;
  message: string;
}

export type ValidationResult = { ok: true; flag: Flag } | { ok: false; issues: ValidationIssue[] };

export interface Snapshot {
  version: number;
  flags: Record<string, Flag>;
}
