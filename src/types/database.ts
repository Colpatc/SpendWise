export type TransactionType = 'expense' | 'income';

export type PeriodFilter = 'day' | 'week' | 'month' | 'year';

export interface Transaction {
  id: string;
  user_id: string;
  created_at: string;
  transaction_date: string;
  amount: number;
  type: TransactionType;
  category: string;
  note: string;
}

export interface Category {
  id: string;
  user_id: string;
  name: string;
  type: TransactionType;
  color: string;
  is_default: boolean;
  created_at: string;
}

export interface Budget {
  id: string;
  user_id: string;
  month_key: string; // YYYY-MM
  amount: number;
  created_at: string;
  updated_at: string;
}

export interface Preset {
  id: string;
  user_id: string;
  label: string;
  amount: number;
  type: TransactionType;
  category: string;
  note: string;
  created_at: string;
}
