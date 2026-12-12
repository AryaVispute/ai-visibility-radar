"use client";

import { Pencil, Plus, Search, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { CategoryTag } from "@/components/shared/category-tag";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { capitalize } from "@/lib/format";
import { PROMPT_CATEGORIES, type Prompt, type PromptCategory } from "@/lib/types";
import { DeletePromptDialog } from "./delete-prompt-dialog";
import { useNotify } from "./notices-provider";
import { PromptDialog, type PromptDraft } from "./prompt-dialog";

type CategoryFilter = PromptCategory | "all";

function truncate(text: string, n = 56) {
  return text.length > n ? `${text.slice(0, n - 1)}…` : text;
}

/** Prompt bank with search, category filter and local add/edit/delete. */
export function PromptTable({ initialPrompts }: { initialPrompts: Prompt[] }) {
  const notify = useNotify();
  const [prompts, setPrompts] = useState(initialPrompts);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<CategoryFilter>("all");
  const [editing, setEditing] = useState<Prompt | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleting, setDeleting] = useState<Prompt | null>(null);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return prompts.filter((p) => (category === "all" || p.category === category) && (!q || p.text.toLowerCase().includes(q)));
  }, [prompts, query, category]);

  const activeCount = prompts.filter((p) => p.active).length;

  function openAdd() {
    setEditing(null);
    setDialogOpen(true);
  }

  function openEdit(prompt: Prompt) {
    setEditing(prompt);
    setDialogOpen(true);
  }

  function save(draft: PromptDraft) {
    if (editing) {
      setPrompts((list) => list.map((p) => (p.id === editing.id ? { ...p, ...draft } : p)));
      notify({ title: "Prompt saved", message: truncate(draft.text) });
    } else {
      setPrompts((list) => [...list, { id: `p-${crypto.randomUUID().slice(0, 8)}`, ...draft }]);
      notify({ title: "Prompt added", message: draft.active ? "It will be asked in the next run." : "Paused until you activate it." });
    }
    setDialogOpen(false);
  }

  function toggle(prompt: Prompt, active: boolean) {
    setPrompts((list) => list.map((p) => (p.id === prompt.id ? { ...p, active } : p)));
    notify({ title: active ? "Prompt activated" : "Prompt paused", message: truncate(prompt.text) });
  }

  function remove(prompt: Prompt) {
    setPrompts((list) => list.filter((p) => p.id !== prompt.id));
    setDeleting(null);
    notify({ title: "Prompt deleted", message: truncate(prompt.text), kind: "deleted" });
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="grid gap-1.5">
            <Label htmlFor="prompt-search" className="text-xs font-normal text-muted-foreground">Search</Label>
            <div className="relative">
              <Search aria-hidden className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input id="prompt-search" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a prompt" className="w-full pl-8 sm:w-72" />
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="prompt-category-filter" className="text-xs font-normal text-muted-foreground">Category</Label>
            <Select value={category} onValueChange={(v) => setCategory(v as CategoryFilter)}>
              <SelectTrigger id="prompt-category-filter" className="w-full sm:w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All categories</SelectItem>
                {PROMPT_CATEGORIES.map((c) => (
                  <SelectItem key={c} value={c}>
                    {capitalize(c)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <Button onClick={openAdd}>
          <Plus aria-hidden /> Add prompt
        </Button>
      </div>

      <p className="text-sm text-muted-foreground" aria-live="polite">
        <span className="num text-foreground">{visible.length}</span> shown, <span className="num text-foreground">{activeCount}</span> of{" "}
        <span className="num text-foreground">{prompts.length}</span> active
      </p>

      {visible.length === 0 ? (
        prompts.length === 0 ? (
          <EmptyState title="Your prompt bank is empty" description="Add the questions your buyers ask AI assistants. Each one is asked to every model on each run." action={<Button onClick={openAdd}>Add prompt</Button>} />
        ) : (
          <EmptyState
            icon={Search}
            title="No prompts match"
            description="Try a different word or category."
            action={
              <Button variant="outline" onClick={() => { setQuery(""); setCategory("all"); }}>
                Clear filters
              </Button>
            }
          />
        )
      ) : (
        <div className="rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-4">Prompt</TableHead>
                <TableHead className="hidden w-32 md:table-cell">Category</TableHead>
                <TableHead className="w-24">Active</TableHead>
                <TableHead className="w-24 pr-4 text-right">
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visible.map((p) => (
                <TableRow key={p.id} className={p.active ? undefined : "text-muted-foreground"}>
                  <TableCell className="max-w-0 whitespace-normal py-3 pl-4">
                    <p className="leading-snug">{p.text}</p>
                    <div className="mt-1.5 md:hidden">
                      <CategoryTag category={p.category} />
                    </div>
                  </TableCell>
                  <TableCell className="hidden md:table-cell">
                    <CategoryTag category={p.category} />
                  </TableCell>
                  <TableCell>
                    <Switch checked={p.active} onCheckedChange={(v) => toggle(p, v)} aria-label={`${p.active ? "Pause" : "Activate"} prompt: ${p.text}`} />
                  </TableCell>
                  <TableCell className="pr-4 text-right">
                    <div className="flex justify-end gap-1">
                      <Button variant="ghost" size="icon-sm" onClick={() => openEdit(p)} aria-label={`Edit prompt: ${p.text}`}>
                        <Pencil aria-hidden />
                      </Button>
                      <Button variant="ghost" size="icon-sm" onClick={() => setDeleting(p)} aria-label={`Delete prompt: ${p.text}`}>
                        <Trash2 aria-hidden />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <PromptDialog open={dialogOpen} onOpenChange={setDialogOpen} initial={editing} existingTexts={prompts.map((p) => p.text)} onSave={save} />
      <DeletePromptDialog prompt={deleting} onOpenChange={(open) => !open && setDeleting(null)} onConfirm={remove} />
    </div>
  );
}
