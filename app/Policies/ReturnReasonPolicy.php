<?php

namespace App\Policies;

use App\Models\ReturnReason;
use App\Models\User;

class ReturnReasonPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->isPlatform() || $user->hasPermission('return_reasons.view');
    }

    public function view(User $user, ReturnReason $reason): bool
    {
        return $this->canAccess($user, $reason, 'return_reasons.view');
    }

    public function create(User $user): bool
    {
        return $user->isPlatform() || $user->hasPermission('return_reasons.create');
    }

    public function update(User $user, ReturnReason $reason): bool
    {
        return $this->canAccess($user, $reason, 'return_reasons.update');
    }

    public function delete(User $user, ReturnReason $reason): bool
    {
        return $this->canAccess($user, $reason, 'return_reasons.delete');
    }

    public function manageStatus(User $user, ReturnReason $reason): bool
    {
        return $this->canAccess($user, $reason, 'return_reasons.update');
    }

    private function canAccess(User $user, ReturnReason $reason, string $permission): bool
    {
        if ($user->isPlatform()) {
            return true;
        }

        if ($user->company_id === null || $user->company_id !== $reason->company_id) {
            return false;
        }

        return $user->hasPermission($permission);
    }
}
