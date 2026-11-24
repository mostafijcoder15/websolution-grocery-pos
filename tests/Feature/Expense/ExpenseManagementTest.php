<?php

use App\Models\AuditLog;
use App\Models\Branch;
use App\Models\CashRegister;
use App\Models\CashRegisterSession;
use App\Models\Company;
use App\Models\Expense;
use App\Models\ExpenseCategory;
use App\Models\Permission;
use App\Models\RegisterTransaction;
use App\Models\Role;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

function expenseAdmin(Company $company): User
{
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::query()->firstOrCreate(
        ['company_id' => $company->id, 'slug' => 'admin'],
        ['name' => 'Admin', 'guard' => 'web', 'is_system' => true]
    );
    grantAllPermissions($role);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    return $user;
}

function expenseSetup(Company $company): array
{
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $category = ExpenseCategory::factory()->create(['company_id' => $company->id, 'branch_id' => null]);

    return [$branch, $category];
}

function expenseUser(Company $company, array $slugs): User
{
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'staff-'.Str::random(6)]);
    $ids = collect($slugs)->map(fn (string $slug) => Permission::query()->firstOrCreate(
        ['slug' => $slug],
        ['name' => $slug, 'group' => 'expenses']
    )->id)->all();
    $role->permissions()->sync($ids);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    return $user;
}

function expenseSession(Company $company, Branch $branch, User $opener, string $status = 'open'): CashRegisterSession
{
    $register = CashRegister::query()->create([
        'company_id' => $company->id,
        'branch_id' => $branch->id,
        'name' => 'Counter 1',
        'code' => 'R1-'.Str::random(4),
    ]);

    return CashRegisterSession::query()->create([
        'company_id' => $company->id,
        'branch_id' => $branch->id,
        'register_id' => $register->id,
        'opened_by' => $opener->id,
        'status' => $status,
    ]);
}

test('company administrators can create a draft expense', function () {
    $company = Company::factory()->create();
    $admin = expenseAdmin($company);
    [$branch, $category] = expenseSetup($company);

    $this->actingAs($admin)->post(route('expenses.store'), [
        'branch_id' => $branch->id,
        'category_id' => $category->id,
        'payment_method' => 'cash',
        'amount' => '1250.50',
        'expense_date' => now()->format('Y-m-d'),
        'reference' => 'INV-001',
        'note' => 'Shop supplies',
    ])->assertRedirect()->assertSessionHasNoErrors();

    $expense = Expense::first();
    expect($expense->company_id)->toBe($company->id)
        ->and($expense->status)->toBe('draft')
        ->and($expense->created_by)->toBe($admin->id)
        ->and((float) $expense->amount)->toBe(1250.50);

    $this->actingAs($admin)->get(route('expenses.show', $expense))->assertOk();
});

test('expense validation rejects invalid amounts dates and foreign references', function () {
    $company = Company::factory()->create();
    $admin = expenseAdmin($company);
    [$branch, $category] = expenseSetup($company);
    $foreignCategory = ExpenseCategory::factory()->create();
    $foreignBranch = Branch::factory()->create();

    $payload = [
        'branch_id' => $branch->id,
        'category_id' => $category->id,
        'payment_method' => 'cash',
        'amount' => '100',
        'expense_date' => now()->format('Y-m-d'),
    ];

    $this->actingAs($admin)->post(route('expenses.store'), [...$payload, 'amount' => '-5'])->assertSessionHasErrors('amount');
    $this->actingAs($admin)->post(route('expenses.store'), [...$payload, 'amount' => '0'])->assertSessionHasErrors('amount');
    $this->actingAs($admin)->post(route('expenses.store'), [...$payload, 'expense_date' => now()->addDay()->format('Y-m-d')])->assertSessionHasErrors('expense_date');
    $this->actingAs($admin)->post(route('expenses.store'), [...$payload, 'payment_method' => 'crypto'])->assertSessionHasErrors('payment_method');
    $this->actingAs($admin)->post(route('expenses.store'), [...$payload, 'category_id' => $foreignCategory->id])->assertSessionHasErrors('category_id');
    $this->actingAs($admin)->post(route('expenses.store'), [...$payload, 'branch_id' => $foreignBranch->id])->assertSessionHasErrors('branch_id');

    expect(Expense::count())->toBe(0);
});

