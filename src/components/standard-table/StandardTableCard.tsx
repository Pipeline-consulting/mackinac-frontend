import { type ReactNode } from 'react';
import { MoreHorizontal } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Checkbox } from '@/components/ui/checkbox';
import type { ColumnDef, RowAction } from './types';

interface StandardTableCardProps<T> {
  row: T;
  columns: ColumnDef<T>[];
  actions?: RowAction<T>[];
  onRowClick?: (row: T) => void;
  rowClassName?: (row: T) => string;
  selectable?: boolean;
  selected?: boolean;
  onSelectToggle?: () => void;
}

function getCellValue<T>(column: ColumnDef<T>, row: T): ReactNode {
  if (column.cell) return column.cell(row);
  if (column.accessorFn) return String(column.accessorFn(row) ?? '');
  if (column.accessorKey) return String((row as Record<string, unknown>)[column.accessorKey as string] ?? '');
  return '';
}

export function StandardTableCard<T>({
  row,
  columns,
  actions,
  onRowClick,
  rowClassName,
  selectable,
  selected,
  onSelectToggle,
}: StandardTableCardProps<T>) {
  const visibleColumns = columns.filter((col) => !col.hidden);
  const showHeaders = visibleColumns.length > 1;
  const visibleActions = actions?.filter((a) => !a.hidden?.(row));
  const hasActions = visibleActions && visibleActions.length > 0;

  return (
    <Card
      className={`p-4 transition-colors ${onRowClick ? 'cursor-pointer hover:bg-muted/50' : ''} ${rowClassName?.(row) ?? ''}`}
      onClick={() => onRowClick?.(row)}
    >
      <div className="flex items-start gap-3">
        {selectable && (
          <Checkbox
            checked={selected}
            onCheckedChange={() => onSelectToggle?.()}
            onClick={(e) => e.stopPropagation()}
            className="mt-1"
          />
        )}
        <div className="flex-1 min-w-0 space-y-2">
          {visibleColumns.map((col) => (
            <div key={col.id} className="flex flex-col gap-0.5">
              {showHeaders && !col.hideHeaderOnCard && (
                <span className="text-xs text-muted-foreground font-medium">{col.header}</span>
              )}
              <div className="text-sm">{getCellValue(col, row)}</div>
            </div>
          ))}
        </div>
        {hasActions && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
              <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0">
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {visibleActions.map((action) => (
                <DropdownMenuItem
                  key={action.label}
                  onClick={(e) => {
                    e.stopPropagation();
                    action.onClick(row);
                  }}
                  className={action.variant === 'destructive' ? 'text-destructive' : ''}
                >
                  {action.icon && <action.icon className="h-4 w-4 mr-2" />}
                  {action.label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </Card>
  );
}
