import { useState, useRef, useEffect, type ReactNode } from 'react';
import { Search, ArrowUpDown, ArrowUp, ArrowDown, MoreHorizontal, LayoutGrid, LayoutList, Loader2, Inbox } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { PaginationControls } from '@/components/library-v2/PaginationControls';
import { StandardTableCard } from './StandardTableCard';
import type { ColumnDef, StandardTableProps } from './types';

// Threshold below which we treat the container as "narrow" (card view + compact pagination)
const NARROW_BREAKPOINT = 560;

function getCellValue<T>(column: ColumnDef<T>, row: T): ReactNode {
  if (column.cell) return column.cell(row);
  if (column.accessorFn) return String(column.accessorFn(row) ?? '');
  if (column.accessorKey) return String((row as Record<string, unknown>)[column.accessorKey as string] ?? '');
  return '';
}

function SortIcon({ columnId, sort }: { columnId: string; sort?: { field: string; direction: 'asc' | 'desc' } }) {
  if (!sort || sort.field !== columnId) return <ArrowUpDown className="h-3 w-3 text-muted-foreground" />;
  return sort.direction === 'asc' ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />;
}

export function StandardTable<T>({
  data,
  columns,
  keyField,
  search,
  headerActions,
  sort,
  onSortChange,
  pagination,
  actions,
  onRowClick,
  rowClassName,
  selectable,
  selectedRows,
  onSelectionChange,
  defaultView = 'table',
  showViewToggle = true,
  flat = false,
  loading,
  emptyMessage = 'No results found',
  emptyIcon: EmptyIcon = Inbox,
}: StandardTableProps<T>) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState<number>(9999);
  const [viewMode, setViewMode] = useState<'table' | 'card'>(defaultView);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      setContainerWidth(entry.contentRect.width);
    });
    observer.observe(el);
    setContainerWidth(el.getBoundingClientRect().width);
    return () => observer.disconnect();
  }, []);

  const isNarrow = containerWidth < NARROW_BREAKPOINT;
  const activeView = isNarrow ? 'card' : viewMode;
  const visibleColumns = columns.filter((col) => !col.hidden);
  const hasToolbar = search || headerActions || (showViewToggle && !isNarrow);

  const getRowKey = (row: T) => String((row as Record<string, unknown>)[keyField as string]);

  const handleSelectAll = () => {
    if (!onSelectionChange) return;
    const allKeys = new Set(data.map(getRowKey));
    const allSelected = selectedRows && data.every((row) => selectedRows.has(getRowKey(row)));
    onSelectionChange(allSelected ? new Set() : allKeys);
  };

  const handleSelectRow = (row: T) => {
    if (!onSelectionChange || !selectedRows) return;
    const key = getRowKey(row);
    const next = new Set(selectedRows);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    onSelectionChange(next);
  };

  const handleSort = (columnId: string) => {
    if (!onSortChange) return;
    const newDirection = sort?.field === columnId && sort.direction === 'asc' ? 'desc' : 'asc';
    onSortChange(columnId, newDirection);
  };

  return (
    <div ref={containerRef} className="space-y-4">
      {/* Toolbar */}
      {hasToolbar && (
        <div className="flex flex-row items-center gap-3">
          {search && (
            <div className={`relative min-w-0 ${isNarrow ? 'flex-1' : 'w-full sm:max-w-sm'}`}>
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                value={search.value}
                onChange={(e) => search.onChange(e.target.value)}
                placeholder={search.placeholder ?? 'Search...'}
                className="pl-9"
              />
            </div>
          )}
          <div className="flex items-center gap-2 ml-auto shrink-0">
            {headerActions}
            {showViewToggle && !isNarrow && (
              <div className="flex items-center border rounded-md">
                <Button
                  variant={activeView === 'table' ? 'secondary' : 'ghost'}
                  size="icon"
                  className="h-8 w-8 rounded-r-none"
                  onClick={() => setViewMode('table')}
                >
                  <LayoutList className="h-4 w-4" />
                </Button>
                <Button
                  variant={activeView === 'card' ? 'secondary' : 'ghost'}
                  size="icon"
                  className="h-8 w-8 rounded-l-none"
                  onClick={() => setViewMode('card')}
                >
                  <LayoutGrid className="h-4 w-4" />
                </Button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Loading */}
      {loading && (
        <div className="flex items-center justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      )}

      {/* Empty State */}
      {!loading && data.length === 0 && (
        <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
          <EmptyIcon className="h-10 w-10 mb-3" />
          <p className="text-sm">{emptyMessage}</p>
        </div>
      )}

      {/* Table View */}
      {!loading && data.length > 0 && activeView === 'table' && (
        <Card className={flat ? "border-0 bg-transparent shadow-none" : undefined}>
          <div className="w-full min-w-0">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  {selectable && (
                    <TableHead className="w-12">
                      <Checkbox
                        checked={selectedRows && data.length > 0 && data.every((row) => selectedRows.has(getRowKey(row)))}
                        onCheckedChange={handleSelectAll}
                      />
                    </TableHead>
                  )}
                  {visibleColumns.map((col) => (
                    <TableHead
                      key={col.id}
                      className={`${col.sortable ? 'cursor-pointer hover:bg-muted/50 select-none' : ''} ${col.className ?? ''}`}
                      onClick={col.sortable ? () => handleSort(col.id) : undefined}
                    >
                      <div className="flex items-center gap-1.5">
                        {col.header}
                        {col.sortable && <SortIcon columnId={col.id} sort={sort} />}
                      </div>
                    </TableHead>
                  ))}
                  {actions && actions.length > 0 && <TableHead className="w-16 pr-4" />}
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.map((row) => {
                  const key = getRowKey(row);
                  const visibleActions = actions?.filter((a) => !a.hidden?.(row));
                  const hasVisibleActions = visibleActions && visibleActions.length > 0;
                  return (
                    <TableRow
                      key={key}
                      className={`${onRowClick ? 'cursor-pointer' : ''} ${rowClassName?.(row) ?? ''}`}
                      onClick={() => onRowClick?.(row)}
                    >
                      {selectable && (
                        <TableCell>
                          <Checkbox
                            checked={selectedRows?.has(key)}
                            onCheckedChange={() => handleSelectRow(row)}
                            onClick={(e) => e.stopPropagation()}
                          />
                        </TableCell>
                      )}
                      {visibleColumns.map((col) => (
                        <TableCell key={col.id} className={col.className}>
                          {getCellValue(col, row)}
                        </TableCell>
                      ))}
                      {actions && actions.length > 0 && (
                        <TableCell className="pr-4">
                          {hasVisibleActions && (
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                                <Button variant="ghost" size="icon" className="h-8 w-8">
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
                        </TableCell>
                      )}
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </Card>
      )}

      {/* Card View */}
      {!loading && data.length > 0 && activeView === 'card' && (
        <div className="grid grid-cols-1 gap-3">
          {data.map((row) => (
            <StandardTableCard
              key={getRowKey(row)}
              row={row}
              columns={visibleColumns.filter((col) => !col.hideOnMobile)}
              actions={actions}
              onRowClick={onRowClick}
              rowClassName={rowClassName}
              selectable={selectable}
              selected={selectedRows?.has(getRowKey(row))}
              onSelectToggle={() => handleSelectRow(row)}
            />
          ))}
        </div>
      )}

      {/* Pagination */}
      {!loading && data.length > 0 && pagination && (
        <div className="flex items-center gap-4">
          {pagination.onItemsPerPageChange && !isNarrow && (
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-sm text-muted-foreground">Show</span>
              <Select
                value={pagination.itemsPerPage.toString()}
                onValueChange={(val) => pagination.onItemsPerPageChange?.(parseInt(val))}
              >
                <SelectTrigger className="w-20 h-9">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="10">10</SelectItem>
                  <SelectItem value="25">25</SelectItem>
                  <SelectItem value="50">50</SelectItem>
                  <SelectItem value="100">100</SelectItem>
                </SelectContent>
              </Select>
              <span className="text-sm text-muted-foreground">entries</span>
            </div>
          )}
          <div className="flex-1 min-w-0">
            <PaginationControls
              currentPage={pagination.currentPage}
              totalPages={pagination.totalPages}
              totalCount={pagination.totalCount}
              itemsPerPage={pagination.itemsPerPage}
              onPageChange={pagination.onPageChange}
              compact={isNarrow}
            />
          </div>
        </div>
      )}
    </div>
  );
}
