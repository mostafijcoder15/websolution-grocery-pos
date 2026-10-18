<?php

use App\Models\CustomerFeedback;
use App\Services\CustomerFeedbackService;
use Tests\Support\EngagementFixture;

test('customer can submit feedback linked to sale and branch', function () {
    ['company' => $company, 'branch' => $branch, 'user' => $user, 'customer' => $customer] = EngagementFixture::company();
    ['sale' => $sale] = EngagementFixture::sale($company, $branch, $user, $customer);

    $feedback = app(CustomerFeedbackService::class)->createFeedback($user, [
        'branch_id' => $branch->id,
        'customer_id' => $customer->id,
        'sale_id' => $sale->id,
        'rating' => 5,
        'feedback_type' => 'service',
        'subject' => 'Great service',
        'message' => 'Staff were very helpful today.',
    ]);

    expect($feedback->company_id)->toBe($company->id)
        ->and($feedback->status)->toBe(CustomerFeedback::STATUS_PENDING)
        ->and($feedback->message)->toBe('Staff were very helpful today.')
        ->and($feedback->comment)->toBe('Staff were very helpful today.');
});

test('authorized staff can reply and resolve feedback', function () {
    ['branch' => $branch, 'user' => $user, 'customer' => $customer] = EngagementFixture::company();

    $service = app(CustomerFeedbackService::class);
    $feedback = $service->createFeedback($user, [
        'branch_id' => $branch->id,
        'customer_id' => $customer->id,
        'rating' => 2,
        'feedback_type' => 'product',
        'message' => 'Milk was expired.',
    ]);

    $replied = $service->reply($user, $feedback, 'We are sorry, please visit for a replacement.');

    expect($replied->response)->toBe('We are sorry, please visit for a replacement.')
        ->and($replied->responded_by)->toBe($user->id)
        ->and($replied->status)->toBe(CustomerFeedback::STATUS_RESPONDED);

    $resolved = $service->updateStatus($user, $replied, CustomerFeedback::STATUS_RESOLVED);
    expect($resolved->status)->toBe(CustomerFeedback::STATUS_RESOLVED);
});

test('feedback rejects customers from another company', function () {
    $a = EngagementFixture::company(' A');
    $b = EngagementFixture::company(' B');

    expect(fn () => app(CustomerFeedbackService::class)->createFeedback($a['user'], [
        'branch_id' => $a['branch']->id,
        'customer_id' => $b['customer']->id,
        'rating' => 4,
        'message' => 'Cross company attempt.',
    ]))->toThrow(Exception::class);
});

test('feedback reply from another company is forbidden', function () {
    $a = EngagementFixture::company(' A');
    $b = EngagementFixture::company(' B');

    $feedback = app(CustomerFeedbackService::class)->createFeedback($a['user'], [
        'branch_id' => $a['branch']->id,
        'rating' => 3,
        'message' => 'Average experience.',
    ]);

    expect($b['user']->can('reply', $feedback))->toBeFalse()
        ->and(fn () => app(CustomerFeedbackService::class)->reply($b['user'], $feedback, 'Hi'))->toThrow(Exception::class);
});

test('feedback index requires permission', function () {
    ['user' => $user] = EngagementFixture::company();

    $this->actingAs($user)->get('/feedback')->assertForbidden();

    EngagementFixture::grant($user, ['feedback.view']);

    $this->actingAs($user)->get('/feedback')->assertOk();
});
