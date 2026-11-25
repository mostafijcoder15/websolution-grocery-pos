<?php

use App\Models\PurchaseOrder;
use App\Models\User;
use Illuminate\Contracts\Http\Kernel;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Route;
use Inertia\Inertia;

$user = User::find(3);

Route::middleware('web')->get('/__preview-po', function () use ($user) {
    Auth::login($user);

    $order = PurchaseOrder::query()
        ->with(['supplier', 'branch', 'company', 'items.product', 'creator', 'approver'])
        ->first();

    return Inertia::render('purchase-orders/show', [
        'order' => $order,
        'canUpdate' => true,
        'canDelete' => true,
        'canTransition' => true,
        'auth' => [
            'user' => $user,
            'roles' => $user->roles()->pluck('slug')->all(),
            'company' => $user->company()->first(['id', 'name', 'currency', 'timezone', 'date_format', 'logo']),
        ],
    ]);
});

$kernel = app(Kernel::class);
$request = Request::create('http://rm-grocery-pos.test/__preview-po', 'GET');
$response = $kernel->handle($request);
file_put_contents(public_path('__preview.html'), $response->getContent());
echo 'status: '.$response->getStatusCode().PHP_EOL;
