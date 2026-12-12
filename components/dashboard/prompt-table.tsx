"use client";

import Link from "next/link";
import { Lock, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { useMemo, useState, useTransition } from "react";
import { createPromptAction, deletePromptAction, setPromptActiveAction, updatePromptAction } from "@/app/dashboard/prompts/actions";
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

interface PromptTableProps {
  initialPrompts: Prompt[];
  /** Write controls are disabled unless the visitor is signed in as admin. */
  isAdmin: boolean;
}

/** Prompt bank with search and category filter. Writes go through server actions. */
export function PromptTable({ initialPrompts, isAdmin }: PromptTableProps) {
  const notify = useNotify();
  const [prompts, setPrompts] = useState(initialPrompts);
  // Adopt fresh server data after a write re-renders the page.
  const [syncedFrom, setSyncedFrom] = useState(initialPrompts);
  if (syncedFrom !== initialPrompts) {
    setSyncedFrom(initialPrompts);
    setPrompts(initialPrompts);
  }

  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<CategoryFilter>("all");
  const [editing, setEditing] = useState<Prompt | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleting, setDeleting] = useState<Prompt | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [deletePending, startDelete] = useTransition();
  const [, startToggle] = useTransition();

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

  async function save(draft: PromptDraft): Promise<string | null> {
    const result = editing ? await updatePromptAction(editing.id, draft) : await createPromptAction(draft);
    if (!result.ok) {
      notify({ title: editing ? "Prompt not saved" : "Prompt not added", message: result.error, kind: "error" });
      return result.error;
    }
    const saved = result.data;
    // The server re-render may already include the row, so replace by id rather than append.
    setPrompts((list) => (list.some((p) => p.id === saved.id) ? list.map((p) => (p.id === saved.id ? saved : p)) : [...list, saved]));
    notify(
      editing
        ? { title: "Prompt saved", message: truncate(saved.text) }
        : { title: "Prompt added", message: saved.active ? "It will be asked in the next run." : "Paused until you activate it." },
    );
    setDialogOpen(false);
    return null;
  }

  function toggle(prompt: Prompt, active: boolean) {
    setPendingId(prompt.id);
    startToggle(async () => {
      const result = await setPromptActiveAction(prompt.id, active);
      setPendingId(null);
      if (!result.ok) {
        notify({ title: "Prompt not changed", message: result.error, kind: "error" });
        return;
      }
      setPrompts((list) => list.map((p) => (p.id === prompt.id ? result.data : p)));
      notify({ title: active ? "Prompt activated" : "Prompt paused", message: truncate(prompt.text) });
    });
  }

  function remove(prompt: Prompt) {
    startDelete(async () => {
      const result = await deletePromptAction(prompt.id);
      setDeleting(null);
      if (!result.ok) {
        notify({ title: "Prompt not deleted", message: result.error, kind: "error" });
        return;
      }
      setPrompts((list) => list.filter((p) => p.id !== prompt.id));
      notify({ title: "Prompt deleted", message: truncate(prompt.text), kind: "deleted" });
    });
  }

  return (
    <div className="space-y-5">
      {!isAdmin ? (
        <div className="flex flex-col gap-3 rounded-lg border border-dashed px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-center gap-2 text-muted-foreground">
            <Lock aria-hidden className="size-4 shrink-0" />
            View only. Sign in as admin to add, edit or delete prompts.
          </p>
          <Button asChild variant="outline" size="sm">
            <Link href="/admin">Sign in</Link>
          </Button>
        </div>
      ) : null}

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
        <Button onClick={openAdd} disabled={!isAdmin}>
          <Plus aria-hidden /> Add prompt
        </Button>
      </div>

      <p className="text-sm text-muted-foreground" aria-live="polite">
        <span className="num text-foreground">{visible.length}</span> shown, <span className="num text-foreground">{activeCount}</span> of{" "}
        <span className="num text-foreground">{prompts.length}</span> active
      </p>

      {visible.length === 0 ? (
        prompts.length === 0 ? (
          <EmptyState
            title="Your prompt bank is empty"
            description="Add the questions your buyers ask AI assistants. Each one is asked to every model on each run."
            action={isAdmin ? <Button onClick={openAdd}>Add prompt</Button> : undefined}
          />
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
                    <Switch
                      checked={p.active}
                      disabled={!isAdmin || pendingId === p.id}
                      onCheckedChange={(v) => toggle(p, v)}
                      aria-label={`${p.active ? "Pause" : "Activate"} prompt: ${p.text}`}
                    />
                  </TableCell>
                  <TableCell className="pr-4 text-right">
                    <div className="flex justify-end gap-1">
                      <Button variant="ghost" size="icon-sm" disabled={!isAdmin} onClick={() => openEdit(p)} aria-label={`Edit prompt: ${p.text}`}>
                        <Pencil aria-hidden />
                      </Button>
                      <Button variant="ghost" size="icon-sm" disabled={!isAdmin} onClick={() => setDeleting(p)} aria-label={`Delete prompt: ${p.text}`}>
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
      <DeletePromptDialog prompt={deleting} onOpenChange={(open) => !open && setDeleting(null)} onConfirm={remove} pending={deletePending} />
    </div>
  );
}
