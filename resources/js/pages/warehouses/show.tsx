import { Form, Link, router } from '@inertiajs/react';
import {
    AlertTriangle,
    ArrowLeft,
    Boxes,
    Building2,
    Edit3,
    MapPin,
    MoreHorizontal,
    Package,
    Pencil,
    Plus,
    Power,
    Star,
    Store,
    Thermometer,
    UserRound,
} from 'lucide-react';
import { useState } from 'react';
import { FormField } from '@/components/form-field';
import { InfoItem } from '@/components/form-controls';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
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
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import {
    ListBody,
    ListCard,
    ListCardHeader,
    ListCell,
    ListFooter,
    ListHead,
    ListHeadCell,
    ListRow,
    ListTable,
    StatusDot,
} from '@/components/ui/list-card';
import type {
    Warehouse,
    WarehouseInventorySummary,
    WarehouseLocation,
} from '@/types/warehouse';
import type { BreadcrumbItem } from '@/types/navigation';

const TYPE_LABELS: Record<string, string> = {
    store: 'Store',
    cold: 'Cold Storage',
    central: 'Central Warehouse',
};

const ZONE_LABELS: Record<string, string> = {
    ambient: 'Ambient',
    refrigerated: 'Refrigerated',
    frozen: 'Frozen',
};

function formatDateTime(value: string | null): string | null {
    if (!value) {
        return null;
    }
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
        return null;
    }
    return new Intl.DateTimeFormat('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
    }).format(date);
}

function formatQuantity(value: string | number): string {
    const amount = typeof value === 'number' ? value : Number(value);
    if (!Number.isFinite(amount)) {
        return '0';
    }
    return amount.toLocaleString('en-US', { maximumFractionDigits: 3 });
}

