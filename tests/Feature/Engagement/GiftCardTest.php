<?php

use App\Models\GiftCard;
use App\Models\GiftCardTransaction;
use App\Services\GiftCardService;
use Tests\Support\EngagementFixture;

test('gift card can be issued with ledger entry', function () {
    ['company' => $company, 'branch' => $branch, 'user' => $user, 'customer' => $customer] = EngagementFixture::company();

    ['card' => $card, 'pin' => $pin] = app(GiftCardService::class)->issue($user, [
        'branch_id' => $branch->id,
        'customer_id' => $customer->id,
        'amount' => '1200.00',
    ]);

    expect($card->company_id)->toBe($company->id)
        ->and((string) $card->current_balance)->toBe('1200.00')
        ->and($card->status)->toBe(GiftCard::STATUS_ACTIVE)
        ->and($pin)->toHaveLength(4)
        ->and(GiftCardTransaction::query()->where('gift_card_id', $card->id)->where('type', 'issue')->count())->toBe(1);
});

test('gift card can be recharged', function () {
    ['branch' => $branch, 'user' => $user] = EngagementFixture::company();

    ['card' => $card] = app(GiftCardService::class)->issue($user, ['branch_id' => $branch->id, 'amount' => '1000.00']);

    $recharged = app(GiftCardService::class)->recharge($user, $card, ['amount' => '500.00']);

    expect((string) $recharged->current_balance)->toBe('1500.00');
});

test('gift card supports partial redemption against a sale', function () {
    ['company' => $company, 'branch' => $branch, 'user' => $user, 'customer' => $customer] = EngagementFixture::company();
    ['sale' => $sale] = EngagementFixture::sale($company, $branch, $user, $customer, '2000.00');

    ['card' => $card] = app(GiftCardService::class)->issue($user, ['branch_id' => $branch->id, 'customer_id' => $customer->id, 'amount' => '1200.00']);

    $payment = app(GiftCardService::class)->redeemForSale($user, $card, $sale, ['amount' => '1200.00']);

    expect($payment->payment_method)->toBe('gift_card')
        ->and((string) $card->refresh()->current_balance)->toBe('0.00')
        ->and((string) $sale->refresh()->paid_amount)->toBe('1200.00')
        ->and((string) $sale->refresh()->due_amount)->toBe('800.00')
        ->and($sale->refresh()->payment_status)->toBe('partial');
});

test('gift card redemption capped at sale due and card balance', function () {
    ['company' => $company, 'branch' => $branch, 'user' => $user, 'customer' => $customer] = EngagementFixture::company();
    ['sale' => $sale] = EngagementFixture::sale($company, $branch, $user, $customer, '500.00');

    ['card' => $card] = app(GiftCardService::class)->issue($user, ['branch_id' => $branch->id, 'amount' => '5000.00']);

    $payment = app(GiftCardService::class)->redeemForSale($user, $card, $sale, ['amount' => '5000.00']);

    // Only the 500.00 sale due is taken even though both requests were larger.
    expect((string) $payment->amount)->toBe('500.00')
        ->and($sale->refresh()->payment_status)->toBe('paid')
        ->and((string) $card->refresh()->current_balance)->toBe('4500.00');
});

test('gift card rejects insufficient balance', function () {
    ['company' => $company, 'branch' => $branch, 'user' => $user, 'customer' => $customer] = EngagementFixture::company();
    ['sale' => $sale] = EngagementFixture::sale($company, $branch, $user, $customer, '5000.00');

    ['card' => $card] = app(GiftCardService::class)->issue($user, ['branch_id' => $branch->id, 'amount' => '100.00']);

    // Requesting the full due with only 100.00 available redeems 100.00 (partial tender);
    // a second redemption attempt on the emptied card must fail.
    app(GiftCardService::class)->redeemForSale($user, $card, $sale, ['amount' => '5000.00']);

    expect(fn () => app(GiftCardService::class)->redeemForSale($user, $card->refresh(), $sale->refresh(), ['amount' => '100.00']))
        ->toThrow(Exception::class);
});

test('expired and blocked cards cannot be redeemed', function () {
    ['company' => $company, 'branch' => $branch, 'user' => $user, 'customer' => $customer] = EngagementFixture::company();
    ['sale' => $sale] = EngagementFixture::sale($company, $branch, $user, $customer, '500.00');

    ['card' => $expired] = app(GiftCardService::class)->issue($user, ['branch_id' => $branch->id, 'amount' => '500.00']);
    $expired->expires_at = now()->subDay();
    $expired->save();

    expect(fn () => app(GiftCardService::class)->redeemForSale($user, $expired, $sale, ['amount' => '100.00']))
        ->toThrow(Exception::class);

    ['card' => $blocked] = app(GiftCardService::class)->issue($user, ['branch_id' => $branch->id, 'amount' => '500.00']);
    app(GiftCardService::class)->setBlocked($user, $blocked, true);

    expect(fn () => app(GiftCardService::class)->redeemForSale($user, $blocked->refresh(), $sale, ['amount' => '100.00']))
        ->toThrow(Exception::class);
});

test('gift card refund restores balance and blocks duplicates', function () {
    ['company' => $company, 'branch' => $branch, 'user' => $user, 'customer' => $customer] = EngagementFixture::company();
    ['sale' => $sale] = EngagementFixture::sale($company, $branch, $user, $customer, '2000.00');

    ['card' => $card] = app(GiftCardService::class)->issue($user, ['branch_id' => $branch->id, 'amount' => '1200.00']);
    app(GiftCardService::class)->redeemForSale($user, $card, $sale, ['amount' => '1200.00']);

    $salesReturn = EngagementFixture::salesReturn($company, $branch, $user, $sale, $customer, '400.00');

    $service = app(GiftCardService::class);
    $service->refundToCard($user, $card->refresh(), $salesReturn, '400.00');
    $second = $service->refundToCard($user, $card->refresh(), $salesReturn, '400.00');

    expect((string) $card->refresh()->current_balance)->toBe('400.00')
        ->and(GiftCardTransaction::query()->where('gift_card_id', $card->id)->where('type', 'refund')->count())->toBe(1)
        ->and($second->id)->toBe(GiftCardTransaction::query()->where('gift_card_id', $card->id)->where('type', 'refund')->value('id'));
});

test('gift cards are isolated per company', function () {
    $a = EngagementFixture::company(' A');
    $b = EngagementFixture::company(' B');

    ['card' => $card] = app(GiftCardService::class)->issue($a['user'], ['branch_id' => $a['branch']->id, 'amount' => '100.00']);

    expect($b['user']->can('view', $card))->toBeFalse();

    EngagementFixture::grant($b['user'], ['gift_cards.view']);

    $response = $this->actingAs($b['user'])->get("/gift-cards/{$card->id}");
    $response->assertForbidden();
});
