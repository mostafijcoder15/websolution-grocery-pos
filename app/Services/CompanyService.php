<?php

namespace App\Services;

use App\Models\Company;
use App\Models\CompanyDomain;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class CompanyService
{
    /**
     * @param  array<string, mixed>  $attributes
     */
    public function create(array $attributes, ?UploadedFile $logo = null): Company
    {
        return DB::transaction(function () use ($attributes, $logo): Company {
            if ($logo !== null) {
                $attributes['logo'] = $logo->store('company-logos', 'public');
            }

            return Company::create($attributes);
        });
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    public function update(Company $company, array $attributes, ?UploadedFile $logo = null): Company
    {
        return DB::transaction(function () use ($company, $attributes, $logo): Company {
            $oldLogo = $company->logo;

            if ($logo !== null) {
                $attributes['logo'] = $logo->store('company-logos', 'public');
            }

            $company->update($attributes);

            if ($logo !== null && $oldLogo !== null) {
                Storage::disk('public')->delete($oldLogo);
            }

            return $company->refresh();
        });
    }

    public function setPrimaryDomain(CompanyDomain $domain): void
    {
        DB::transaction(function () use ($domain): void {
            CompanyDomain::where('company_id', $domain->company_id)
                ->where('id', '!=', $domain->id)
                ->update(['is_primary' => false]);

            $domain->update(['is_primary' => true, 'is_active' => true]);
        });
    }

    public function normalizeSlug(string $value): string
    {
        return Str::slug($value);
    }
}
