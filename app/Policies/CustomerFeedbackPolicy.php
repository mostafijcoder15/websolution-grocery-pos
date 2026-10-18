<?php

namespace App\Policies;

use App\Models\CustomerFeedback;
use App\Models\User;

class CustomerFeedbackPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('feedback.view');
    }

    public function view(User $user, CustomerFeedback $feedback): bool
    {
        return $this->canAccess($user, $feedback, 'feedback.view');
    }

    public function create(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('feedback.create');
    }

    public function update(User $user, CustomerFeedback $feedback): bool
    {
        return $this->canAccess($user, $feedback, 'feedback.update');
    }

    public function reply(User $user, CustomerFeedback $feedback): bool
    {
        return $this->canAccess($user, $feedback, 'feedback.reply');
    }

    public function delete(User $user, CustomerFeedback $feedback): bool
    {
        return $this->canAccess($user, $feedback, 'feedback.delete');
    }

    private function canAccess(User $user, CustomerFeedback $feedback, string $permission): bool
    {
        if ($user->isPlatform()) {
            return true;
        }

        if ($user->company_id === null || $user->company_id !== $feedback->company_id) {
            return false;
        }

        return $user->isCompanyAdmin() || $user->hasPermission($permission);
    }
}
