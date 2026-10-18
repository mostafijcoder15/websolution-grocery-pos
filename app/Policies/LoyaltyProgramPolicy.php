<?php

namespace App\Policies;

use App\Models\LoyaltyProgram;
use App\Models\User;

class LoyaltyProgramPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('loyalty.view');
    }

    public function view(User $user, LoyaltyProgram $program): bool
    {
        if ($user->isPlatform()) {
            return true;
        }

        return $user->company_id !== null
            && $user->company_id === $program->company_id
            && ($user->isCompanyAdmin() || $user->hasPermission('loyalty.view'));
    }

    public function create(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('loyalty.manage');
    }

    public function manage(User $user, LoyaltyProgram $program): bool
    {
        if ($user->isPlatform()) {
            return true;
        }

        return $user->company_id !== null
            && $user->company_id === $program->company_id
            && ($user->isCompanyAdmin() || $user->hasPermission('loyalty.manage'));
    }

    public function adjust(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('loyalty.adjust');
    }
}
