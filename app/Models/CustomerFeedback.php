<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class CustomerFeedback extends Model
{
    use HasFactory;

    protected $table = 'customer_feedback';

    public const STATUS_PENDING = 'pending';

    public const STATUS_REVIEWED = 'reviewed';

    public const STATUS_RESOLVED = 'resolved';

    public const STATUS_REJECTED = 'rejected';

    // Legacy statuses kept readable for existing rows.
    public const STATUS_OPEN = 'open';

    public const STATUS_RESPONDED = 'responded';

    public const STATUS_CLOSED = 'closed';

    /** @return array<int, string> */
    public static function statuses(): array
    {
        return [
            self::STATUS_PENDING,
            self::STATUS_REVIEWED,
            self::STATUS_RESOLVED,
            self::STATUS_REJECTED,
            self::STATUS_OPEN,
            self::STATUS_RESPONDED,
            self::STATUS_CLOSED,
        ];
    }

    public const TYPE_SERVICE = 'service';

    public const TYPE_PRODUCT = 'product';

    public const TYPE_DELIVERY = 'delivery';

    public const TYPE_OVERALL = 'overall';

    public const TYPE_BRANCH = 'branch';

    public const TYPE_EXPERIENCE = 'experience';

    public const TYPE_STAFF = 'staff';

    public const TYPE_ORDER = 'order';

    /** @return array<int, string> */
    public static function types(): array
    {
        return [
            self::TYPE_SERVICE,
            self::TYPE_PRODUCT,
            self::TYPE_DELIVERY,
            self::TYPE_OVERALL,
            self::TYPE_BRANCH,
            self::TYPE_EXPERIENCE,
            self::TYPE_STAFF,
            self::TYPE_ORDER,
        ];
    }

    protected $fillable = [
        'company_id',
        'branch_id',
        'sale_id',
        'customer_id',
        'product_id',
        'rating',
        'feedback_type',
        'subject',
        'comment',
        'message',
        'response',
        'responded_by',
        'responded_at',
        'status',
    ];

    protected function casts(): array
    {
        return [
            'rating' => 'integer',
            'responded_at' => 'datetime',
        ];
    }

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class);
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class);
    }

    public function sale(): BelongsTo
    {
        return $this->belongsTo(Sale::class);
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }

    public function respondedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'responded_by');
    }

    /** @param  Builder<CustomerFeedback>  $query */
    public function scopeForCompany(Builder $query, ?int $companyId): Builder
    {
        if ($companyId === null) {
            return $query;
        }

        return $query->where($this->getTable().'.company_id', $companyId);
    }

    public function isPositive(): bool
    {
        return $this->rating !== null && $this->rating >= 4;
    }

    public function isNegative(): bool
    {
        return $this->rating !== null && $this->rating <= 2;
    }

    public function isPending(): bool
    {
        return in_array($this->status, [self::STATUS_PENDING, self::STATUS_OPEN], true);
    }
}
