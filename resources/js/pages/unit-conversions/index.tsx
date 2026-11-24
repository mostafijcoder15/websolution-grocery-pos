import { Link, router } from '@inertiajs/react';
import {
    ArrowRightLeft,
    ChevronLeft,
    ChevronRight,
    Edit3,
    MoreHorizontal,
    Plus,
    Ruler,
    Search,
    Trash2,
    TriangleAlert,
    X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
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
} from '@/components/ui/list-card';
import { cn } from '@/lib/utils';
import type {
    ConversionFilters,
    ConversionProductOption,
    UnitConversion,
    UnitConversionPage,
    UnitOption,
} from '@/types/unit';
import type { BreadcrumbItem } from '@/types/navigation';

function formatFactor(value: string | number): string {
    const amount = typeof value === 'number' ? value : Number(value);
    if (!Number.isFinite(amount)) {
        return String(value);
    }
    return amount.toLocaleString('en-US', { maximumFractionDigits: 4 });
}

export default function Index({
    conversions,
    filters,
    unitOptions,
    productOptions,
    canCreate,
    canUpdate,
    canDelete,
}: {
    conversions: UnitConversionPage;
    filters: ConversionFilters;
    unitOptions: UnitOption[];
    productOptions: ConversionProductOption[];
    canCreate: boolean;
    canUpdate: boolean;
    canDelete: boolean;
}) {
    const [search, setSearch] = useState(String(filters.search ?? ''));
    const [deleteTarget, setDeleteTarget] = useState<UnitConversion | null>(
        null,
    );
    const [deleting, setDeleting] = useState(false);

    const apply = (patch: Record<string, string | undefined>) =>
        router.get(
            '/unit-conversions',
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
            if (search !== String(filters.search ?? '')) {
                router.get(
                    '/unit-conversions',
                    {
                        ...filters,
                        search: search || undefined,
                        page: undefined,
                    },
                    {
                        preserveState: true,
                        preserveScroll: true,
                        replace: true,
                    },
                );
            }
        }, 350);
        return () => window.clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [search]);

    const hasFilters =
        Boolean(search) ||
        Boolean(filters.scope) ||
        Boolean(filters.product_id) ||
        Boolean(filters.unit_id);

    const confirmDelete = (): void => {
        if (!deleteTarget) {
            return;
        }
        setDeleting(true);
        router.delete(`/unit-conversions/${deleteTarget.id}`, {
            preserveScroll: true,
            onSuccess: () => {
                setDeleteTarget(null);
                setDeleting(false);
            },
            onError: (errors) => {
                setDeleting(false);
                toast.error(
                    (Object.values(errors)[0] as string | undefined) ??
                        'This conversion could not be deleted.',
                );
            },
        });
    };

    const pageNumbers = ((): number[] => {
        const total = conversions.last_page;
        const current = conversions.current_page;
        const start = Math.max(1, Math.min(current - 2, total - 4));
        const end = Math.min(total, start + 4);
        return Array.from(
            { length: Math.max(0, end - start + 1) },
            (_, i) => start + i,
        );
    })();

    const pageHref = (page: number): string => {
        const params = new URLSearchParams();
        Object.entries({ ...filters, search: search || undefined }).forEach(
            ([key, value]) => {
                if (value !== null && value !== undefined && value !== '') {
                    params.set(key, String(value));
                }
            },
        );
        params.set('page', String(page));
        return `/unit-conversions?${params.toString()}`;
    };

    return (
        <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Products · Units
                    </p>
                    <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
                        Unit Conversions
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Define how quantities convert between units,
                        company-wide or per product.
                    </p>
                </div>
                {canCreate && (
                    <Button
                        asChild
                        className="bg-[#1b5bb5] text-white hover:bg-[#164e96]"
                    >
                        <Link href="/unit-conversions/create">
                            <Plus className="size-4" />
                            Add Conversion
                        </Link>
                    </Button>
                )}
            </header>

            <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm xl:flex-row xl:flex-wrap">
                <div className="relative min-w-0 flex-1 basis-56">
                    <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
                    <Input
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search units or products..."
                        aria-label="Search conversions"
                        className="h-9 pl-9"
                    />
                    {search && (
                        <button
                            type="button"
                            onClick={() => setSearch('')}
                            aria-label="Clear search"
                            className="absolute top-2 right-3 text-slate-400"
                        >
                            <X className="size-4" />
                        </button>
                    )}
                </div>
                <Select
                    label="Scope"
                    value={String(filters.scope ?? '')}
                    onChange={(value) => apply({ scope: value || undefined })}
                    options={[
                        ['', 'All scopes'],
                        ['company', 'Company-wide'],
                        ['product', 'Product-specific'],
                    ]}
                />
                <Select
                    label="Product"
                    value={String(filters.product_id ?? '')}
                    onChange={(value) =>
                        apply({ product_id: value || undefined })
                    }
                    options={[
                        ['', 'All products'],
                        ...productOptions.map(
                            (option) =>
                                [String(option.id), option.name] as string[],
                        ),
                    ]}
                />
                <Select
                    label="Unit"
                    value={String(filters.unit_id ?? '')}
                    onChange={(value) => apply({ unit_id: value || undefined })}
                    options={[
                        ['', 'All units'],
                        ...unitOptions.map(
                            (option) =>
                                [
                                    String(option.id),
                                    option.short_code
                                        ? `${option.name} (${option.short_code})`
                                        : option.name,
                                ] as string[],
                        ),
                    ]}
                />
                {hasFilters && (
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                            setSearch('');
                            router.get(
                                '/unit-conversions',
                                {},
                                { replace: true },
                            );
                        }}
                    >
                        Reset Filters
                    </Button>
                )}
            </section>

            <ListCard className="rounded-xl shadow-sm">
                <ListTable>
                    <ListHead>
                        <ListHeadCell>From Unit</ListHeadCell>
                        <ListHeadCell>To Unit</ListHeadCell>
                        <ListHeadCell>Factor</ListHeadCell>
                        <ListHeadCell>Scope</ListHeadCell>
                        <ListHeadCell>Product</ListHeadCell>
                        <ListHeadCell className="text-right">
                            Actions
                        </ListHeadCell>
                    </ListHead>
                    <ListBody>
                        {conversions.data.length === 0 ? (
                            <tr>
                                <td
                                    colSpan={6}
                                    className="px-5 py-14 text-center"
                                >
                                    <ArrowRightLeft className="mx-auto size-8 text-slate-300" />
                                    <p className="mt-3 text-sm font-semibold text-slate-800">
                                        {hasFilters
                                            ? 'No conversions match your search or filters'
                                            : 'No unit conversions configured'}
                                    </p>
                                    <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500">
                                        {hasFilters
                                            ? 'Try clearing one or more filters.'
                                            : 'Add a conversion such as 1 Box = 12 Pieces.'}
                                    </p>
                                    <div className="mt-4 flex justify-center gap-2">
                                        {hasFilters ? (
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                onClick={() => {
                                                    setSearch('');
                                                    router.get(
                                                        '/unit-conversions',
                                                        {},
                                                        { replace: true },
                                                    );
                                                }}
                                            >
                                                Reset Filters
                                            </Button>
                                        ) : (
                                            canCreate && (
                                                <Button
                                                    size="sm"
                                                    asChild
                                                    className="bg-[#1b5bb5] text-white hover:bg-[#164e96]"
                                                >
                                                    <Link href="/unit-conversions/create">
                                                        <Plus className="size-4" />
                                                        Add Conversion
                                                    </Link>
                                                </Button>
                                            )
                                        )}
                                    </div>
                                </td>
                            </tr>
                        ) : (
                            conversions.data.map((conversion) => (
                                <ListRow key={conversion.id} className="group">
                                    <ListCell primary>
                                        <span className="flex items-center gap-2">
                                            <Ruler className="size-4 shrink-0 text-slate-300" />
                                            {conversion.from_unit?.name ?? '—'}
                                            {conversion.from_unit
                                                ?.short_code && (
                                                <code className="text-xs text-slate-400">
                                                    {
                                                        conversion.from_unit
                                                            .short_code
                                                    }
                                                </code>
                                            )}
                                        </span>
                                    </ListCell>
                                    <ListCell>
                                        {conversion.to_unit?.name ?? '—'}
                                        {conversion.to_unit?.short_code && (
                                            <code className="ml-1 text-xs text-slate-400">
                                                {conversion.to_unit.short_code}
                                            </code>
                                        )}
                                    </ListCell>
                                    <ListCell>
                                        <span className="font-mono font-semibold text-slate-900">
                                            {formatFactor(conversion.factor)}
                                        </span>
                                        <span className="ml-1 hidden text-xs text-slate-400 xl:inline">
                                            1 {conversion.from_unit?.name} ={' '}
                                            {formatFactor(conversion.factor)}{' '}
                                            {conversion.to_unit?.name}
                                        </span>
                                    </ListCell>
                                    <ListCell>
                                        <Badge variant="outline">
                                            {conversion.product_id
                                                ? 'Product-specific'
                                                : 'Company-wide'}
                                        </Badge>
                                    </ListCell>
                                    <ListCell>
                                        {conversion.product?.name ?? (
                                            <span className="text-slate-400">
                                                All products
                                            </span>
                                        )}
                                    </ListCell>
                                    <ListCell className="text-right">
                                        <DropdownMenu>
                                            <DropdownMenuTrigger asChild>
                                                <Button
                                                    variant="ghost"
                                                    size="icon"
                                                    aria-label={`Actions for conversion ${conversion.id}`}
                                                >
                                                    <MoreHorizontal className="size-4" />
                                                </Button>
                                            </DropdownMenuTrigger>
                                            <DropdownMenuContent align="end">
                                                <DropdownMenuLabel>
                                                    Conversion actions
                                                </DropdownMenuLabel>
                                                {canUpdate && (
                                                    <DropdownMenuItem asChild>
                                                        <Link
                                                            href={`/unit-conversions/${conversion.id}/edit`}
                                                        >
                                                            <Edit3 className="size-4" />
                                                            Edit conversion
                                                        </Link>
                                                    </DropdownMenuItem>
                                                )}
                                                {canDelete && (
                                                    <>
                                                        <DropdownMenuSeparator />
                                                        <DropdownMenuItem
                                                            onClick={() =>
                                                                setDeleteTarget(
                                                                    conversion,
                                                                )
                                                            }
                                                            className="text-red-600 focus:text-red-600"
                                                        >
                                                            <Trash2 className="size-4" />
                                                            Delete conversion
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
                    <span>
                        Showing {conversions.from ?? 0}–{conversions.to ?? 0} of{' '}
                        {conversions.total} conversions
                    </span>
                    <div className="flex items-center gap-1">
                        <Page
                            href={
                                conversions.current_page === 1
                                    ? null
                                    : pageHref(conversions.current_page - 1)
                            }
                            disabled={conversions.current_page === 1}
                            label="Previous page"
                        >
                            <ChevronLeft className="size-4" />
                        </Page>
                        {pageNumbers.map((page) => (
                            <Page
                                key={page}
                                href={pageHref(page)}
                                disabled={false}
                                active={page === conversions.current_page}
                                label={`Page ${page}`}
                            >
                                {page}
                            </Page>
                        ))}
                        <Page
                            href={
                                conversions.current_page ===
                                conversions.last_page
                                    ? null
                                    : pageHref(conversions.current_page + 1)
                            }
                            disabled={
                                conversions.current_page ===
                                    conversions.last_page ||
                                conversions.last_page === 0
                            }
                            label="Next page"
                        >
                            <ChevronRight className="size-4" />
                        </Page>
                    </div>
                </ListFooter>
            </ListCard>

            <Dialog
                open={deleteTarget !== null}
                onOpenChange={(open) => {
                    if (!open && !deleting) {
                        setDeleteTarget(null);
                    }
                }}
            >
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <div className="flex items-start gap-3">
                            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-600">
                                <TriangleAlert className="size-4" />
                            </span>
                            <div>
                                <DialogTitle>Delete Conversion?</DialogTitle>
                                <DialogDescription>
                                    Delete the rule “1{' '}
                                    {deleteTarget?.from_unit?.name} ={' '}
                                    {deleteTarget &&
                                        formatFactor(deleteTarget.factor)}{' '}
                                    {deleteTarget?.to_unit?.name}”? Historical
                                    quantities are never recalculated, but
                                    future conversions will no longer use this
                                    rule.
                                </DialogDescription>
                            </div>
                        </div>
                    </DialogHeader>
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            disabled={deleting}
                            onClick={() => setDeleteTarget(null)}
                        >
                            Cancel
                        </Button>
                        <Button
                            type="button"
                            variant="destructive"
                            disabled={deleting}
                            onClick={confirmDelete}
                        >
                            {deleting ? 'Deleting...' : 'Delete'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </main>
    );
}

function Select({
    label,
    value,
    onChange,
    options,
}: {
    label: string;
    value: string;
    onChange: (value: string) => void;
    options: string[][];
}) {
    return (
        <select
            aria-label={`Filter ${label}`}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            className="h-9 rounded-md border border-slate-200 bg-white px-3 text-sm"
        >
            <option value="">{label}</option>
            {options.map(([option, text]) => (
                <option key={option || label} value={option}>
                    {text}
                </option>
            ))}
        </select>
    );
}

function Page({
    href,
    disabled,
    active,
    label,
    children,
}: {
    href?: string | null;
    disabled: boolean;
    active?: boolean;
    label: string;
    children: React.ReactNode;
}) {
    return (
        <Button
            variant={active ? 'default' : 'outline'}
            size="icon"
            aria-label={label}
            aria-current={active ? 'page' : undefined}
            className={cn(
                'size-8',
                active && 'bg-[#1b5bb5] text-white hover:bg-[#164e96]',
            )}
            disabled={disabled || active}
            asChild={!disabled && !active}
        >
            {disabled || active || !href ? (
                <span>{children}</span>
            ) : (
                <Link href={href} preserveScroll>
                    {children}
                </Link>
            )}
        </Button>
    );
}

Index.layout = {
    breadcrumbs: [
        { title: 'Products', href: '/products' },
        { title: 'Units', href: '/units' },
        { title: 'Conversions', href: '/unit-conversions' },
    ] satisfies BreadcrumbItem[],
};
