export type Value = boolean | string | number;

export interface User {
  id: string;
  attributes?: Record<string, string | number | boolean>;
}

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