export default function Show({
    warehouse,
    inventory,
    canUpdate,
}: {
    warehouse: Warehouse;
    inventory: WarehouseInventorySummary;
    canUpdate: boolean;
}) {
    const [editing, setEditing] = useState<WarehouseLocation | null>(null);
    const [showStatusDialog, setShowStatusDialog] = useState(false);
    const [togglingStatus, setTogglingStatus] = useState(false);

    const scrollToLocationForm = (): void => {
        setEditing(null);
        requestAnimationFrame(() => {
            const form = document.getElementById('location-form');
            if (form) {
                form.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
            document.getElementById('location_code')?.focus({
                preventScroll: true,
            });
        });
    };

    const toggleStatus = (): void => {
        setTogglingStatus(true);
        router.patch(`/warehouses/${warehouse.id}/status`, undefined, {
            preserveScroll: true,
            onFinish: () => {
                setTogglingStatus(false);
                setShowStatusDialog(false);
            },
        });
    };

    const managerInitial = warehouse.manager?.name
        ?.split(/\s+/)
        .slice(0, 2)
        .map((word) => word[0])
        .join('')
        .toUpperCase();

    return (
        <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-4 p-4 sm:p-6">
            <header className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                    <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#1e3a5f]/10 text-[#1e3a5f]">
                        <Boxes className="size-5" />
                    </div>
                    <div className="min-w-0">
                        <p className="text-[11px] font-semibold tracking-[0.16em] text-slate-400 uppercase">
                            Warehouse Management
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2">
                            <h1 className="text-xl font-bold tracking-tight text-slate-900">
                                {warehouse.name}
                            </h1>
                            <code className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-xs font-semibold text-slate-600">
                                {warehouse.code}
                            </code>
                            <StatusDot
                                dotClassName={
                                    warehouse.is_active
                                        ? 'bg-emerald-500'
                                        : 'bg-slate-400'
                                }
                                textClassName={
                                    warehouse.is_active
                                        ? 'text-emerald-700'
                                        : 'text-slate-500'
                                }
                            >
                                {warehouse.is_active ? 'Active' : 'Inactive'}
                            </StatusDot>
                            {warehouse.is_default && (
                                <Badge variant="outline">
                                    <Star className="size-3" />
                                    Default
                                </Badge>
                            )}
                        </div>
                        <p className="mt-1 text-sm text-slate-500">
                            View warehouse configuration, assignment,
                            management and inventory operation information.
                        </p>
                    </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                    <Button variant="outline" size="sm" className="h-9" asChild>
                        <Link href="/warehouses">
                            <ArrowLeft className="size-4" />
                            Back to Warehouses
                        </Link>
                    </Button>
                    {canUpdate && (
                        <Button
                            size="sm"
                            className="h-9 bg-[#1e3a5f] text-white hover:bg-[#17304f]"
                            asChild
                        >
                            <Link href={`/warehouses/${warehouse.id}/edit`}>
                                <Pencil className="size-4" />
                                Edit Warehouse
                            </Link>
                        </Button>
                    )}
                    {canUpdate && (
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button
                                    variant="outline"
                                    size="icon"
                                    className="size-9"
                                    aria-label={`More actions for ${warehouse.name}`}
                                >
                                    <MoreHorizontal className="size-4" />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                                <DropdownMenuItem
                                    onClick={() => setShowStatusDialog(true)}
                                >
                                    <Power className="size-4" />
                                    {warehouse.is_active
                                        ? 'Deactivate'
                                        : 'Activate'}
                                </DropdownMenuItem>
                            </DropdownMenuContent>
                        </DropdownMenu>
                    )}
                </div>
            </header>

            <section
                aria-label="Warehouse summary"
                className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
            >
                <SummaryCard
                    icon={<Boxes className="size-4" />}
                    label="Warehouse Type"
                    value={
                        TYPE_LABELS[warehouse.type] ?? warehouse.type ?? '—'
                    }
                />
                <SummaryCard
                    icon={<Store className="size-4" />}
                    label="Branch"
                    value={warehouse.branch?.name ?? 'Unassigned'}
                />
                <SummaryCard
                    icon={<UserRound className="size-4" />}
                    label="Warehouse Manager"
                    value={warehouse.manager?.name ?? 'Unassigned'}
                />
                <SummaryCard
                    icon={<Power className="size-4" />}
                    label="Status"
                    value={
                        warehouse.is_active
                            ? warehouse.is_default
                                ? 'Active · Default'
                                : 'Active'
                            : 'Inactive'
                    }
                />
            </section>

            <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                <div className="grid min-w-0 gap-4">
                    <Card>
                        <CardHeader>
                            <CardTitle>Warehouse Overview</CardTitle>
                            <CardDescription>
                                General information and operating configuration
                                for this warehouse.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="grid gap-5 sm:grid-cols-2">
                            <InfoItem
                                label="Warehouse Name"
                                value={warehouse.name}
                            />
                            <InfoItem
                                label="Warehouse Code"
                                value={warehouse.code}
                                mono
                            />
                            <InfoItem
                                label="Warehouse Type"
                                value={
                                    TYPE_LABELS[warehouse.type] ??
                                    warehouse.type
                                }
                            />
                            <InfoItem
                                label="Status"
                                value={
                                    warehouse.is_active
                                        ? warehouse.is_default
                                            ? 'Active · Default'
                                            : 'Active'
                                        : 'Inactive'
                                }
                            />
                            <InfoItem
                                label="Storage Capacity"
                                value={
                                    warehouse.capacity
                                        ? formatQuantity(warehouse.capacity)
                                        : null
                                }
                            />
                            <InfoItem
                                label="Phone"
                                value={warehouse.phone}
                            />
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <Building2 className="size-4 text-[#1e3a5f]" />
                                Organization & Branch
                            </CardTitle>
                            <CardDescription>
                                Company and branch this warehouse belongs to.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="grid gap-5 sm:grid-cols-2">
                            <div className="grid gap-3">
                                <InfoItem
                                    label="Company"
                                    value={warehouse.company?.name}
                                    href={
                                        warehouse.company
                                            ? `/admin/company/${warehouse.company.id}`
                                            : undefined
                                    }
                                />
                                <InfoItem
                                    label="Company Code"
                                    value={warehouse.company?.slug}
                                    mono
                                />
                            </div>
                            <div className="grid gap-3">
                                <InfoItem
                                    label="Branch"
                                    value={warehouse.branch?.name}
                                    href={
                                        warehouse.branch
                                            ? `/admin/branches/${warehouse.branch.id}`
                                            : undefined
                                    }
                                />
                                <InfoItem
                                    label="Branch Code"
                                    value={warehouse.branch?.code}
                                    mono
                                />
                            </div>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <MapPin className="size-4 text-[#1e3a5f]" />
                                Location
                            </CardTitle>
                            <CardDescription>
                                Physical location of this warehouse.
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            {warehouse.address ? (
                                <InfoItem
                                    label="Warehouse Location"
                                    value={warehouse.address}
                                />
                            ) : (
                                <p className="text-sm text-slate-400">
                                    No location information available.
                                </p>
                            )}
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <Thermometer className="size-4 text-[#1e3a5f]" />
                                Storage Configuration
                            </CardTitle>
                            <CardDescription>
                                Temperature control and storage capacity.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="grid gap-5 sm:grid-cols-2">
                            <InfoItem
                                label="Temperature Zone"
                                value={
                                    ZONE_LABELS[warehouse.temperature_zone] ??
                                    warehouse.temperature_zone
                                }
                            />
                            <InfoItem
                                label="Storage Capacity"
                                value={
                                    warehouse.capacity
                                        ? formatQuantity(warehouse.capacity)
                                        : null
                                }
                            />
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <Package className="size-4 text-[#1e3a5f]" />
                                Inventory Summary
                            </CardTitle>
                            <CardDescription>
                                Live stock figures for this warehouse.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                            <Kpi
                                label="Products"
                                value={inventory.products.toLocaleString()}
                            />
                            <Kpi
                                label="Stock Units"
                                value={formatQuantity(inventory.stock_units)}
                            />
                            <Kpi
                                label="Low Stock"
                                value={inventory.low_stock.toLocaleString()}
                                tone={
                                    inventory.low_stock > 0
                                        ? 'text-amber-700'
                                        : undefined
                                }
                            />
                            <Kpi
                                label="Out of Stock"
                                value={inventory.out_of_stock.toLocaleString()}
                                tone={
                                    inventory.out_of_stock > 0
                                        ? 'text-red-700'
                                        : undefined
                                }
                            />
                        </CardContent>
                    </Card>

                    <ListCard>
                        <ListCardHeader
                            icon={MapPin}
                            eyebrow="Storage"
                            title="Warehouse Locations"
                            description="Zones, racks, shelves and bins inside this warehouse."
                            actions={
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    className="h-8"
                                    onClick={scrollToLocationForm}
                                >
                                    <Plus className="size-4" />
                                    Add location
                                </Button>
                            }
                        />
                        {(warehouse.locations ?? []).length === 0 ? (
                            <div className="p-4 sm:p-5">
                                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/60">
                                    <EmptyState
                                        icon={MapPin}
                                        title="No warehouse locations yet"
                                        description="Organize this warehouse into zones, racks, shelves and bins for faster picking and stock counts."
                                        action={
                                            <Button
                                                type="button"
                                                size="sm"
                                                className="bg-[#1e3a5f] text-white hover:bg-[#17304f]"
                                                onClick={scrollToLocationForm}
                                            >
                                                <Plus className="size-4" />
                                                Add first location
                                            </Button>
                                        }
                                    />
                                </div>
                            </div>
                        ) : (
                            <ListTable>
                                <ListHead>
                                    <ListHeadCell>Code</ListHeadCell>
                                    <ListHeadCell>Zone</ListHeadCell>
                                    <ListHeadCell>Aisle</ListHeadCell>
                                    <ListHeadCell>Rack</ListHeadCell>
                                    <ListHeadCell>Shelf</ListHeadCell>
                                    <ListHeadCell>Bin</ListHeadCell>
                                    <ListHeadCell>Capacity</ListHeadCell>
                                    <ListHeadCell>Status</ListHeadCell>
                                    <ListHeadCell className="text-right">
                                        Actions
                                    </ListHeadCell>
                                </ListHead>
                                <ListBody>
                                    {warehouse.locations?.map((location) => (
                                        <ListRow key={location.id}>
                                            <ListCell
                                                primary
                                                className="font-mono text-xs whitespace-nowrap"
                                            >
                                                {location.location_code}
                                            </ListCell>
                                            <ListCell>
                                                {location.zone || '-'}
                                            </ListCell>
                                            <ListCell>
                                                {location.aisle || '-'}
                                            </ListCell>
                                            <ListCell>
                                                {location.rack || '-'}
                                            </ListCell>
                                            <ListCell>
                                                {location.shelf || '-'}
                                            </ListCell>
                                            <ListCell>
                                                {location.bin || '-'}
                                            </ListCell>
                                            <ListCell>
                                                {location.capacity
                                                    ? formatQuantity(
                                                          location.capacity,
                                                      )
                                                    : '-'}
                                            </ListCell>
                                            <ListCell>
                                                <StatusDot
                                                    dotClassName={
                                                        location.is_active
                                                            ? 'bg-emerald-500'
                                                            : 'bg-slate-400'
                                                    }
                                                    textClassName={
                                                        location.is_active
                                                            ? 'text-emerald-700'
                                                            : 'text-slate-500'
                                                    }
                                                >
                                                    {location.is_active
                                                        ? 'Active'
                                                        : 'Inactive'}
                                                </StatusDot>
                                            </ListCell>
                                            <ListCell className="text-right">
                                                <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    onClick={() =>
                                                        setEditing(location)
                                                    }
                                                >
                                                    <Edit3 className="size-4" />
                                                    Edit
                                                </Button>
                                                <Form
                                                    action={`/warehouses/${warehouse.id}/locations/${location.id}/status`}
                                                    method="patch"
                                                    className="inline"
                                                >
                                                    <Button
                                                        variant="ghost"
                                                        size="sm"
                                                    >
                                                        {location.is_active
                                                            ? 'Deactivate'
                                                            : 'Activate'}
                                                    </Button>
                                                </Form>
                                            </ListCell>
                                        </ListRow>
                                    ))}
                                </ListBody>
                            </ListTable>
                        )}
                        <ListFooter>
                            <span>
                                {warehouse.locations?.length ?? 0} locations ·{' '}
                                {
                                    (warehouse.locations ?? []).filter(
                                        (location) => location.is_active,
                                    ).length
                                }{' '}
                                active
                            </span>
                            <span className="hidden sm:inline">
                                Location codes are unique within this warehouse.
                            </span>
                        </ListFooter>
                    </ListCard>

                    <Card id="location-form" className="scroll-mt-4">
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <MapPin className="size-4 text-[#1e3a5f]" />
                                {editing ? 'Edit location' : 'Add location'}
                            </CardTitle>
                            <CardDescription>
                                Location codes must be unique within this
                                warehouse.
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            <LocationForm
                                key={editing?.id ?? 'new'}
                                warehouseId={warehouse.id}
                                location={editing}
                                onCancel={() => setEditing(null)}
                            />
                        </CardContent>
                    </Card>
                </div>

                <aside className="grid min-w-0 gap-4">
                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <UserRound className="size-4 text-[#1e3a5f]" />
                                Warehouse Manager
                            </CardTitle>
                        </CardHeader>
                        <CardContent>
                            {warehouse.manager ? (
                                <div className="flex items-start gap-3">
                                    <div
                                        aria-hidden="true"
                                        className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-[#1e3a5f]/10 text-xs font-bold text-[#1e3a5f]"
                                    >
                                        {managerInitial ?? (
                                            <UserRound className="size-4" />
                                        )}
                                    </div>
                                    <div className="grid min-w-0 gap-3">
                                        <InfoItem
                                            label="Manager Name"
                                            value={warehouse.manager.name}
                                        />
                                        <InfoItem
                                            label="Email"
                                            value={warehouse.manager.email}
                                        />
                                        <InfoItem
                                            label="Phone"
                                            value={warehouse.manager.phone}
                                        />
                                    </div>
                                </div>
                            ) : (
                                <EmptyState
                                    icon={UserRound}
                                    title="No manager assigned"
                                    description="Assign a manager from the edit page."
                                    className="py-6"
                                />
                            )}
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle>Operational Status</CardTitle>
                        </CardHeader>
                        <CardContent className="grid gap-4">
                            <InfoItem
                                label="Status"
                                value={
                                    warehouse.is_active
                                        ? warehouse.is_default
                                            ? 'Active · Default'
                                            : 'Active'
                                        : 'Inactive'
                                }
                            />
                            <InfoItem
                                label="Created At"
                                value={formatDateTime(warehouse.created_at)}
                            />
                            <InfoItem
                                label="Updated At"
                                value={formatDateTime(warehouse.updated_at)}
                            />
                            <InfoItem
                                label="Last Stock Activity"
                                value={formatDateTime(
                                    inventory.last_activity_at,
                                )}
                            />
                        </CardContent>
                    </Card>
                </aside>
            </div>

            <Dialog open={showStatusDialog} onOpenChange={setShowStatusDialog}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <div className="flex items-start gap-3">
                            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
                                <AlertTriangle className="size-4" />
                            </span>
                            <div>
                                <DialogTitle>
                                    {warehouse.is_active
                                        ? 'Deactivate Warehouse?'
                                        : 'Activate Warehouse?'}
                                </DialogTitle>
                                <DialogDescription>
                                    {warehouse.is_active
                                        ? 'Inactive warehouses cannot be used for normal inventory operations.'
                                        : 'Activate this warehouse for normal inventory operations?'}
                                </DialogDescription>
                            </div>
                        </div>
                    </DialogHeader>
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            disabled={togglingStatus}
                            onClick={() => setShowStatusDialog(false)}
                        >
                            Cancel
                        </Button>
                        <Button
                            type="button"
                            disabled={togglingStatus}
                            onClick={toggleStatus}
                            className="bg-[#1e3a5f] text-white hover:bg-[#17304f]"
                        >
                            {togglingStatus
                                ? 'Please wait...'
                                : warehouse.is_active
                                  ? 'Deactivate'
                                  : 'Activate'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </main>
    );
}

function SummaryCard({
    icon,
    label,
    value,
}: {
    icon: React.ReactNode;
    label: string;
    value: string;
}) {
    return (
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-[#1e3a5f]/10 text-[#1e3a5f]">
                {icon}
            </span>
            <span className="min-w-0">
                <span className="block text-xs text-slate-500">{label}</span>
                <span className="block truncate text-sm font-semibold text-slate-900">
                    {value}
                </span>
            </span>
        </div>
    );
}

function Kpi({
    label,
    value,
    tone,
}: {
    label: string;
    value: string;
    tone?: string;
}) {
    return (
        <div className="rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2.5">
            <p className="text-xs text-slate-500">{label}</p>
            <p
                className={`mt-0.5 text-lg font-bold tracking-tight ${tone ?? 'text-slate-900'}`}
            >
                {value}
            </p>
        </div>
    );
}

function LocationForm({
    warehouseId,
    location,
    onCancel,
}: {
    warehouseId: number;
    location: WarehouseLocation | null;
    onCancel: () => void;
}) {
    const action = location
        ? `/warehouses/${warehouseId}/locations/${location.id}`
        : `/warehouses/${warehouseId}/locations`;
    return (
        <Form
            action={action}
            method={location ? 'patch' : 'post'}
            options={{ preserveScroll: true }}
            className="grid gap-3"
        >
            {({ processing, errors }) => (
                <>
                    <div className="grid gap-3 sm:grid-cols-2">
                        <FormField
                            id="location_code"
                            label="Location Code"
                            required
                            error={errors.location_code as string | undefined}
                        >
                            <Input
                                id="location_code"
                                name="location_code"
                                defaultValue={location?.location_code}
                                placeholder="e.g. A-01"
                                spellCheck={false}
                                autoComplete="off"
                                aria-invalid={!!errors.location_code}
                                className="h-9 font-mono"
                            />
                        </FormField>
                        <FormField
                            id="location_capacity"
                            label="Capacity"
                            error={errors.capacity as string | undefined}
                        >
                            <Input
                                id="location_capacity"
                                name="capacity"
                                type="number"
                                min="0"
                                step="0.001"
                                defaultValue={location?.capacity ?? undefined}
                                placeholder="Optional"
                                inputMode="decimal"
                                aria-invalid={!!errors.capacity}
                                className="h-9"
                            />
                        </FormField>
                    </div>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                        {(
                            [
                                ['zone', 'Zone'],
                                ['aisle', 'Aisle'],
                                ['rack', 'Rack'],
                                ['shelf', 'Shelf'],
                                ['bin', 'Bin'],
                            ] as const
                        ).map(([field, label]) => (
                            <FormField
                                key={field}
                                id={`location_${field}`}
                                label={label}
                            >
                                <Input
                                    id={`location_${field}`}
                                    name={field}
                                    defaultValue={
                                        location?.[field] ?? undefined
                                    }
                                    placeholder="Optional"
                                    autoComplete="off"
                                    className="h-9"
                                />
                            </FormField>
                        ))}
                    </div>
                    <label
                        htmlFor="location_is_active"
                        className="flex items-center gap-2 text-sm text-slate-700"
                    >
                        <input
                            id="location_is_active"
                            type="checkbox"
                            name="is_active"
                            value="1"
                            defaultChecked={location?.is_active ?? true}
                            className="size-4 rounded border-slate-300 text-[#1e3a5f]"
                        />
                        Active location
                    </label>
                    <div className="flex justify-end gap-2">
                        {location && (
                            <Button
                                type="button"
                                variant="ghost"
                                onClick={onCancel}
                            >
                                Cancel
                            </Button>
                        )}
                        <Button
                            type="submit"
                            disabled={processing}
                            className="h-9 bg-[#1e3a5f] text-white hover:bg-[#17304f]"
                        >
                            <Plus className="size-4" />
                            {location ? 'Update location' : 'Add location'}
                        </Button>
                    </div>
                </>
            )}
        </Form>
    );
}

Show.layout = {
    breadcrumbs: [
        { title: 'Warehouses', href: '/warehouses' },
        { title: 'Warehouse Details', href: '#' },
    ] satisfies BreadcrumbItem[],
};
