import { Link, router } from "@inertiajs/react";
import {
    AlertTriangle,
    ArrowLeft,
    Boxes,
    Building2,
    Clock,
    MoreHorizontal,
    Pencil,
    Power,
    Star,
    UserRound,
} from "lucide-react";
import type { ReactNode } from "react";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from "@/components/ui/card";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import type { Warehouse, WarehouseInventorySummary } from "@/types/warehouse";
import type { BreadcrumbItem } from "@/types/navigation";

const TYPE_LABELS: Record<string, string> = {
    store: "Store",
    cold: "Cold Storage",
    central: "Central Warehouse",
};

function formatDateTime(value: string | null): string | null {
    if (!value) {
        return null;
    }
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
        return null;
    }
    return new Intl.DateTimeFormat("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
    }).format(date);
}

function formatQuantity(value: string | number): string {
    const amount = typeof value === "number" ? value : Number(value);
    if (!Number.isFinite(amount)) {
        return "0";
    }
    return amount.toLocaleString("en-US", { maximumFractionDigits: 3 });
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
    const [showStatusDialog, setShowStatusDialog] = useState(false);
    const [togglingStatus, setTogglingStatus] = useState(false);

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

    const statusLabel = warehouse.is_active ? "Active" : "Inactive";
    const typeLabel = TYPE_LABELS[warehouse.type] ?? warehouse.type;

    return (
        <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 p-4 sm:p-6">
            <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex min-w-0 items-start gap-4">
                    <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-[#1e3a5f]/10 text-[#1e3a5f]">
                        <Boxes className="size-6" />
                    </div>
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                                {warehouse.name}
                            </h1>
                            <Badge
                                variant="outline"
                                className={
                                    warehouse.is_active
                                        ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                        : "border-slate-200 bg-slate-100 text-slate-600"
                                }
                            >
                                <span
                                    aria-hidden="true"
                                    className={`size-1.5 rounded-full ${warehouse.is_active ? "bg-emerald-500" : "bg-slate-400"}`}
                                />
                                {statusLabel}
                            </Badge>
                            {warehouse.is_default && (
                                <Badge variant="outline">
                                    <Star className="size-3" />
                                    Default
                                </Badge>
                            )}
                        </div>
                        <p className="mt-1 flex flex-wrap items-center gap-x-2 text-sm text-slate-500">
                            <span className="font-mono font-semibold text-slate-700">
                                {warehouse.code}
                            </span>
                            <span aria-hidden="true">•</span>
                            <span>{typeLabel}</span>
                            <span aria-hidden="true">•</span>
                            <span>{warehouse.branch?.name ?? "No branch"}</span>
                        </p>
                    </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                    <Button variant="outline" size="sm" className="h-9" asChild>
                        <Link href="/warehouses">
                            <ArrowLeft className="size-4" />
                            Back
                        </Link>
                    </Button>
                    {canUpdate && (
                        <Button
                            size="sm"
                            className="h-9 bg-[#1b5bb5] text-white hover:bg-[#164e96]"
                            asChild
                        >
                            <Link href={`/warehouses/${warehouse.id}/edit`}>
                                <Pencil className="size-4" />
                                Edit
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
                                        ? "Deactivate"
                                        : "Activate"}
                                </DropdownMenuItem>
                            </DropdownMenuContent>
                        </DropdownMenu>
                    )}
                </div>
            </header>

            <section
                aria-label="Inventory summary"
                className="grid grid-cols-2 gap-3 lg:grid-cols-4"
            >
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
                        inventory.low_stock > 0 ? "text-amber-700" : undefined
                    }
                />
                <Kpi
                    label="Out of Stock"
                    value={inventory.out_of_stock.toLocaleString()}
                    tone={
                        inventory.out_of_stock > 0 ? "text-red-700" : undefined
                    }
                />
            </section>

            <div className="grid items-stretch gap-6 md:grid-cols-2">
                <SectionCard
                    icon={<Boxes className="size-4" />}
                    title="General Information"
                    description="Identity and contact details of this warehouse."
                >
                    <dl className="grid flex-1 gap-x-8 gap-y-5 sm:grid-cols-2">
                        <Detail label="Warehouse Name">{warehouse.name}</Detail>
                        <Detail label="Warehouse Code" mono>
                            {warehouse.code}
                        </Detail>
                        <Detail label="Type">{typeLabel}</Detail>
                        <Detail label="Phone">{warehouse.phone}</Detail>
                        <Detail label="Address" className="sm:col-span-2">
                            {warehouse.address}
                        </Detail>
                    </dl>
                </SectionCard>

                <SectionCard
                    icon={<UserRound className="size-4" />}
                    title="Manager"
                    description="Person responsible for this warehouse."
                >
                    {warehouse.manager ? (
                        <dl className="grid flex-1 gap-5 sm:grid-cols-2">
                            <Detail label="Name">
                                {warehouse.manager.name}
                            </Detail>
                            <Detail label="Phone">
                                {warehouse.manager.phone}
                            </Detail>
                            <Detail label="Email" className="sm:col-span-2">
                                {warehouse.manager.email}
                            </Detail>
                        </dl>
                    ) : (
                        <EmptyState
                            icon={UserRound}
                            title="No manager assigned"
                            description="Assign a manager from the edit page."
                            className="py-6"
                        />
                    )}
                </SectionCard>

                <SectionCard
                    icon={<Building2 className="size-4" />}
                    title="Organization"
                    description="Company and branch this warehouse belongs to."
                >
                    <dl className="grid flex-1 gap-x-8 gap-y-5 sm:grid-cols-2">
                        <Detail
                            label="Company"
                            href={
                                warehouse.company
                                    ? `/admin/company/${warehouse.company.id}`
                                    : undefined
                            }
                        >
                            {warehouse.company?.name}
                        </Detail>
                        <Detail
                            label="Branch"
                            href={
                                warehouse.branch
                                    ? `/admin/branches/${warehouse.branch.id}`
                                    : undefined
                            }
                        >
                            {warehouse.branch?.name}
                        </Detail>
                        <Detail label="Branch Code" mono>
                            {warehouse.branch?.code}
                        </Detail>
                    </dl>
                </SectionCard>

                <SectionCard
                    icon={<Clock className="size-4" />}
                    title="Record"
                    description="Creation and activity history."
                >
                    <dl className="grid flex-1 gap-x-8 gap-y-5 sm:grid-cols-2">
                        <Detail label="Created">
                            {formatDateTime(warehouse.created_at)}
                        </Detail>
                        <Detail label="Last Updated">
                            {formatDateTime(warehouse.updated_at)}
                        </Detail>
                        <Detail
                            label="Last Stock Activity"
                            className="sm:col-span-2"
                        >
                            {formatDateTime(inventory.last_activity_at)}
                        </Detail>
                    </dl>
                </SectionCard>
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
                                        ? "Deactivate Warehouse?"
                                        : "Activate Warehouse?"}
                                </DialogTitle>
                                <DialogDescription>
                                    {warehouse.is_active
                                        ? "Inactive warehouses cannot be used for normal inventory operations."
                                        : "Activate this warehouse for normal inventory operations?"}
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
                            className="bg-[#1b5bb5] text-white hover:bg-[#164e96]"
                        >
                            {togglingStatus
                                ? "Please wait..."
                                : warehouse.is_active
                                  ? "Deactivate"
                                  : "Activate"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </main>
    );
}

