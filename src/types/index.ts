export interface Account {
  id: string;
  name: string;
  group: string;
  issuer?: string;
  code: string;
  remaining_seconds: number;
  color_tag?: string;
  created_at: string;
  sort_order: number;
}

export interface CreateAccountRequest {
  name: string;
  group: string;
  secret: string;
  issuer?: string;
  color_tag?: string;
}

export interface Group {
  name: string;
  count: number;
}

export interface AppSettings {
  master_password_set: boolean;
}

