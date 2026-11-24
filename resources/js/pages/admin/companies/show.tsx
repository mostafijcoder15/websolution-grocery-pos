import { Form, Link } from '@inertiajs/react';
import {
    ArrowLeft,
    Building2,
    CalendarDays,
    Clock3,
    ExternalLink,
    Globe2,
    Landmark,
    Mail,
    MapPin,
    Pencil,
    Phone,
    Plus,
    Star,
    Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { EmptyState } from '@/components/ui/empty-state';
import type { Company, CompanyDomain } from '@/types/company';
import type { BreadcrumbItem } from '@/types/navigation';

export default function Show({ company }: { company: Company }) {
    const address = company.address;

    return (
        <main className="flex flex-1 flex-col gap-6 p-4 sm:p-6">
            <header className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex min-w-0 items-center gap-4 sm:gap-5">
                    <CompanyHeaderMark
                        name={company.name}
                        logo={company.logo}
                    />
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                            {!company.logo && (
                                <h1 className="truncate text-2xl font-bold tracking-tight text-slate-900">
                                    {company.name}
                                </h1>
                            )}
                            <StatusBadge active={company.is_active} />
                            {company.logo && (
                                <h1 className="sr-only">{company.name}</h1>
                            )}
                        </div>
                        <p className="mt-1 truncate text-sm text-slate-500">
                            {company.legal_name || `/${company.slug}`}
                        </p>
                        <p className="mt-1 text-xs text-slate-400">
                            Company ID #{company.id} · /{company.slug}
                        </p>
                    </div>
                </div>
                <div className="flex shrink-0 gap-2">
                    <Button variant="outline" asChild>
                        <Link href="/admin/company">
                            <ArrowLeft className="size-4" />
                            Back
                        </Link>
                    </Button>
                    <Button asChild>
                        <Link href={`/admin/company/${company.id}/edit`}>
                            <Pencil className="size-4" />
                            Edit company
                        </Link>
                    </Button>
                </div>
            </header>

            <section className="grid gap-4 md:grid-cols-3">
                <Metric
                    icon={Globe2}
                    label="Domains"
                    value={String(company.domains?.length ?? 0)}
                    detail={
                        company.primary_domain?.[0]?.domain || 'Shared mode'
                    }
                />
                <Metric
                    icon={Landmark}
                    label="Currency"
                    value={company.currency}
                    detail="Company operating currency"
                />
                <Metric
                    icon={CalendarDays}
                    label="Created"
                    value={formatDate(company.created_at)}
                    detail="Company registration date"
                />
            </section>

            <div className="grid gap-6 xl:grid-cols-[minmax(0,1.45fr)_minmax(300px,0.75fr)]">
                <div className="grid gap-6">
                    <Card>
                        <CardHeader className="border-b border-slate-100 pb-5">
                            <CardTitle>Company overview</CardTitle>
                            <CardDescription>
                                Business identity and registration information.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="grid gap-x-8 gap-y-6 pt-6 sm:grid-cols-2">
                            <Info
                                icon={Building2}
                                label="Legal name"
                                value={company.legal_name}
                            />
                            <Info
                                icon={Landmark}
                                label="Registration number"
                                value={company.registration_number}
                            />
                            <Info label="Tax ID" value={company.tax_id} />
                            <Info
                                label="VAT number"
                                value={company.vat_number}
                            />
                            <Info
                                label="Company slug"
                                value={`/${company.slug}`}
                                mono
                            />
                            <Info
                                label="Status"
                                value={
                                    <StatusBadge active={company.is_active} />
                                }
                            />
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="border-b border-slate-100 pb-5">
                            <CardTitle>Contact information</CardTitle>
                            <CardDescription>
                                How customers and business partners can reach
                                this company.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="grid gap-6 pt-6 sm:grid-cols-2">
                            <Info
                                icon={Mail}
                                label="Email"
                                value={company.email}
                                link={
                                    company.email
                                        ? `mailto:${company.email}`
                                        : undefined
                                }
                            />
                            <Info
                                icon={Phone}
                                label="Primary phone"
                                value={company.phone}
                                link={
                                    company.phone
                                        ? `tel:${company.phone}`
                                        : undefined
                                }
                            />
                            <Info
                                icon={Phone}
                                label="Secondary phone"
                                value={company.phone_2}
                                link={
                                    company.phone_2
                                        ? `tel:${company.phone_2}`
                                        : undefined
                                }
                            />
                            <Info
                                icon={Globe2}
                                label="Website"
                                value={company.website}
                                link={company.website || undefined}
                                external
                            />
                        </CardContent>
                    </Card>

                    <DomainCard company={company} />
                </div>

                <aside className="grid content-start gap-6">
                    <Card>
                        <CardHeader className="border-b border-slate-100 pb-5">
                            <CardTitle>Address</CardTitle>
                            <CardDescription>
                                Registered business location.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="pt-6">
                            {address && Object.values(address).some(Boolean) ? (
                                <div className="flex gap-3 text-sm leading-6 text-slate-600">
                                    <MapPin className="mt-1 size-4 shrink-0 text-[#1e3a5f]" />
                                    <address className="not-italic">
                                        {address.address_line_1}
                                        <br />
                                        {address.address_line_2 && (
                                            <>
                                                {address.address_line_2}
                                                <br />
                                            </>
                                        )}
                                        {[
                                            address.city,
                                            address.state,
                                            address.postal_code,
                                        ]
                                            .filter(Boolean)
                                            .join(', ')}
                                        {address.country && (
                                            <>
                                                <br />
                                                {address.country}
                                            </>
                                        )}
                                    </address>
                                </div>
                            ) : (
                                <EmptyState
                                    icon={MapPin}
                                    title="No address added"
                                    description="Add the registered business location from the company edit page."
                                />
                            )}
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="border-b border-slate-100 pb-5">
                            <CardTitle>Regional settings</CardTitle>
                            <CardDescription>
                                Defaults used for this company’s operations.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="grid gap-5 pt-6">
                            <Info
                                icon={Clock3}
                                label="Timezone"
                                value={company.timezone}
                            />
                            <Info
                                icon={CalendarDays}
                                label="Date format"
                                value={company.date_format}
                                mono
                            />
                            <Info
                                label="Fiscal year starts"
                                value={monthName(
                                    company.fiscal_year_start_month,
                                )}
                            />
                        </CardContent>
                    </Card>
                </aside>
            </div>
        </main>
    );
}

function CompanyHeaderMark({
    name,
    logo,
}: {
    name: string;
    logo?: string | null;
}) {
    const [failed, setFailed] = useState(false);

    if (logo && !failed) {
        return (
            <div className="flex h-20 w-44 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-white p-3 shadow-xs sm:w-56">
                <img
                    src={`/media/${logo}`}
                    alt={`${name} logo`}
                    onError={() => setFailed(true)}
                    className="max-h-full w-full object-contain"
                />
            </div>
        );
    }

    const initials = name
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((word) => word[0])
        .join('')
        .toUpperCase();

    return (
        <div
            aria-hidden="true"
            className="flex size-20 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#1e3a5f] to-[#1b5bb5] text-2xl font-bold text-white shadow-sm ring-1 ring-[#16294a]/30"
        >
            {initials}
        </div>
    );
}

function Metric({
    icon: Icon,
    label,
    value,
    detail,
}: {
    icon: typeof Globe2;
    label: string;
    value: string;
    detail: string;
}) {
    return (
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-4 shadow-xs">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-[#1e3a5f]/10 text-[#1e3a5f]">
                <Icon className="size-4" />
            </div>
            <div className="min-w-0">
                <p className="text-xs font-semibold tracking-wide text-slate-400 uppercase">
                    {label}
                </p>
                <p className="mt-0.5 truncate text-sm font-semibold text-slate-900">
                    {value}
                </p>
                <p className="truncate text-xs text-slate-400">{detail}</p>
            </div>
        </div>
    );
}

function Info({
    icon: Icon,
    label,
    value,
    link,
    mono,
    external,
}: {
    icon?: typeof Mail;
    label: string;
    value: React.ReactNode;
    link?: string;
    mono?: boolean;
    external?: boolean;
}) {
    const content = value || (
        <span className="text-slate-400">Not provided</span>
    );
    return (
        <div className="min-w-0">
            <dt className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-400 uppercase">
                {Icon && <Icon className="size-3.5" />}
                {label}
            </dt>
            <dd
                className={`mt-1 text-sm break-words ${mono ? 'font-mono text-slate-600' : 'text-slate-700'}`}
            >
                {link && typeof value === 'string' ? (
                    <a
                        href={link}
                        target={external ? '_blank' : undefined}
                        rel={external ? 'noreferrer' : undefined}
                        className="inline-flex max-w-full items-center gap-1 text-[#1e3a5f] hover:underline"
                    >
                        {content}
                        {external && (
                            <ExternalLink className="size-3 shrink-0" />
                        )}
                    </a>
                ) : (
                    content
                )}
            </dd>
        </div>
    );
}

function DomainCard({ company }: { company: Company }) {
    return (
        <Card id="domains">
            <CardHeader className="flex flex-row items-start justify-between gap-4 border-b border-slate-100 pb-5">
                <div>
                    <CardTitle className="flex items-center gap-2">
                        <Globe2 className="size-4 text-[#1e3a5f]" />
                        Domains
                    </CardTitle>
                    <CardDescription>
                        Web addresses connected to this company.
                    </CardDescription>
                </div>
                <Button variant="outline" size="sm" asChild>
                    <a href="#add-domain">
                        <Plus className="size-4" />
                        Add domain
                    </a>
                </Button>
            </CardHeader>
            <CardContent className="pt-2">
                <div className="divide-y divide-slate-100">
                    {(company.domains ?? []).length === 0 ? (
                        <EmptyState
                            icon={Globe2}
                            title="No domains connected"
                            description="Add a website or subdomain to give this company a dedicated online address."
                            action={
                                <a
                                    href="#add-domain"
                                    className="inline-flex items-center gap-2 text-sm font-semibold text-[#1e3a5f] hover:underline"
                                >
                                    <Plus className="size-4" />
                                    Connect a domain
                                </a>
                            }
                        />
                    ) : (
                        (company.domains ?? []).map((domain) => (
                            <DomainRow
                                key={domain.id}
                                company={company}
                                domain={domain}
                            />
                        ))
                    )}
                </div>
                <div className="mt-5 rounded-xl border border-[#d9e3ee] bg-[#f6f9fc] p-4">
                    <div className="mb-4 flex items-start gap-3">
                        <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-[#1e3a5f]/10 text-[#1e3a5f]">
                            <Globe2 className="size-4" />
                        </div>
                        <div>
                            <h3 className="text-sm font-semibold text-slate-800">
                                Connect a domain
                            </h3>
                            <p className="mt-0.5 text-xs leading-5 text-slate-500">
                                Add a website or subdomain used to access this
                                company.
                            </p>
                        </div>
                    </div>
                    <Form
                        id="add-domain"
                        action={`/admin/company/${company.id}/domains`}
                        method="post"
                        options={{ preserveScroll: true }}
                        className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end"
                    >
                        <div className="grid gap-2">
                            <Label htmlFor="domain">Domain address</Label>
                            <Input
                                id="domain"
                                name="domain"
                                placeholder="pos.example.com"
                                className="border-slate-200 bg-white"
                            />
                            <p className="text-xs text-slate-400">
                                Examples: company.com, www.company.com,
                                pos.company.com
                            </p>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
                            <label className="flex items-center gap-2 text-sm text-slate-600">
                                <input
                                    type="checkbox"
                                    name="is_primary"
                                    value="1"
                                    className="size-4 rounded border-slate-300 text-[#1e3a5f] focus:ring-[#1e3a5f]"
                                />
                                Set as primary
                            </label>
                            <Button
                                type="submit"
                                className="bg-[#1b5bb5] text-white hover:bg-[#164e96]"
                            >
                                <Plus className="size-4" />
                                Add domain
                            </Button>
                        </div>
                    </Form>
                </div>
            </CardContent>
        </Card>
    );
}

function DomainRow({
    company,
    domain,
}: {
    company: Company;
    domain: CompanyDomain;
}) {
    return (
        <div className="flex flex-wrap items-center justify-between gap-3 py-4">
            <div className="flex min-w-0 items-center gap-3">
                <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500">
                    <Globe2 className="size-4" />
                </div>
                <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-800">
                        {domain.domain}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                        <Badge
                            variant={domain.is_active ? 'default' : 'secondary'}
                        >
                            {domain.is_active ? 'Active' : 'Inactive'}
                        </Badge>
                        {domain.is_primary && (
                            <Badge variant="outline">
                                <Star className="size-3" />
                                Primary
                            </Badge>
                        )}
                    </div>
                </div>
            </div>
            <div className="flex items-center gap-1">
                {!domain.is_primary && (
                    <Form
                        action={`/admin/company/${company.id}/domains/${domain.id}/primary`}
                        method="post"
                    >
                        <Button variant="ghost" size="sm">
                            Make primary
                        </Button>
                    </Form>
                )}
                <Form
                    action={`/admin/company/${company.id}/domains/${domain.id}`}
                    method="delete"
                >
                    <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Remove ${domain.domain}`}
                    >
                        <Trash2 className="size-4 text-red-500" />
                    </Button>
                </Form>
            </div>
        </div>
    );
}

function StatusBadge({ active }: { active: boolean }) {
    return (
        <Badge variant={active ? 'default' : 'secondary'}>
            {active ? 'Active' : 'Inactive'}
        </Badge>
    );
}

function formatDate(value: string) {
    return new Intl.DateTimeFormat('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
    }).format(new Date(value));
}

function monthName(month: number) {
    return new Intl.DateTimeFormat('en-US', { month: 'long' }).format(
        new Date(2000, month - 1, 1),
    );
}

Show.layout = {
    breadcrumbs: [
        { title: 'Companies', href: '/admin/company' },
        { title: 'Details', href: '#' },
    ] satisfies BreadcrumbItem[],
};
