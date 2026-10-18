<?php

namespace App\Http\Controllers;

use App\Models\AuditLog;
use App\Models\Branch;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

class AuditLogController extends Controller
{
    public function index(Request $request): Response
    {
        Gate::authorize('viewAny', AuditLog::class);

        $user = $request->user();
        $filters = $this->filters($request);

        $logs = $this->baseQuery($user, $filters)
            ->with(['user:id,name', 'branch:id,name'])
            ->orderByDesc('audit_logs.created_at')
            ->orderByDesc('audit_logs.id')
            ->paginate(20)
            ->withQueryString();

        return Inertia::render('admin/audit-logs/index', [
            'logs' => $logs,
            'filters' => $filters,
            'entityTypes' => $this->entityTypes($user),
            'branchOptions' => $this->branchOptions($user),
            'userOptions' => $this->userOptions($user),
        ]);
    }

    public function show(Request $request, AuditLog $auditLog): Response
    {
        Gate::authorize('view', $auditLog);
        $this->ensureScoped($request, $auditLog);

        $auditLog->load(['company:id,name', 'branch:id,name', 'user:id,name']);

        return Inertia::render('admin/audit-logs/show', [
            'log' => $auditLog,
        ]);
    }

    /** @return array<string, mixed> */
    private function filters(Request $request): array
    {
        return [
            'search' => trim((string) $request->query('search', '')),
            'entity_type' => $request->query('entity_type'),
            'branch' => $request->query('branch'),
            'user' => $request->query('user'),
            'from' => $request->query('from'),
            'to' => $request->query('to'),
        ];
    }

    /** @param array<string, mixed> $filters */
    private function baseQuery(?User $user, array $filters): Builder
    {
        $search = $filters['search'] ?? '';

        return AuditLog::query()
            ->when($user?->company_id !== null, fn ($query) => $query->where('audit_logs.company_id', $user->company_id))
            ->when($search !== '', fn ($query) => $query->where(function ($query) use ($search): void {
                $query->where('audit_logs.action', 'like', "%{$search}%")
                    ->orWhere('audit_logs.entity_type', 'like', "%{$search}%");
            }))
            ->when(is_string($filters['entity_type'] ?? null) && $filters['entity_type'] !== '', fn ($query) => $query->where('audit_logs.entity_type', $filters['entity_type']))
            ->when(is_numeric($filters['branch'] ?? null), fn ($query) => $query->where('audit_logs.branch_id', (int) $filters['branch']))
            ->when(is_numeric($filters['user'] ?? null), fn ($query) => $query->where('audit_logs.user_id', (int) $filters['user']))
            ->when($this->isDate($filters['from'] ?? null), fn ($query) => $query->whereDate('audit_logs.created_at', '>=', $filters['from']))
            ->when($this->isDate($filters['to'] ?? null), fn ($query) => $query->whereDate('audit_logs.created_at', '<=', $filters['to']));
    }

    /** @return array<int, string> */
    private function entityTypes(?User $user): array
    {
        return AuditLog::query()
            ->when($user?->company_id !== null, fn ($query) => $query->where('audit_logs.company_id', $user->company_id))
            ->distinct()
            ->orderBy('audit_logs.entity_type')
            ->pluck('audit_logs.entity_type')
            ->all();
    }

    /** @return array<int, array{id: int, name: string}> */
    private function branchOptions(?User $user): array
    {
        if ($user === null) {
            return [];
        }

        return Branch::query()
            ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
            ->orderBy('name')
            ->limit(200)
            ->get(['id', 'name'])
            ->map(fn (Branch $branch) => ['id' => $branch->id, 'name' => $branch->name])
            ->all();
    }

    /** @return array<int, array{id: int, name: string}> */
    private function userOptions(?User $user): array
    {
        if ($user === null) {
            return [];
        }

        return User::query()
            ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
            ->orderBy('name')
            ->limit(200)
            ->get(['id', 'name'])
            ->map(fn (User $staff) => ['id' => $staff->id, 'name' => $staff->name])
            ->all();
    }

    private function isDate(mixed $value): bool
    {
        return is_string($value) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $value) === 1;
    }

    private function ensureScoped(Request $request, AuditLog $auditLog): void
    {
        abort_unless($request->user()->company_id === null || $request->user()->company_id === $auditLog->company_id, 404);
    }
}
