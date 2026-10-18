<?php

use App\Models\User;

function phonePayload(array $overrides = []): array
{
    return array_merge([
        'name' => 'Phone User',
        'email' => 'phone-user-'.uniqid().'@example.com',
        'phone' => '01712345678',
        'password' => 'secret-password',
        'password_confirmation' => 'secret-password',
    ], $overrides);
}

test('user create accepts local format and international format normalized to local', function () {
    $company = userCompany();
    $role = companyRole($company, 'cashier', 'Cashier');
    $admin = userWithRole($company, 'admin');

    $this->actingAs($admin)->post(route('admin.users.store'), phonePayload([
        'email' => 'local-phone@example.com',
        'phone' => '01712345678',
        'role_id' => $role->id,
    ]))->assertSessionHasNoErrors();

    expect(User::query()->where('email', 'local-phone@example.com')->value('phone'))->toBe('01712345678');

    $this->actingAs($admin)->post(route('admin.users.store'), phonePayload([
        'email' => 'intl-phone@example.com',
        'phone' => '+8801812345678',
        'role_id' => $role->id,
    ]))->assertSessionHasNoErrors();

    // International input is stored in the canonical local format.
    expect(User::query()->where('email', 'intl-phone@example.com')->value('phone'))->toBe('01812345678');
});

test('user create accepts every valid operator prefix', function () {
    $company = userCompany();
    $role = companyRole($company, 'cashier', 'Cashier');
    $admin = userWithRole($company, 'admin');

    foreach (['013', '014', '015', '016', '017', '018', '019'] as $index => $prefix) {
        $this->actingAs($admin)->post(route('admin.users.store'), phonePayload([
            'email' => "prefix-{$prefix}@example.com",
            'phone' => "{$prefix}1000000{$index}",
            'role_id' => $role->id,
        ]))->assertSessionHasNoErrors();
    }
});

test('user create rejects invalid phone numbers', function (string $phone) {
    $company = userCompany();
    $role = companyRole($company, 'cashier', 'Cashier');
    $admin = userWithRole($company, 'admin');

    $this->actingAs($admin)->post(route('admin.users.store'), phonePayload([
        'phone' => $phone,
        'role_id' => $role->id,
    ]))->assertSessionHasErrors('phone');
})->with([
    'missing' => [''],
    'letters' => ['01712abc678'],
    'invalid prefix 012' => ['01212345678'],
    'invalid prefix 010' => ['01012345678'],
    'too short' => ['0171234567'],
    'too long local' => ['017123456789'],
    'too short international' => ['+880171234567'],
    'too long international' => ['+88017123456789'],
    'invalid international prefix' => ['+8801212345678'],
    'special characters' => ['01712-34(5678)'],
    'wrong country code' => ['+9101712345678'],
]);

test('user create requires a phone number', function () {
    $company = userCompany();
    $role = companyRole($company, 'cashier', 'Cashier');
    $admin = userWithRole($company, 'admin');

    $payload = phonePayload(['role_id' => $role->id]);
    unset($payload['phone']);

    $this->actingAs($admin)->post(route('admin.users.store'), $payload)->assertSessionHasErrors('phone');
});

test('phone numbers are unique within a company but reusable across companies', function () {
    $company = userCompany();
    $otherCompany = userCompany();
    $role = companyRole($company, 'cashier', 'Cashier');
    $admin = userWithRole($company, 'admin');

    User::factory()->create(['company_id' => $company->id, 'phone' => '01712345678']);

    // Same company, same digits in international format: duplicate.
    $this->actingAs($admin)->post(route('admin.users.store'), phonePayload([
        'phone' => '+8801712345678',
        'role_id' => $role->id,
    ]))->assertSessionHasErrors('phone');

    // Different company: allowed.
    $this->actingAs(platformAdmin())->post(route('admin.users.store'), phonePayload([
        'email' => 'other-company-phone@example.com',
        'phone' => '+8801712345678',
        'company_id' => $otherCompany->id,
        'role_id' => companyRole($otherCompany, 'cashier', 'Cashier')->id,
    ]))->assertSessionHasNoErrors();
});

test('user update keeps the existing phone valid and normalizes international input', function () {
    $company = userCompany();
    companyRole($company, 'cashier', 'Cashier');
    $admin = userWithRole($company, 'admin');
    $target = userWithRole($company, 'cashier', ['email' => 'phone-edit@example.com', 'phone' => '01712345678']);

    // Keeping the same number must not trip the unique rule.
    $this->actingAs($admin)->patch(route('admin.users.update', $target), [
        'name' => 'Same Phone',
        'email' => 'phone-edit@example.com',
        'phone' => '01712345678',
    ])->assertSessionHasNoErrors();

    // International format is accepted and normalized on update.
    $this->actingAs($admin)->patch(route('admin.users.update', $target), [
        'name' => 'Same Phone',
        'email' => 'phone-edit@example.com',
        'phone' => '+8801812345678',
    ])->assertSessionHasNoErrors();

    expect($target->refresh()->phone)->toBe('01812345678');
});

test('user update rejects another user number within the same company', function () {
    $company = userCompany();
    $otherCompany = userCompany();
    companyRole($company, 'cashier', 'Cashier');
    $admin = userWithRole($company, 'admin');
    $target = userWithRole($company, 'cashier', ['email' => 'phone-target@example.com', 'phone' => '01712345678']);
    userWithRole($company, 'cashier', ['email' => 'phone-taken@example.com', 'phone' => '01812345678']);
    $foreign = User::factory()->create(['company_id' => $otherCompany->id, 'phone' => '01912345678']);

    $this->actingAs($admin)->patch(route('admin.users.update', $target), [
        'name' => 'Conflict Phone',
        'email' => 'phone-target@example.com',
        'phone' => '01812345678',
    ])->assertSessionHasErrors(['phone' => 'This phone number is already registered.']);

    // A number from another company is available in this company.
    $this->actingAs($admin)->patch(route('admin.users.update', $target), [
        'name' => 'Foreign Phone',
        'email' => 'phone-target@example.com',
        'phone' => $foreign->phone,
    ])->assertSessionHasNoErrors();

    $this->actingAs($admin)->patch(route('admin.users.update', $target), [
        'name' => 'Bad Phone',
        'email' => 'phone-target@example.com',
        'phone' => '01200000000',
    ])->assertSessionHasErrors('phone');
});
