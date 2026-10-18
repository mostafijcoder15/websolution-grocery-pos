<?php

namespace App\Http\Controllers;

use App\Http\Requests\Company\StoreCompanyDomainRequest;
use App\Http\Requests\Company\StoreCompanyRequest;
use App\Http\Requests\Company\UpdateCompanyDomainRequest;
use App\Http\Requests\Company\UpdateCompanyRequest;
use App\Models\Company;
use App\Models\CompanyDomain;
use App\Models\Currency;
use App\Services\CompanyService;
use App\Support\FlashToast;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

class CompanyController extends Controller
{
    public function __construct(private readonly CompanyService $companyService) {}

    public function index(Request $request): Response
    {
        Gate::authorize('viewAny', Company::class);

        $search = trim((string) $request->query('search', ''));
        $status = $request->query('status');
        $currency = trim((string) $request->query('currency', ''));

        $companies = Company::query()
            ->with(['primaryDomain' => fn ($query) => $query->select('id', 'company_id', 'domain')])
            ->when($request->user()->company_id !== null, fn ($query) => $query->whereKey($request->user()->company_id))
            ->when($search !== '', fn ($query) => $query->where(function ($query) use ($search): void {
                $query->where('name', 'like', "%{$search}%")
                    ->orWhere('slug', 'like', "%{$search}%")
                    ->orWhere('email', 'like', "%{$search}%")
                    ->orWhere('phone', 'like', "%{$search}%")
                    ->orWhereHas('domains', fn ($domains) => $domains->where('domain', 'like', "%{$search}%"));
            }))
            ->when(in_array($status, ['active', 'inactive'], true), fn ($query) => $query->where('is_active', $status === 'active'))
            ->when($currency !== '', fn ($query) => $query->where('currency', $currency))
            ->orderBy('name')
            ->paginate(15)
            ->withQueryString();

        return Inertia::render('admin/companies/index', [
            'companies' => $companies,
            'filters' => ['search' => $search, 'status' => $status, 'currency' => $currency !== '' ? $currency : null],
            'currencies' => Currency::query()->orderBy('code')->pluck('code'),
            'canCreate' => $request->user()->can('create', Company::class),
        ]);
    }

    public function create(): Response
    {
        Gate::authorize('create', Company::class);

        return Inertia::render('admin/companies/create', $this->formOptions());
    }

    public function store(StoreCompanyRequest $request): RedirectResponse
    {
        $company = $this->companyService->create($request->safe()->except('logo'), $request->file('logo'));

        FlashToast::success('Company created successfully.');

        return to_route('admin.company.show', $company);
    }

    public function show(Company $company): Response
    {
        Gate::authorize('view', $company);
        $company->load(['domains' => fn ($query) => $query->orderByDesc('is_primary')->orderBy('domain')]);

        return Inertia::render('admin/companies/show', ['company' => $company]);
    }

    public function edit(Company $company): Response
    {
        Gate::authorize('update', $company);

        return Inertia::render('admin/companies/edit', [
            'company' => $company,
            ...$this->formOptions(),
        ]);
    }

    public function update(UpdateCompanyRequest $request, Company $company): RedirectResponse
    {
        $this->companyService->update($company, $request->safe()->except('logo'), $request->file('logo'));

        FlashToast::success('Company updated successfully.');

        return to_route('admin.company.show', $company);
    }

    public function toggleStatus(Company $company): RedirectResponse
    {
        Gate::authorize('update', $company);
        $company->update(['is_active' => ! $company->is_active]);

        FlashToast::success($company->is_active ? 'Company activated.' : 'Company deactivated.');

        return back();
    }

    public function storeDomain(StoreCompanyDomainRequest $request, Company $company): RedirectResponse
    {
        Gate::authorize('manage', [$company]);
        $domain = $company->domains()->create($request->validated());

        if ($domain->is_primary) {
            $this->companyService->setPrimaryDomain($domain);
        }

        FlashToast::success('Domain added.');

        return back();
    }

    public function updateDomain(UpdateCompanyDomainRequest $request, Company $company, CompanyDomain $domain): RedirectResponse
    {
        Gate::authorize('manage', [$company]);
        abort_unless($domain->company_id === $company->id, 404);
        $domain->update($request->validated());

        if ($domain->is_primary) {
            $this->companyService->setPrimaryDomain($domain);
        }

        FlashToast::success('Domain updated.');

        return back();
    }

    public function destroyDomain(Company $company, CompanyDomain $domain): RedirectResponse
    {
        Gate::authorize('manage', [$company]);
        abort_unless($domain->company_id === $company->id, 404);
        $domain->delete();

        FlashToast::success('Domain removed.');

        return back();
    }

    public function setPrimaryDomain(Company $company, CompanyDomain $domain): RedirectResponse
    {
        Gate::authorize('manage', [$company]);
        abort_unless($domain->company_id === $company->id, 404);
        $this->companyService->setPrimaryDomain($domain);

        FlashToast::success('Primary domain updated.');

        return back();
    }

    public function toggleDomainStatus(Company $company, CompanyDomain $domain): RedirectResponse
    {
        Gate::authorize('manage', [$company]);
        abort_unless($domain->company_id === $company->id, 404);
        $domain->update(['is_active' => ! $domain->is_active, 'is_primary' => $domain->is_active ? false : $domain->is_primary]);

        FlashToast::success('Domain status updated.');

        return back();
    }

    /** @return array<string, mixed> */
    private function formOptions(): array
    {
        return [
            'currencies' => Currency::query()
                ->where('is_active', true)
                ->orderByDesc('is_base')
                ->orderBy('code')
                ->get(['code', 'name', 'symbol', 'is_base']),
            'timezones' => timezone_identifiers_list(),
        ];
    }
}
