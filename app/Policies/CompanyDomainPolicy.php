<?php

namespace App\Policies;

use App\Models\Company;
use App\Models\CompanyDomain;
use App\Models\User;

class CompanyDomainPolicy
{
    public function manage(User $user, Company $company): bool
    {
        return $user->company_id === null || ($user->company_id === $company->id && $user->roles()->where('slug', 'admin')->exists());
    }

    public function update(User $user, CompanyDomain $domain): bool
    {
        return $this->manage($user, $domain->company);
    }
}
