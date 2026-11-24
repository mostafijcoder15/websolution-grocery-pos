import { Form, Link } from '@inertiajs/react';
import { ArrowLeft, LoaderCircle, Send, Star, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { StatusDot } from '@/components/ui/list-card';

type FeedbackDetail = {
    id: number;
    rating: number | null;
    feedback_type: string | null;
    subject: string | null;
    message: string | null;
    comment: string | null;
    response: string | null;
    responded_at: string | null;
    status: string;
    created_at: string;
    customer: {
        id: number;
        name: string;
        phone: string | null;
        email: string | null;
    } | null;
    branch: { id: number; name: string } | null;
    sale: {
        id: number;
        sale_no: string;
        total: string;
        sale_date: string;
    } | null;
    product: { id: number; name: string } | null;
    respondedBy: { id: number; name: string } | null;
};

export default function Show({
    feedback,
    canReply,
    canUpdate,
    canDelete,
    statuses,
}: {
    feedback: FeedbackDetail;
    canReply: boolean;
    canUpdate: boolean;
    canDelete: boolean;
    statuses: string[];
}) {
    const [confirmDelete, setConfirmDelete] = useState(false);
    const [reply, setReply] = useState('');
    const [resolve, setResolve] = useState(true);

    return (
        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-4 p-4 sm:p-6">
            <header className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <p className="text-[11px] font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Feedback · #{feedback.id}
                    </p>
                    <h1 className="mt-0.5 text-xl font-bold tracking-tight text-slate-900">
                        {feedback.subject || 'Customer Feedback'}
                    </h1>
                </div>
                <Button variant="outline" size="sm" className="h-9" asChild>
                    <Link href="/feedback">
                        <ArrowLeft className="size-4" /> Back
                    </Link>
                </Button>
            </header>

            <Card>
                <CardHeader>
                    <CardTitle className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-0.5">
                            {[1, 2, 3, 4, 5].map((star) => (
                                <Star
                                    key={star}
                                    className={
                                        feedback.rating !== null &&
                                        star <= feedback.rating
                                            ? 'size-4 fill-amber-400 text-amber-400'
                                            : 'size-4 text-slate-300'
                                    }
                                />
                            ))}
                        </span>
                        <StatusDot
                            dotClassName={
                                feedback.status === 'rejected'
                                    ? 'bg-red-500'
                                    : 'bg-amber-500'
                            }
                            textClassName={
                                feedback.status === 'rejected'
                                    ? 'text-red-700'
                                    : 'text-amber-700'
                            }
                        >
                            {feedback.status}
                        </StatusDot>
                        <span className="text-xs font-normal text-slate-500">
                            {feedback.feedback_type}
                        </span>
                    </CardTitle>
                    <CardDescription>
                        Submitted{' '}
                        {new Date(feedback.created_at).toLocaleString('en-GB')}
                    </CardDescription>
                </CardHeader>
                <CardContent className="grid gap-4 text-sm">
                    <p className="rounded-lg bg-slate-50 p-3 text-slate-800">
                        {feedback.message || feedback.comment || '—'}
                    </p>
                    <dl className="grid gap-2 sm:grid-cols-2">
                        <div>
                            <dt className="text-xs text-slate-500">Customer</dt>
                            <dd className="font-semibold">
                                {feedback.customer
                                    ? `${feedback.customer.name} (${feedback.customer.phone ?? '—'})`
                                    : 'Walk-in'}
                            </dd>
                        </div>
                        <div>
                            <dt className="text-xs text-slate-500">Branch</dt>
                            <dd className="font-semibold">
                                {feedback.branch?.name ?? '—'}
                            </dd>
                        </div>
                        <div>
                            <dt className="text-xs text-slate-500">Invoice</dt>
                            <dd className="font-semibold">
                                {feedback.sale
                                    ? `${feedback.sale.sale_no} · ${feedback.sale.total}`
                                    : '—'}
                            </dd>
                        </div>
                        <div>
                            <dt className="text-xs text-slate-500">Product</dt>
                            <dd className="font-semibold">
                                {feedback.product?.name ?? '—'}
                            </dd>
                        </div>
                    </dl>
                    {feedback.response && (
                        <div className="rounded-lg border border-emerald-100 bg-emerald-50 p-3">
                            <p className="text-xs font-semibold text-emerald-700">
                                Response by{' '}
                                {feedback.respondedBy?.name ?? 'staff'}
                                {feedback.responded_at
                                    ? ` · ${new Date(feedback.responded_at).toLocaleString('en-GB')}`
                                    : ''}
                            </p>
                            <p className="mt-1 text-slate-800">
                                {feedback.response}
                            </p>
                        </div>
                    )}
                </CardContent>
            </Card>

            {canReply && (
                <Card>
                    <CardHeader>
                        <CardTitle>Reply to customer</CardTitle>
                        <CardDescription>
                            Replies are recorded with your name and timestamp.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <Form
                            action={`/feedback/${feedback.id}/reply`}
                            method="post"
                            options={{ preserveScroll: true }}
                            className="grid gap-3"
                        >
                            {({ processing, errors }) => (
                                <>
                                    <textarea
                                        name="response"
                                        value={reply}
                                        onChange={(event) =>
                                            setReply(event.target.value)
                                        }
                                        rows={4}
                                        placeholder="Write a professional response..."
                                        className="border-input min-h-24 w-full rounded-md border bg-white px-3 py-2 text-sm outline-none"
                                    />
                                    {(errors as Record<string, string>)
                                        .response && (
                                        <p className="text-xs text-red-600">
                                            {
                                                (
                                                    errors as Record<
                                                        string,
                                                        string
                                                    >
                                                ).response
                                            }
                                        </p>
                                    )}
                                    <label className="flex items-center gap-2 text-sm text-slate-600">
                                        <input
                                            type="checkbox"
                                            checked={resolve}
                                            onChange={(event) =>
                                                setResolve(event.target.checked)
                                            }
                                            className="size-4"
                                        />
                                        Mark as resolved after replying
                                    </label>
                                    <input
                                        type="hidden"
                                        name="status"
                                        value={
                                            resolve ? 'resolved' : 'responded'
                                        }
                                    />
                                    <Button
                                        type="submit"
                                        size="sm"
                                        className="h-9 w-fit"
                                        disabled={
                                            processing ||
                                            reply.trim().length < 3
                                        }
                                    >
                                        {processing && (
                                            <LoaderCircle className="size-4 animate-spin" />
                                        )}
                                        <Send className="size-4" /> Send Reply
                                    </Button>
                                </>
                            )}
                        </Form>
                    </CardContent>
                </Card>
            )}

            <div className="flex flex-wrap gap-2">
                {canUpdate && (
                    <Form
                        action={`/feedback/${feedback.id}/status`}
                        method="patch"
                        options={{ preserveScroll: true }}
                        className="flex items-center gap-2"
                    >
                        <select
                            name="status"
                            defaultValue={feedback.status}
                            aria-label="Change status"
                            className="border-input h-9 rounded-md border bg-white px-3 text-sm outline-none"
                        >
                            {statuses.map((status) => (
                                <option key={status} value={status}>
                                    {status}
                                </option>
                            ))}
                        </select>
                        <Button
                            type="submit"
                            variant="outline"
                            size="sm"
                            className="h-9"
                        >
                            Update Status
                        </Button>
                    </Form>
                )}
                {canDelete && !confirmDelete && (
                    <Button
                        variant="outline"
                        size="sm"
                        className="h-9 text-red-600"
                        onClick={() => setConfirmDelete(true)}
                    >
                        <Trash2 className="size-4" /> Delete
                    </Button>
                )}
                {canDelete && confirmDelete && (
                    <Form
                        action={`/feedback/${feedback.id}`}
                        method="delete"
                        className="flex items-center gap-2"
                    >
                        <span className="text-sm text-slate-600">
                            Delete permanently?
                        </span>
                        <Button
                            type="submit"
                            size="sm"
                            className="h-9 bg-red-600 hover:bg-red-700"
                        >
                            Confirm
                        </Button>
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-9"
                            onClick={() => setConfirmDelete(false)}
                        >
                            Cancel
                        </Button>
                    </Form>
                )}
            </div>
        </main>
    );
}
