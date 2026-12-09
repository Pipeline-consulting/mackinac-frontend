import { type ReactNode } from 'react';
import { type LucideIcon } from 'lucide-react';

export interface ColumnDef<T> {
  id: string;
  header: string;
  accessorKey?: keyof T;
  accessorFn?: (row: T) => unknown;
  cell?: (row: T) => ReactNode;
  sortable?: boolean;
  hidden?: boolean;
  className?: string;
  hideOnMobile?: boolean;
  hideHeaderOnCard?: boolean;
}

export interface RowAction<T> {
  label: string;
  icon?: LucideIcon;
  onClick: (row: T) => void;
  variant?: 'default' | 'destructive';
  hidden?: (row: T) => boolean;
}

export interface PaginationConfig {
  currentPage: number;
  totalPages: number;
  totalCount: number;
  itemsPerPage: number;
  onPageChange: (page: number) => void;
  onItemsPerPageChange?: (n: number) => void;
}

export interface SortConfig {
  field: string;
  direction: 'asc' | 'desc';
}

export interface SearchConfig {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}

export interface StandardTableProps<T> {
  data: T[];
  columns: ColumnDef<T>[];
  keyField: keyof T;

  search?: SearchConfig;
  headerActions?: ReactNode;

  sort?: SortConfig;
  onSortChange?: (field: string, direction: 'asc' | 'desc') => void;

  pagination?: PaginationConfig;

  actions?: RowAction<T>[];

  onRowClick?: (row: T) => void;
  rowClassName?: (row: T) => string;

  selectable?: boolean;
  selectedRows?: Set<string>;
  onSelectionChange?: (selected: Set<string>) => void;

  defaultView?: 'table' | 'card';
  showViewToggle?: boolean;
  flat?: boolean;

  loading?: boolean;
  emptyMessage?: string;
  emptyIcon?: LucideIcon;
}