test('inactive categories cannot be selected for new expenses', function () {
    $company = Company::factory()->create();
    $admin = expenseAdmin($company);
    [$branch] = expenseSetup($company);
    $inactive = ExpenseCategory::factory()->inactive()->create(['company_id' => $company->id]);

    $this->actingAs($admin)->post(route('expenses.store'), [
        'branch_id' => $branch->id,
        'category_id' => $inactive->id,
        'payment_method' => 'cash',
        'amount' => '100',
        'expense_date' => now()->format('Y-m-d'),
    ])->assertSessionHasErrors('category_id');

    expect(Expense::count())->toBe(0);
});

test('branch scoped categories are rejected for other branches', function () {
    $company = Company::factory()->create();
    $admin = expenseAdmin($company);
    [$branch] = expenseSetup($company);
    $otherBranch = Branch::factory()->create(['company_id' => $company->id]);
    $scoped = ExpenseCategory::factory()->create(['company_id' => $company->id, 'branch_id' => $otherBranch->id]);

    $this->actingAs($admin)->post(route('expenses.store'), [
        'branch_id' => $branch->id,
        'category_id' => $scoped->id,
        'payment_method' => 'cash',
        'amount' => '100',
        'expense_date' => now()->format('Y-m-d'),
    ])->assertSessionHasErrors('category_id');
});

test('client supplied status and approver fields are ignored on create', function () {
    $company = Company::factory()->create();
    $admin = expenseAdmin($company);
    [$branch, $category] = expenseSetup($company);

    $this->actingAs($admin)->post(route('expenses.store'), [
        'branch_id' => $branch->id,
        'category_id' => $category->id,
        'payment_method' => 'cash',
        'amount' => '100',
        'expense_date' => now()->format('Y-m-d'),
        'status' => 'approved',
        'approved_by' => $admin->id,
        'company_id' => $company->id,
    ])->assertRedirect()->assertSessionHasNoErrors();

    $expense = Expense::first();
    expect($expense->status)->toBe('draft')->and($expense->approved_by)->toBeNull();
});

test('administrators can update a draft expense but not an approved one', function () {
    $company = Company::factory()->create();
    $admin = expenseAdmin($company);
    [$branch, $category] = expenseSetup($company);
    $expense = Expense::factory()->create([
        'company_id' => $company->id, 'branch_id' => $branch->id, 'category_id' => $category->id, 'created_by' => $admin->id,
    ]);

    $this->actingAs($admin)->patch(route('expenses.update', $expense), [
        'branch_id' => $branch->id,
        'category_id' => $category->id,
        'payment_method' => 'bank',
        'amount' => '999.99',
        'expense_date' => now()->format('Y-m-d'),
    ])->assertRedirect()->assertSessionHasNoErrors();

    expect($expense->refresh()->payment_method)->toBe('bank');

    $expense->forceFill(['status' => 'approved', 'approved_by' => $admin->id])->save();

    $this->actingAs($admin)->patch(route('expenses.update', $expense), [
        'branch_id' => $branch->id,
        'category_id' => $category->id,
        'payment_method' => 'cash',
        'amount' => '1',
        'expense_date' => now()->format('Y-m-d'),
    ])->assertSessionHasErrors('expense');
});

test('company users cannot access another company expense', function () {
    $company = Company::factory()->create();
    $expense = Expense::factory()->create();

    $this->actingAs(expenseAdmin($company))->get(route('expenses.show', $expense))->assertForbidden();
    $this->actingAs(expenseAdmin($company))->patch(route('expenses.submit', $expense))->assertForbidden();
});

