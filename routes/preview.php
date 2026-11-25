<?php

use App\Models\PurchaseOrder;
use App\Models\User;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Route;
use Inertia\Inertia;

Route::get('/__preview/purchase-order-show', function () {
    Auth::login(User::find(3));

    $order = PurchaseOrder::query()
        ->with(['supplier', 'branch', 'company', 'items.product', 'creator', 'approver'])
        ->first();

    return Inertia::render('purchase-orders/show', [
        'order' => $order,
        'canUpdate' => true,
        'canDelete' => true,
        'canTransition' => true,
    ]);
});
