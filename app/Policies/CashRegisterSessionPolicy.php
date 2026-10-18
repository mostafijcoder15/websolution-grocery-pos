<?php

namespace App\Policies;

use App\Models\CashRegisterSession;
use App\Models\User;

class CashRegisterSessionPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('register_sessions.view');
    }

    public function view(User $user, CashRegisterSession $session): bool
    {
        return $this->canAccess($user, $session, 'register_sessions.view');
    }

    public function open(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('register_sessions.open');
    }

    public function move(User $user, CashRegisterSession $session): bool
    {
        return $this->canAccess($user, $session, 'register_sessions.move');
    }

    public function close(User $user, CashRegisterSession $session): bool
    {
        return $this->canAccess($user, $session, 'register_sessions.close');
    }

    private function canAccess(User $user, CashRegisterSession $session, string $permission): bool
    {
        if ($user->isPlatform()) {
            return true;
        }

        if ($user->company_id === null || $user->company_id !== $session->company_id) {
            return false;
        }

        return $user->isCompanyAdmin() || $user->hasPermission($permission);
    }
}