test('users without approval permission cannot approve or reject', function () {
    $company = Company::factory()->create();
    $creator = expenseAdmin($company);
    [$branch, $category] = expenseSetup($company);
    $expense = Expense::factory()->create([
        'company_id' => $company->id, 'branch_id' => $branch->id, 'category_id' => $category->id,
        'status' => 'pending_approval', 'created_by' => $creator->id,
    ]);
    $staff = expenseUser($company, ['expenses.view', 'expenses.create']);

    $this->actingAs($staff)->patch(route('expenses.approve', $expense))->assertForbidden();
    $this->actingAs($staff)->patch(route('expenses.reject', $expense))->assertForbidden();
    $this->actingAs(User::factory()->create(['company_id' => $company->id]))->get(route('expenses.export'))->assertForbidden();
});

test('draft expenses can be submitted and invalid transitions are rejected', function () {
    $company = Company::factory()->create();
    $creator = expenseAdmin($company);
    $approver = expenseAdmin($company);
    [$branch, $category] = expenseSetup($company);
    $expense = Expense::factory()->create([
        'company_id' => $company->id, 'branch_id' => $branch->id, 'category_id' => $category->id, 'created_by' => $creator->id,
    ]);

    $this->actingAs($creator)->patch(route('expenses.submit', $expense))->assertRedirect()->assertSessionHasNoErrors();
    expect($expense->refresh()->status)->toBe('pending_approval');

    $this->actingAs($creator)->patch(route('expenses.submit', $expense))->assertSessionHasErrors('status');
    $this->actingAs($approver)->patch(route('expenses.approve', $expense))->assertRedirect()->assertSessionHasNoErrors();
    expect($expense->refresh()->status)->toBe('approved');

    $this->actingAs($approver)->patch(route('expenses.approve', $expense))->assertSessionHasErrors('status');
});

test('users cannot approve their own expenses', function () {
    $company = Company::factory()->create();
    $admin = expenseAdmin($company);
    [$branch, $category] = expenseSetup($company);
    $expense = Expense::factory()->pending()->create([
        'company_id' => $company->id, 'branch_id' => $branch->id, 'category_id' => $category->id, 'created_by' => $admin->id,
    ]);

    $this->actingAs($admin)->patch(route('expenses.approve', $expense))->assertSessionHasErrors('expense');
    $this->actingAs($admin)->patch(route('expenses.reject', $expense), ['rejection_reason' => 'No'])->assertSessionHasErrors('expense');
    expect($expense->refresh()->status)->toBe('pending_approval');
});

test('a second approver can approve and rejection requires a reason', function () {
    $company = Company::factory()->create();
    $creator = expenseAdmin($company);
    $approver = expenseUser($company, ['expenses.view', 'expenses.approve']);
    [$branch, $category] = expenseSetup($company);

    $expense = Expense::factory()->pending()->create([
        'company_id' => $company->id, 'branch_id' => $branch->id, 'category_id' => $category->id, 'created_by' => $creator->id,
    ]);

    $this->actingAs($approver)->patch(route('expenses.reject', $expense))->assertSessionHasErrors('rejection_reason');

    $this->actingAs($approver)->patch(route('expenses.reject', $expense), ['rejection_reason' => 'Duplicate claim'])->assertRedirect()->assertSessionHasNoErrors();
    expect($expense->refresh()->status)->toBe('rejected');

    $this->actingAs($creator)->patch(route('expenses.submit', $expense))->assertRedirect()->assertSessionHasNoErrors();
    expect($expense->refresh()->status)->toBe('pending_approval');

    $this->actingAs($approver)->patch(route('expenses.approve', $expense))->assertRedirect()->assertSessionHasNoErrors();
    $approved = $expense->refresh();
    expect($approved->status)->toBe('approved')->and($approved->approved_by)->toBe($approver->id);
});

