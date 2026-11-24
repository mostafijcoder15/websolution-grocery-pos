import { Form, Link } from '@inertiajs/react';
import { ArrowLeft, LoaderCircle, Star } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';

export default function Create({
    branchOptions,
    customerOptions,
    types,
}: {
    branchOptions: { id: number; name: string }[];
    customerOptions: { id: number; name: string }[];
    types: string[];
}) {
    const [rating, setRating] = useState(5);

    return (
        <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 p-4 sm:p-6">
            <header className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <p className="text-[11px] font-semibold tracking-[0.16em] text-slate-400 uppercase">
                        Customers · Feedback
                    </p>
                    <h1 className="mt-0.5 text-xl font-bold tracking-tight text-slate-900">
                        Record Feedback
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
                    <CardTitle>New feedback</CardTitle>
                    <CardDescription>
                        Capture ratings for a sale, product, branch or overall
                        experience.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <Form
                        action="/feedback"
                        method="post"
                        className="grid gap-4"
                    >
                        {({ processing, errors }) => {
                            const fieldErrors = errors as Record<
                                string,
                                string
                            >;
                            return (
                                <>
                                    <div className="grid gap-4 sm:grid-cols-2">
                                        <label className="grid gap-1 text-sm">
                                            <span className="font-medium">
                                                Branch
                                            </span>
                                            <select
                                                name="branch_id"
                                                className="border-input h-9 rounded-md border bg-white px-3 outline-none"
                                            >
                                                <option value="">
                                                    Select branch
                                                </option>
                                                {branchOptions.map((option) => (
                                                    <option
                                                        key={option.id}
                                                        value={option.id}
                                                    >
                                                        {option.name}
                                                    </option>
                                                ))}
                                            </select>
                                            {fieldErrors.branch_id && (
                                                <span className="text-xs text-red-600">
                                                    {fieldErrors.branch_id}
                                                </span>
                                            )}
                                        </label>
                                        <label className="grid gap-1 text-sm">
                                            <span className="font-medium">
                                                Customer (optional)
                                            </span>
                                            <select
                                                name="customer_id"
                                                className="border-input h-9 rounded-md border bg-white px-3 outline-none"
                                            >
                                                <option value="">
                                                    Walk-in
                                                </option>
                                                {customerOptions.map(
                                                    (option) => (
                                                        <option
                                                            key={option.id}
                                                            value={option.id}
                                                        >
                                                            {option.name}
                                                        </option>
                                                    ),
                                                )}
                                            </select>
                                        </label>
                                    </div>
                                    <div className="grid gap-4 sm:grid-cols-2">
                                        <label className="grid gap-1 text-sm">
                                            <span className="font-medium">
                                                Feedback type
                                            </span>
                                            <select
                                                name="feedback_type"
                                                defaultValue="overall"
                                                className="border-input h-9 rounded-md border bg-white px-3 outline-none"
                                            >
                                                {types.map((type) => (
                                                    <option
                                                        key={type}
                                                        value={type}
                                                    >
                                                        {type}
                                                    </option>
                                                ))}
                                            </select>
                                        </label>
                                        <div className="grid gap-1 text-sm">
                                            <span className="font-medium">
                                                Rating
                                            </span>
                                            <div className="flex items-center gap-1">
                                                {[1, 2, 3, 4, 5].map((star) => (
                                                    <button
                                                        key={star}
                                                        type="button"
                                                        onClick={() =>
                                                            setRating(star)
                                                        }
                                                        aria-label={`${star} star${star > 1 ? 's' : ''}`}
                                                    >
                                                        <Star
                                                            className={
                                                                star <= rating
                                                                    ? 'size-6 fill-amber-400 text-amber-400'
                                                                    : 'size-6 text-slate-300'
                                                            }
                                                        />
                                                    </button>
                                                ))}
                                            </div>
                                            <input
                                                type="hidden"
                                                name="rating"
                                                value={rating}
                                            />
                                        </div>
                                    </div>
                                    <div className="grid gap-4 sm:grid-cols-2">
                                        <label className="grid gap-1 text-sm">
                                            <span className="font-medium">
                                                Invoice ID (optional)
                                            </span>
                                            <Input
                                                name="sale_id"
                                                inputMode="numeric"
                                                placeholder="Sale ID"
                                            />
                                        </label>
                                        <label className="grid gap-1 text-sm">
                                            <span className="font-medium">
                                                Product ID (optional)
                                            </span>
                                            <Input
                                                name="product_id"
                                                inputMode="numeric"
                                                placeholder="Product ID"
                                            />
                                        </label>
                                    </div>
                                    <label className="grid gap-1 text-sm">
                                        <span className="font-medium">
                                            Subject (optional)
                                        </span>
                                        <Input
                                            name="subject"
                                            maxLength={255}
                                            placeholder="Short summary"
                                        />
                                    </label>
                                    <label className="grid gap-1 text-sm">
                                        <span className="font-medium">
                                            Message
                                        </span>
                                        <textarea
                                            name="message"
                                            rows={4}
                                            required
                                            minLength={3}
                                            placeholder="What did the customer say?"
                                            className="border-input min-h-24 w-full rounded-md border bg-white px-3 py-2 outline-none"
                                        />
                                        {fieldErrors.message && (
                                            <span className="text-xs text-red-600">
                                                {fieldErrors.message}
                                            </span>
                                        )}
                                    </label>
                                    <Button
                                        type="submit"
                                        size="sm"
                                        className="h-9 w-fit"
                                        disabled={processing}
                                    >
                                        {processing && (
                                            <LoaderCircle className="size-4 animate-spin" />
                                        )}{' '}
                                        Submit Feedback
                                    </Button>
                                </>
                            );
                        }}
                    </Form>
                </CardContent>
            </Card>
        </main>
    );
}
