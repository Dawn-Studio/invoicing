import { cn } from "@dawnstudio/ui/lib/utils";
import { ArrowUpRight, Search, X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import type { Category, Integration } from "../integrations";
import { IntegrationMark } from "./integration-mark";

export type BrowserItem = Pick<
	Integration,
	"slug" | "name" | "category" | "summary" | "connect" | "keywords" | "mark"
>;

type Filter = Category | "all";

interface Props {
	items: BrowserItem[];
	categories: { id: Category; label: string }[];
	/** Where people ask for a missing integration. */
	requestUrl: string;
}

const normalize = (text: string) => text.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

/**
 * Every integration in one calm grid, with a search box and category filters. The query and
 * category live in the URL (?q=, ?category=), so a filtered view can be linked to.
 */
export function IntegrationBrowser({ items, categories, requestUrl }: Props) {
	const reducedMotion = useReducedMotion();
	// Cards only animate once someone filters; filters from the link apply instantly.
	const [touched, setTouched] = useState(false);
	const still = reducedMotion || !touched;
	const input = useRef<HTMLInputElement>(null);
	const [query, setQuery] = useState("");
	const [filter, setFilter] = useState<Filter>("all");
	const deferred = useDeferredValue(query);
	const labels = useMemo(
		() => Object.fromEntries(categories.map((category) => [category.id, category.label])),
		[categories],
	);

	// Start from the link's filters, including #category anchors.
	const loaded = useRef(false);
	useEffect(() => {
		const params = new URLSearchParams(window.location.search);
		const wanted = params.get("category") ?? window.location.hash.slice(1);
		if (categories.some((category) => category.id === wanted)) setFilter(wanted as Category);
		setQuery(params.get("q") ?? "");
	}, [categories]);

	// Keep the URL in step, without adding history entries. Skipped on the first render, which
	// still has the defaults rather than the link's filters.
	useEffect(() => {
		if (!loaded.current) {
			loaded.current = true;
			return;
		}
		const url = new URL(window.location.href);
		url.hash = "";
		if (query.trim()) url.searchParams.set("q", query.trim());
		else url.searchParams.delete("q");
		if (filter !== "all") url.searchParams.set("category", filter);
		else url.searchParams.delete("category");
		window.history.replaceState(null, "", url);
	}, [query, filter]);

	// "/" jumps to the search box, as on most docs sites.
	useEffect(() => {
		const onKey = (event: KeyboardEvent) => {
			if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) return;
			const target = event.target as HTMLElement | null;
			if (target?.closest("input, textarea, [contenteditable='true']")) return;
			event.preventDefault();
			input.current?.focus();
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, []);

	const matchesQuery = useMemo(() => {
		const words = normalize(deferred).split(/\s+/).filter(Boolean);
		return (item: BrowserItem) => {
			if (words.length === 0) return true;
			const haystack = normalize(
				[item.name, item.summary, item.connect, labels[item.category], ...item.keywords].join(" "),
			);
			return words.every((word) => haystack.includes(word));
		};
	}, [deferred, labels]);

	const searched = items.filter(matchesQuery);
	const shown = searched.filter((item) => filter === "all" || item.category === filter);
	const count = (id: Filter) =>
		id === "all" ? searched.length : searched.filter((item) => item.category === id).length;

	const clear = () => {
		setQuery("");
		setFilter("all");
		input.current?.focus();
	};

	return (
		<div className="flex flex-col gap-8">
			<div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
				<label className="relative block w-full lg:max-w-sm">
					<span className="sr-only">Search integrations</span>
					<Search
						aria-hidden="true"
						className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
					/>
					<input
						ref={input}
						type="search"
						value={query}
						onChange={(event) => {
							setTouched(true);
							setQuery(event.target.value);
						}}
						onKeyDown={(event) => {
							if (event.key === "Escape" && query) {
								event.preventDefault();
								setQuery("");
							}
						}}
						placeholder="Search integrations"
						autoComplete="off"
						spellCheck={false}
						className="h-11 w-full rounded-xl bg-muted/60 pr-11 pl-10 text-[0.9375rem] outline-none transition-colors placeholder:text-muted-foreground focus:bg-muted focus-visible:ring-2 focus-visible:ring-ring/40 [&::-webkit-search-cancel-button]:hidden"
					/>
					{query ? (
						<button
							type="button"
							onClick={() => {
								setQuery("");
								input.current?.focus();
							}}
							className="absolute top-1/2 right-2 flex size-7 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
							aria-label="Clear search"
						>
							<X className="size-3.5" />
						</button>
					) : (
						<kbd className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 rounded-md bg-background px-1.5 py-0.5 font-sans text-xs text-muted-foreground">
							/
						</kbd>
					)}
				</label>

				<fieldset className="-mx-5 flex min-w-0 gap-1 overflow-x-auto px-5 pb-1 sm:mx-0 sm:px-0 lg:pb-0">
					<legend className="sr-only">Category</legend>
					{(["all", ...categories.map((category) => category.id)] as Filter[]).map((id) => {
						const active = filter === id;
						return (
							<button
								key={id}
								type="button"
								aria-pressed={active}
								onClick={() => {
									setTouched(true);
									setFilter(id);
								}}
								className={cn(
									"inline-flex h-9 shrink-0 items-center gap-2 rounded-lg px-3.5 text-sm transition-colors",
									active
										? "bg-foreground text-background"
										: "text-muted-foreground hover:bg-muted hover:text-foreground",
								)}
							>
								{id === "all" ? "All" : labels[id]}
								<span
									className={cn(
										"font-mono text-xs tabular-nums",
										active ? "text-background/60" : "text-muted-foreground/70",
									)}
								>
									{count(id)}
								</span>
							</button>
						);
					})}
				</fieldset>
			</div>

			<p className="sr-only" aria-live="polite">
				{shown.length === 1 ? "1 integration" : `${shown.length} integrations`}
			</p>

			{shown.length > 0 ? (
				<ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
					<AnimatePresence mode="popLayout" initial={false}>
						{shown.map((item) => (
							<motion.li
								key={item.slug}
								layout={!still}
								initial={still ? false : { opacity: 0, scale: 0.98 }}
								animate={{ opacity: 1, scale: 1 }}
								exit={still ? undefined : { opacity: 0, scale: 0.98 }}
								transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
							>
								<Card item={item} category={labels[item.category] ?? ""} />
							</motion.li>
						))}
					</AnimatePresence>
				</ul>
			) : (
				<div className="flex flex-col items-center gap-4 rounded-2xl bg-muted/40 px-6 py-20 text-center">
					<p className="text-[1.0625rem] font-medium">
						Nothing matches {query.trim() ? `“${query.trim()}”` : "that"}
						{filter !== "all" ? ` in ${labels[filter]}` : ""}.
					</p>
					<p className="max-w-sm text-[0.9375rem] text-muted-foreground">
						Try another word, or ask for the integration you need.
					</p>
					<div className="flex flex-wrap justify-center gap-2">
						<button
							type="button"
							onClick={clear}
							className="inline-flex h-9 items-center rounded-lg bg-foreground px-3.5 text-sm font-medium text-background transition-opacity hover:opacity-90"
						>
							Show all
						</button>
						<a
							href={requestUrl}
							className="inline-flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
						>
							Request one <ArrowUpRight className="size-3.5" />
						</a>
					</div>
				</div>
			)}
		</div>
	);
}

function Card({ item, category }: { item: BrowserItem; category: string }) {
	return (
		<a
			href={`/integrations/${item.slug}`}
			className="group flex h-full flex-col gap-5 rounded-2xl bg-muted/45 p-6 transition-colors hover:bg-muted dark:bg-card dark:hover:bg-muted"
		>
			<div className="flex items-start gap-3.5">
				<span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-background">
					<IntegrationMark mark={item.mark} />
				</span>
				<div className="flex min-w-0 flex-1 flex-col">
					<span className="font-medium">{item.name}</span>
					<span className="text-sm text-muted-foreground">{category}</span>
				</div>
				<ArrowUpRight
					aria-hidden="true"
					className="size-4 text-muted-foreground opacity-0 transition-[opacity,transform] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100 group-focus-visible:opacity-100"
				/>
			</div>
			<p className="text-[0.9375rem] leading-relaxed text-pretty text-muted-foreground">
				{item.summary}
			</p>
		</a>
	);
}