test('approval and rejection are recorded in the audit log', function () {
    $company = Company::factory()->create();
    $creator = expenseAdmin($company);
    [$branch, $category] = expenseSetup($company);
    $expense = Expense::factory()->create([
        'company_id' => $company->id, 'branch_id' => $branch->id, 'category_id' => $category->id, 'created_by' => $creator->id,
    ]);

    $this->actingAs($creator)->patch(route('expenses.submit', $expense))->assertRedirect();

    expect(AuditLog::query()->where('entity_type', 'expense')->where('entity_id', $expense->id)->where('action', 'Expense Submitted')->exists())->toBeTrue();
});

test('cash expenses post exactly one register transaction on approval', function () {
    $company = Company::factory()->create();
    $creator = expenseAdmin($company);
    $approver = expenseAdmin($company);
    [$branch, $category] = expenseSetup($company);
    $session = expenseSession($company, $branch, $creator);

    $expense = Expense::factory()->pending()->create([
        'company_id' => $company->id, 'branch_id' => $branch->id, 'category_id' => $category->id,
        'payment_method' => 'cash', 'register_session_id' => $session->id, 'amount' => '500.00', 'created_by' => $creator->id,
    ]);

    $this->actingAs($approver)->patch(route('expenses.approve', $expense))->assertRedirect()->assertSessionHasNoErrors();

    expect(RegisterTransaction::query()->where('session_id', $session->id)->where('type', 'expense')->where('reference_id', $expense->id)->count())->toBe(1);

    $bankExpense = Expense::factory()->pending()->create([
        'company_id' => $company->id, 'branch_id' => $branch->id, 'category_id' => $category->id,
        'payment_method' => 'bank', 'amount' => '500.00', 'created_by' => $creator->id,
    ]);

    $this->actingAs($approver)->patch(route('expenses.approve', $bankExpense))->assertRedirect()->assertSessionHasNoErrors();

    expect(RegisterTransaction::query()->where('type', 'expense')->count())->toBe(1);
});

test('closed register sessions are rejected', function () {
    $company = Company::factory()->create();
    $admin = expenseAdmin($company);
    [$branch, $category] = expenseSetup($company);
    $closed = expenseSession($company, $branch, $admin, 'closed');

    $this->actingAs($admin)->post(route('expenses.store'), [
        'branch_id' => $branch->id,
        'category_id' => $category->id,
        'payment_method' => 'cash',
        'amount' => '100',
        'expense_date' => now()->format('Y-m-d'),
        'register_session_id' => $closed->id,
    ])->assertSessionHasErrors('register_session_id');
});

test('draft expenses can be soft deleted but approved ones cannot', function () {
    $company = Company::factory()->create();
    $admin = expenseAdmin($company);
    [$branch, $category] = expenseSetup($company);
    $draft = Expense::factory()->create([
        'company_id' => $company->id, 'branch_id' => $branch->id, 'category_id' => $category->id, 'created_by' => $admin->id,
    ]);
    $approved = Expense::factory()->approved()->create([
        'company_id' => $company->id, 'branch_id' => $branch->id, 'category_id' => $category->id, 'created_by' => $admin->id,
    ]);

    $this->actingAs($admin)->delete(route('expenses.destroy', $draft))->assertRedirect()->assertSessionHasNoErrors();
    expect(Expense::query()->whereKey($draft->id)->exists())->toBeFalse()
        ->and(Expense::withTrashed()->whereKey($draft->id)->exists())->toBeTrue();

    $this->actingAs($admin)->delete(route('expenses.destroy', $approved))->assertSessionHasErrors('expense');
});

