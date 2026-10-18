import { Link } from '@inertiajs/react';
import { ArrowLeft } from 'lucide-react';
import { InfoItem } from '@/components/form-controls';
import { Button } from '@/components/ui/button';
import type { AuditLog } from '@/types/audit-log';
import type { BreadcrumbItem } from '@/types/navigation';

function pretty(value: unknown): string {
    if (value === null || value === undefined) {
        return '—';
    }
    if (typeof value === 'object') {
        const entries = Object.entries(value as Record<string, unknown>);
        if (entries.length === 0) {
            return '—';
        }
        return entries
            .map(([key, val]) => `${key}: ${formatScalar(val)}`)
            .join('\n');
    }
    return formatScalar(value);
}

function formatScalar(value: unknown): string {
    if (value === null || value === undefined) {
        return '—';
    }
    switch (typeof value) {
        case 'string':
            return value;
        case 'number':
        case 'boolean':
        case 'bigint':
            return value.toString();
        default:
            return JSON.stringify(value) ?? '—';
    }
}

function changedKeys(log: AuditLog): string[] {
    const oldKeys = Object.keys(log.old_data ?? {});
    const newKeys = Object.keys(log.new_data ?? {});
    return [...new Set([...oldKeys, ...newKeys])];
}

export default function Show({ log }: { log: AuditLog }) {
    const keys = changedKeys(log);

    return (
        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-4 p-4 sm:p-6">
            <header className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                    <p className="text-[11px] font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Management · Entry #{log.id}
                    </p>
                    <h1 className="mt-1 text-xl font-bold tracking-tight text-slate-900">
                        {log.action}
                    </h1>
                    <p className="mt-1 font-mono text-sm text-slate-500">
                        {log.entity_type}
                        {log.entity_id !== null && ` #${log.entity_id}`} ·{' '}
                        {String(log.created_at).slice(0, 16).replace('T', ' ')}
                    </p>
                </div>
                <Button variant="outline" size="sm" className="h-9" asChild>
                    <Link href="/admin/audit-logs">
                        <ArrowLeft className="size-4" />
                        Back to Audit Logs
                    </Link>
                </Button>
            </header>

            <section className="grid gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:grid-cols-2 sm:p-6">
                <InfoItem label="User" value={log.user?.name} />
                <InfoItem label="Branch" value={log.branch?.name} />
                <InfoItem label="Company" value={log.company?.name} />
                <InfoItem label="IP Address" value={log.ip_address} mono />
                <div className="sm:col-span-2">
                    <InfoItem label="User Agent" value={log.user_agent} mono />
                </div>
            </section>

            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
                <div className="border-b border-slate-100 px-5 py-3">
                    <h2 className="text-sm font-semibold text-slate-900">
                        Before → After
                    </h2>
                </div>
                {keys.length === 0 ? (
                    <p className="px-5 py-8 text-center text-sm text-slate-500">
                        No field-level changes recorded for this entry.
                    </p>
                ) : (
                    <dl>
                        {keys.map((key) => {
                            const before = (
                                log.old_data as Record<string, unknown> | null
                            )?.[key];
                            const after = (
                                log.new_data as Record<string, unknown> | null
                            )?.[key];
                            const changed =
                                JSON.stringify(before) !==
                                JSON.stringify(after);
                            return (
                                <div
                                    key={key}
                                    className="grid gap-2 border-b border-slate-100 px-5 py-3 last:border-0 sm:grid-cols-[180px_1fr_1fr] sm:gap-4"
                                >
                                    <dt className="font-mono text-xs font-semibold text-slate-500">
                                        {key}
                                    </dt>
                                    <dd
                                        className={`rounded-md px-2 py-1 font-mono text-xs break-words whitespace-pre-wrap ${changed ? 'bg-red-50 text-red-800' : 'bg-slate-50 text-slate-500'}`}
                                    >
                                        {pretty(before)}
                                    </dd>
                                    <dd
                                        className={`rounded-md px-2 py-1 font-mono text-xs break-words whitespace-pre-wrap ${changed ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-50 text-slate-500'}`}
                                    >
                                        {pretty(after)}
                                    </dd>
                                </div>
                            );
                        })}
                    </dl>
                )}
            </section>
        </main>
    );
}

Show.layout = {
    breadcrumbs: [
        { title: 'Management', href: '/admin/company' },
        { title: 'Audit Logs', href: '/admin/audit-logs' },
        { title: 'Entry Details', href: '#' },
    ] satisfies BreadcrumbItem[],
};
