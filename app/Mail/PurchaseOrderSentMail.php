<?php

namespace App\Mail;

use App\Models\PurchaseOrder;
use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class PurchaseOrderSentMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(public PurchaseOrder $order) {}

    public function envelope(): Envelope
    {
        $company = trim((string) $this->order->company->name);

        return new Envelope(
            subject: $company !== ''
                ? "Purchase Order {$this->order->po_no} — {$company}"
                : "Purchase Order {$this->order->po_no}",
        );
    }

    public function content(): Content
    {
        return new Content(
            markdown: 'emails.purchase-order-sent',
            with: [
                'order' => $this->order,
                'company' => $this->order->company,
                'supplier' => $this->order->supplier,
                'branch' => $this->order->branch,
            ],
        );
    }
}
