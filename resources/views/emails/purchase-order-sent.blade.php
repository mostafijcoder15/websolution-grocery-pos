<x-mail::message>
# Purchase Order {{ $order->po_no }}

Hello {{ $supplier?->contact_name ?: ($supplier?->name ?? 'there') }},

{{ $company?->name ?? config('app.name') }} has placed the purchase order below. Please confirm it and arrange delivery.

**Order date:** {{ $order->order_date?->format('d M Y') ?? '—' }}  
**Expected date:** {{ $order->expected_date?->format('d M Y') ?? 'Not specified' }}  
**Deliver to:** {{ $branch?->name ?? '—' }}

<x-mail::table>
| Product | Qty | Unit cost | Line total |
| :------ | --: | --------: | ---------: |
@foreach ($order->items as $item)
| {{ $item->product?->name ?? '#'.$item->product_id }}@if ($item->product?->code) ({{ $item->product->code }})@endif | {{ rtrim(rtrim(number_format((float) $item->quantity, 3, '.', ''), '0'), '.') }} | {{ number_format((float) $item->unit_cost, 2) }} | {{ number_format((float) $item->line_total, 2) }} |
@endforeach
</x-mail::table>

**Subtotal:** {{ number_format((float) $order->subtotal, 2) }}  
**Discount:** -{{ number_format((float) $order->discount, 2) }}  
**Tax:** +{{ number_format((float) $order->tax, 2) }}  
**Total:** {{ number_format((float) $order->total, 2) }}{{ $company?->currency ? ' '.$company->currency : '' }}

@if ($order->note)
**Notes:** {{ $order->note }}

@endif
Please reply to this email with any questions about the order.

Thanks,<br>
{{ $company?->name ?? config('app.name') }}
</x-mail::message>
