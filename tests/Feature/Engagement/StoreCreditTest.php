<?php

use App\Models\StoreCreditTransaction;
use App\Services\StoreCreditService;
use Tests\Support\EngagementFixture;

test('store credit can be added with ledger entry', function () {
    ['company' => $company, 'branch' => $branch, 'user' => $user, 'customer' => $customer] = EngagementFixture::company();

    $credit = app(StoreCreditService::class)->addCredit($user, $customer, [
        'branch_id' => $branch->id,
        'amount' => '5000.00',
        'reason' => 'Opening goodwill credit',
    ]);

    expect($credit->company_id)->toBe($company->id)
        ->and((string) $customer->refresh()->store_credit_balance)->toBe('5000.00')
        ->and(StoreCreditTransaction::query()->where('customer_id', $customer->id)->where('type', 'credit_added')->count())->toBe(1);
});

test('store credit supports partial payment at POS', function () {
    ['company' => $company, 'branch' => $branch, 'user' => $user, 'customer' => $customer] = EngagementFixture::company();
    ['sale' => $sale] = EngagementFixture::sale($company, $branch, $user, $customer, '3000.00');

    app(StoreCreditService::class)->addCredit($user, $customer, ['branch_id' => $branch->id, 'amount' => '2000.00']);

    // 2000 credit + 1000 cash pattern: credit portion posts here.
    $payment = app(StoreCreditService::class)->useForSale($user, $customer, $sale, ['amount' => '2000.00']);

    expect($payment->payment_method)->toBe('store_credit')
        ->and((string) $customer->refresh()->store_credit_balance)->toBe('0.00')
        ->and((string) $sale->refresh()->paid_amount)->toBe('2000.00')
        ->and((string) $sale->refresh()->due_amount)->toBe('1000.00');
});

test('store credit rejects usage beyond balance', function () {
    ['company' => $company, 'branch' => $branch, 'user' => $user, 'customer' => $customer] = EngagementFixture::company();
    ['sale' => $sale] = EngagementFixture::sale($company, $branch, $user, $customer, '2500.00');

    app(StoreCreditService::class)->addCredit($user, $customer, ['branch_id' => $branch->id, 'amount' => '1500.00']);

    // Only 1500.00 of the 2500.00 due can come from credit; the wallet empties.
    app(StoreCreditService::class)->useForSale($user, $customer, $sale, ['amount' => '2500.00']);

    expect((string) $customer->refresh()->store_credit_balance)->toBe('0.00')
        ->and((string) $sale->refresh()->due_amount)->toBe('1000.00');

    ['sale' => $secondSale] = EngagementFixture::sale($company, $branch, $user, $customer, '100.00');

    expect(fn () => app(StoreCreditService::class)->useForSale($user, $customer->refresh(), $secondSale, ['amount' => '100.00']))
        ->toThrow(Exception::class);
});

test('sales return can be refunded as store credit exactly once', function () {
    ['company' => $company, 'branch' => $branch, 'user' => $user, 'customer' => $customer] = EngagementFixture::company();
    ['sale' => $sale] = EngagementFixture::sale($company, $branch, $user, $customer, '1000.00');

    $salesReturn = EngagementFixture::salesReturn($company, $branch, $user, $sale, $customer, '300.00');

    $service = app(StoreCreditService::class);
    $first = $service->refundToCredit($user, $salesReturn, '300.00');
    $second = $service->refundToCredit($user, $salesReturn, '300.00');

    expect($first->id)->toBe($second->id)
        ->and((string) $customer->refresh()->store_credit_balance)->toBe('300.00')
        ->and(StoreCreditTransaction::query()->where('customer_id', $customer->id)->where('type', 'return_credit')->count())->toBe(1);
});

test('store credit transaction can be reversed once', function () {
    ['branch' => $branch, 'user' => $user, 'customer' => $customer] = EngagementFixture::company();

    $service = app(StoreCreditService::class);
    $service->addCredit($user, $customer, ['branch_id' => $branch->id, 'amount' => '1000.00']);

    $original = StoreCreditTransaction::query()->where('customer_id', $customer->id)->where('type', 'credit_added')->firstOrFail();

    $reversal = $service->reverseTransaction($user, $original, 'Issued by mistake');
    $duplicate = $service->reverseTransaction($user, $original, 'Issued by mistake');

    expect($reversal->type)->toBe('reversal')
        ->and($reversal->id)->toBe($duplicate->id)
        ->and((string) $customer->refresh()->store_credit_balance)->toBe('0.00');
});

test('store credit manual adjustment guards negative balances', function () {
    ['branch' => $branch, 'user' => $user, 'customer' => $customer] = EngagementFixture::company();

    $service = app(StoreCreditService::class);
    $credit = $service->addCredit($user, $customer, ['branch_id' => $branch->id, 'amount' => '500.00']);

    expect(fn () => $service->adjustCredit($user, $credit, ['amount' => '-600.00', 'reason' => 'Too much']))
        ->toThrow(Exception::class);

    $service->adjustCredit($user, $credit, ['amount' => '-200.00', 'reason' => 'Correction']);

    expect((string) $customer->refresh()->store_credit_balance)->toBe('300.00');
});

test('store credits are isolated per company', function () {
    $a = EngagementFixture::company(' A');
    $b = EngagementFixture::company(' B');

    $credit = app(StoreCreditService::class)->addCredit($a['user'], $a['customer'], ['branch_id' => $a['branch']->id, 'amount' => '100.00']);

    expect($b['user']->can('view', $credit))->toBeFalse();

    EngagementFixture::grant($b['user'], ['store_credits.view']);

    $response = $this->actingAs($b['user'])->get("/store-credits/{$credit->id}");
    $response->assertForbidden();
});
