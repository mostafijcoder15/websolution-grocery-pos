<?php

namespace App\Policies;

use App\Models\Batch;
use App\Models\User;

class BatchPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('batches.view');
    }

    public function view(User $user, Batch $batch): bool
    {
        return $this->canAccess($user, $batch, 'batches.view');
    }

    public function update(User $user, Batch $batch): bool
    {
        return $this->canAccess($user, $batch, 'batches.update');
    }

    public function updateQc(User $user, Batch $batch): bool
    {
        return $this->canAccess($user, $batch, 'batches.qc');
    }

    public function updateStatus(User $user, Batch $batch): bool
    {
        return $this->canAccess($user, $batch, 'batches.status');
    }

    public function export(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('batches.export');
    }

    private function canAccess(User $user, Batch $batch, string $permission): bool
    {
        if ($user->isPlatform()) {
            return true;
        }

        if ($user->company_id === null || $user->company_id !== $batch->company_id) {
            return false;
        }

        return $user->isCompanyAdmin() || $user->hasPermission($permission);
    }
}
