"use client";

import { useState, useTransition, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { capitalize } from "@/lib/format";
import { PROMPT_CATEGORIES, type Prompt, type PromptCategory } from "@/lib/types";
import { PROMPT_MIN as MIN_LENGTH } from "@/lib/validation";

export type PromptDraft = Pick<Prompt, "text" | "category" | "active">;

interface PromptDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Prompt being edited; null to add a new one. */
  initial: Prompt | null;
  existingTexts: string[];
  /** Resolves to an error message, or null when saved. */
  onSave: (draft: PromptDraft) => Promise<string | null>;
}

function PromptForm({ initial, existingTexts, onSave, onCancel }: Omit<PromptDialogProps, "open" | "onOpenChange"> & { onCancel: () => void }) {
  const [text, setText] = useState(initial?.text ?? "");
  const [category, setCategory] = useState<PromptCategory>(initial?.category ?? "discovery");
  const [active, setActive] = useState(initial?.active ?? true);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(e: FormEvent) {
    e.preventDefault();
    const trimmed = text.trim();
    if (trimmed.length < MIN_LENGTH) {
      setError(`Write the question as a buyer would ask it, at least ${MIN_LENGTH} characters.`);
      return;
    }
    const duplicate = existingTexts.some((t) => t.toLowerCase() === trimmed.toLowerCase() && t !== initial?.text);
    if (duplicate) {
      setError("This prompt is already in the bank.");
      return;
    }
    startTransition(async () => {
      const serverError = await onSave({ text: trimmed, category, active });
      if (serverError) setError(serverError);
    });
  }

  return (
    <form onSubmit={submit} className="grid gap-5" noValidate>
      <div className="grid gap-2">
        <Label htmlFor="prompt-text">Prompt</Label>
        <Textarea
          id="prompt-text"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setError(null);
          }}
          rows={4}
          placeholder="e.g. What's a cheaper alternative to ZoomInfo for a 10-person SDR team?"
          aria-invalid={!!error}
          aria-describedby={error ? "prompt-error" : "prompt-hint"}
          autoFocus
        />
        {error ? (
          <p id="prompt-error" role="alert" className="text-sm font-medium">
            {error}
          </p>
        ) : (
          <p id="prompt-hint" className="text-sm text-muted-foreground">
            Phrase it the way a sales manager or recruiter would type it into a chatbot.
          </p>
        )}
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="prompt-category">Category</Label>
          <Select value={category} onValueChange={(v) => setCategory(v as PromptCategory)}>
            <SelectTrigger id="prompt-category" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PROMPT_CATEGORIES.map((c) => (
                <SelectItem key={c} value={c}>
                  {capitalize(c)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="grid gap-2">
          <Label htmlFor="prompt-active">Include in runs</Label>
          <div className="flex h-8 items-center gap-2">
            <Switch id="prompt-active" checked={active} onCheckedChange={setActive} />
            <span className="text-sm text-muted-foreground">{active ? "Active" : "Paused"}</span>
          </div>
        </div>
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : initial ? "Save prompt" : "Add prompt"}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function PromptDialog({ open, onOpenChange, initial, existingTexts, onSave }: PromptDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{initial ? "Edit prompt" : "Add prompt"}</DialogTitle>
          <DialogDescription>Prompts are asked to every model on each run.</DialogDescription>
        </DialogHeader>
        {/* Keyed so the form resets each time it opens. */}
        {open ? (
          <PromptForm key={initial?.id ?? "new"} initial={initial} existingTexts={existingTexts} onSave={onSave} onCancel={() => onOpenChange(false)} />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