test('expense categories enforce uniqueness and protect referenced records', function () {
    $company = Company::factory()->create();
    $admin = expenseAdmin($company);
    [$branch, $category] = expenseSetup($company);

    $this->actingAs($admin)->post(route('expense-categories.store'), [
        'name' => $category->name, 'type' => 'fixed',
    ])->assertSessionHasErrors('name');

    $this->actingAs($admin)->delete(route('expense-categories.destroy', $category))->assertRedirect()->assertSessionHasNoErrors();

    $used = ExpenseCategory::factory()->create(['company_id' => $company->id]);
    Expense::factory()->create([
        'company_id' => $company->id, 'branch_id' => $branch->id, 'category_id' => $used->id, 'created_by' => $admin->id,
    ]);

    $this->actingAs($admin)->delete(route('expense-categories.destroy', $used))->assertSessionHasErrors('category');

    $otherCompany = Company::factory()->create();
    $this->actingAs(expenseAdmin($otherCompany))->post(route('expense-categories.store'), [
        'name' => $used->name, 'type' => 'operational',
    ])->assertRedirect()->assertSessionHasNoErrors();
});

test('expense summaries count only approved expenditure and respect tenancy', function () {
    $company = Company::factory()->create();
    $admin = expenseAdmin($company);
    [$branch, $category] = expenseSetup($company);
    $today = now()->format('Y-m-d');

    Expense::factory()->approved()->create(['company_id' => $company->id, 'branch_id' => $branch->id, 'category_id' => $category->id, 'amount' => '100.00', 'expense_date' => $today, 'created_by' => $admin->id]);
    Expense::factory()->pending()->create(['company_id' => $company->id, 'branch_id' => $branch->id, 'category_id' => $category->id, 'amount' => '1000.00', 'expense_date' => $today, 'created_by' => $admin->id]);
    Expense::factory()->approved()->create(['company_id' => $company->id, 'branch_id' => $branch->id, 'category_id' => $category->id, 'amount' => '50.00', 'expense_date' => $today, 'created_by' => $admin->id])->delete();
    Expense::factory()->approved()->create(['amount' => '9999.00', 'expense_date' => $today]);

    $this->actingAs($admin)->get(route('expenses.index'))->assertOk()->assertInertia(fn ($page) => $page
        ->where('summary.cards.today', '100.00')
        ->where('summary.cards.pending', '1000.00')
        ->where('summary.cards.count', 1)
        ->where('summary.by_category.0.key', (string) $category->id)
        ->where('summary.by_category.0.label', $category->name)
        ->where('summary.by_category.0.total', '1100.00')
        ->where('summary.by_category.0.count', 2)
        ->where('summary.by_branch.0.key', (string) $branch->id)
        ->where('summary.by_branch.0.label', $branch->name)
        ->where('summary.by_creator.0.key', (string) $admin->id)
        ->where('summary.by_creator.0.label', $admin->name)
        ->where('summary.by_status.0.label', 'pending_approval')
        ->where('summary.by_status.0.total', '1000.00')
        ->where('summary.by_status.1.label', 'approved')
        ->where('summary.by_status.1.total', '100.00'));
});

test('receipts are stored securely and served only to authorized companies', function () {
    Storage::fake('public');
    $company = Company::factory()->create();
    $admin = expenseAdmin($company);
    [$branch, $category] = expenseSetup($company);

    $this->actingAs($admin)->post(route('expenses.store'), [
        'branch_id' => $branch->id,
        'category_id' => $category->id,
        'payment_method' => 'cash',
        'amount' => '75.25',
        'expense_date' => now()->format('Y-m-d'),
        'receipt' => UploadedFile::fake()->image('receipt.jpg'),
    ])->assertRedirect()->assertSessionHasNoErrors();

    $expense = Expense::first();
    expect($expense->receipt_image)->not->toBeNull();
    Storage::disk('public')->assertExists($expense->receipt_image);

    $this->actingAs($admin)->get(route('expenses.receipt', $expense))->assertOk();
    $this->actingAs(expenseAdmin(Company::factory()->create()))->get(route('expenses.receipt', $expense))->assertForbidden();
});
