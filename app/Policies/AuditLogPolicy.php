<?php

namespace App\Policies;

use App\Models\AuditLog;
use App\Models\User;

class AuditLogPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('audit_logs.view');
    }

    public function view(User $user, AuditLog $log): bool
    {
        if ($user->isPlatform()) {
            return true;
        }

        if ($user->company_id === null || $user->company_id !== $log->company_id) {
            return false;
        }

        return $user->isCompanyAdmin() || $user->hasPermission('audit_logs.view');
    }
}
