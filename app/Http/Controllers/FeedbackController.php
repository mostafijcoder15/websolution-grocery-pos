<?php

namespace App\Http\Controllers;

use App\Http\Requests\Feedback\ReplyFeedbackRequest;
use App\Http\Requests\Feedback\StoreFeedbackRequest;
use App\Http\Requests\Feedback\UpdateFeedbackStatusRequest;
use App\Models\Branch;
use App\Models\Customer;
use App\Models\CustomerFeedback;
use App\Services\CustomerFeedbackService;
use App\Support\FlashToast;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

class FeedbackController extends Controller
{
    public function __construct(private readonly CustomerFeedbackService $feedbackService) {}

    public function index(Request $request): Response
    {
        Gate::authorize('viewAny', CustomerFeedback::class);

        $user = $request->user();
        $search = trim((string) $request->query('search', ''));
        $status = $request->query('status');
        $rating = $request->query('rating');
        $type = $request->query('type');
        $customerId = $request->query('customer');
        $branchId = $request->query('branch');
        $from = $request->query('from');
        $to = $request->query('to');

        $base = CustomerFeedback::query()
            ->when($user->company_id !== null, fn ($query) => $query->where('customer_feedback.company_id', $user->company_id));

        $feedback = (clone $base)
            ->with(['customer:id,name,phone', 'branch:id,name', 'sale:id,sale_no', 'product:id,name', 'respondedBy:id,name'])
            ->when($search !== '', fn ($query) => $query->where(function ($query) use ($search): void {
                $query->where('customer_feedback.subject', 'like', "%{$search}%")
                    ->orWhere('customer_feedback.message', 'like', "%{$search}%")
                    ->orWhere('customer_feedback.comment', 'like', "%{$search}%")
                    ->orWhereHas('customer', fn ($q) => $q->where('name', 'like', "%{$search}%")->orWhere('phone', 'like', "%{$search}%"));
            }))
            ->when(in_array($status, CustomerFeedback::statuses(), true), fn ($query) => $query->where('customer_feedback.status', $status))
            ->when(is_numeric($rating), fn ($query) => $query->where('customer_feedback.rating', (int) $rating))
            ->when(in_array($type, CustomerFeedback::types(), true), fn ($query) => $query->where('customer_feedback.feedback_type', $type))
            ->when(is_numeric($customerId), fn ($query) => $query->where('customer_feedback.customer_id', (int) $customerId))
            ->when(is_numeric($branchId), fn ($query) => $query->where('customer_feedback.branch_id', (int) $branchId))
            ->when($this->isDate($from), fn ($query) => $query->whereDate('customer_feedback.created_at', '>=', $from))
            ->when($this->isDate($to), fn ($query) => $query->whereDate('customer_feedback.created_at', '<=', $to))
            ->orderByDesc('customer_feedback.created_at')
            ->orderByDesc('customer_feedback.id')
            ->paginate(15)
            ->withQueryString();

        $stats = (clone $base);

        return Inertia::render('feedback/index', [
            'feedback' => $feedback,
            'filters' => [
                'search' => $search,
                'status' => $status,
                'rating' => $rating,
                'type' => $type,
                'customer' => $customerId,
                'branch' => $branchId,
                'from' => $from,
                'to' => $to,
            ],
            'summary' => [
                'total' => (clone $stats)->count(),
                'pending' => (clone $stats)->whereIn('status', [CustomerFeedback::STATUS_PENDING, CustomerFeedback::STATUS_OPEN])->count(),
                'positive' => (clone $stats)->where('rating', '>=', 4)->count(),
                'negative' => (clone $stats)->where('rating', '<=', 2)->count(),
                'averageRating' => round((float) (clone $stats)->whereNotNull('rating')->avg('rating'), 2),
            ],
            'distribution' => (clone $stats)
                ->selectRaw('rating, COUNT(*) as total')
                ->whereNotNull('rating')
                ->groupBy('rating')
                ->orderBy('rating')
                ->pluck('total', 'rating'),
            'branchOptions' => $this->branchOptions($request),
            'statuses' => CustomerFeedback::statuses(),
            'types' => CustomerFeedback::types(),
            'canCreate' => $user->can('create', CustomerFeedback::class),
        ]);
    }

    public function create(Request $request): Response
    {
        Gate::authorize('create', CustomerFeedback::class);

        return Inertia::render('feedback/create', [
            'branchOptions' => $this->branchOptions($request),
            'customerOptions' => $this->customerOptions($request),
            'types' => CustomerFeedback::types(),
        ]);
    }

    public function store(StoreFeedbackRequest $request): RedirectResponse
    {
        $feedback = $this->feedbackService->createFeedback($request->user(), $request->validated());
        FlashToast::success('Feedback submitted successfully.');

        return to_route('feedback.show', $feedback);
    }

    public function show(Request $request, CustomerFeedback $feedback): Response
    {
        Gate::authorize('view', $feedback);
        $this->ensureScoped($request, $feedback);

        $feedback->load(['company:id,name', 'branch:id,name', 'customer:id,name,phone,email', 'sale:id,sale_no,total,sale_date', 'product:id,name', 'respondedBy:id,name']);

        $user = $request->user();

        return Inertia::render('feedback/show', [
            'feedback' => $feedback,
            'canReply' => $user->can('reply', $feedback),
            'canUpdate' => $user->can('update', $feedback),
            'canDelete' => $user->can('delete', $feedback),
            'statuses' => CustomerFeedback::statuses(),
        ]);
    }

