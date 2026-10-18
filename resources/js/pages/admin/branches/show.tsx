import { Link } from '@inertiajs/react';
import { ArrowLeft, Clock3, MapPin, Pencil, Star, Store } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import type { Branch } from '@/types/branch';
import type { BreadcrumbItem } from '@/types/navigation';
const days = [
    'monday',
    'tuesday',
    'wednesday',
    'thursday',
    'friday',
    'saturday',
    'sunday',
];
const labels: Record<string, string> = {
    monday: 'Monday',
    tuesday: 'Tuesday',
    wednesday: 'Wednesday',
    thursday: 'Thursday',
    friday: 'Friday',
    saturday: 'Saturday',
    sunday: 'Sunday',
};
export default function Show({ branch }: { branch: Branch }) {
    return (
        <main className="flex flex-1 flex-col gap-6 p-4 sm:p-6">
            <header className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                    <div className="flex size-14 items-center justify-center rounded-xl bg-[#1e3a5f]/10 text-[#1e3a5f]">
                        <Store className="size-7" />
                    </div>
                    <div>
                        <div className="flex flex-wrap items-center gap-2">
                            <h1 className="text-2xl font-bold text-slate-900">
                                {branch.name}
                            </h1>
                            <Badge
                                variant={
                                    branch.is_active ? 'default' : 'secondary'
                                }
                            >
                                {branch.is_active ? 'Active' : 'Inactive'}
                            </Badge>
                            {branch.is_main && (
                                <Badge variant="outline">
                                    <Star className="size-3" />
                                    Main branch
                                </Badge>
                            )}
                        </div>
                        <p className="mt-1 text-sm text-slate-500">
                            {branch.company?.name} · <code>{branch.code}</code>
                        </p>
                    </div>
                </div>
                <div className="flex gap-2">
                    <Button variant="outline" asChild>
                        <Link href="/admin/branches">
                            <ArrowLeft className="size-4" />
                            Back
                        </Link>
                    </Button>
                    <Button asChild>
                        <Link href={`/admin/branches/${branch.id}/edit`}>
                            <Pencil className="size-4" />
                            Edit branch
                        </Link>
                    </Button>
                </div>
            </header>
            <div className="grid gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(300px,0.8fr)]">
                <div className="grid gap-6">
                    <Card>
                        <CardHeader>
                            <CardTitle>Branch information</CardTitle>
                            <CardDescription>
                                Identity, manager and contact information.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="grid gap-6 sm:grid-cols-2">
                            <Info label="Branch name" value={branch.name} />
                            <Info
                                label="Branch code"
                                value={branch.code}
                                mono
                            />
                            <Info
                                label="Manager"
                                value={branch.manager?.name}
                            />
                            <Info
                                label="Phone"
                                value={branch.phone}
                                link={
                                    branch.phone
                                        ? `tel:${branch.phone}`
                                        : undefined
                                }
                            />
                            <Info
                                label="Tax registration number"
                                value={branch.tax_registration_number}
                            />
                            <Info label="Address" value={branch.address} />
                        </CardContent>
                    </Card>
                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <Clock3 className="size-4 text-[#1e3a5f]" />
                                Opening hours
                            </CardTitle>
                            <CardDescription>
                                Configured weekly operating schedule.
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            {branch.opening_hours &&
                            Object.keys(branch.opening_hours).length > 0 ? (
                                <div className="divide-y divide-slate-100">
                                    {days.map((day) => {
                                        const hours =
                                            branch.opening_hours?.[day];
                                        return (
                                            <div
                                                key={day}
                                                className="flex justify-between py-3 text-sm"
                                            >
                                                <span className="font-medium text-slate-700">
                                                    {labels[day]}
                                                </span>
                                                <span className="text-slate-500">
                                                    {hours?.is_open &&
                                                    hours.open &&
                                                    hours.close
                                                        ? `${hours.open} - ${hours.close}`
                                                        : 'Closed'}
                                                </span>
                                            </div>
                                        );
                                    })}
                                </div>
                            ) : (
                                <EmptyState
                                    icon={Clock3}
                                    title="No opening hours"
                                    description="Add a weekly schedule from the edit page."
                                />
                            )}
                        </CardContent>
                    </Card>
                </div>
                <aside>
                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <MapPin className="size-4 text-[#1e3a5f]" />
                                Location
                            </CardTitle>
                            <CardDescription>
                                Optional GPS coordinates for this branch.
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            {branch.latitude !== null ||
                            branch.longitude !== null ? (
                                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-1">
                                    <Info
                                        label="Latitude"
                                        value={branch.latitude}
                                        mono
                                    />
                                    <Info
                                        label="Longitude"
                                        value={branch.longitude}
                                        mono
                                    />
                                </div>
                            ) : (
                                <EmptyState
                                    icon={MapPin}
                                    title="No coordinates"
                                    description="GPS coordinates are optional and can be added when available."
                                />
                            )}
                        </CardContent>
                    </Card>
                </aside>
            </div>
        </main>
    );
}
function Info({
    label,
    value,
    link,
    mono,
}: {
    label: string;
    value?: string | null;
    link?: string;
    mono?: boolean;
}) {
    return (
        <div>
            <p className="text-xs font-semibold tracking-wide text-slate-400 uppercase">
                {label}
            </p>
            <p
                className={`mt-1 text-sm break-words ${mono ? 'font-mono text-slate-600' : 'text-slate-700'}`}
            >
                {value ? (
                    link ? (
                        <a
                            href={link}
                            className="text-[#1e3a5f] hover:underline"
                        >
                            {value}
                        </a>
                    ) : (
                        value
                    )
                ) : (
                    <span className="text-slate-400">Not provided</span>
                )}
            </p>
        </div>
    );
}
Show.layout = {
    breadcrumbs: [
        { title: 'Branches', href: '/admin/branches' },
        { title: 'Details', href: '#' },
    ] satisfies BreadcrumbItem[],
};
