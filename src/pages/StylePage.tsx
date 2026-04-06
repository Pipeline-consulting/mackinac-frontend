import { useState, useMemo } from 'react';
import { Eye, Edit, Trash2, Mail, UserPlus } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { StandardTable, type ColumnDef, type RowAction } from '@/components/standard-table';
import { PageHeader } from '@/components/PageHeader';

interface TeamMember {
  id: string;
  name: string;
  email: string;
  role: 'Admin' | 'Editor' | 'Viewer';
  status: 'Active' | 'Pending' | 'Inactive';
  department: string;
  joinedAt: string;
}

const SAMPLE_DATA: TeamMember[] = [
  { id: '1', name: 'Sarah Chen', email: 'sarah@example.com', role: 'Admin', status: 'Active', department: 'Engineering', joinedAt: '2025-01-15' },
  { id: '2', name: 'Marcus Johnson', email: 'marcus@example.com', role: 'Editor', status: 'Active', department: 'Legal', joinedAt: '2025-02-20' },
  { id: '3', name: 'Emily Rodriguez', email: 'emily@example.com', role: 'Viewer', status: 'Pending', department: 'Compliance', joinedAt: '2025-03-10' },
  { id: '4', name: 'David Kim', email: 'david@example.com', role: 'Editor', status: 'Active', department: 'Engineering', joinedAt: '2025-01-05' },
  { id: '5', name: 'Lisa Patel', email: 'lisa@example.com', role: 'Admin', status: 'Active', department: 'Operations', joinedAt: '2024-11-20' },
  { id: '6', name: 'James Wilson', email: 'james@example.com', role: 'Viewer', status: 'Inactive', department: 'Legal', joinedAt: '2024-12-01' },
  { id: '7', name: 'Anna Martinez', email: 'anna@example.com', role: 'Editor', status: 'Active', department: 'Compliance', joinedAt: '2025-04-01' },
  { id: '8', name: 'Robert Taylor', email: 'robert@example.com', role: 'Viewer', status: 'Pending', department: 'Engineering', joinedAt: '2025-03-25' },
  { id: '9', name: 'Michelle Lee', email: 'michelle@example.com', role: 'Editor', status: 'Active', department: 'Operations', joinedAt: '2025-02-14' },
  { id: '10', name: 'Christopher Brown', email: 'chris@example.com', role: 'Viewer', status: 'Active', department: 'Legal', joinedAt: '2025-01-30' },
  { id: '11', name: 'Jennifer Davis', email: 'jennifer@example.com', role: 'Admin', status: 'Active', department: 'Compliance', joinedAt: '2024-10-15' },
  { id: '12', name: 'Thomas Anderson', email: 'thomas@example.com', role: 'Editor', status: 'Pending', department: 'Engineering', joinedAt: '2025-04-02' },
];

const STATUS_VARIANT: Record<string, 'default' | 'secondary' | 'destructive' | 'outline'> = {
  Active: 'default',
  Pending: 'outline',
  Inactive: 'destructive',
};

