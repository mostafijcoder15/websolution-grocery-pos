<?php

namespace App\Policies;

use App\Models\GiftCard;
use App\Models\User;

class GiftCardPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('gift_cards.view');
    }

    public function view(User $user, GiftCard $giftCard): bool
    {
        return $this->canAccess($user, $giftCard, 'gift_cards.view');
    }

    public function create(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('gift_cards.create');
    }

    public function update(User $user, GiftCard $giftCard): bool
    {
        return $this->canAccess($user, $giftCard, 'gift_cards.update');
    }

    public function issue(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('gift_cards.issue');
    }

    public function recharge(User $user, GiftCard $giftCard): bool
    {
        return $this->canAccess($user, $giftCard, 'gift_cards.recharge');
    }

    public function redeem(User $user, GiftCard $giftCard): bool
    {
        return $this->canAccess($user, $giftCard, 'gift_cards.redeem');
    }

    public function block(User $user, GiftCard $giftCard): bool
    {
        return $this->canAccess($user, $giftCard, 'gift_cards.block');
    }

    public function refund(User $user, GiftCard $giftCard): bool
    {
        return $this->canAccess($user, $giftCard, 'gift_cards.refund');
    }

    public function delete(User $user, GiftCard $giftCard): bool
    {
        return $this->canAccess($user, $giftCard, 'gift_cards.delete');
    }

    private function canAccess(User $user, GiftCard $giftCard, string $permission): bool
    {
        if ($user->isPlatform()) {
            return true;
        }

        if ($user->company_id === null || $user->company_id !== $giftCard->company_id) {
            return false;
        }

        return $user->isCompanyAdmin() || $user->hasPermission($permission);
    }
}
