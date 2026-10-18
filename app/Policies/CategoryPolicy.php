<?php

namespace App\Policies;

use App\Models\Category;
use App\Models\User;

class CategoryPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('categories.view');
    }

    public function view(User $user, Category $category): bool
    {
        return $this->canAccess($user, $category, 'categories.view');
    }

    public function create(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('categories.create');
    }

    public function update(User $user, Category $category): bool
    {
        return $this->canAccess($user, $category, 'categories.update');
    }

    public function delete(User $user, Category $category): bool
    {
        return $this->canAccess($user, $category, 'categories.delete');
    }

    public function manageStatus(User $user, Category $category): bool
    {
        if ($user->isPlatform()) {
            return true;
        }

        if ($user->company_id === null || $user->company_id !== $category->company_id) {
            return false;
        }

        return $user->isCompanyAdmin() || $user->hasPermission('categories.status') || $user->hasPermission('categories.update');
    }

    private function canAccess(User $user, Category $category, string $permission): bool
    {
        if ($user->isPlatform()) {
            return true;
        }

        if ($user->company_id === null || $user->company_id !== $category->company_id) {
            return false;
        }

        return $user->isCompanyAdmin() || $user->hasPermission($permission);
    }
}