function SectionCard({
    icon,
    title,
    description,
    children,
}: {
    icon: ReactNode;
    title: string;
    description: string;
    children: ReactNode;
}) {
    return (
        <Card className="h-full">
            <CardHeader className="flex-row items-start gap-3 border-b border-slate-100 pb-4">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-[#1e3a5f]/10 text-[#1e3a5f]">
                    {icon}
                </span>
                <div className="min-w-0">
                    <CardTitle>{title}</CardTitle>
                    <CardDescription>{description}</CardDescription>
                </div>
            </CardHeader>
            <CardContent className="flex flex-1 flex-col pt-5">
                {children}
            </CardContent>
        </Card>
    );
}

function Detail({
    label,
    children,
    mono = false,
    href,
    className,
}: {
    label: string;
    children?: ReactNode;
    mono?: boolean;
    href?: string;
    className?: string;
}) {
    const hasValue =
        children !== undefined && children !== null && children !== "";
    const value = hasValue ? children : "—";

    return (
        <div className={`min-w-0 ${className ?? ""}`}>
            <dt className="text-xs font-medium tracking-wide text-slate-500 uppercase">
                {label}
            </dt>
            <dd
                className={`mt-1 text-sm break-words text-slate-900 ${mono ? "font-mono" : ""} ${hasValue ? "" : "text-slate-400"}`}
            >
                {href && hasValue ? (
                    <Link
                        href={href}
                        className="text-[#1b5bb5] hover:underline"
                    >
                        {value}
                    </Link>
                ) : (
                    value
                )}
            </dd>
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
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
            <p className="text-xs font-medium text-slate-500">{label}</p>
            <p
                className={`mt-1 text-xl font-bold tracking-tight ${tone ?? "text-slate-900"}`}
            >
                {value}
            </p>
        </div>
    );
}

Show.layout = {
    breadcrumbs: [
        { title: "Warehouses", href: "/warehouses" },
        { title: "Warehouse Details", href: "#" },
    ] satisfies BreadcrumbItem[],
};