const columns: ColumnDef<TeamMember>[] = [
  {
    id: 'name',
    header: 'Name',
    sortable: true,
    cell: (row) => (
      <div className="flex items-center gap-3">
        <Avatar className="h-8 w-8">
          <AvatarFallback className="text-xs bg-primary/10 text-primary">
            {row.name.split(' ').map((n) => n[0]).join('')}
          </AvatarFallback>
        </Avatar>
        <div className="min-w-0">
          <div className="font-medium truncate">{row.name}</div>
          <div className="text-xs text-muted-foreground truncate">{row.email}</div>
        </div>
      </div>
    ),
  },
  {
    id: 'role',
    header: 'Role',
    accessorKey: 'role',
    sortable: true,
    className: 'w-28',
  },
  {
    id: 'status',
    header: 'Status',
    sortable: true,
    className: 'w-28',
    cell: (row) => (
      <Badge variant={STATUS_VARIANT[row.status]}>{row.status}</Badge>
    ),
  },
  {
    id: 'department',
    header: 'Department',
    accessorKey: 'department',
    sortable: true,
    hideOnMobile: true,
  },
  {
    id: 'joinedAt',
    header: 'Joined',
    sortable: true,
    hideOnMobile: true,
    cell: (row) => new Date(row.joinedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
  },
];

const actions: RowAction<TeamMember>[] = [
  { label: 'View', icon: Eye, onClick: () => {} },
  { label: 'Edit', icon: Edit, onClick: () => {} },
  { label: 'Send Invite', icon: Mail, onClick: () => {}, hidden: (row) => row.status !== 'Pending' },
  { label: 'Remove', icon: Trash2, onClick: () => {}, variant: 'destructive' },
];

export default function StylePage() {
  const [searchValue, setSearchValue] = useState('');
  const [sort, setSort] = useState<{ field: string; direction: 'asc' | 'desc' }>({ field: 'name', direction: 'asc' });
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(5);
  const [selectedRows, setSelectedRows] = useState<Set<string>>(new Set());

  const filtered = useMemo(() => {
    let result = SAMPLE_DATA;
    if (searchValue) {
      const q = searchValue.toLowerCase();
      result = result.filter((r) =>
        r.name.toLowerCase().includes(q) ||
        r.email.toLowerCase().includes(q) ||
        r.department.toLowerCase().includes(q)
      );
    }
    result = [...result].sort((a, b) => {
      const aVal = String(a[sort.field as keyof TeamMember] ?? '');
      const bVal = String(b[sort.field as keyof TeamMember] ?? '');
      const cmp = aVal.localeCompare(bVal);
      return sort.direction === 'asc' ? cmp : -cmp;
    });
    return result;
  }, [searchValue, sort]);

  const totalPages = Math.ceil(filtered.length / itemsPerPage);
  const paginated = filtered.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  return (
    <div className="flex flex-col h-full">
      <PageHeader title="Style Guide" subtitle="Reusable components and patterns" />
      <div className="flex-1 overflow-y-auto p-6 space-y-10">
        {/* StandardTable Section */}
        <section>
          <h2 className="text-lg font-semibold mb-1">StandardTable</h2>
          <p className="text-sm text-muted-foreground mb-6">
            A unified table component with search, sorting, pagination, row actions, and responsive card view on mobile.
          </p>

          <StandardTable
            data={paginated}
            columns={columns}
            keyField="id"
            search={{ value: searchValue, onChange: (v) => { setSearchValue(v); setCurrentPage(1); }, placeholder: 'Search members...' }}
            headerActions={
              <Button size="sm">
                <UserPlus className="h-4 w-4 mr-2" />
                Add Member
              </Button>
            }
            sort={sort}
            onSortChange={(field, direction) => setSort({ field, direction })}
            pagination={{
              currentPage,
              totalPages,
              totalCount: filtered.length,
              itemsPerPage,
              onPageChange: setCurrentPage,
              onItemsPerPageChange: (n) => { setItemsPerPage(n); setCurrentPage(1); },
            }}
            actions={actions}
            selectable
            selectedRows={selectedRows}
            onSelectionChange={setSelectedRows}
            showViewToggle
          />
        </section>

        {/* Empty State Example */}
        <section>
          <h2 className="text-lg font-semibold mb-1">Empty State</h2>
          <p className="text-sm text-muted-foreground mb-6">
            How the table looks when there are no results.
          </p>

          <StandardTable
            data={[] as TeamMember[]}
            columns={columns}
            keyField="id"
            search={{ value: 'nonexistent query', onChange: () => {}, placeholder: 'Search...' }}
            emptyMessage="No team members match your search"
          />
        </section>

        {/* Loading State Example */}
        <section>
          <h2 className="text-lg font-semibold mb-1">Loading State</h2>
          <p className="text-sm text-muted-foreground mb-6">
            Loading indicator while data is being fetched.
          </p>

          <StandardTable
            data={[] as TeamMember[]}
            columns={columns}
            keyField="id"
            loading
          />
        </section>
      </div>
    </div>
  );
}
