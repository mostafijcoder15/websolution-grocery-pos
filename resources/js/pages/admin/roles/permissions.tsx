import { Link } from '@inertiajs/react';
import { ArrowLeft, Check, Search, ShieldCheck, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import type { PermissionBrowserGroup } from '@/types/role';
import type { BreadcrumbItem } from '@/types/navigation';

export default function Permissions({
    groups,
    total,
}: {
    groups: PermissionBrowserGroup[];
    total: number;
}) {
    const [query, setQuery] = useState('');

    const filtered = useMemo(
        () =>
            groups
                .map((group) => ({
                    ...group,
                    permissions: group.permissions.filter(
                        (permission) =>
                            query.trim() === '' ||
                            permission.name
                                .toLowerCase()
                                .includes(query.trim().toLowerCase()) ||
                            permission.slug
                                .toLowerCase()
                                .includes(query.trim().toLowerCase()) ||
                            group.label
                                .toLowerCase()
                                .includes(query.trim().toLowerCase()),
                    ),
                }))
                .filter((group) => group.permissions.length > 0),
        [groups, query],
    );

    return (
        <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div>
                    <p className="text-xs font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Management
                    </p>
                    <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
                        Permission Catalog
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        {total} system permissions grouped by business module.
                        Permissions are assigned to roles, never edited
                        directly.
                    </p>
                </div>
                <Button variant="outline" asChild>
                    <Link href="/admin/roles">
                        <ArrowLeft className="size-4" />
                        Back to Roles
                    </Link>
                </Button>
            </header>

            <div className="relative max-w-md">
                <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-slate-400" />
                <Input
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Search permissions..."
                    aria-label="Search permissions"
                    className="h-9 bg-white pr-9 pl-9"
                />
                {query && (
                    <button
                        type="button"
                        onClick={() => setQuery('')}
                        aria-label="Clear search"
                        className="absolute top-2 right-3 text-slate-400 hover:text-slate-600"
                    >
                        <X className="size-4" />
                    </button>
                )}
            </div>

            {filtered.length === 0 ? (
                <Card className="shadow-sm">
                    <CardContent>
                        <EmptyState
                            icon={ShieldCheck}
                            title="No permissions found"
                            description="Try a different search term."
                        />
                    </CardContent>
                </Card>
            ) : (
                <div className="grid items-start gap-4 lg:grid-cols-2">
                    {filtered.map((group) => (
                        <Card key={group.group} className="shadow-sm">
                            <CardHeader className="pb-3">
                                <div className="flex items-center justify-between gap-2">
                                    <CardTitle className="text-[15px]">
                                        {group.label}
                                    </CardTitle>
                                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600 tabular-nums">
                                        {group.permissions.length}
                                    </span>
                                </div>
                                <CardDescription className="sr-only">
                                    {group.label} permissions
                                </CardDescription>
                            </CardHeader>
                            <CardContent className="grid gap-px overflow-hidden rounded-lg border border-slate-200 bg-slate-100 p-0">
                                {group.permissions.map((permission) => (
                                    <div
                                        key={permission.slug}
                                        className="flex items-start gap-2.5 bg-white px-3 py-2"
                                    >
                                        <span
                                            aria-hidden="true"
                                            className="mt-0.5 flex size-4.5 shrink-0 items-center justify-center rounded border border-[#1e3a5f]/30 bg-[#1e3a5f]/[0.06] text-[#1e3a5f]"
                                        >
                                            <Check className="size-3.5" />
                                        </span>
                                        <span className="min-w-0 flex-1">
                                            <span className="block truncate text-sm font-medium text-slate-800">
                                                {permission.name}
                                            </span>
                                            <span className="block truncate font-mono text-[11px] text-slate-400">
                                                {permission.slug}
                                            </span>
                                            <span className="mt-0.5 block text-xs leading-5 text-slate-500">
                                                {permission.description}
                                            </span>
                                        </span>
                                        <span
                                            title={`Used by ${permission.roles_count} role(s)`}
                                            className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 tabular-nums"
                                        >
                                            {permission.roles_count} role
                                            {permission.roles_count === 1
                                                ? ''
                                                : 's'}
                                        </span>
                                    </div>
                                ))}
                            </CardContent>
                        </Card>
                    ))}
                </div>
            )}
        </main>
    );
}

Permissions.layout = {
    breadcrumbs: [
        { title: 'Roles & Permissions', href: '/admin/roles' },
        { title: 'Permissions', href: '/admin/roles/permissions' },
    ] satisfies BreadcrumbItem[],
};
