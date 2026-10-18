import { LoyaltyProgramForm } from '@/components/loyalty-program-form';
import type { LoyaltyCompany } from '@/types/loyalty';
import type { BreadcrumbItem } from '@/types/navigation';

export default function Create({
    companies,
    companyId,
    companyName,
}: {
    companies: LoyaltyCompany[];
    companyId: number | null;
    companyName: string | null;
}) {
    return (
        <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col p-4 sm:p-6">
            <LoyaltyProgramForm
                program={null}
                companies={companies}
                companyId={companyId}
                companyName={companyName}
                isEdit={false}
            />
        </main>
    );
}

Create.layout = {
    breadcrumbs: [
        { title: 'Marketing', href: '/loyalty' },
        { title: 'Loyalty', href: '/loyalty' },
        { title: 'Add Program', href: '#' },
    ] satisfies BreadcrumbItem[],
};
