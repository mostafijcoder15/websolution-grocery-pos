import { LoyaltyProgramForm } from '@/components/loyalty-program-form';
import type { LoyaltyCompany, LoyaltyProgram } from '@/types/loyalty';
import type { BreadcrumbItem } from '@/types/navigation';

export default function Edit({
    program,
    companies,
    companyName,
}: {
    program: LoyaltyProgram;
    companies: LoyaltyCompany[];
    companyName: string | null;
}) {
    return (
        <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col p-4 sm:p-6">
            <LoyaltyProgramForm
                program={program}
                companies={companies}
                companyId={program.company_id}
                companyName={companyName}
                isEdit={true}
            />
        </main>
    );
}

Edit.layout = {
    breadcrumbs: [
        { title: 'Marketing', href: '/loyalty' },
        { title: 'Loyalty', href: '/loyalty' },
        { title: 'Edit Program', href: '#' },
    ] satisfies BreadcrumbItem[],
};
