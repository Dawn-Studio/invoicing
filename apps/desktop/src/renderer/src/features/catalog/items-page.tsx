import { formatRate } from "@dawnstudio/core";
import { UnitTag } from "@dawnstudio/ui/components/amount";
import { Badge } from "@dawnstudio/ui/components/badge";
import { Button } from "@dawnstudio/ui/components/button";
import {
	Empty,
	EmptyContent,
	EmptyDescription,
	EmptyHeader,
	EmptyMedia,
	EmptyTitle,
} from "@dawnstudio/ui/components/empty";
import { Label } from "@dawnstudio/ui/components/label";
import { Switch } from "@dawnstudio/ui/components/switch";
import { cn } from "@dawnstudio/ui/lib/utils";
import { Package, Plus } from "lucide-react";
import { useDeferredValue, useState } from "react";
import {
	ListHead,
	ListSearch,
	ListSummary,
	ListToolbar,
	listRowClass,
} from "../../components/list";
import { Page, PageSection } from "../../components/page";
import { formatAmount } from "../../lib/format";
import { useCatalog, useTaxRates } from "../../lib/queries";
import { CatalogItemDialog, type ItemDialogState } from "./catalog-item-dialog";

/** The catalog: services and products you bill often. */
export function ItemsPage() {
	const [search, setSearch] = useState("");
	const [includeArchived, setIncludeArchived] = useState(false);
	const [dialog, setDialog] = useState<ItemDialogState>({ mode: "closed" });
	const query = useDeferredValue(search.trim());
	const { data: items, isPending } = useCatalog({ search: query || undefined, includeArchived });
	const { data: taxRates = [] } = useTaxRates();
	const isFiltered = query !== "" || includeArchived;
	const add = () => setDialog({ mode: "new" });

	const empty = !isPending && items?.length === 0 && !isFiltered;

	return (
		<Page
			title="Items"
			flush={!empty}
			actions={
				<Button size="sm" onClick={add}>
					<Plus />
					New item
				</Button>
			}
		>
			<CatalogItemDialog state={dialog} onClose={() => setDialog({ mode: "closed" })} />
			{empty ? (
				<PageSection>
					<Empty className="py-24">
						<EmptyHeader>
							<EmptyMedia variant="icon">
								<Package />
							</EmptyMedia>
							<EmptyTitle>No saved items yet</EmptyTitle>
							<EmptyDescription>
								Save what you bill often, like an hourly rate or a monthly retainer, and add it to
								an invoice in one pick.
							</EmptyDescription>
						</EmptyHeader>
						<EmptyContent>
							<Button onClick={add}>
								<Plus />
								Add your first item
							</Button>
						</EmptyContent>
					</Empty>
				</PageSection>
			) : (
				<>
					<PageSection>
						<ListToolbar>
							<div className="flex items-center gap-2">
								<Switch
									id="show-archived-items"
									checked={includeArchived}
									onCheckedChange={setIncludeArchived}
									size="sm"
								/>
								<Label htmlFor="show-archived-items" className="font-normal text-muted-foreground">
									Show archived
								</Label>
							</div>
							<ListSearch
								value={search}
								onChange={setSearch}
								placeholder="Search items"
								label="Search items"
								className="ml-auto"
							/>
						</ListToolbar>
					</PageSection>
					<PageSection>
						<ListHead>
							<span className="min-w-0 flex-1">Item</span>
							<span className="hidden w-28 shrink-0 md:block">Billed</span>
							<span className="hidden w-40 shrink-0 md:block">Tax</span>
							<span className="w-28 shrink-0 text-right">Price</span>
							<span className="w-10 shrink-0" />
						</ListHead>
						{items?.length === 0 ? (
							<p className="border-b py-16 text-center text-[0.9375rem] text-muted-foreground">
								No items match “{query}”.
							</p>
						) : (
							<ul className="flex flex-col">
								{items?.map((item) => {
									const tax = taxRates.find((rate) => rate.id === item.taxRateId);
									return (
										<li key={item.id}>
											<button
												type="button"
												onClick={() => setDialog({ mode: "edit", item })}
												className={cn(
													listRowClass({}),
													"w-full text-left hover:bg-accent/60 focus-visible:bg-accent/60 focus-visible:outline-none",
												)}
											>
												<span className="flex min-w-0 flex-1 items-center gap-2">
													<span
														className={cn("truncate", item.archivedAt && "text-muted-foreground")}
													>
														{item.description}
													</span>
													{item.archivedAt ? <Badge variant="outline">Archived</Badge> : null}
												</span>
												<span className="hidden w-28 shrink-0 truncate text-sm text-muted-foreground md:block">
													{item.unit ? `Per ${item.unit}` : "Fixed"}
												</span>
												<span className="hidden w-40 shrink-0 truncate text-sm text-muted-foreground md:block">
													{tax ? `${tax.name} ${formatRate(tax.rate)}%` : "No tax"}
												</span>
												<span className="w-28 shrink-0 text-right tabular-nums">
													{formatAmount(item.unitPrice, item.currency)}
												</span>
												<span className="w-10 shrink-0">
													<UnitTag>{item.currency}</UnitTag>
												</span>
											</button>
										</li>
									);
								})}
							</ul>
						)}
						<ListSummary>
							<span>{items ? `${items.length} ${items.length === 1 ? "item" : "items"}` : ""}</span>
						</ListSummary>
					</PageSection>
				</>
			)}
		</Page>
	);
}