    public function reply(ReplyFeedbackRequest $request, CustomerFeedback $feedback): RedirectResponse
    {
        $this->ensureScoped($request, $feedback);

        $this->feedbackService->reply($request->user(), $feedback, $request->validated()['response'], $request->validated()['status'] ?? null);
        FlashToast::success('Reply sent to customer.');

        return to_route('feedback.show', $feedback);
    }

    public function updateStatus(UpdateFeedbackStatusRequest $request, CustomerFeedback $feedback): RedirectResponse
    {
        $this->ensureScoped($request, $feedback);

        $this->feedbackService->updateStatus($request->user(), $feedback, $request->validated()['status']);
        FlashToast::success('Feedback status updated.');

        return back();
    }

    public function destroy(Request $request, CustomerFeedback $feedback): RedirectResponse
    {
        Gate::authorize('delete', $feedback);
        $this->ensureScoped($request, $feedback);

        $this->feedbackService->delete($request->user(), $feedback);
        FlashToast::success('Feedback deleted.');

        return to_route('feedback.index');
    }

    public function report(Request $request): Response
    {
        Gate::authorize('viewAny', CustomerFeedback::class);

        $user = $request->user();
        $branchId = $request->query('branch');
        $from = $request->query('from');
        $to = $request->query('to');

        $scoped = fn ($query) => $query
            ->when($user->company_id !== null, fn ($q) => $q->where('customer_feedback.company_id', $user->company_id))
            ->when(is_numeric($branchId), fn ($q) => $q->where('customer_feedback.branch_id', (int) $branchId))
            ->when($this->isDate($from), fn ($q) => $q->whereDate('customer_feedback.created_at', '>=', $from))
            ->when($this->isDate($to), fn ($q) => $q->whereDate('customer_feedback.created_at', '<=', $to));

        $base = CustomerFeedback::query()->tap($scoped);

        return Inertia::render('feedback/report', [
            'filters' => ['branch' => $branchId, 'from' => $from, 'to' => $to],
            'summary' => [
                'total' => (clone $base)->count(),
                'averageRating' => round((float) (clone $base)->whereNotNull('rating')->avg('rating'), 2),
                'pending' => (clone $base)->whereIn('status', [CustomerFeedback::STATUS_PENDING, CustomerFeedback::STATUS_OPEN])->count(),
                'resolved' => (clone $base)->whereIn('status', [CustomerFeedback::STATUS_RESOLVED, CustomerFeedback::STATUS_CLOSED])->count(),
            ],
            'distribution' => (clone $base)
                ->selectRaw('rating, COUNT(*) as total')
                ->whereNotNull('rating')
                ->groupBy('rating')
                ->orderBy('rating')
                ->pluck('total', 'rating'),
            'byBranch' => (clone $base)
                ->join('branches', 'branches.id', '=', 'customer_feedback.branch_id')
                ->selectRaw('branches.id, branches.name, COUNT(*) as total, AVG(customer_feedback.rating) as average_rating')
                ->groupBy('branches.id', 'branches.name')
                ->orderByDesc('total')
                ->limit(50)
                ->get(),
            'byType' => (clone $base)
                ->selectRaw('feedback_type, COUNT(*) as total, AVG(rating) as average_rating')
                ->groupBy('feedback_type')
                ->orderByDesc('total')
                ->get(),
            'byDate' => (clone $base)
                ->selectRaw('DATE(customer_feedback.created_at) as day, COUNT(*) as total, AVG(rating) as average_rating')
                ->groupBy(DB::raw('DATE(customer_feedback.created_at)'))
                ->orderBy('day', 'desc')
                ->limit(30)
                ->get(),
            'branchOptions' => $this->branchOptions($request),
        ]);
    }

    /** @return array<int, array{id: int, name: string}> */
    private function branchOptions(Request $request): array
    {
        $user = $request->user();

        return Branch::query()
            ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
            ->where('is_active', true)
            ->orderBy('name')
            ->limit(200)
            ->get(['id', 'name'])
            ->map(fn (Branch $branch) => ['id' => $branch->id, 'name' => $branch->name])
            ->all();
    }

    /** @return array<int, array{id: int, name: string}> */
    private function customerOptions(Request $request): array
    {
        $user = $request->user();

        return Customer::query()
            ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
            ->where('is_active', true)
            ->orderBy('name')
            ->limit(200)
            ->get(['id', 'name'])
            ->map(fn (Customer $customer) => ['id' => $customer->id, 'name' => $customer->name])
            ->all();
    }

    private function ensureScoped(Request $request, CustomerFeedback $feedback): void
    {
        abort_unless($request->user()->company_id === null || $request->user()->company_id === $feedback->company_id, 404);
    }

    private function isDate(mixed $value): bool
    {
        return is_string($value) && $value !== '' && strtotime($value) !== false;
    }
}
