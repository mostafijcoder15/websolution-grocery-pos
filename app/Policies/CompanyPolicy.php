<?php

namespace App\Policies;

use App\Models\Company;
use App\Models\User;

class CompanyPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->company_id === null || $user->roles()->where('slug', 'admin')->exists();
    }

    public function view(User $user, Company $company): bool
    {
        return $user->company_id === null || $user->company_id === $company->id;
    }

    public function create(User $user): bool
    {
        return $user->company_id === null;
    }

    public function update(User $user, Company $company): bool
    {
        return $user->company_id === null || ($user->company_id === $company->id && $user->roles()->where('slug', 'admin')->exists());
    }

    public function manage(User $user, Company $company): bool
    {
        return $this->update($user, $company);
    }

    public function delete(User $user, Company $company): bool
    {
        return false;
    }
}
