import { Link, router } from '@inertiajs/react';
import {
    ChevronLeft,
    ChevronRight,
    Edit3,
    ExternalLink,
    MoreHorizontal,
    Plus,
    Search,
    Trash2,
    TriangleAlert,
    X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import {
    ListBody,
    ListCard,
    ListCell,
    ListFooter,
    ListHead,
    ListHeadCell,
    ListRow,
    ListTable,
    StatusDot,
} from '@/components/ui/list-card';
import type {
    CommissionBranchOption,
    Employee,
    EmployeeFilters,
    EmployeePage,
    EmployeeSummary,
} from '@/types/commission';
import type { BreadcrumbItem } from '@/types/navigation';

export default function Index({
    employees,
    filters,
    summary,
    branchOptions,
    canCreate,
    canUpdate,
    canDelete,
}: {
    employees: EmployeePage;
    filters: EmployeeFilters;
    summary: EmployeeSummary;
    branchOptions: CommissionBranchOption[];
    canCreate: boolean;
    canUpdate: boolean;
    canDelete: boolean;
}) {
    const [search, setSearch] = useState(filters.search ?? '');
    const [deleting, setDeleting] = useState<Employee | null>(null);

    const apply = (patch: Record<string, string | undefined>) =>
        router.get(
            '/employees',
            {
                ...filters,
                search: search || undefined,
                ...patch,
                page: undefined,
            },
            { preserveState: true, preserveScroll: true, replace: true },
        );

    useEffect(() => {
        const timer = window.setTimeout(() => {
            if (search !== (filters.search ?? '')) {
                apply({});
            }
        }, 350);
        return () => window.clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [search]);

    const pageHref = (page: number) => {
        const params: Record<string, string> = {};
        for (const [key, value] of Object.entries({ ...filters, search })) {
            if (value) {
                params[key] = String(value);
            }
        }
        return `/employees?${new URLSearchParams({ ...params, page: String(page) }).toString()}`;
    };

    const confirmDelete = () => {
        if (!deleting) {
            return;
        }
        router.delete(`/employees/${deleting.id}`, {
            preserveScroll: true,
            onSuccess: () => setDeleting(null),
            onError: (errors) =>
                toast.error(
                    (errors.employee as string) ??
                        (Object.values(errors)[0] as string) ??
                        'Employee could not be deleted.',
                ),
        });
    };

    const toggleStatus = (employee: Employee) => {
        router.patch(
            `/employees/${employee.id}/status`,
            { is_active: !employee.is_active },
            {
                preserveScroll: true,
                onError: () =>
                    toast.error('Employee status could not be changed.'),
            },
        );
    };

    return (
        <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Management
                    </p>
                    <h1 className="mt-1 text-2xl font-bold text-slate-900">
                        Employees
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Staff profiles eligible for sales commissions.
                    </p>
                </div>
                {canCreate && (
                    <Button
                        asChild
                        className="bg-[#1e3a5f] text-white hover:bg-[#17304f]"
                    >
                        <Link href="/employees/create">
                            <Plus className="size-4" /> Add Employee
                        </Link>
                    </Button>
                )}
            </header>

            <section className="grid gap-3 sm:grid-cols-3">
                <Summary label="Total Employees" value={summary.total} />
                <Summary label="Active" value={summary.active} />
                <Summary label="Inactive" value={summary.inactive} />
            </section>

            <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:flex-row">
                <div className="relative min-w-0 flex-1">
                    <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
                    <Input
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search code, designation or name..."
                        className="h-9 pl-9"
                    />
                    {search && (
                        <button
                            type="button"
                            onClick={() => setSearch('')}
                            className="absolute top-2 right-3 text-slate-400"
                        >
                            <X className="size-4" />
                        </button>
                    )}
                </div>
                <Select
                    value={filters.status ?? ''}
                    onChange={(value) => apply({ status: value || undefined })}
                    options={[
                        ['', 'All status'],
                        ['active', 'Active'],
                        ['inactive', 'Inactive'],
                    ]}
                />
                <Select
                    value={filters.branch ?? ''}
                    onChange={(value) => apply({ branch: value || undefined })}
                    options={[
                        ['', 'All branches'],
                        ...branchOptions.map(
                            (branch) =>
                                [String(branch.id), branch.name] as string[],
                        ),
                    ]}
                />
            </section>

            <ListCard className="rounded-xl shadow-sm">
                <ListTable>
                    <ListHead>
                        <ListHeadCell>Code</ListHeadCell>
                        <ListHeadCell>Staff</ListHeadCell>
                        <ListHeadCell>Branch</ListHeadCell>
                        <ListHeadCell>Rate %</ListHeadCell>
                        <ListHeadCell>Status</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Actions
                        </ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {employees.data.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={6}
                                    className="px-5 py-14 text-center"
                                >
                                    <p className="text-sm font-semibold text-slate-800">
                                        No employees found
                                    </p>
                                    <p className="mt-1 text-sm text-slate-500">
                                        Add an employee or adjust your filters.
                                    </p>
                                </td>
                            </tr>
                        ) : (
                            employees.data.map((employee) => (
                                <ListRow key={employee.id}>
                                    <ListCell primary>
                                        <Link
                                            href={`/employees/${employee.id}`}
                                            className="font-mono font-semibold text-slate-900 hover:text-[#1e3a5f]"
                                        >
                                            {employee.employee_code}
                                        </Link>
                                        {employee.designation && (
                                            <span className="block text-xs text-slate-400">
                                                {employee.designation}
                                            </span>
                                        )}
                                    </ListCell>
                                    <ListCell>
                                        {employee.user?.name ?? '—'}
                                    </ListCell>
                                    <ListCell>
                                        {employee.branch?.name ?? '—'}
                                    </ListCell>
                                    <ListCell>
                                        <span className="font-mono">
                                            {employee.commission_rate !== null
                                                ? Number(
                                                      employee.commission_rate,
                                                  ).toLocaleString('en-US', {
                                                      maximumFractionDigits: 2,
                                                  })
                                                : '0'}
                                        </span>
                                    </ListCell>
                                    <ListCell>
                                        <StatusDot
                                            dotClassName={
                                                employee.is_active
                                                    ? 'bg-emerald-500'
                                                    : 'bg-slate-400'
                                            }
                                            textClassName={
                                                employee.is_active
                                                    ? 'text-emerald-700'
                                                    : 'text-slate-500'
                                            }
                                        >
                                            {employee.is_active
                                                ? 'Active'
                                                : 'Inactive'}
                                        </StatusDot>
                                    </ListCell>
                                    <ListCell className="text-right">
                                        <DropdownMenu>
                                            <DropdownMenuTrigger asChild>
                                                <Button
                                                    variant="ghost"
                                                    size="icon"
                                                >
                                                    <MoreHorizontal className="size-4" />
                                                </Button>
                                            </DropdownMenuTrigger>
                                            <DropdownMenuContent align="end">
                                                <DropdownMenuLabel>
                                                    Employee actions
                                                </DropdownMenuLabel>
                                                <DropdownMenuItem asChild>
                                                    <Link
                                                        href={`/employees/${employee.id}`}
                                                    >
                                                        <ExternalLink className="size-4" />{' '}
                                                        View details
                                                    </Link>
                                                </DropdownMenuItem>
                                                {canUpdate && (
                                                    <>
                                                        <DropdownMenuItem
                                                            asChild
                                                        >
                                                            <Link
                                                                href={`/employees/${employee.id}/edit`}
                                                            >
                                                                <Edit3 className="size-4" />{' '}
                                                                Edit
                                                            </Link>
                                                        </DropdownMenuItem>
                                                        <DropdownMenuItem
                                                            onClick={() =>
                                                                toggleStatus(
                                                                    employee,
                                                                )
                                                            }
                                                        >
                                                            {employee.is_active
                                                                ? 'Deactivate'
                                                                : 'Activate'}
                                                        </DropdownMenuItem>
                                                    </>
                                                )}
                                                {canDelete && (
                                                    <>
                                                        <DropdownMenuSeparator />
                                                        <DropdownMenuItem
                                                            onClick={() =>
                                                                setDeleting(
                                                                    employee,
                                                                )
                                                            }
                                                            className="text-red-600"
                                                        >
                                                            <Trash2 className="size-4" />{' '}
                                                            Delete
                                                        </DropdownMenuItem>
                                                    </>
                                                )}
                                            </DropdownMenuContent>
                                        </DropdownMenu>
                                    </ListCell>
                                </ListRow>
                            ))
                        )}
                    </ListBody>
                </ListTable>
                <ListFooter>
                    <span className="text-xs text-slate-500">
                        Showing {employees.from ?? 0}–{employees.to ?? 0} of{' '}
                        {employees.total} employees
                    </span>
                    <span className="flex gap-1">
                        <Page
                            href={
                                employees.current_page > 1
                                    ? pageHref(employees.current_page - 1)
                                    : null
                            }
                        >
                            <ChevronLeft className="size-4" />
                        </Page>
                        <Page
                            href={
                                employees.current_page < employees.last_page
                                    ? pageHref(employees.current_page + 1)
                                    : null
                            }
                        >
                            <ChevronRight className="size-4" />
                        </Page>
                    </span>
                </ListFooter>
            </ListCard>

            <Dialog
                open={deleting !== null}
                onOpenChange={(open) => !open && setDeleting(null)}
            >
                <DialogContent>
                    <DialogHeader>
                        <div className="flex gap-3">
                            <TriangleAlert className="size-5 text-red-600" />
                            <div>
                                <DialogTitle>Delete Employee?</DialogTitle>
                                <DialogDescription>
                                    Are you sure you want to delete “
                                    {deleting?.employee_code}”? Employees with
                                    unpaid commissions cannot be deleted.
                                </DialogDescription>
                            </div>
                        </div>
                    </DialogHeader>
                    <DialogFooter>
                        <Button
                            variant="outline"
                            onClick={() => setDeleting(null)}
                        >
                            Cancel
                        </Button>
                        <Button variant="destructive" onClick={confirmDelete}>
                            Delete
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </main>
    );
}

function Summary({ label, value }: { label: string; value: number }) {
    return (
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
            <span className="block text-xs text-slate-500">{label}</span>
            <span className="block text-lg font-bold text-slate-900">
                {Number(value).toLocaleString()}
            </span>
        </div>
    );
}

function Select({
    value,
    onChange,
    options,
}: {
    value: string;
    onChange: (value: string) => void;
    options: string[][];
}) {
    return (
        <select
            value={value}
            onChange={(event) => onChange(event.target.value)}
            className="h-9 rounded-md border border-slate-200 bg-white px-3 text-sm"
        >
            {options.map(([option, label]) => (
                <option key={option} value={option}>
                    {label}
                </option>
            ))}
        </select>
    );
}

function Page({
    href,
    children,
}: {
    href: string | null;
    children: React.ReactNode;
}) {
    return href ? (
        <Button variant="outline" size="icon" asChild>
            <Link href={href} preserveScroll>
                {children}
            </Link>
        </Button>
    ) : (
        <Button variant="outline" size="icon" disabled>
            {children}
        </Button>
    );
}

Index.layout = {
    breadcrumbs: [
        { title: 'Management', href: '/employees' },
        { title: 'Employees', href: '/employees' },
    ] satisfies BreadcrumbItem[],
};
